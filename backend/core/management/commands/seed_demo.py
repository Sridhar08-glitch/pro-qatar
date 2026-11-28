"""DEMO ONLY. Loads a realistic showcase dataset shaped like the design demos (data.js). Everything it creates is flagged and
registered, so ``purge_demo`` removes exactly and only these rows. Never run by default, never part of setup or deploy.

Local demo password for every demo account: Demo-Pass-2026!   (demo accounts cannot receive real messages)
"""
from __future__ import annotations

import datetime as dt
import io
import json
from pathlib import Path

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from accounts.models import Membership, User
from billing import services as billing
from billing.models import Invoice
from catalogue import services as cat
from catalogue.models import Bundle, DocumentType, Service
from clients.models import Company, Employee, FamilyMember, Individual
from core import demo
from core.demo_business import load_business
from core.utils import today
from documents import services as docs
from documents.uploads import store_upload
from documents.models import DocumentRequest
from notifications import expiry
from partners.models import Partner
from requests_app import services as rs
from requests_app.models import Request
from updates import services as upd
from updates.models import GovernmentUpdate, UpdateDocumentChange, UpdateServiceChange

PASSWORD = "Demo-Pass-2026!"
DEMO_FEES = Path(__file__).resolve().parents[3] / "catalogue" / "data" / "demo_fees.json"


def png(i: int) -> SimpleUploadedFile:
    from PIL import Image

    buf = io.BytesIO()
    Image.new("RGB", (60, 40), ((i * 37) % 255, (i * 91) % 255, (i * 53) % 255)).save(buf, "PNG")
    return SimpleUploadedFile(f"demo-{i}.png", buf.getvalue(), "image/png")


