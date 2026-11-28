from django.urls import path

from . import views as v

# /api/v1/integrations/  (public receivers + client payment methods)
urlpatterns = [
    path("webhooks/<slug:kind>/<slug:provider>/", v.WebhookReceiver.as_view()),
    path("return/<slug:provider>/", v.PaymentReturn.as_view()),
    path("payment-methods/", v.PaymentMethods.as_view()),
]

# /api/v1/staff/integrations/
staff_urlpatterns = [
    path("integrations/", v.IntegrationList.as_view()),
    path("integrations/webhooks/<int:pk>/replay/", v.WebhookReplay.as_view()),
    path("integrations/<slug:kind>/<slug:provider>/", v.IntegrationDetail.as_view()),
    path("integrations/<slug:kind>/<slug:provider>/enable/", v.IntegrationEnable.as_view()),
    path("integrations/<slug:kind>/<slug:provider>/test-connection/", v.IntegrationTest.as_view()),
    path("integrations/<slug:kind>/<slug:provider>/sandbox-test/", v.IntegrationSandbox.as_view()),
    path("integrations/<slug:kind>/<slug:provider>/rotate-secret/", v.IntegrationRotate.as_view()),
    path("integrations/<slug:kind>/<slug:provider>/checklist/", v.IntegrationChecklist.as_view()),
    path("integrations/<slug:kind>/<slug:provider>/webhooks/", v.IntegrationWebhooks.as_view()),
    path("payment-policy/", v.PolicyView.as_view()),
    path("payment-policy/<slug:customer_type>/", v.PolicyView.as_view()),
]
