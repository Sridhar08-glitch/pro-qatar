import datetime as dt

from django.core.management import call_command
from django.utils import timezone

from catalogue import services
from catalogue.models import Authority, Bundle, Category, DocumentType, GovFee, Service, ServiceVersion
from core.testing import BaseAPITest, client_for, make_staff, set_fee, verified_gov_fee
from core.utils import today


class SeedTests(BaseAPITest):
    def test_counts_and_idempotency(self):
        self.assertEqual(Category.objects.count(), 10)
        self.assertEqual(Bundle.objects.count(), 7)
        self.assertEqual(Service.objects.filter(sort__lt=1000).count(), 102)
        self.assertEqual(Service.objects.count(), 116)  # 102 + 14 services found by the research
        before = (Service.objects.count(), ServiceVersion.objects.count(), DocumentType.objects.count())
        call_command("seed_catalogue", verbosity=0)
        self.assertEqual(before, (Service.objects.count(), ServiceVersion.objects.count(), DocumentType.objects.count()))

    def test_every_service_has_bilingual_names_flow_and_version(self):
        for s in Service.objects.all():
            self.assertTrue(s.name_en and s.name_ar, s.slug)
            self.assertEqual(s.flow.stages.count(), 6)
            self.assertTrue(s.versions.exists())
        self.assertEqual(Authority.objects.get(code="GRSIA").name_en.endswith("(now Daman)"), True)

    def test_no_invented_fees_or_placeholders(self):
        self.assertFalse(Service.objects.exclude(fee_status="unset").exists())
        self.assertFalse(ServiceVersion.objects.filter(fee_minor__isnull=False).exists())
        self.assertFalse(Bundle.objects.exclude(discount_pct=0).exists())

    def test_corrections_applied(self):
        self.assertFalse(Service.objects.get(slug="noc").active)
        self.assertFalse(Service.objects.get(slug="exit-permit").active)
        self.assertEqual(Service.objects.get(slug="ejari").name_en, "Tenancy contract registration")
        self.assertEqual(Service.objects.get(slug="ejari").authority.code, "MOM")
        self.assertEqual(Service.objects.get(slug="est-new").merged_into.slug, "cl-new")
        for slug in ("cl-home-business", "cloud-kitchen", "hayya-visa", "moawen", "special-work-permit", "contract-reporting", "employer-incoming-worker-services"):
            self.assertTrue(Service.objects.filter(slug=slug, active=True).exists(), slug)

    def test_provenance_is_stored(self):
        s = Service.objects.get(slug="work-visa")
        v = services.version_on(s)
        self.assertTrue(v.fees.exists() or v.confidence)
        self.assertTrue(s.sources.exists())
        self.assertIn(v.price_status, ("indicative", "to_confirm"))
        self.assertIsNone(v.last_verified_at)  # nothing is verified until a staff member does it


