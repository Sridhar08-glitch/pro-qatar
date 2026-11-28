import datetime as dt

from django.core.files.uploadedfile import SimpleUploadedFile

from audit.models import AuditLog
from catalogue.models import DocumentType
from clients.models import FamilyMember
from core.testing import BaseAPITest, client_for, make_company, make_employee, make_individual, make_staff, make_user, png_bytes
from core.utils import today
from documents import services as docs
from notifications import expiry
from notifications.models import ExpiryAlert, Notification, ReminderSetting
from notifications.services import get_prefs


def add_doc(code, days, **owner):
    d, _ = docs.vault_upload(SimpleUploadedFile("d.png", png_bytes(), "image/png"), DocumentType.objects.get(code=code), **owner)
    d.expiry_date, d.expiry_confirmed = today() + dt.timedelta(days=days), True
    d.save()
    return d


class DocumentReminderTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.owner = make_user(role_company=(self.company, "owner"))
        self.api = client_for(self.owner, self.company)
        self.emp = make_employee(self.company, "Rahim")
        self.doc = add_doc("qid", 25, employee=self.emp, user=self.owner)

    def test_default_follows_the_account_preference(self):
        r = self.api.get(f"/api/v1/documents/{self.doc.id}/reminder/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual((r.data["enabled"], r.data["own"], r.data["source"], r.data["lead_days"]), (True, False, "account", [90, 60, 30, 7]))
        self.assertEqual(r.data["next_reminder"]["days_before"], 7)  # 25 days left: the 90/60/30 day marks have passed, 7 is next
        prefs = get_prefs(self.owner)
        prefs.lead_days = [30, 7]
        prefs.save()
        self.assertEqual(self.api.get(f"/api/v1/documents/{self.doc.id}/reminder/").data["lead_days"], [30, 7])

    def test_set_own_lead_days_and_next_reminder(self):
        r = self.api.put(f"/api/v1/documents/{self.doc.id}/reminder/", {"lead_days": [7, 30]}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data["own"], r.data["source"], r.data["lead_days"]), (True, "document", [30, 7]))
        self.assertEqual(r.data["next_reminder"], {"days_before": 7, "date": self.doc.expiry_date - dt.timedelta(days=7)})
        self.assertTrue(AuditLog.objects.filter(action="reminder.updated", company=self.company).exists())
        listing = self.api.get("/api/v1/reminders/")
        self.assertEqual(listing.data["count"], 1)
        reset = self.api.delete(f"/api/v1/documents/{self.doc.id}/reminder/")
        self.assertEqual((reset.data["own"], reset.data["source"]), (False, "account"))

    def test_validation(self):
        url = f"/api/v1/documents/{self.doc.id}/reminder/"
        self.assertEqual(self.api.put(url, {"lead_days": [45]}, format="json").status_code, 400)
        self.assertEqual(self.api.put(url, {"lead_days": "30"}, format="json").status_code, 400)
        self.assertEqual(self.api.put(url, {"enabled": "no"}, format="json").status_code, 400)
        self.assertFalse(ReminderSetting.objects.exists())

    def test_scheduler_honours_document_lead_days(self):
        # 25 days left -> bucket 30. The document only wants 7 and 60, so nothing is sent now.
        self.api.put(f"/api/v1/documents/{self.doc.id}/reminder/", {"lead_days": [60, 7]}, format="json")
        self.assertEqual(expiry.send_expiry_alerts()["alerts"], 0)
        self.assertEqual(Notification.objects.filter(user=self.owner, kind="expiry").count(), 0)
        # the account preference is overridden by the document: account asks for 30 only, document asks for 30 too -> sent
        self.api.put(f"/api/v1/documents/{self.doc.id}/reminder/", {"lead_days": [30]}, format="json")
        self.assertEqual(expiry.send_expiry_alerts()["alerts"], 1)
        self.assertEqual(Notification.objects.filter(user=self.owner, kind="expiry").count(), 1)

    def test_document_setting_beats_the_account_preference(self):
        prefs = get_prefs(self.owner)
        prefs.lead_days = [7]
        prefs.save()
        self.api.put(f"/api/v1/documents/{self.doc.id}/reminder/", {"lead_days": [30]}, format="json")
        expiry.send_expiry_alerts()
        self.assertEqual(Notification.objects.filter(user=self.owner, kind="expiry").count(), 1)

    def test_muted_document_gets_no_alert_and_unmuting_alerts_again(self):
        url = f"/api/v1/documents/{self.doc.id}/reminder/"
        self.api.put(url, {"enabled": False}, format="json")
        self.assertEqual(expiry.send_expiry_alerts()["alerts"], 0)
        self.assertFalse(ExpiryAlert.objects.exists())
        self.assertIsNone(self.api.get(url).data["next_reminder"])
        self.api.put(url, {"enabled": True}, format="json")
        self.assertEqual(expiry.send_expiry_alerts()["alerts"], 1)

    def test_person_setting_applies_to_their_documents_and_document_overrides_it(self):
        er = self.api.put(f"/api/v1/employees/{self.emp.id}/reminder/", {"enabled": False}, format="json")
        self.assertEqual(er.status_code, 200, er.data)
        self.assertEqual(expiry.resolve_reminder(self.doc)["source"], "employee")
        self.assertEqual(expiry.send_expiry_alerts()["alerts"], 0)
        self.api.put(f"/api/v1/documents/{self.doc.id}/reminder/", {"enabled": True, "lead_days": [30]}, format="json")
        self.assertEqual(expiry.send_expiry_alerts()["alerts"], 1)

    def test_tenancy_and_roles(self):
        other = make_company("Other")
        stranger = client_for(make_user(role_company=(other, "owner")), other)
        self.assertEqual(stranger.get(f"/api/v1/documents/{self.doc.id}/reminder/").status_code, 404)
        self.assertEqual(stranger.put(f"/api/v1/documents/{self.doc.id}/reminder/", {"enabled": False}, format="json").status_code, 404)
        self.assertEqual(stranger.put(f"/api/v1/employees/{self.emp.id}/reminder/", {"enabled": False}, format="json").status_code, 404)
        manager = client_for(make_user(role_company=(self.company, "manager")), self.company)
        self.assertEqual(manager.get(f"/api/v1/documents/{self.doc.id}/reminder/").status_code, 200)
        self.assertEqual(manager.put(f"/api/v1/documents/{self.doc.id}/reminder/", {"enabled": False}, format="json").status_code, 403)
        self.assertEqual(client_for(make_staff("officer")).put(f"/api/v1/documents/{self.doc.id}/reminder/", {}, format="json").status_code, 403)


