import secrets

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group, Permission
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction


class Command(BaseCommand):
    help = "Create an HR account and display its password once."

    def add_arguments(self, parser):
        parser.add_argument("username")

    @transaction.atomic
    def handle(self, *args, **options):
        username = options["username"]
        users = get_user_model().objects
        if users.filter(username=username).exists():
            raise CommandError("Этот логин уже используется.")
        permission = Permission.objects.get(content_type__app_label="intake", codename="issue_access")
        group, _ = Group.objects.get_or_create(name="Кадровики УКО")
        group.permissions.add(permission)
        password = secrets.token_urlsafe(16)
        account = users.create_user(username=username, password=password)
        account.groups.add(group)
        self.stdout.write(f"Логин: {username}\nПароль: {password}")