class PublicApiTests(BaseAPITest):
    def test_lists_and_filters(self):
        c = client_for(None)
        r = c.get("/api/v1/catalogue/services/?page_size=200")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["count"], 112)  # inactive services are hidden
        self.assertFalse(any(s["id"] == "noc" for s in r.data["results"]))
        self.assertTrue(all(s["pe"] for s in c.get("/api/v1/catalogue/services/?audience=pe&page_size=200").data["results"]))
        self.assertGreater(c.get("/api/v1/catalogue/services/?q=رخصة&page_size=200").data["count"], 0)
        self.assertEqual(c.get("/api/v1/catalogue/services/?authority=MOL&page_size=200").data["results"][0]["authority"]["code"], "MOL")
        self.assertEqual(len(c.get("/api/v1/catalogue/bundles/").data), 7)
        self.assertEqual(len(c.get("/api/v1/catalogue/categories/").data), 10)
        self.assertIn("employee", c.get("/api/v1/catalogue/lifecycles/").data)

    def test_unverified_fees_are_never_returned_as_firm_prices(self):
        c = client_for(None)
        for s in c.get("/api/v1/catalogue/services/?page_size=200").data["results"]:
            if s["gov_fee"]["status"] == "to_confirm":
                self.assertIsNone(s["gov_fee"]["estimate_minor"], s["id"])
                self.assertTrue(s["gov_fee"]["to_be_confirmed"])
            self.assertIsNone(s["our_fee"]["amount_minor"])
            self.assertTrue(s["our_fee"]["quote_required"])
        detail = c.get("/api/v1/catalogue/services/rp-renew/").data
        for f in detail["government_fees"]:
            if detail["gov_fee"]["status"] == "to_confirm":
                self.assertIsNone(f["amount_minor"])
        self.assertIn("sources", detail)
        self.assertNotIn("verification", detail)  # staff only

    def test_estimator_and_quote_flags(self):
        c = client_for(None)
        r = c.post("/api/v1/public/estimate/", {"items": [{"service": "rp-renew"}], "employees": 4}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data["fee_to_confirm"])
        set_fee("rp-renew", qar=250)
        verified_gov_fee("rp-renew", 300)
        r = c.post("/api/v1/public/estimate/", {"items": [{"service": "rp-renew"}], "employees": 4}, format="json").data
        self.assertFalse(r["fee_to_confirm"])
        self.assertFalse(r["gov_fee_to_confirm"])
        self.assertEqual(r["fee_minor"], 4 * 25000)
        self.assertEqual(r["gov_fee_minor"], 4 * 30000)
        self.assertEqual(r["discount_minor"], 10000)  # 10% volume discount from 3 employees
        self.assertEqual(c.post("/api/v1/public/estimate/", {"items": [{"service": "nope"}]}, format="json").status_code, 400)

    def test_arabic_error_messages(self):
        r = client_for(None).post("/api/v1/public/estimate/", {"items": []}, format="json", HTTP_ACCEPT_LANGUAGE="ar")
        self.assertEqual(r.data["error"]["code"], "validation_error")
        self.assertEqual(r.data["error"]["message"], "بعض الحقول غير صحيحة.")


class VersionTests(BaseAPITest):
    def test_versions_effective_dates_and_history_readable(self):
        s = Service.objects.get(slug="hc-renew")
        v1 = services.version_on(s)
        future = today() + dt.timedelta(days=10)
        v2 = services.create_version(s, effective_from=future, fee_minor=12000, add_documents=[{"document_type": "photo", "required": True}], change_note_en="new photo")
        self.assertEqual(services.version_on(s).number, v1.number)  # not effective yet
        self.assertEqual(services.version_on(s, future).number, v2.number)
        self.assertIn("photo", [r.document_type.code for r in services.requirements_of(v2)])
        self.assertNotIn("photo", [r.document_type.code for r in services.requirements_of(v1)])
        c = client_for(None)
        self.assertEqual(len(c.get("/api/v1/catalogue/services/hc-renew/versions/").data), 2)
        self.assertEqual(c.get(f"/api/v1/catalogue/services/hc-renew/?version={v1.number}").data["version_detail"]["number"], v1.number)
        v3 = services.create_version(s, effective_from=today(), remove_documents=["photo"])
        self.assertEqual(services.version_on(s).number, v3.number)
        s.refresh_from_db()
        self.assertEqual(s.current_version, v3.number)

    def test_staff_edit_creates_new_version_and_is_audited(self):
        from audit.models import AuditLog

        staff = client_for(make_staff("manager"))
        r = staff.put("/api/v1/staff/catalogue/services/rp-renew/our-fee/", {"fee_minor": 27500}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data["our_fee"], {"amount_minor": 27500, "status": "set", "quote_required": False})
        self.assertTrue(AuditLog.objects.filter(action="catalogue.our_fee_set").exists())
        self.assertEqual(staff.put("/api/v1/staff/catalogue/services/rp-renew/our-fee/", {"fee_minor": -1}, format="json").status_code, 400)
        r = staff.post("/api/v1/staff/catalogue/services/rp-renew/versions/", {"days_min": 2, "days_max": 4, "add_documents": [{"document_type": "photo"}]}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["processing"]["typical_days"], [2, 4])


