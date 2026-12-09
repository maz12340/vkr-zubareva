from django.urls import path

from . import views

app_name = "hiring"

urlpatterns = [
    path("", views.index, name="index"),
    path("new/", views.new, name="new"),
    path("contacts/", views.contacts, name="contacts"),
    path("forms/application/", views.application_form, name="application"),
    path("forms/<slug:code>/download/", views.blank_file, name="blank_file"),
    path("notices/", views.notices, name="notices"),
    path("report/", views.report, name="report"),
    path("schedule/", views.schedule, name="schedule"),
    path("<int:pk>/", views.detail, name="case"),
    path("<int:pk>/forms/briefing/", views.briefing_form, name="briefing_form"),
    path("<int:pk>/decline/", views.decline, name="decline"),
    path("<int:pk>/stages/<int:stage_id>/", views.update_stage, name="stage"),
    path("<int:pk>/documents/<int:doc_id>/file/", views.download, name="file"),
    path("<int:pk>/documents/<int:doc_id>/<slug:action>/", views.document, name="document"),
    path("<int:pk>/visits/new/", views.request_visit, name="request_visit"),
    path("<int:pk>/visits/<int:visit_id>/", views.review_visit, name="review_visit"),
    path("<int:pk>/meetings/new/", views.meeting_form, name="meeting_new"),
    path("<int:pk>/meetings/<int:meeting_id>/", views.meeting_form, name="meeting"),
    path("<int:pk>/meetings/<int:meeting_id>/register/", views.register, name="register"),
    path("<int:pk>/meetings/<int:meeting_id>/questions/new/", views.question, name="question_new"),
    path("<int:pk>/meetings/<int:meeting_id>/questions/<int:question_id>/", views.question, name="question"),
]
