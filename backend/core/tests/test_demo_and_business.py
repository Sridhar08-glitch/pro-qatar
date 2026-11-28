import json

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import override_settings

from accounts.models import User
from audit.models import AuditLog
from billing.models import Invoice
from catalogue.models import Service, ServiceVersion
from clients.models import Company, Employee, Individual
from core import demo
from core.checks import go_live_problems
from core.models import BusinessProfile, DemoRecord, DemoSnapshot, PolicyDocument
from core.testing import BaseAPITest, client_for, make_company, make_staff, make_user
from documents.models import StoredFile
from notifications.models import OutboundMessage
from notifications.providers import ADAPTERS
from requests_app.models import Request


def snapshot_counts():
    return {m.__name__: m.objects.count() for m in (User, Company, Employee, Individual, Request, Invoice, StoredFile, ServiceVersion, PolicyDocument, AuditLog)}


class DemoTests(BaseAPITest):
    def test_seed_then_purge_removes_exactly_the_demo_rows(self):
        real_company = make_company("Real Co")
        real_user = make_user(role_company=(real_company, "owner"), email="real@realco.com")
        real_staff = make_staff("admin")
        profile = BusinessProfile.get()
        profile.legal_name_en = "Real Business Name"  # a real value that the demo must never destroy
        profile.save()
        before = snapshot_counts()
        with override_settings(ALLOW_DEMO_DATA=True):
            call_command("seed_demo", "--yes", verbosity=0)
        self.assertTrue(demo.demo_exists())
        self.assertGreater(Company.objects.filter(is_demo=True).count(), 0)
        self.assertGreater(Request.objects.count(), 10)
        self.assertEqual(set(Request.objects.values_list("status", flat=True)) >= {"needs-docs", "in-progress", "waiting", "ready", "done"}, True)
        self.assertEqual(set(Request.objects.values_list("stage", flat=True)), {1, 2, 3, 4, 5, 6})
        self.assertTrue(Service.objects.filter(fee_status="demo").exists())
        profile.refresh_from_db()
        self.assertTrue(profile.bank_iban.startswith("QA00DEMO"))
        self.assertIn("DEMO ONLY", profile.bank_reference_rules_en)
        self.assertEqual(PolicyDocument.objects.count(), 3)
        # dry run changes nothing
        plan = demo.purge(dry_run=True)
        self.assertGreater(plan["total"], 100)
        self.assertTrue(demo.demo_exists())
        result = demo.purge()
        self.assertEqual(result["remaining"], 0)
        self.assertFalse(demo.demo_exists())
        self.assertEqual(DemoRecord.objects.count(), 0)
        after = snapshot_counts()
        for model in ("User", "Company", "Employee", "Individual", "Request", "Invoice", "ServiceVersion", "PolicyDocument", "StoredFile"):
            self.assertEqual(after[model], before[model], model)
        # real rows survive untouched; business profile and fees are back to 'not set'
        self.assertTrue(Company.objects.filter(pk=real_company.pk).exists())
        self.assertTrue(User.objects.filter(pk=real_user.pk).exists() and User.objects.filter(pk=real_staff.pk).exists())
        profile.refresh_from_db()
        self.assertEqual(profile.bank_iban, "")
        self.assertEqual(profile.phone, "")
        self.assertIsNone(profile.logo_id)
        self.assertFalse(Service.objects.exclude(fee_status="unset").exists())
        self.assertFalse(DemoSnapshot.objects.exists())

    def test_demo_users_never_receive_real_messages(self):
        u = make_user(phone="+97455550999")
        u.is_demo = True
        u.save()
        from integrations.models import IntegrationConfig

        IntegrationConfig.objects.create(kind="whatsapp", provider="meta", enabled=True)
        for channel in ("email", "whatsapp", "sms"):
            m = ADAPTERS[channel].send("someone@example.com", "s", "b", user=u)
            self.assertEqual((m.status, m.provider), ("logged", "demo-skipped"))

    def test_guard_requires_flag_and_confirmation(self):
        with override_settings(ALLOW_DEMO_DATA=False):
            with self.assertRaises(CommandError):
                call_command("seed_demo", "--yes", verbosity=0)
            admin = client_for(make_staff("admin"))
            r = admin.post("/api/v1/staff/demo/load/")
            self.assertEqual((r.status_code, r.data["error"]["code"]), (403, "demo_disabled"))
            self.assertEqual(admin.post("/api/v1/staff/demo/purge/", {"dry_run": True}, format="json").status_code, 403)
        with override_settings(ALLOW_DEMO_DATA=True):
            with self.assertRaises(CommandError):
                call_command("seed_demo", verbosity=0)  # needs --yes

    def test_api_load_purge_status_and_audit(self):
        admin = client_for(make_staff("admin"))
        anon = client_for(None)
        self.assertFalse(anon.get("/api/v1/system/status/").data["demo_mode"])
        with override_settings(ALLOW_DEMO_DATA=True):
            self.assertEqual(client_for(make_staff("manager")).post("/api/v1/staff/demo/load/").status_code, 403)
            self.assertEqual(admin.post("/api/v1/staff/demo/load/").status_code, 201)
            status = anon.get("/api/v1/system/status/").data
            self.assertTrue(status["demo_mode"])
            self.assertGreater(status["counts"]["users"], 5)
            self.assertEqual(admin.post("/api/v1/staff/demo/load/").status_code, 409)
            r = client_for(None).post("/api/v1/auth/login/", {"identifier": "hamad.demo@example.com", "password": "Demo-Pass-2026!"}, format="json")
            self.assertEqual(r.status_code, 200)
            self.assertTrue(client_for(User.objects.get(email="hamad.demo@example.com")).get("/api/v1/auth/me/").data["is_demo"])
            self.assertEqual(client_for(None).get("/api/v1/catalogue/services/rp-renew/").data["our_fee"]["status"], "demo")
            blocking, _ = go_live_problems()
            self.assertTrue(any("Demo data" in b for b in blocking))
            with override_settings(PRODUCTION_MODE=True, DEBUG=False):
                from core.checks import demo_guard

                self.assertEqual(demo_guard(None)[0].id, "proqatar.E001")
            with self.assertRaises(CommandError):
                call_command("go_live_check", verbosity=0)
            self.assertTrue(admin.post("/api/v1/staff/demo/purge/", {"dry_run": True}, format="json").data["dry_run"])
            self.assertTrue(demo.demo_exists())
            self.assertEqual(admin.post("/api/v1/staff/demo/purge/", {}, format="json").data["remaining"], 0)
        self.assertFalse(anon.get("/api/v1/system/status/").data["demo_mode"])
        self.assertFalse(any("Demo" in b for b in go_live_problems()[0]))
        with override_settings(PRODUCTION_MODE=True, DEBUG=False):
            from core.checks import demo_guard

            self.assertEqual(demo_guard(None), [])
        self.assertTrue(AuditLog.objects.filter(action="demo.loaded").exists())
        self.assertTrue(AuditLog.objects.filter(action="demo.purged").exists())