class Command(BaseCommand):
    help = "DEMO ONLY: load the showcase dataset (requires --yes and ALLOW_DEMO_DATA)."

    def add_arguments(self, parser):
        parser.add_argument("--yes", action="store_true", help="confirm that you want demo data in this database")

    def handle(self, *args, **o):
        if not demo.demo_allowed():
            raise CommandError("ALLOW_DEMO_DATA is off. Demo data is for local showcase installs only.")
        if not o["yes"]:
            raise CommandError("This loads DEMO data (fake companies, fake fees, dummy business details). Re-run with --yes to confirm.")
        if demo.demo_exists():
            raise CommandError("Demo data already exists. Run purge_demo first.")
        if not Service.objects.exists():
            raise CommandError("Run seed_catalogue first.")
        with transaction.atomic(), demo.capture() as batch:
            self.n = {"staff": 0, "requests": 0}
            self._run()
        self.stdout.write(self.style.SUCCESS(f"Demo data loaded (batch {batch}). Password for all demo accounts: {PASSWORD}"))
        self.stdout.write("Staff: admin.demo@example.com (admin), fatima.demo@example.com (senior officer), omar.demo@example.com (officer), finance.demo@example.com (finance)")
        self.stdout.write("Company owner: hamad.demo@example.com   Individual: aisha.demo@example.com   Remove everything with: python manage.py purge_demo")

    # ------------------------------------------------------------------------------------------------
    def _user(self, email, name, name_ar="", **kw) -> User:
        user = User.objects.create_user(email=email, password=PASSWORD, full_name=name, full_name_ar=name_ar, email_verified_at=dt.datetime.now(dt.timezone.utc), is_demo=True, **kw)
        return user

    def _staff(self, email, name, name_ar, role, title="") -> User:
        u = User.objects.create_staff(email, PASSWORD, staff_role=role, full_name=name, full_name_ar=name_ar, title_en=title)
        u.is_demo = True
        u.save(update_fields=["is_demo"])
        return u

    def _run(self):
        load_business()
        self._demo_fees()
        staff = {
            "admin": self._staff("admin.demo@example.com", "Demo Admin", "مدير النظام", "admin", "Administrator"),
            "fatima": self._staff("fatima.demo@example.com", "Fatima Al-Mansouri", "فاطمة المنصوري", "senior_officer", "Senior PRO officer"),
            "omar": self._staff("omar.demo@example.com", "Omar Haddad", "عمر حداد", "officer", "PRO officer"),
            "priya": self._staff("priya.demo@example.com", "Priya Nair", "بريا ناير", "officer", "Labour specialist"),
            "khalid": self._staff("khalid.demo@example.com", "Khalid Al-Sulaiti", "خالد السليطي", "officer", "Licensing specialist"),
            "finance": self._staff("finance.demo@example.com", "Demo Finance", "المالية", "finance", "Finance"),
            "manager": self._staff("manager.demo@example.com", "Demo Manager", "المدير", "manager", "Operations manager"),
        }
        company = self._company(staff)
        person = self._individual(staff)
        self._requests(company, person, staff)
        self._partners(company)
        self._updates(staff)
        expiry.send_expiry_alerts()
        from clients.services import refresh_compliance

        score = refresh_compliance(company)
        self._signatures(company, person, staff)
        self._reminders(company, person)
        self._compliance_history(company, person, score)
        self._staff_workspace(company, person, staff)

    def _signatures(self, company, person, staff):
        """A signed power of attorney (typed signature), an open authorisation for the company and an open power of attorney for the individual."""
        from core.tenancy import AccessContext
        from signatures import services as sig
        from signatures.models import SignatureRequest

        m = company.memberships.select_related("user").get(role="owner")
        poa = sig.create_request(kind=SignatureRequest.POA, owner={"company": company}, by=staff["fatima"], by_staff=True, scope_en="residence, work-visa and licence renewals")
        sig.sign(poa, AccessContext(user=m.user, membership=m, company=company), {"method": "typed", "typed_name": "Hamad Al-Kuwari", "signer_name": "Hamad Al-Kuwari",
                                                                                   "id_type": "qid", "id_number": "28450000001", "accept": True, "document_hash": poa.content_sha256})
        sig.create_request(kind=SignatureRequest.AUTHORISATION, owner={"company": company}, by=staff["fatima"], by_staff=True)
        sig.create_request(kind=SignatureRequest.POA, owner={"individual": person}, by=staff["omar"], by_staff=True)

    def _staff_workspace(self, company, person, staff):
        """My tasks, a lifecycle campaign draft and partner invitation tracking, so the staff screens have content."""
        from partners.models import Partner, PartnerEvent
        from staffops.models import LifecycleCampaign, StaffTask

        req = Request.objects.filter(company=company).order_by("id").first()
        StaffTask.objects.create(title="Call Hamad about the missing passport copy", due_date=today() + dt.timedelta(days=1), assignee=staff["omar"], created_by=staff["fatima"],
                                 request=req, company=company)
        StaffTask.objects.create(title="Chase the chamber certificate renewal", due_date=today() - dt.timedelta(days=1), assignee=staff["omar"], created_by=staff["omar"], company=company)
        StaffTask.objects.create(title="Prepare the monthly compliance review", due_date=today() + dt.timedelta(days=5), assignee=staff["fatima"], created_by=staff["fatima"])
        done = StaffTask.objects.create(title="Send the welcome pack", assignee=staff["omar"], created_by=staff["fatima"], company=company)
        done.done_at, done.done_by = dt.datetime.now(dt.timezone.utc), staff["omar"]
        done.save()
        LifecycleCampaign.objects.create(kind="employee", stage_slug="renew", title_en="Renew early and avoid penalties", title_ar="جدّد مبكراً وتجنّب الغرامات",
                                         body_en="Some of your employees' documents expire soon. Open ProQatar to renew them in one click.",
                                         body_ar="تنتهي قريباً صلاحية بعض مستندات موظفيك. افتح برو قطر لتجديدها بنقرة واحدة.", created_by=staff["fatima"])
        p = Partner.objects.filter(code="demo-al-dana").first()
        if p:
            p.contact_name, p.contact_email = "Sara Al-Dana (demo)", "partner.demo@example.com"
            p.save(update_fields=["contact_name", "contact_email"])
            PartnerEvent.objects.create(partner=p, kind="invite_sent", channel="email", delivery="logged", by=staff["manager"])
            PartnerEvent.objects.create(partner=p, kind="link_copied", by=staff["manager"])

    def _reminders(self, company, person):
        """Per-document and per-person reminder settings, so the showcase shows them."""
        from documents.models import Document
        from notifications.models import ReminderSetting

        chamber = Document.objects.filter(company=company, document_type__code="chamber-cert", deleted_at__isnull=True).first()
        if chamber:
            ReminderSetting.objects.create(document=chamber, enabled=True, lead_days=[30, 7])
        ReminderSetting.objects.create(family_member=self.family[1], enabled=True, lead_days=[60, 30, 7])
        ReminderSetting.objects.create(employee=self.emps[4], enabled=False)  # Nasser: not tracked by this company

    def _compliance_history(self, company, person, score):
        """Twelve weekly readings leading up to today's score: the showcase score trend. Demo rows only (purge_demo removes them)."""
        from clients.services import compliance, record_snapshot

        for owner, now_score, counts in ((("company", company), score, compliance(company=company)["counts"]), (("individual", person), compliance(individual=person)["score"], compliance(individual=person)["counts"])):
            kind, obj = owner
            for w in range(12, 0, -1):
                wobble = ((w * 7) % 5) - 2
                s_val = max(20, min(100, now_score - w * 2 + wobble))
                record_snapshot({"score": s_val, "counts": counts}, **{kind: obj}, on=today() - dt.timedelta(days=w * 7))

    def _demo_fees(self):
        fees = json.loads(DEMO_FEES.read_text(encoding="utf-8"))["fees_qar"] if DEMO_FEES.exists() else {}
        for service in Service.objects.filter(active=True):
            v = cat.create_version(service, fee_minor=int(fees.get(service.slug, 300)) * 100, change_note_en="DEMO fee (sample)", change_note_ar="أتعاب تجريبية")
            v.fee_is_demo = True
            v.save(update_fields=["fee_is_demo"])
            cat.sync_current_version(service)

    def _doc(self, t: str, i: int, **owner):
        dtype = DocumentType.objects.get(code=t)
        return docs.vault_upload(png(i), dtype, **owner)

    def _company(self, staff) -> Company:
        c = Company.objects.create(name="Demo Trading W.L.L.", name_ar="ديمو للتجارة ذ.م.م", plan="business-care", assigned_officer=staff["fatima"], cr_no="DEMO-123456", licence_no="DEMO-L-778120",
                                   establishment_no="DEMO-E-224411", tax_no="DEMO-T-90551", chamber_no="DEMO-QC-30981", contact_name="Hamad Al-Kuwari", contact_name_ar="حمد الكواري",
                                   contact_role="Managing director", contact_phone="+974 5555 0123", contact_email="hamad.demo@example.com", city="Doha", is_demo=True,
                                   address_en="Building 14, Street 230, Industrial Area, Doha (demo)", address_ar="مبنى 14، شارع 230، المنطقة الصناعية، الدوحة (تجريبي)", since=today() - dt.timedelta(days=420))
        billing.ensure_wallet(company=c)
        owner = self._user("hamad.demo@example.com", "Hamad Al-Kuwari", "حمد الكواري", phone="+97455550123")
        hr = self._user("layla.demo@example.com", "Layla Hassan", "ليلى حسن")
        fin = self._user("noor.demo@example.com", "Noor Finance", "نور المالية")
        mgr = self._user("tariq.demo@example.com", "Tariq Manager", "طارق المدير")
        for u, role in ((owner, "owner"), (hr, "hr"), (fin, "finance"), (mgr, "manager")):
            Membership.objects.create(user=u, company=c, role=role)
        for u in (owner, hr, fin, mgr):
            u.is_demo = True
            u.save(update_fields=["is_demo"])
        i = 0
        for code, days in (("cr", 94), ("commercial-licence", 41), ("est", 212), ("tax-card", 310), ("chamber-cert", 18), ("lease", 150), ("signatory", 310), ("poa", 520)):
            i += 1
            d, _ = self._doc(code, i, company=c, user=owner, number=f"DEMO-{code.upper()}", expiry_date=today() + dt.timedelta(days=days))
            d.expiry_confirmed = True
            d.save(update_fields=["expiry_confirmed"])
        emps = [("Ahmed Ibrahim", "أحمد إبراهيم", "Operations manager", "Egypt", "Operations", 9, 640, 31), ("Sanjay Kumar", "سانجاي كومار", "Warehouse supervisor", "India", "Logistics", 58, 410, 58),
                ("Maria Santos", "ماريا سانتوس", "Accountant", "Philippines", "Finance", 127, 902, 127), ("Rahim Uddin", "رحيم الدين", "Driver", "Bangladesh", "Logistics", -6, 330, -6),
                ("Nasser Al-Thani", "ناصر آل ثاني", "Sales executive", "Qatar", "Sales", 1400, 1500, 900), ("Joseph Mathew", "جوزيف ماثيو", "Site engineer", "India", "Projects", 23, 260, 23),
                ("Layla Hassan", "ليلى حسن", "HR coordinator", "Jordan", "HR", 301, 1100, 301), ("Ali Raza", "علي رضا", "Technician", "Pakistan", "Operations", 74, 120, 74),
                ("Grace Wanjiru", "غريس وانجيرو", "Receptionist", "Kenya", "Admin", 188, 750, 188), ("Tariq Mahmoud", "طارق محمود", "Procurement officer", "Egypt", "Procurement", 15, 530, 15),
                ("Dinesh Perera", "دينيش بيريرا", "Warehouse assistant", "Sri Lanka", "Logistics", 240, 610, 240), ("Yusuf Demir", "يوسف دمير", "Marketing specialist", "Turkey", "Sales", 366, 880, 366)]
        self.emps = []
        for n, (name, ar, title, nat, dept, qid_d, pp_d, hc_d) in enumerate(emps, 1):
            e = Employee.objects.create(company=c, name=name, name_ar=ar, job_title=title, nationality=nat, department=dept, qid_number=f"2840DEMO{n:04d}", phone=f"+974 5512 {n:04d}",
                                        status="action" if qid_d < 0 else ("new" if name.startswith("Dinesh") else "active"), lifecycle_phase="renew")
            for code, days in (("qid", qid_d), ("passport", pp_d), ("health-card", hc_d)):
                i += 1
                d, _ = self._doc(code, i, employee=e, user=owner, expiry_date=today() + dt.timedelta(days=days))
                d.expiry_confirmed = True
                d.save(update_fields=["expiry_confirmed"])
            self.emps.append(e)
        e = self.emps[0]
        e.user = None
        e.save()
        return c

    def _individual(self, staff) -> Individual:
        u = self._user("aisha.demo@example.com", "Aisha Demo", "عائشة ديمو", phone="+97455550999")
        u.is_demo = True
        u.save(update_fields=["is_demo"])
        p = Individual.objects.create(user=u, name="Aisha Demo", name_ar="عائشة ديمو", nationality="Jordan", city="Doha", qid_number="2900DEMO0001", phone="+97455550999",
                                      assigned_officer=staff["omar"], is_demo=True, delivery_address="Demo address, Doha")
        billing.ensure_wallet(individual=p)
        i = 500
        for code, days in (("qid", 52), ("passport", 400), ("health-card", 52), ("licence", 20)):
            i += 1
            d, _ = self._doc(code, i, individual=p, user=u, expiry_date=today() + dt.timedelta(days=days))
            d.expiry_confirmed = True
            d.save(update_fields=["expiry_confirmed"])
        self.family = []
        for name, ar, rel, days in (("Omar Demo", "عمر ديمو", "spouse", 140), ("Lina Demo", "لينا ديمو", "child", 28), ("Sami Demo", "سامي ديمو", "child", 300)):
            f = FamilyMember.objects.create(individual=p, name=name, name_ar=ar, relation=rel, nationality="Jordan")
            for code in ("qid", "passport"):
                i += 1
                d, _ = self._doc(code, i, family=f, user=u, expiry_date=today() + dt.timedelta(days=days))
                d.expiry_confirmed = True
                d.save(update_fields=["expiry_confirmed"])
            self.family.append(f)
        return p

    # ---------------------------------------------------------------------------------------------- requests
    def _approve_all(self, req: Request, officer):
        i = 900 + req.id * 10
        for dr in req.document_requests.filter(status__in=["requested", "rejected"]):
            i += 1
            docs.submit_files(dr, [png(i)], user=req.created_by)
            docs.review(dr, officer, "approved")

    def _pay(self, req: Request, user):
        wallet = billing.ensure_wallet(company=req.company) if req.company_id else billing.ensure_wallet(individual=req.individual)
        for inv in req.invoices.filter(status="unpaid"):
            billing.wallet_credit(wallet, inv.total_minor, "Demo top-up", f"demo-topup-{inv.pk}", user)
            billing.pay_invoice(inv, "wallet", user, f"demo-pay-{inv.pk}")

    def _advance(self, req: Request, stage: int, status: str | None, officer):
        self._approve_all(req, officer)
        self._pay(req, req.created_by)
        for s in range(2, stage + 1):
            if s == 6:
                for line in req.invoices.first().lines.filter(kind="gov_fee"):
                    stored = store_upload(png(7000 + line.id), uploader=officer, purpose="receipt", company=req.company, individual=req.individual)
                    billing.attach_receipt(line, stored, line.amount_minor, officer)
            rs.transition(req, by=officer, to_stage=s, client_note="")
        req.refresh_from_db()
        if status and req.status != status:
            rs.transition(req, by=officer, to_status=status)

    def _mk(self, company, person, user, service_slug, subjects, officer, stage=1, status=None, note="", opened=0, owner_role="manager"):
        owner = {"company": company} if company else {"individual": person}
        req = rs.create_request(owner=owner, created_by=user, service=Service.objects.get(slug=service_slug), subjects=subjects, note=note, role=owner_role, demo_fees=True)
        req.officer = officer
        req.opened_at = req.opened_at - dt.timedelta(days=opened)
        req.save()
        if status == "needs-docs":
            if stage >= 2:
                rs.transition(req, by=officer, to_stage=2)  # documents still owed: the status stays 'needs-docs'
        elif stage > 1:
            self._advance(req, stage, status, officer)
        self.n["requests"] += 1
        return req

    def _requests(self, company, person, staff):
        owner = company.memberships.get(role="owner").user
        e = {x.name: x for x in self.emps}
        S = lambda name: [{"employee": e[name]}]  # noqa: E731
        o2, o3, o4 = staff["omar"], staff["priya"], staff["khalid"]
        self._mk(company, None, owner, "rp-renew", S("Rahim Uddin"), o2, 2, "needs-docs", "Passport copy is blurred. Please upload a clear photo.", opened=2)
        self._mk(company, None, owner, "work-visa", S("Dinesh Perera"), o3, 4, "waiting", opened=9)
        self._mk(company, None, owner, "cl-renew", [], o4, 3, "in-progress", opened=5)
        self._mk(company, None, owner, "hc-new", S("Joseph Mathew"), o2, 5, "ready", opened=4)
        self._mk(company, None, owner, "rp-renew", S("Tariq Mahmoud"), o2, 4, "waiting", opened=6)
        self._mk(company, None, owner, "chamber-renew", [], o4, 1, "needs-docs", "We need the signed membership form.", opened=3)
        done = self._mk(company, None, owner, "transfer", S("Ali Raza"), o3, 6, "done", opened=18)
        rs.rate(done, owner, 5, "Fast and clear.")
        self._mk(company, None, owner, "contract-auth", S("Yusuf Demir"), o3, 6, "done", opened=22)
        self._mk(company, None, owner, "rp-renew", S("Ahmed Ibrahim"), o2, 1, None, "Request received today.", opened=0)
        mgr = company.memberships.get(role="hr").user
        self._mk(company, None, mgr, "work-visa", S("Maria Santos"), o3, 1, None, owner_role="hr")  # unpaid invoice
        b = rs.create_request(owner={"company": company}, created_by=owner, bundle=Bundle.objects.get(slug="renew-emp"), subjects=S("Sanjay Kumar"), role="owner", demo_fees=True)
        b.officer = o2
        b.save()
        pu = person.user
        self._mk(None, person, pu, "dl-renew", [], o2, 3, "in-progress", opened=4)
        self._mk(None, person, pu, "family-visa", [{"family_member": self.family[0]}], o2, 2, "needs-docs", opened=2)
        self._mk(None, person, pu, "hc-renew", [], o2, 6, "done", opened=15)

    def _partners(self, company):
        p = Partner.objects.create(name="Al Dana Accounting (demo)", name_ar="مكتب الدانة للمحاسبة (تجريبي)", partner_type="accountant", code="demo-al-dana", status="active", contact_email="partner.demo@example.com")
        company.referred_by = p
        company.save(update_fields=["referred_by"])

    def _updates(self, staff):
        rp = Service.objects.get(slug="rp-renew")
        pub = GovernmentUpdate.objects.create(title_en="Demo: new document required for residence renewal", title_ar="تجريبي: مستند جديد مطلوب لتجديد الإقامة",
                                              body_en="Demo notice. A recent photo is now required for residence renewals.", body_ar="إشعار تجريبي. أصبحت الصورة الحديثة مطلوبة لتجديد الإقامة.",
                                              authority=rp.authority, reference_no="DEMO-REF-1", update_type="new_document", severity="important", effective_date=today(),
                                              client_deadline=today() + dt.timedelta(days=14), is_public=True, created_by=staff["manager"], audience=["open_requests", "upcoming_renewals"])
        ch = UpdateServiceChange.objects.create(update=pub, service=rp)
        UpdateDocumentChange.objects.create(change=ch, document_type=DocumentType.objects.get(code="photo"), action="add", required=True,
                                            instructions_en="White background, taken in the last 6 months.", instructions_ar="خلفية بيضاء والتقطت خلال آخر 6 أشهر.")
        upd.publish(pub, staff["manager"])
        GovernmentUpdate.objects.create(title_en="Demo: fee review (draft)", title_ar="تجريبي: مراجعة الرسوم (مسودة)", authority=rp.authority, update_type="fee_change", created_by=staff["manager"])
