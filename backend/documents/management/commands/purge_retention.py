"""Retention job: hard-delete documents that were soft-deleted longer ago than DELETED_FILE_RETENTION_DAYS."""
from django.core.management.base import BaseCommand

from documents.services import purge_expired_deletions


class Command(BaseCommand):
    def add_arguments(self, parser):
        parser.add_argument("--days", type=int)

    def handle(self, *args, **o):
        self.stdout.write(f"purged={purge_expired_deletions(o['days'])}")
