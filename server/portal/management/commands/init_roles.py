from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand
from hiring.workflow import ACADEMIC
from portal.models import Role


class Command(BaseCommand):
    help = "Создаёт группы приложения для назначения в админ-панели."

    def handle(self, *args, **options):
        for role in [*Role.values, ACADEMIC]:
            Group.objects.get_or_create(name=role)
        self.stdout.write(self.style.SUCCESS("Роли готовы."))
