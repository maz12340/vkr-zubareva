from django.core.management.base import BaseCommand

from hiring.workflow import remind


class Command(BaseCommand):
    help = "Формирует внутренние напоминания о контрольных сроках, визитах и собраниях."

    def handle(self, *args, **options):
        remind()
        self.stdout.write(self.style.SUCCESS("Напоминания сформированы."))
