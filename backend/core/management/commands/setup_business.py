"""First-run setup of the real business profile: interactive, or from a JSON file (--file business.json)."""
from __future__ import annotations

import json
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError

from audit.services import log as audit
from core.models import BusinessProfile

PROMPTS = [
    ("legal_name_en", "Legal name (English)"), ("legal_name_ar", "Legal name (Arabic)"), ("trade_name_en", "Trade name (English)"), ("trade_name_ar", "Trade name (Arabic)"),
    ("cr_no", "Commercial registration number"), ("licence_no", "Commercial licence number"), ("tax_no", "Tax card number"),
    ("address_en", "Address (English)"), ("address_ar", "Address (Arabic)"), ("map_url", "Map link"), ("phone", "Phone"), ("whatsapp", "WhatsApp number"),
    ("email", "General e-mail"), ("support_email", "Support e-mail"), ("support_phone", "Support phone"),
    ("bank_name", "Bank name"), ("bank_account_name", "Bank account name"), ("bank_iban", "IBAN"),
    ("bank_reference_rules_en", "Bank transfer reference rules (English)"), ("bank_reference_rules_ar", "Bank transfer reference rules (Arabic)"),
]
JSON_FIELDS = ("opening_hours", "social_links", "brand_settings", "tax_details")


class Command(BaseCommand):
    help = "Fill in the business profile. Nothing is invented: skipped fields stay 'not configured'."

    def add_arguments(self, parser):
        parser.add_argument("--file", help="JSON file with the profile fields")

    def handle(self, *args, **o):
        profile = BusinessProfile.get()
        data: dict = {}
        if o["file"]:
            try:
                data = json.loads(Path(o["file"]).read_text(encoding="utf-8"))
            except (OSError, ValueError) as exc:
                raise CommandError(f"Cannot read {o['file']}: {exc}")
        else:
            self.stdout.write("Press Enter to keep the current value or leave a field unset.")
            for field, label in PROMPTS:
                current = getattr(profile, field)
                answer = input(f"{label} [{current or 'not set'}]: ").strip()
                if answer:
                    data[field] = answer
        allowed = {f for f, _ in PROMPTS} | set(JSON_FIELDS)
        unknown = set(data) - allowed
        if unknown:
            raise CommandError(f"Unknown fields: {', '.join(sorted(unknown))}")
        for k, v in data.items():
            setattr(profile, k, v)
        profile.save()
        audit("business.setup", entity_type="BusinessProfile", fields=sorted(data))
        missing = profile.missing_fields()
        self.stdout.write(self.style.SUCCESS(f"Saved {len(data)} fields. Still missing: {', '.join(missing) if missing else 'nothing'}"))
        if "logo" in missing:
            self.stdout.write("Upload the logo in the staff dashboard (PUT /api/v1/staff/business/ with logo_file).")
