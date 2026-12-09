#!/bin/sh
set -eu
cd "$(dirname "$0")/../prototype-pps"
umask 077
python -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python manage.py migrate --noinput
if [ ! -s .demo-secret ]; then
    .venv/bin/python -c 'from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())' > .demo-secret
fi
if [ ! -s .demo-access ]; then
    .venv/bin/python manage.py create_hr kadry-demo > .demo-access
fi
