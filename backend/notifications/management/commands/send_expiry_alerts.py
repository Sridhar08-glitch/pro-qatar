"""Expiry Radar job (idempotent): alerts at 90/60/30/7 days and on expiry, plus the staff digest. Schedule daily."""
from django.core.management.base import BaseCommand

from catalogue.services import sync_all_versions
from clients.services import snapshot_all
from notifications import expiry
from signatures.services import expire_overdue
from updates.services import send_deadline_reminders


class Command(BaseCommand):
    help = "Send expiry alerts (once per document and threshold, honouring per-document reminder settings), document deadline reminders and the staff digest; record the daily compliance snapshots; expire overdue signature requests."

    def add_arguments(self, parser):
        parser.add_argument("--no-digest", action="store_true")

    def handle(self, *args, **o):
        moved = sync_all_versions()
        alerts = expiry.send_expiry_alerts()
        reminders = send_deadline_reminders()
        digest = 0 if o["no_digest"] else expiry.send_staff_digest()
        snapshots = snapshot_all()["snapshots"]
        expired = expire_overdue()
        self.stdout.write(f"alerts={alerts} reminders={reminders} staff_digest_notifications={digest} services_moved_to_new_version={moved} "
                          f"compliance_snapshots={snapshots} signature_requests_expired={expired}")