class BusinessProfileTests(BaseAPITest):
    def test_unset_fields_reported_missing_never_invented(self):
        data = client_for(None).get("/api/v1/public/business/").data
        self.assertFalse(data["configured"])
        self.assertIsNone(data["phone"])
        self.assertIsNone(data["logo_url"])
        self.assertIn("bank_iban", data["missing"])
        self.assertNotIn("bank", data)  # bank details are for signed-in users only
        self.assertEqual(client_for(None).get("/api/v1/public/policies/privacy/").data, {"kind": "privacy", "configured": False})

    def test_admin_edits_are_audited_and_only_admin_may(self):
        admin = client_for(make_staff("admin"))
        r = admin.patch("/api/v1/staff/business/", {"legal_name_en": "Real Co", "phone": "+974 4400 1234", "bank_iban": "QA58DOHB00001234567890ABCDEF"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["legal_name"]["en"], "Real Co")
        self.assertTrue(AuditLog.objects.filter(action="business.updated").exists())
        self.assertEqual(client_for(make_staff("manager")).patch("/api/v1/staff/business/", {"phone": "1"}, format="json").status_code, 403)
        self.assertEqual(client_for(None).get("/api/v1/public/business/").data["phone"], "+974 4400 1234")
        owner = client_for(make_user(role_company=(make_company(), "owner")))
        self.assertEqual(owner.get("/api/v1/public/business/").data["bank"]["iban"], "QA58DOHB00001234567890ABCDEF")

    def test_policies_are_versioned(self):
        admin = client_for(make_staff("admin"))
        body = {"kind": "privacy", "title": {"en": "Privacy", "ar": "الخصوصية"}, "body": {"en": "v1", "ar": "ن1"}, "effective_from": "2020-01-01"}
        admin.post("/api/v1/staff/policies/", body, format="json")
        admin.post("/api/v1/staff/policies/", {**body, "body": {"en": "v2", "ar": "ن2"}}, format="json")
        self.assertEqual(client_for(None).get("/api/v1/public/policies/privacy/").data["version"], 2)
        self.assertEqual(PolicyDocument.objects.filter(kind="privacy").count(), 2)

    def test_setup_business_command_from_json(self, tmp=None):
        import tempfile, os

        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as fh:
            json.dump({"legal_name_en": "From File Co", "email": "info@fromfile.example"}, fh)
        try:
            call_command("setup_business", "--file", fh.name, verbosity=0)
        finally:
            os.unlink(fh.name)
        p = BusinessProfile.get()
        self.assertEqual((p.legal_name_en, p.email), ("From File Co", "info@fromfile.example"))
        with self.assertRaises(CommandError):
            call_command("setup_business", "--file", "does-not-exist.json", verbosity=0)


class PurgeWithLaterRecordsTests(BaseAPITest):
    """Records created AFTER the seed (by staff or clients) on a demo company are not registered as demo rows. They must not stop purge_demo."""

    def test_purge_removes_later_records_of_demo_accounts_and_seed_runs_again(self):
        import base64
        import io

        from clients.models import ComplianceSnapshot
        from notifications.models import ReminderSetting
        from partners.models import Partner, PartnerEvent
        from signatures import services as sig
        from signatures.models import SignatureRequest
        from staffops.models import LifecycleCampaign, StaffTask
        from core.utils import today
        from updates.models import GovernmentUpdate, UpdateDismissal, UpdateNotice

        real_company = make_company("Real Co")
        real_sig = sig.create_request(kind="poa", owner={"company": real_company}, by=make_staff("senior_officer"), by_staff=True)
        with override_settings(ALLOW_DEMO_DATA=True):
            call_command("seed_demo", "--yes", verbosity=0)
            company = Company.objects.get(is_demo=True)
            person = Individual.objects.get(is_demo=True)
            staff_user = User.objects.get(email="fatima.demo@example.com")
            owner_m = company.memberships.get(role="owner")
            api = client_for(staff_user)
            # staff open a request + a signature request on the demo company, the owner signs it, staff add a task
            from core.testing import set_fee

            set_fee("hc-renew")
            self.assertEqual(api.post("/api/v1/requests/", {"company": company.id, "service": "hc-renew"}, format="json").status_code, 201)
            ref = api.post("/api/v1/staff/signatures/", {"company": company.id, "kind": "authorisation"}, format="json").data["ref"]
            from PIL import Image

            buf = io.BytesIO()
            Image.new("RGB", (120, 60), (0, 0, 0)).save(buf, "PNG")
            owner_api = client_for(owner_m.user, company)
            signed = owner_api.post(f"/api/v1/signatures/{ref}/sign/", {"method": "drawn", "signature": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode(),
                                                                       "signer_name": "Hamad Al-Kuwari", "id_type": "qid", "id_number": "28450000001", "accept": True}, format="json")
            self.assertEqual(signed.status_code, 200, signed.data)
            api.post("/api/v1/staff/signatures/", {"individual": person.id, "kind": "poa"}, format="json")
            StaffTask.objects.create(title="later", assignee=staff_user, company=company, individual=person)
            LifecycleCampaign.objects.create(kind="employee", stage_slug="renew", title_en="t", body_en="b")
            ReminderSetting.objects.create(employee=company.employees.first(), enabled=False)
            ComplianceSnapshot.objects.get_or_create(company=company, on=today(), defaults={"score": 50})
            PartnerEvent.objects.create(partner=Partner.objects.get(code="demo-al-dana"), kind="link_copied")
            notice, _c = UpdateNotice.objects.get_or_create(update=GovernmentUpdate.objects.filter(status="published").first(), company=company)
            UpdateDismissal.objects.create(notice=notice, user=owner_m.user)
            result = demo.purge()
            self.assertEqual(result["remaining"], 0, result)
            self.assertFalse(Company.objects.filter(is_demo=True).exists())
            self.assertFalse(Individual.objects.filter(is_demo=True).exists())
            self.assertFalse(demo.demo_exists())
            # real data is untouched, the second seed works
            self.assertTrue(SignatureRequest.objects.filter(pk=real_sig.pk).exists())
            self.assertTrue(Company.objects.filter(pk=real_company.pk).exists())
            call_command("seed_demo", "--yes", verbosity=0)
            self.assertTrue(Company.objects.filter(is_demo=True).exists())
