#!/bin/sh
# Runs pending migrations and the (idempotent) seeder, then serves the API.
# Set SKIP_MIGRATIONS=1 to only serve, e.g. when several replicas start together.
set -e

if [ "${SKIP_MIGRATIONS:-0}" != "1" ]; then
    /app/api migrate --force
    /app/api db:seed --force
fi

exec /app/api "$@"
