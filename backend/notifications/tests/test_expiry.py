import datetime as dt

from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command

from catalogue.models import DocumentType
from clients import services as client_services
from core.testing import BaseAPITest, client_for, make_company, make_employee, make_individual, make_staff, make_user, png_bytes, set_fee
from core.utils import today
from documents import services as docs
from notifications import expiry
from notifications.models import ExpiryAlert, Notification, OutboundMessage


def add_doc(code, days, confirmed=True, **owner):
    d, _ = docs.vault_upload(SimpleUploadedFile("d.png", png_bytes(), "image/png"), DocumentType.objects.get(code=code), **owner)
    d.expiry_date, d.expiry_confirmed = today() + dt.timedelta(days=days), confirmed
    d.save()
    return d


class ExpiryRadarTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.owner = make_user(role_company=(self.company, "owner"), phone="+97455550111")
        self.emp = make_employee(self.company, "Rahim")

    def test_buckets(self):
        self.assertEqual([expiry.bucket_for(n) for n in (-3, 0, 5, 7, 8, 30, 45, 60, 90, 91)], [0, 7, 7, 7, 30, 30, 60, 60, 90, -1])

    def test_alerts_once_per_threshold_and_job_is_idempotent(self):
        d = add_doc("qid", 25, employee=self.emp, user=self.owner)
        r1 = expiry.send_expiry_alerts()
        self.assertEqual(r1["alerts"], 1)
        self.assertEqual(expiry.send_expiry_alerts()["alerts"], 0)  # same day: nothing new
        self.assertEqual(Notification.objects.filter(user=self.owner, kind="expiry").count(), 1)
        mails = len(mail.outbox)
        expiry.send_expiry_alerts()
        self.assertEqual(len(mail.outbox), mails)
        # moving time forward crosses the next threshold: exactly one more alert
        r2 = expiry.send_expiry_alerts(today() + dt.timedelta(days=20))
        self.assertEqual(r2["alerts"], 1)
        self.assertEqual(ExpiryAlert.objects.filter(document=d).count(), 2)
        r3 = expiry.send_expiry_alerts(today() + dt.timedelta(days=40))
        self.assertEqual(r3["alerts"], 1)  # expired
        self.assertTrue(Notification.objects.filter(user=self.owner, tone="bad").exists())

    def test_unconfirmed_expiry_never_feeds_the_radar(self):
        add_doc("passport", 10, confirmed=False, employee=self.emp, user=self.owner)
        self.assertEqual(expiry.send_expiry_alerts()["alerts"], 0)
        self.assertEqual(client_for(self.owner, self.company).get("/api/v1/radar/").data["count"], 0)

    def test_channels_follow_preferences_and_lead_days(self):
        add_doc("qid", 55, employee=self.emp, user=self.owner)  # bucket 60
        api = client_for(self.owner, self.company)
        api.put("/api/v1/notification-preferences/", {"lead_days": [30, 7], "email": True, "whatsapp": False}, format="json")
        self.assertEqual(expiry.send_expiry_alerts()["notifications"], 0)  # 60 is not in the user's lead days
        self.assertEqual(api.put("/api/v1/notification-preferences/", {"lead_days": [45]}, format="json").status_code, 400)

    def test_whatsapp_and_sms_are_logged_when_not_configured(self):
        add_doc("qid", 6, employee=self.emp, user=self.owner)
        client_for(self.owner, self.company).put("/api/v1/notification-preferences/", {"whatsapp": True, "sms": True, "lead_days": []}, format="json")
        expiry.send_expiry_alerts()
        logged = OutboundMessage.objects.filter(status="logged", provider="not-configured")
        self.assertEqual(set(logged.values_list("channel", flat=True)), {"whatsapp", "sms"})
        self.assertTrue(OutboundMessage.objects.filter(channel="email", status="sent").exists())

    def test_renew_now_prefills_request_and_requires_renewal_service(self):
        set_fee("hc-renew")
        d = add_doc("health-card", 20, employee=self.emp, user=self.owner)
        api = client_for(self.owner, self.company)
        r = api.post(f"/api/v1/expiry/{d.id}/renew/")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["service"]["id"], "hc-renew")
        self.assertEqual(r.data["subjects"][0]["name"], "Rahim")
        from requests_app.models import Request

        self.assertEqual(Request.objects.get(ref=r.data["ref"]).renewal_of_id, d.id)
        other = add_doc("insurance", 20, company=self.company, user=self.owner)
        self.assertEqual(api.post(f"/api/v1/expiry/{other.id}/renew/").data["error"]["code"], "no_renewal_service")
        z = make_company("Z")
        self.assertEqual(client_for(make_user(role_company=(z, "owner")), z).post(f"/api/v1/expiry/{d.id}/renew/").status_code, 404)

    def test_compliance_score_and_fix_list(self):
        self.assertLess(client_services.compliance(company=self.company)["score"], 100)  # missing company papers and employee papers
        for code in client_services.COMPANY_BASELINE:
            add_doc(code, 400, company=self.company, user=self.owner)
        for code in client_services.PERSON_BASELINE:
            add_doc(code, 400, employee=self.emp, user=self.owner)
        self.assertEqual(client_services.compliance(company=self.company)["score"], 100)
        expired = add_doc("qid", -5, employee=self.emp, user=self.owner)
        res = client_for(self.owner, self.company).get("/api/v1/compliance/").data
        self.assertLess(res["score"], 100)
        self.assertEqual(res["fix"][0]["kind"], "expired")
        self.assertEqual(res["fix"][0]["renewal_service"], "rp-renew")
        self.assertLessEqual(len(res["fix"]), 3)

    def test_individual_family_radar_and_staff_digest(self):
        person = make_individual()
        from clients.models import FamilyMember

        fam = FamilyMember.objects.create(individual=person, name="Child", relation="child")
        add_doc("qid", 3, family=fam, user=person.user)
        items = client_for(person.user).get("/api/v1/radar/").data["items"]
        self.assertEqual([i["owner"] for i in items], ["Child"])
        digest = client_for(make_staff("officer")).get("/api/v1/staff/expiry/digest/").data
        self.assertEqual(digest["documents"], 1)
        call_command("send_expiry_alerts", verbosity=0)
        self.assertTrue(Notification.objects.filter(kind="expiry").exists())


