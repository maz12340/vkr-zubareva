from django.contrib import admin
from .models import Case, Department, Event, Item, Plan, Task

admin.site.site_header = "Онбординг · администрирование"
admin.site.register(Department)


class ReadOnlyAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Case)
class CaseAdmin(ReadOnlyAdmin):
    list_display = ("employee", "department", "start", "actual_start", "cancelled")
    list_filter = ("department", "cancelled")


@admin.register(Task)
class TaskAdmin(ReadOnlyAdmin):
    list_display = ("item", "case", "assignee", "due", "status")
    list_filter = ("status",)


@admin.register(Event)
class EventAdmin(ReadOnlyAdmin):
    list_display = ("case", "kind", "actor", "created")
    list_filter = ("kind",)


@admin.register(Plan)
class PlanAdmin(ReadOnlyAdmin):
    list_display = ("title", "version", "published")


admin.site.register(Item, ReadOnlyAdmin)