class VerificationWorkflowTests(BaseAPITest):
    def test_queue_orders_by_confidence_and_confirm_correct_flow(self):
        senior = client_for(make_staff("senior_officer"))
        q = senior.get("/api/v1/staff/catalogue/verification/queue/?page_size=50")
        self.assertEqual(q.status_code, 200)
        ranks = [{"unverified": 0, "low": 1, "medium": 2, "high": 3}[i["confidence"]] for i in q.data["results"]]
        self.assertEqual(ranks, sorted(ranks))
        fee_item = senior.get("/api/v1/staff/catalogue/verification/queue/?type=fee&service=work-visa").data["results"][0]
        # confirm without audit info works and sets verification fields
        r = senior.post("/api/v1/staff/catalogue/verification/confirm/", {"type": "fee", "id": fee_item["id"], "source_url": "https://hukoomi.gov.qa/en/service/x", "note": "checked with MOL"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        fee = GovFee.objects.get(pk=fee_item["id"])
        self.assertIsNotNone(fee.last_verified_at)
        self.assertIsNotNone(fee.verified_by_id)
        self.assertEqual(fee.source.url, "https://hukoomi.gov.qa/en/service/x")
        # correct a fee amount: requires a note or source
        self.assertEqual(senior.post("/api/v1/staff/catalogue/verification/correct/", {"type": "fee", "id": fee.id, "amount_qar": 123}, format="json").status_code, 400)
        r = senior.post("/api/v1/staff/catalogue/verification/correct/", {"type": "fee", "id": fee.id, "amount_qar": 123, "note": "new tariff"}, format="json")
        self.assertEqual(r.status_code, 200)
        fee.refresh_from_db()
        self.assertEqual(fee.amount_minor, 12300)
        from audit.models import AuditLog

        self.assertTrue(AuditLog.objects.filter(action="catalogue.fact_corrected").exists())
        self.assertTrue(AuditLog.objects.filter(action="catalogue.fact_verified").exists())
        # officers cannot verify
        self.assertEqual(client_for(make_staff("officer")).post("/api/v1/staff/catalogue/verification/confirm/", {"type": "fee", "id": fee.id}, format="json").status_code, 403)

    def test_price_becomes_verified_only_after_staff_confirm_and_stale_flag(self):
        s = Service.objects.get(slug="hc-new")
        v = services.version_on(s)
        v.fees.all().delete()
        fee = GovFee.objects.create(version=v, kind="gov", label_en="Fee", amount_minor=10000, included_in_estimate=True, confidence="medium")
        v.confidence = "medium"
        v.save()
        services.recompute_version(v)
        v.refresh_from_db()
        self.assertEqual(v.price_status, "indicative")
        senior = client_for(make_staff("senior_officer"))
        senior.post("/api/v1/staff/catalogue/verification/confirm/", {"type": "fee", "id": fee.id, "note": "ok"}, format="json")
        v.refresh_from_db()
        self.assertEqual(v.price_status, "verified")
        self.assertEqual(v.gov_fee_estimate_minor, 10000)
        # becomes stale after the configured number of days
        GovFee.objects.filter(pk=fee.pk).update(last_verified_at=timezone.now() - dt.timedelta(days=95))
        stale = senior.get("/api/v1/staff/catalogue/verification/queue/?stale=1&service=hc-new&type=fee").data["results"]
        self.assertEqual([i["id"] for i in stale], [fee.id])
        self.assertTrue(stale[0]["stale"])
        stats = senior.get("/api/v1/staff/catalogue/verification/stats/").data
        self.assertEqual(stats["stale_after_days"], 90)
        self.assertGreaterEqual(stats["fees"]["stale"], 1)
