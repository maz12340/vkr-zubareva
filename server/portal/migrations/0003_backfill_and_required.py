from django.db import migrations, models
from django.db.models import F


def preserve_existing(apps, schema_editor):
    alias = schema_editor.connection.alias
    Case = apps.get_model("portal", "Case")
    Department = apps.get_model("portal", "Department")
    Plan = apps.get_model("portal", "Plan")
    Task = apps.get_model("portal", "Task")
    cases = Case.objects.using(alias)
    if cases.filter(department__isnull=True).exists():
        department, _ = Department.objects.using(alias).get_or_create(name="ИТ-подразделение")
        cases.filter(department__isnull=True).update(department=department)
    Task.objects.using(alias).filter(initial_due__isnull=True).update(initial_due=F("due"))
    Plan.objects.using(alias).filter(items__isnull=False).update(published=True)


class Migration(migrations.Migration):
    dependencies = [("portal", "0002_data_and_audit")]
    operations = [
        migrations.RunPython(preserve_existing, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="case", name="department",
            field=models.ForeignKey(on_delete=models.PROTECT, to="portal.department"),
        ),
        migrations.AlterField(model_name="task", name="initial_due", field=models.DateField()),
    ]
