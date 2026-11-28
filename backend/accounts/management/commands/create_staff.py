"""Create (or update) a staff account: python manage.py create_staff --email x@y --role admin --name "Full Name" """
from __future__ import annotations

import getpass

from django.core.management.base import BaseCommand, CommandError

from accounts.models import User
from accounts.rbac import STAFF_ROLES
from accounts.services import _check_password


class Command(BaseCommand):
    help = "Create a staff user (officer, senior_officer, manager, finance, admin)."

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True)
        parser.add_argument("--name", required=True)
        parser.add_argument("--name-ar", default="")
        parser.add_argument("--role", choices=STAFF_ROLES, default="officer")
        parser.add_argument("--password", help="omit to be prompted (recommended)")

    def handle(self, *args, **o):
        password = o["password"] or getpass.getpass("Password: ")
        try:
            _check_password(password)
        except Exception as exc:
            raise CommandError(str(getattr(exc, "fields", exc)))
        user = User.objects.filter(email__iexact=o["email"]).first()
        if user:
            user.kind, user.staff_role, user.is_staff, user.full_name = "staff", o["role"], True, o["name"]
            user.set_password(password)
            user.save()
            self.stdout.write(self.style.SUCCESS(f"Updated staff user {user.email} ({o['role']})"))
        else:
            User.objects.create_staff(o["email"], password, staff_role=o["role"], full_name=o["name"], full_name_ar=o["name_ar"])
            self.stdout.write(self.style.SUCCESS(f"Created staff user {o['email']} ({o['role']})"))
