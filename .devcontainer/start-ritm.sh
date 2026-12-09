#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
export RITM_PORT="${RITM_PORT:-8000}"
export DJANGO_DEMO_MODE=1

if [ -n "${CODESPACE_NAME:-}" ]; then
    forward_host="${CODESPACE_NAME}-${RITM_PORT}.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
    export DJANGO_HOSTS="$forward_host"
    export DJANGO_ORIGINS="https://$forward_host"
    export DJANGO_SECURE_COOKIES=1
fi

docker compose --env-file .env.example up --build --wait --wait-timeout 120

if [ -n "${CODESPACE_NAME:-}" ]; then
    printf '\nРитм · https://%s/hiring/\n' "$forward_host"
else
    printf '\nРитм · http://127.0.0.1:%s/hiring/\n' "$RITM_PORT"
fi
