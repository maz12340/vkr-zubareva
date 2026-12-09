from django.contrib.auth import views as auth_views
from django.urls import path

from intake import views

urlpatterns = [
    path("", views.home, name="home"),
    path("login/", auth_views.LoginView.as_view(
        template_name="intake/login.html", redirect_authenticated_user=True
    ), name="login"),
    path("logout/", auth_views.LogoutView.as_view(), name="logout"),
    path("hr/", views.hr, name="hr"),
    path("hr/employees/new/", views.issue_access, name="issue_access"),
    path("first-password/", views.first_password, name="first_password"),
    path("checklist/", views.checklist, name="checklist"),
]
