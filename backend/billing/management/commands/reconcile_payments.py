"""Ask card providers about payments that are still pending so a successful charge is never lost. Schedule every 5-10 minutes."""
from django.core.management.base import BaseCommand

from billing.services import reconcile_pending


class Command(BaseCommand):
    help = "Reconcile pending card payments with the provider."

    def add_arguments(self, parser):
        parser.add_argument("--older-than-minutes", type=int, default=5)

    def handle(self, *args, **o):
        self.stdout.write(str(reconcile_pending(o["older_than_minutes"])))
