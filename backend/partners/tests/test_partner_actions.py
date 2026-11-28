from django.core import mail

from audit.models import AuditLog
from core.testing import BaseAPITest, client_for, make_company, make_staff, make_user
from notifications.models import OutboundMessage
from partners.models import Partner, PartnerEvent


class PartnerActionTests(BaseAPITest):
    def setUp(self):
        self.p = Partner.objects.create(name="Al Dana Accounting", name_ar="الدانة", code="al-dana", contact_name="Sara", contact_email="sara@aldana.example", contact_phone="+97455550000")
        self.mgr = client_for(make_staff("manager"))

    def test_invite_then_reminder_are_tracked_with_honest_delivery(self):
        r = self.mgr.post(f"/api/v1/staff/partners/{self.p.id}/remind/", {}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data["kind"], r.data["channel"], r.data["delivery"]), ("invite_sent", "email", r.data["delivery"]))
        self.assertIn(r.data["delivery"], ("sent", "logged", "failed"))
        self.assertEqual(r.data["partner"]["invites_sent"], 1)
        msg = OutboundMessage.objects.get(to="sara@aldana.example")
        self.assertIn("/p/al-dana", msg.body)
        # a second send within the hour is refused, later it becomes a reminder
        self.assertEqual(self.mgr.post(f"/api/v1/staff/partners/{self.p.id}/remind/", {}, format="json").status_code, 429)
        PartnerEvent.objects.update(created_at="2020-01-01T00:00:00Z")
        again = self.mgr.post(f"/api/v1/staff/partners/{self.p.id}/remind/", {}, format="json")
        self.assertEqual(again.data["kind"], "invite_reminder")
        self.assertEqual((again.data["partner"]["reminders_sent"], again.data["partner"]["invites_sent"]), (1, 1))
        self.assertTrue(AuditLog.objects.filter(action="partner.invite_reminded").exists())

    def test_whatsapp_is_logged_not_faked(self):
        r = self.mgr.post(f"/api/v1/staff/partners/{self.p.id}/remind/", {"channel": "whatsapp"}, format="json")
        self.assertEqual((r.status_code, r.data["delivery"]), (201, "logged"))  # no WhatsApp provider is enabled: nothing is sent

    def test_no_contact_paused_and_bad_channel(self):
        bare = Partner.objects.create(name="No contact", code="none")
        self.assertEqual(self.mgr.post(f"/api/v1/staff/partners/{bare.id}/remind/", {}, format="json").data["error"]["code"], "no_contact")
        self.assertEqual(self.mgr.post(f"/api/v1/staff/partners/{self.p.id}/remind/", {"channel": "pigeon"}, format="json").status_code, 400)
        self.p.status = "paused"
        self.p.save()
        self.assertEqual(self.mgr.post(f"/api/v1/staff/partners/{self.p.id}/remind/", {}, format="json").data["error"]["code"], "partner_paused")
        self.assertEqual(self.mgr.post("/api/v1/staff/partners/99999/remind/", {}, format="json").status_code, 404)
        self.assertEqual(len(mail.outbox), 0)

    def test_copy_tracking_counts_and_link_text(self):
        r = self.mgr.post(f"/api/v1/staff/partners/{self.p.id}/copied/", {}, format="json")
        self.assertEqual((r.status_code, r.data["recorded"], r.data["link_copies"]), (201, "link", 1))
        self.assertTrue(r.data["referral_url"].endswith("/p/al-dana"))
        self.assertIn("al-dana", r.data["invite_text"]["ar"])
        t = self.mgr.post(f"/api/v1/staff/partners/{self.p.id}/copied/", {"what": "text"}, format="json")
        self.assertEqual((t.data["text_copies"], t.data["link_copies"]), (1, 1))
        self.assertEqual(self.mgr.post(f"/api/v1/staff/partners/{self.p.id}/copied/", {"what": "x"}, format="json").status_code, 400)
        detail = self.mgr.get(f"/api/v1/staff/partners/{self.p.id}/").data
        self.assertEqual((detail["link_copies"], detail["text_copies"]), (1, 1))
        self.assertIn("invite_text", self.mgr.get("/api/v1/staff/partners/").data["results"][0])

    def test_permissions(self):
        for who in (client_for(make_staff("officer")), client_for(make_staff("finance"))):
            self.assertEqual(who.post(f"/api/v1/staff/partners/{self.p.id}/remind/", {}, format="json").status_code, 403)
            self.assertEqual(who.post(f"/api/v1/staff/partners/{self.p.id}/copied/", {}, format="json").status_code, 403)
        company = make_company()
        owner = client_for(make_user(role_company=(company, "owner")), company)
        self.assertEqual(owner.post(f"/api/v1/staff/partners/{self.p.id}/remind/", {}, format="json").status_code, 403)
        self.assertEqual(client_for(None).post(f"/api/v1/staff/partners/{self.p.id}/copied/", {}, format="json").status_code, 401)
        self.assertEqual(PartnerEvent.objects.count(), 0)
