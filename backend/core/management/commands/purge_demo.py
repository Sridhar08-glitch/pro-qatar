"""Remove exactly the demo rows (and files) created by seed_demo; restore the business profile and own fees to 'not set'."""
from __future__ import annotations

import json

from django.core.management.base import BaseCommand

from core import demo


class Command(BaseCommand):
    help = "Delete all demo data. Use --dry-run first. Real data is never touched."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")
        parser.add_argument("--yes", action="store_true", help="do not ask for confirmation")

    def handle(self, *args, **o):
        plan = demo.purge(dry_run=True)
        self.stdout.write(json.dumps(plan, indent=1, default=str))
        if o["dry_run"]:
            return
        if not o["yes"]:
            if input("Delete this demo data? Type 'yes': ").strip().lower() != "yes":
                self.stdout.write("Cancelled.")
                return
        result = demo.purge(dry_run=False)
        self.stdout.write(self.style.SUCCESS(f"Deleted {result['deleted']} rows; {result['remaining']} remain. Business profile restored: {result['business']['restored']}"))
