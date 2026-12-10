import uuid

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.test import TestCase
from django.urls import reverse

from .models import Employee, RouteType, Status


class EmployeeAccessTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.hr = get_user_model().objects.create_user(username="hr")
        cls.hr.user_permissions.add(Permission.objects.get(codename="issue_access"))

    def issue_employee(self, route_type=RouteType.FACULTY, military="no", sex="M"):
        self.client.force_login(self.hr)
        data = {
            "submission_id": uuid.uuid4(),
            "full_name": "Анна Иванова",
            "department": "Кафедра экономики",
            "route_type": route_type,
            "sex": sex,
            "military_required": military,
        }
        response = self.client.post(reverse("issue_access"), data)
        self.assertEqual(response.status_code, 200)
        return data, response

    def test_password_is_shown_once_and_checklist_requires_a_new_password(self):
        data, response = self.issue_employee()
        employee = Employee.objects.get(pk=data["submission_id"])
        password = response.context["password"]
        self.assertIn("no-store", response.headers["Cache-Control"])
        self.assertNotEqual(employee.user.password, password)
        self.assertTrue(employee.user.check_password(password))
        self.assertRedirects(self.client.post(reverse("issue_access"), data), reverse("hr"))
        self.assertNotContains(self.client.get(reverse("hr")), password)
        self.assertEqual(Employee.objects.count(), 1)

        self.client.logout()
        self.assertTrue(self.client.login(username=employee.user.username, password=password))
        self.assertRedirects(self.client.get(reverse("checklist")), reverse("first_password"))
        self.assertEqual(self.client.get(reverse("issue_access")).status_code, 403)

        new_password = "Weekend!Harbor234"
        response = self.client.post(reverse("first_password"), {
            "old_password": password,
            "new_password1": new_password,
            "new_password2": new_password,
        })
        self.assertRedirects(response, reverse("checklist"))
        employee.refresh_from_db()
        self.assertFalse(employee.user.check_password(password))
        self.assertTrue(employee.user.check_password(new_password))

    def test_checklist_uses_category_and_military_decision(self):
        faculty_data, _ = self.issue_employee()
        administrative_data, _ = self.issue_employee(RouteType.ADMIN, "yes")
        faculty = Employee.objects.get(pk=faculty_data["submission_id"])
        administrative = Employee.objects.get(pk=administrative_data["submission_id"])
        self.assertIn("должность ППС", faculty.tasks.get(code="documents").resources[0]["label"])
        self.assertIn("Листок", administrative.tasks.get(code="documents").resources[0]["label"])
        self.assertEqual(faculty.tasks.get(code="military").status, Status.SKIPPED)
        self.assertEqual(administrative.tasks.get(code="military").status, Status.WAITING)
        self.assertEqual(faculty.tasks.get(code="documents").status, Status.READY)

    def test_military_accounting_cannot_be_enabled_for_female_employee(self):
        data, _ = self.issue_employee(military="yes", sex="F")
        employee = Employee.objects.get(pk=data["submission_id"])
        self.assertEqual(employee.sex, "F")
        self.assertEqual(employee.tasks.get(code="military").status, Status.SKIPPED)
