from __future__ import annotations

from django.http import HttpResponse
from django.shortcuts import redirect
from django.conf import settings
from django.utils.translation import gettext as _
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.services import log as audit
from core.errors import APIError, not_found
from core.pagination import StandardPagination
from core.permissions import HasPermission
from core.tenancy import get_context

from . import services
from .adapters import REGISTRY
from .http import IntegrationError
from .models import IntegrationConfig, PaymentMethodPolicy, WebhookInbox


class StaffIntegrationView(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    required_perm = "staff.integrations.manage"

    def cfg(self, kind, provider, create=False):
        if (kind, provider) not in REGISTRY:
            raise not_found()
        cfg = services.get_config(kind, provider, create=create)
        if cfg is None and not create:
            raise APIError("not_configured", _("Save the credentials first."), 409)
        return cfg


class IntegrationList(StaffIntegrationView):
    def get(self, request):
        kind = request.query_params.get("kind")
        out = []
        for (k, p) in REGISTRY:
            if kind and k != kind:
                continue
            out.append(services.serialize(services.get_config(k, p), k, p))
        return Response(out)


class IntegrationDetail(StaffIntegrationView):
    def get(self, request, kind, provider):
        if (kind, provider) not in REGISTRY:
            raise not_found()
        return Response(services.serialize(services.get_config(kind, provider), kind, provider))

    def put(self, request, kind, provider):
        if (kind, provider) not in REGISTRY:
            raise not_found()
        cfg = services.save_config(kind, provider, request.data, request.user, request)
        return Response(services.serialize(cfg, kind, provider))


class IntegrationEnable(StaffIntegrationView):
    def post(self, request, kind, provider):
        cfg = self.cfg(kind, provider)
        services.set_enabled(cfg, bool(request.data.get("enabled", True)), request.data.get("mode"), request.user, request)
        return Response(services.serialize(cfg, kind, provider))


class IntegrationTest(StaffIntegrationView):
    def post(self, request, kind, provider):
        return Response(services.test_connection(self.cfg(kind, provider), request.user, request))


class IntegrationSandbox(StaffIntegrationView):
    def post(self, request, kind, provider):
        return Response(services.sandbox_test(self.cfg(kind, provider), request.user, dict(request.data), request))


class IntegrationRotate(StaffIntegrationView):
    def post(self, request, kind, provider):
        cfg = services.rotate_secret(kind, provider, request.data.get("field", ""), request.data.get("value", ""), request.user, request)
        return Response(services.serialize(cfg, kind, provider))


class IntegrationChecklist(StaffIntegrationView):
    def get(self, request, kind, provider):
        return Response(services.checklist(services.get_config(kind, provider), kind, provider))

    def post(self, request, kind, provider):
        """Staff confirms a manual checklist step: ``{"step": "webhook_registered" | "refund_checked"}``."""
        cfg = self.cfg(kind, provider)
        step = request.data.get("step")
        if step == "webhook_registered":
            services.mark_webhook_registered(cfg, request.user, request)
        elif step == "refund_checked":
            services.mark_refund_checked(cfg, request.user, request)
        else:
            raise APIError("validation_error", _("Some fields are not valid."), 400, {"step": [_("Unknown step.")]})
        return Response(services.checklist(cfg, kind, provider))


class IntegrationWebhooks(StaffIntegrationView):
    def get(self, request, kind, provider):
        cfg = self.cfg(kind, provider)
        paginator = StandardPagination()
        page = paginator.paginate_queryset(cfg.webhooks.all(), request)
        return paginator.get_paginated_response([{"id": w.id, "received_at": w.received_at, "signature_valid": w.signature_valid, "status": w.status,
                                                  "event_id": w.event_id, "error": w.error, "replay_count": w.replay_count, "processed_at": w.processed_at,
                                                  "body": w.body[:2000]} for w in page])


class WebhookReplay(StaffIntegrationView):
    def post(self, request, pk):
        inbox = WebhookInbox.objects.filter(pk=pk).select_related("config").first()
        if inbox is None:
            raise not_found()
        inbox = services.replay(inbox, request.user, request)
        return Response({"id": inbox.id, "status": inbox.status, "error": inbox.error})


# ------------------------------------------------------------------------------ public receivers
class WebhookReceiver(APIView):
    """Provider callbacks. No authentication: the SIGNATURE is the authentication. Always stored in the inbox."""

    permission_classes = [AllowAny]
    authentication_classes: list = []
    throttle_scope = "public"

    def _handle(self, request, kind, provider):
        if (kind, provider) not in REGISTRY:
            raise not_found()
        headers = {k[5:].replace("_", "-").title() if k.startswith("HTTP_") else k: v for k, v in request.META.items() if k.startswith("HTTP_") or k in ("CONTENT_TYPE",)}
        query = {k: v for k, v in request.query_params.items()}
        inbox, parsed = services.receive_webhook(kind, provider, headers, request.body, query, request.build_absolute_uri().split("?")[0])
        if parsed is not None and parsed.reply is not None:
            return HttpResponse(str(parsed.reply), content_type="text/plain")
        if inbox is None or inbox.status == "rejected":
            return Response({"status": "rejected"}, status=400)
        return Response({"status": inbox.status})

    def post(self, request, kind, provider):
        return self._handle(request, kind, provider)

    def get(self, request, kind, provider):
        return self._handle(request, kind, provider)


class PaymentReturn(APIView):
    """Where the customer lands after the hosted payment page: poll the provider, then send them back to the app."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    def get(self, request, provider):
        from billing.models import Payment
        from billing.services import apply_provider_status

        ref = request.query_params.get("id") or request.query_params.get("paymentId") or request.query_params.get("tranRef") or request.query_params.get("tran_ref") or ""
        payment = Payment.objects.filter(provider=provider, provider_ref=ref).first() if ref else None
        status = "pending"
        if payment is not None:
            try:
                status = services.provider_status(provider, payment.provider_ref)
                apply_provider_status(provider, payment.provider_ref, payment.idempotency_key, status, source="return")
            except IntegrationError:
                status = "pending"
        target = f"{settings.FRONTEND_BASE_URL}/client.html#/billing?payment={payment.id if payment else ''}&status={status}"
        return redirect(target)


# ------------------------------------------------------------------------------ payment methods + policy
class PaymentMethods(APIView):
    """What the checkout may offer to the acting customer: only methods that really work right now."""

    def get(self, request):
        ctx = get_context(request)
        amount = request.query_params.get("amount_minor")
        return Response(services.available_methods("company" if ctx.company else "individual", int(amount) if amount else None))


class PolicyView(APIView):
    permission_classes = [IsAuthenticated, HasPermission]
    perm_map = {"get": "staff.billing.view", "*": "staff.integrations.manage"}

    def get(self, request):
        return Response([self._d(services.policy_for(t)) for t in ("company", "individual")])

    def put(self, request, customer_type):
        if customer_type not in ("company", "individual"):
            raise not_found()
        p = services.policy_for(customer_type)
        d = request.data
        if "methods" in d:
            if not set(d["methods"]) <= {"wallet", "bank_transfer", "fawran", "card"}:
                raise APIError("validation_error", _("Some fields are not valid."), 400, {"methods": [_("Unknown payment method.")]})
            p.methods = d["methods"]
        for f in ("min_minor", "max_minor", "default_card_provider", "surcharge_pct", "surcharge_fixed_minor"):
            if f in d:
                setattr(p, f, d[f])
        p.updated_by = request.user
        p.save()
        audit("payment.policy_updated", request=request, obj=p, customer_type=customer_type)
        return Response(self._d(p))

    @staticmethod
    def _d(p: PaymentMethodPolicy) -> dict:
        return {"customer_type": p.customer_type, "methods": p.methods, "min_minor": p.min_minor, "max_minor": p.max_minor, "currency": "QAR",
                "default_card_provider": p.default_card_provider, "surcharge_pct": str(p.surcharge_pct), "surcharge_fixed_minor": p.surcharge_fixed_minor}
