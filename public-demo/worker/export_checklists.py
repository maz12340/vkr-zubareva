"""Export initial route templates from the Django project, without reading its database."""
import json
import os
import sys
from pathlib import Path
from unittest.mock import patch

import django

sys.path.insert(0, sys.argv[1])
os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
django.setup()
from intake.checklists import create_checklist
from intake.models import Employee, RouteType, Status

data = {"labels": dict(RouteType.choices), "statuses": dict(Status.choices), "tasks": {}}
for route in RouteType:
    with patch("intake.checklists.Task.objects.bulk_create") as create:
        create_checklist(Employee(route_type=route), True)
        data["tasks"][route] = [
            {"code": task.code, "position": task.position, "title": task.title,
             "description": task.description, "status": task.status, "resources": task.resources}
            for task in create.call_args.args[0]
        ]

Path(__file__).with_name("routes.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
