from django.contrib import admin

from .models import Audit, HiringCase, Meeting, OfficeContact, Stage, Visit


@admin.register(HiringCase)
class HiringCaseAdmin(admin.ModelAdmin):
    list_display = ["employee", "position", "staff", "employment", "department", "start"]
    list_filter = ["staff", "employment", "department"]
    search_fields = ["employee__username", "employee__first_name", "employee__last_name", "position"]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Audit, Meeting, Stage, Visit)
class ProcessAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(OfficeContact)
class OfficeContactAdmin(admin.ModelAdmin):
    list_display = ["office", "address", "telephone"]
