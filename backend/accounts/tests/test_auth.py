import re

import pyotp
from django.core import mail
from rest_framework.test import APIClient

from accounts.models import Membership, User
from accounts.rbac import CLIENT_PERMISSIONS, STAFF_PERMISSIONS
from core.testing import PASSWORD, BaseAPITest, client_for, make_company, make_staff, make_user

REG = {"full_name": "Hamad Test", "email": "hamad@example.com", "password": PASSWORD, "company_name": "Test Co", "language": "en"}


def last_code() -> str:
    return re.search(r"\b(\d{6})\b", mail.outbox[-1].body).group(1)


class AuthTests(BaseAPITest):
    def test_register_company_creates_owner_and_wallet(self):
        r = APIClient().post("/api/v1/auth/register/company/", REG, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        user = User.objects.get(email="hamad@example.com")
        m = Membership.objects.get(user=user)
        self.assertEqual(m.role, "owner")
        self.assertTrue(m.company.wallet.balance_minor == 0)
        self.assertEqual(len(mail.outbox), 1)  # verification code

    def test_weak_password_and_duplicate_rejected_with_error_envelope(self):
        c = APIClient()
        r = c.post("/api/v1/auth/register/company/", {**REG, "password": "12345678"}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data["error"]["code"], "weak_password")
        c.post("/api/v1/auth/register/company/", REG, format="json")
        r = c.post("/api/v1/auth/register/company/", REG, format="json")
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data["error"]["code"], "account_exists")
        self.assertIn("fields", r.data["error"])

    def test_login_with_email_or_phone_and_lockout(self):
        make_user(email="a@example.com", phone="+97455550001")
        c = APIClient()
        self.assertEqual(c.post("/api/v1/auth/login/", {"identifier": "a@example.com", "password": PASSWORD}, format="json").status_code, 200)
        self.assertEqual(c.post("/api/v1/auth/login/", {"identifier": "55550001", "password": PASSWORD}, format="json").status_code, 200)
        for _ in range(5):
            r = c.post("/api/v1/auth/login/", {"identifier": "a@example.com", "password": "wrong-password"}, format="json")
        self.assertEqual(r.status_code, 401)
        r = c.post("/api/v1/auth/login/", {"identifier": "a@example.com", "password": PASSWORD}, format="json")
        self.assertEqual(r.status_code, 423)
        self.assertEqual(r.data["error"]["code"], "account_locked")

    def test_refresh_rotation_and_logout_blacklists(self):
        make_user(email="b@example.com")
        c = APIClient()
        tokens = c.post("/api/v1/auth/login/", {"identifier": "b@example.com", "password": PASSWORD}, format="json").data
        r = c.post("/api/v1/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json")
        self.assertEqual(r.status_code, 200)
        new_refresh = r.data["refresh"]
        # the old refresh token was rotated and blacklisted
        self.assertEqual(c.post("/api/v1/auth/token/refresh/", {"refresh": tokens["refresh"]}, format="json").status_code, 401)
        c.credentials(HTTP_AUTHORIZATION="Bearer " + r.data["access"])
        self.assertEqual(c.post("/api/v1/auth/logout/", {"refresh": new_refresh}, format="json").status_code, 204)
        self.assertEqual(c.get("/api/v1/auth/me/").status_code, 401)  # session revoked: access token no longer works

    def test_session_list_and_remote_revoke(self):
        make_user(email="c@example.com")
        a, b = APIClient(), APIClient()
        for cl in (a, b):
            t = cl.post("/api/v1/auth/login/", {"identifier": "c@example.com", "password": PASSWORD}, format="json").data
            cl.credentials(HTTP_AUTHORIZATION="Bearer " + t["access"])
        sessions = a.get("/api/v1/auth/sessions/").data
        self.assertEqual(len(sessions), 2)
        other = next(s for s in sessions if not s["current"])
        self.assertEqual(a.delete(f"/api/v1/auth/sessions/{other['id']}/").status_code, 204)
        self.assertEqual(b.get("/api/v1/auth/me/").status_code, 401)

    def test_password_reset_flow(self):
        make_user(email="d@example.com")
        c = APIClient()
        ch = c.post("/api/v1/auth/password/forgot/", {"identifier": "d@example.com"}, format="json").data["challenge"]
        r = c.post("/api/v1/auth/password/reset/", {"challenge": ch, "code": last_code(), "new_password": "Another-Str0ng-Pass"}, format="json")
        self.assertEqual(r.status_code, 204)
        self.assertEqual(c.post("/api/v1/auth/login/", {"identifier": "d@example.com", "password": "Another-Str0ng-Pass"}, format="json").status_code, 200)
        # unknown account gets the same response shape and sends nothing
        before = len(mail.outbox)
        self.assertIn("challenge", c.post("/api/v1/auth/password/forgot/", {"identifier": "nobody@example.com"}, format="json").data)
        self.assertEqual(len(mail.outbox), before)

    def test_otp_login_by_email_and_wrong_code_attempts(self):
        make_user(email="e@example.com")
        c = APIClient()
        ch = c.post("/api/v1/auth/login/otp/request/", {"identifier": "e@example.com", "channel": "email"}, format="json").data["challenge"]
        self.assertEqual(c.post("/api/v1/auth/login/verify/", {"challenge": ch, "code": "000000"}, format="json").status_code, 400)
        r = c.post("/api/v1/auth/login/verify/", {"challenge": ch, "code": last_code()}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIn("access", r.data)
        # a used code cannot be replayed
        self.assertEqual(c.post("/api/v1/auth/login/verify/", {"challenge": ch, "code": last_code()}, format="json").status_code, 400)

    def test_staff_totp_two_factor(self):
        staff = make_staff("admin")
        api = client_for(staff)
        setup = api.post("/api/v1/auth/2fa/setup/").data
        code = pyotp.TOTP(setup["secret"]).now()
        self.assertEqual(api.post("/api/v1/auth/2fa/enable/", {"code": code}, format="json").status_code, 200)
        c = APIClient()
        r = c.post("/api/v1/auth/login/", {"identifier": staff.email, "password": PASSWORD}, format="json")
        self.assertTrue(r.data["mfa_required"])
        self.assertEqual(c.post("/api/v1/auth/login/verify/", {"challenge": r.data["challenge"], "code": "123456", "method": "totp"}, format="json").status_code, 400)
        ok = c.post("/api/v1/auth/login/verify/", {"challenge": r.data["challenge"], "code": pyotp.TOTP(setup["secret"]).now(), "method": "totp"}, format="json")
        self.assertEqual(ok.status_code, 200, ok.data)

    def test_invitation_flow_and_role_limits(self):
        company = make_company()
        owner = client_for(make_user(role_company=(company, "owner")), company)
        r = owner.post("/api/v1/team/invitations/", {"email": "new@example.com", "role": "hr"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        token = re.search(r"token=([\w\-]+)", mail.outbox[-1].body).group(1)
        acc = APIClient().post("/api/v1/auth/invitations/accept/", {"token": token, "full_name": "New HR", "password": PASSWORD}, format="json")
        self.assertEqual(acc.status_code, 201, acc.data)
        self.assertTrue(Membership.objects.filter(company=company, user__email="new@example.com", role="hr").exists())
        # the token cannot be used twice
        self.assertEqual(APIClient().post("/api/v1/auth/invitations/accept/", {"token": token, "password": PASSWORD}, format="json").status_code, 400)
        # an HR user cannot invite
        hr = client_for(User.objects.get(email="new@example.com"), company)
        self.assertEqual(hr.post("/api/v1/team/invitations/", {"email": "x@example.com", "role": "finance"}, format="json").status_code, 403)

    def test_last_owner_cannot_be_removed(self):
        company = make_company()
        user = make_user(role_company=(company, "owner"))
        api = client_for(user, company)
        m = Membership.objects.get(user=user)
        r = api.patch(f"/api/v1/team/members/{m.id}/", {"role": "hr"}, format="json")
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data["error"]["code"], "last_owner")


class RoleMatrixTests(BaseAPITest):
    def test_matrix_shape(self):
        # finance can pay but not manage employees; HR the opposite; employees are limited
        self.assertIn("billing.pay", CLIENT_PERMISSIONS["finance"])
        self.assertNotIn("employees.manage", CLIENT_PERMISSIONS["finance"])
        self.assertIn("employees.manage", CLIENT_PERMISSIONS["hr"])
        self.assertNotIn("billing.pay", CLIENT_PERMISSIONS["hr"])
        self.assertIn("requests.approve", CLIENT_PERMISSIONS["manager"])
        self.assertNotIn("requests.create", CLIENT_PERMISSIONS["manager"])
        self.assertEqual(CLIENT_PERMISSIONS["employee"] & {"billing.view", "team.manage", "employees.manage"}, set())
        for p in STAFF_PERMISSIONS["officer"]:
            self.assertTrue(p.startswith("staff."))
        self.assertNotIn("staff.catalogue.edit", STAFF_PERMISSIONS["officer"])
        self.assertIn("staff.ledger.manage", STAFF_PERMISSIONS["finance"])
        self.assertNotIn("staff.requests.work", STAFF_PERMISSIONS["finance"])

    def test_roles_endpoint_and_enforcement(self):
        company = make_company()
        for role, expect in (("owner", 200), ("finance", 200), ("employee", 403)):
            api = client_for(make_user(role_company=(company, role)), company)
            self.assertEqual(api.get("/api/v1/invoices/").status_code, expect, role)
        # clients can never reach staff endpoints
        owner = client_for(make_user(role_company=(company, "owner")), company)
        self.assertEqual(owner.get("/api/v1/staff/companies/").status_code, 403)
        self.assertEqual(APIClient().get("/api/v1/staff/companies/").status_code, 401)
        # finance staff cannot work requests; officers cannot edit the catalogue
        self.assertEqual(client_for(make_staff("finance")).get("/api/v1/staff/requests/").status_code, 403)
        self.assertEqual(client_for(make_staff("officer")).patch("/api/v1/staff/catalogue/services/rp-renew/", {"popular": True}, format="json").status_code, 403)
        self.assertEqual(client_for(make_staff("manager")).patch("/api/v1/staff/catalogue/services/rp-renew/", {"popular": True}, format="json").status_code, 200)


class ThrottleTests(BaseAPITest):
    def test_login_rate_limited(self):
        from django.core.cache import cache
        from rest_framework.throttling import ScopedRateThrottle

        cache.clear()
        ScopedRateThrottle.THROTTLE_RATES = {**ScopedRateThrottle.THROTTLE_RATES, "login": "3/min"}
        try:
            c = APIClient()
            codes = [c.post("/api/v1/auth/login/", {"identifier": "x@example.com", "password": "nope"}, format="json").status_code for _ in range(6)]
            self.assertEqual(codes[-1], 429)
            self.assertEqual(c.post("/api/v1/auth/login/", {"identifier": "x@example.com", "password": "nope"}, format="json").data["error"]["code"], "throttled")
        finally:
            from django.conf import settings

            ScopedRateThrottle.THROTTLE_RATES = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]
            cache.clear()
