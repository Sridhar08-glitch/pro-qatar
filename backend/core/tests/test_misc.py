import pathlib

from django.conf import settings
from django.utils import translation

from core.testing import BaseAPITest, client_for


class SchemaAndI18nTests(BaseAPITest):
    def test_openapi_schema_and_docs_page_served(self):
        c = client_for(None)
        r = c.get("/api/schema/")
        self.assertEqual(r.status_code, 200)
        self.assertIn(b"/api/v1/requests/", r.content)
        self.assertEqual(c.get("/api/docs/").status_code, 200)

    def test_every_message_in_code_has_arabic(self):
        import runpy

        root = pathlib.Path(settings.BASE_DIR)
        ids = runpy.run_path(str(root / "scripts" / "extract_strings.py"))["ids"]
        ar = runpy.run_path(str(root / "locale" / "ar_dict.py"))["AR"]
        self.assertEqual(sorted(set(ids) - set(ar)), [])
        with translation.override("ar"):
            from django.utils.translation import gettext

            for msgid in list(ids)[:25]:
                self.assertEqual(gettext(msgid), ar[msgid])

    def test_error_envelope_for_unknown_route_methods_and_auth(self):
        c = client_for(None)
        r = c.get("/api/v1/requests/")
        self.assertEqual((r.status_code, r.data["error"]["code"]), (401, "not_authenticated"))
        self.assertEqual(set(r.data["error"]), {"code", "message", "fields"})
        r = c.delete("/api/v1/public/track/")
        self.assertEqual(r.data["error"]["code"], "method_not_allowed")

    def test_timezone_and_currency_settings(self):
        self.assertEqual(settings.TIME_ZONE, "Asia/Qatar")
        self.assertEqual(settings.CURRENCY, "QAR")
