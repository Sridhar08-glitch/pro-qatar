"""Go-live check: fails loudly while demo data, demo fees or demo business details remain."""
from __future__ import annotations

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from core import demo
from core.checks import go_live_problems


class Command(BaseCommand):
    help = "Verify the installation is ready for real use (exit code 1 on blocking problems)."

    def handle(self, *args, **o):
        blocking, warnings = go_live_problems()
        for w in warnings:
            self.stdout.write(self.style.WARNING("WARNING: " + w))
        for b in blocking:
            self.stdout.write(self.style.ERROR("BLOCKING: " + b))
        if blocking:
            raise CommandError(f"{len(blocking)} blocking problem(s). Run purge_demo / finish the Setup checklist.")
        self.stdout.write(self.style.SUCCESS("Ready for go-live (see warnings above, if any)."))
