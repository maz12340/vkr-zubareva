from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("hiring", "0002_role_based_hiring_process")]

    operations = [
        migrations.RemoveConstraint(model_name="hiringcase", name="hiring_staff_route"),
        migrations.AlterField(
            model_name="hiringcase",
            name="competition",
            field=models.DateField(blank=True, editable=False, null=True),
        ),
        migrations.AddConstraint(
            model_name="hiringcase",
            constraint=models.CheckConstraint(
                condition=(
                    models.Q(staff="faculty", academic_lead__isnull=False)
                    | models.Q(staff__in=["admin", "scientific"], competition__isnull=True, academic_lead__isnull=True)
                ),
                name="hiring_staff_route",
            ),
        ),
    ]
