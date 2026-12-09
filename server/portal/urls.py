from django.conf import settings
from django.contrib import admin
from django.contrib.auth import views as auth
from django.urls import include, path
from . import views

urlpatterns = [
    path("admin/", admin.site.urls),
    path("hiring/", include("hiring.urls")),
    path("", views.dashboard, name="dashboard"),
    path("login/", auth.LoginView.as_view(template_name="portal/login.html", redirect_authenticated_user=True,
        extra_context={"demo_mode": settings.DEMO_MODE}), name="login"),
    path("logout/", auth.LogoutView.as_view(next_page="login"), name="logout"),
    path("cases/new/", views.new_case, name="new_case"),
    path("cases/<int:pk>/", views.case_detail, name="case"),
    path("cases/<int:pk>/<slug:action>/", views.case_action, name="case_action"),
    path("tasks/<int:pk>/", views.change_task, name="task"),
    path("plans/", views.plans, name="plans"),
    path("plans/<int:pk>/", views.plan_detail, name="plan"),
    path("items/<int:pk>/", views.edit_item, name="item"),
    path("reports/", views.report, name="report"),
]