class NotificationApiTests(BaseAPITest):
    def test_read_unread_and_isolation(self):
        a, b = make_user(), make_user()
        from notifications.services import notify

        n1 = notify(a, "system", title_en="One", title_ar="واحد", channels=("in_app",))
        notify(b, "system", title_en="Other", channels=("in_app",))
        api = client_for(a)
        self.assertEqual(api.get("/api/v1/notifications/unread-count/").data["unread"], 1)
        self.assertEqual(api.post(f"/api/v1/notifications/{n1.id}/read/").data["marked"], 1)
        self.assertEqual(api.get("/api/v1/notifications/unread-count/").data["unread"], 0)
        self.assertEqual(client_for(b).post(f"/api/v1/notifications/{n1.id}/read/").status_code, 404)
        self.assertEqual(api.get("/api/v1/notifications/").data["results"][0]["title"], {"en": "One", "ar": "واحد"})

    def test_dedupe_makes_notifications_idempotent(self):
        from notifications.services import notify

        u = make_user()
        self.assertIsNotNone(notify(u, "system", title_en="x", dedupe_key="k", channels=("in_app", "email")))
        before = len(mail.outbox)
        self.assertIsNone(notify(u, "system", title_en="x", dedupe_key="k", channels=("in_app", "email")))
        self.assertEqual(len(mail.outbox), before)

    def test_bilingual_templates(self):
        from notifications.services import render_template

        en = render_template("expiry_alert", "en", what="QID", owner="Ali", days=7, date="2030-01-01", link="x")
        ar = render_template("expiry_alert", "ar", what="الهوية", owner="علي", days=7, date="2030-01-01", link="x")
        self.assertIn("expires", en[0])
        self.assertIn("تنتهي", ar[0])