class FamilyReminderTests(BaseAPITest):
    def setUp(self):
        self.person = make_individual()
        self.api = client_for(self.person.user)
        self.fam = FamilyMember.objects.create(individual=self.person, name="Spouse", relation="spouse")
        self.doc = add_doc("passport", 20, family=self.fam, user=self.person.user)

    def test_family_member_setting_drives_their_documents(self):
        r = self.api.put(f"/api/v1/individual/family/{self.fam.id}/reminder/", {"lead_days": [90, 7]}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["target"], {"type": "family_member", "id": self.fam.id})
        self.assertEqual(expiry.resolve_reminder(self.doc), {"enabled": True, "lead_days": [90, 7], "source": "family_member"})
        self.assertEqual(self.api.get(f"/api/v1/documents/{self.doc.id}/reminder/").data["source"], "family_member")
        self.assertEqual(expiry.send_expiry_alerts()["alerts"], 0)  # 20 days left is bucket 30, which this person did not ask for

    def test_other_individual_cannot_touch_it(self):
        other = client_for(make_individual().user)
        self.assertEqual(other.put(f"/api/v1/individual/family/{self.fam.id}/reminder/", {"enabled": False}, format="json").status_code, 404)
        self.assertEqual(other.delete(f"/api/v1/individual/family/{self.fam.id}/reminder/").status_code, 404)


class RemindNowTests(BaseAPITest):
    def setUp(self):
        self.company = make_company()
        self.owner = make_user(role_company=(self.company, "owner"))
        self.api = client_for(self.owner, self.company)
        self.emp = make_employee(self.company, "Rahim")
        self.doc = add_doc("qid", 12, employee=self.emp, user=self.owner)

    def test_remind_now_notifies_the_owners_once_per_hour(self):
        r = self.api.post(f"/api/v1/documents/{self.doc.id}/remind/")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data["recipients"], r.data["sent"], r.data["already_sent_recently"]), (1, 1, False))
        n = Notification.objects.get(user=self.owner, kind="expiry")
        self.assertEqual(n.data, {"document_id": self.doc.id, "manual": True})
        again = self.api.post(f"/api/v1/documents/{self.doc.id}/remind/")
        self.assertEqual((again.data["sent"], again.data["already_sent_recently"]), (0, True))
        self.assertEqual(Notification.objects.filter(user=self.owner).count(), 1)
        self.assertTrue(AuditLog.objects.filter(action="expiry.reminder_sent").exists())

    def test_remind_now_works_for_a_document_without_expiry(self):
        d, _ = docs.vault_upload(SimpleUploadedFile("d.png", png_bytes(), "image/png"), DocumentType.objects.get(code="passport"), employee=self.emp, user=self.owner)
        self.assertEqual(self.api.post(f"/api/v1/documents/{d.id}/remind/").data["sent"], 1)

    def test_staff_reminds_the_client_and_roles_are_enforced(self):
        officer = client_for(make_staff("officer"))
        self.assertEqual(officer.post(f"/api/v1/staff/documents/{self.doc.id}/remind/").data["sent"], 1)
        self.assertEqual(officer.post("/api/v1/staff/documents/99999/remind/").status_code, 404)
        self.assertEqual(self.api.post(f"/api/v1/staff/documents/{self.doc.id}/remind/").status_code, 403)
        self.assertEqual(officer.post(f"/api/v1/documents/{self.doc.id}/remind/").status_code, 403)
        manager = client_for(make_user(role_company=(self.company, "manager")), self.company)
        self.assertEqual(manager.post(f"/api/v1/documents/{self.doc.id}/remind/").status_code, 403)
        other = make_company("Other")
        self.assertEqual(client_for(make_user(role_company=(other, "owner")), other).post(f"/api/v1/documents/{self.doc.id}/remind/").status_code, 404)
