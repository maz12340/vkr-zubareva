#!/bin/sh
set -eu
cd "$(dirname "$0")/../prototype-pps"
umask 077

port=${PPS_PORT:-3000}
local_url="http://127.0.0.1:$port"
public_url="$local_url"
export ONBOARDING_SECRET_KEY="$(cat .demo-secret)"
if [ -n "${CODESPACE_NAME:-}" ]; then
    host="$CODESPACE_NAME-$port.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
    public_url="https://$host"
    export ONBOARDING_HOSTS="localhost,127.0.0.1,$host"
    export ONBOARDING_TRUSTED_ORIGINS="$public_url"
    export ONBOARDING_HTTPS_PROXY=1
fi

if ! curl --silent --fail --max-time 2 "$local_url/login/" >/dev/null; then
    nohup .venv/bin/python manage.py runserver "0.0.0.0:$port" --noreload > .devserver.log 2>&1 < /dev/null &
    server_pid=$!
    for attempt in 1 2 3 4 5 6 7 8 9 10; do
        if curl --silent --fail --max-time 2 "$local_url/login/" >/dev/null; then
            break
        fi
        if ! kill -0 "$server_pid" 2>/dev/null; then
            break
        fi
        sleep 1
    done
    if ! curl --silent --fail --max-time 2 "$local_url/login/" >/dev/null; then
        cat .devserver.log >&2
        exit 1
    fi
fi

printf '\nОнбординг ППС  %s/\n' "$public_url"
printf 'Данные кадровика доступны в файле prototype-pps/.demo-access\n'
