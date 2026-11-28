from django.urls import path

from . import views

urlpatterns = [
    path("register/company/", views.RegisterCompanyView.as_view()),
    path("register/individual/", views.RegisterIndividualView.as_view()),
    path("login/", views.LoginView.as_view()),
    path("login/otp/request/", views.OtpRequestView.as_view()),
    path("login/verify/", views.LoginVerifyView.as_view()),
    path("token/refresh/", views.RefreshView.as_view()),
    path("logout/", views.LogoutView.as_view()),
    path("me/", views.MeView.as_view()),
    path("roles/", views.RolesView.as_view()),
    path("sessions/", views.SessionListView.as_view()),
    path("sessions/<str:sid>/", views.SessionDetailView.as_view()),
    path("password/change/", views.PasswordChangeView.as_view()),
    path("password/forgot/", views.PasswordForgotView.as_view()),
    path("password/reset/", views.PasswordResetView.as_view()),
    path("verify/<str:kind>/request/", views.VerifyRequestView.as_view()),
    path("verify/<str:kind>/confirm/", views.VerifyConfirmView.as_view()),
    path("2fa/setup/", views.TotpSetupView.as_view()),
    path("2fa/enable/", views.TotpEnableView.as_view()),
    path("2fa/disable/", views.TotpDisableView.as_view()),
    path("invitations/accept/", views.InvitationAcceptView.as_view()),
    path("invitations/lookup/", views.InvitationLookupView.as_view()),
]

# Company team management lives under /api/v1/team/ (see proqatar.api_urls)
team_urlpatterns = [
    path("members/", views.MemberListView.as_view()),
    path("members/<int:pk>/", views.MemberDetailView.as_view()),
    path("invitations/", views.InvitationListCreateView.as_view()),
    path("invitations/<int:pk>/", views.InvitationRevokeView.as_view()),
]
