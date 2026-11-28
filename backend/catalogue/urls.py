from django.urls import path

from . import views as v

urlpatterns = [
    path("categories/", v.CategoryList.as_view()),
    path("authorities/", v.AuthorityList.as_view()),
    path("services/", v.ServiceList.as_view()),
    path("services/<slug:slug>/", v.ServiceDetail.as_view()),
    path("services/<slug:slug>/versions/", v.ServiceVersionList.as_view()),
    path("bundles/", v.BundleList.as_view()),
    path("bundles/<slug:slug>/", v.BundleDetail.as_view()),
    path("lifecycles/", v.LifecycleList.as_view()),
    path("modules/", v.ModuleList.as_view()),
    path("document-types/", v.DocumentTypeList.as_view()),
    path("flows/", v.FlowList.as_view()),
    path("estimate/", v.EstimateView.as_view()),
]

staff_urlpatterns = [
    path("catalogue/services/<slug:slug>/", v.StaffServiceUpdate.as_view()),
    path("catalogue/services/<slug:slug>/versions/", v.StaffServiceVersionCreate.as_view()),
    path("catalogue/services/<slug:slug>/our-fee/", v.StaffOurFee.as_view()),
    path("catalogue/bundles/", v.StaffBundles.as_view()),
    path("catalogue/bundles/<slug:slug>/", v.StaffBundleDetail.as_view()),
    path("catalogue/flows/<slug:key>/", v.StaffFlowDetail.as_view()),
    path("catalogue/document-types/", v.StaffDocumentTypes.as_view()),
    path("catalogue/document-types/<slug:code>/", v.StaffDocumentTypeDetail.as_view()),
    path("catalogue/verification/queue/", v.VerificationQueue.as_view()),
    path("catalogue/verification/stats/", v.VerificationStats.as_view()),
    path("catalogue/verification/confirm/", v.VerificationConfirm.as_view()),
    path("catalogue/verification/correct/", v.VerificationCorrect.as_view()),
]
