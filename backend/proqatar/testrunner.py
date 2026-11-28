"""Test runner that seeds the real catalogue ONCE into the test database (tests then create their own companies, users and requests)."""
from django.core.management import call_command
from django.test.runner import DiscoverRunner


class SeededRunner(DiscoverRunner):
    def setup_databases(self, **kwargs):
        config = super().setup_databases(**kwargs)
        call_command("seed_catalogue", verbosity=0)
        return config
