#!/bin/sh
set -eu

if ! psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "SELECT 1 FROM pg_database WHERE datname = 'smart_koperasi_test'" | grep -q 1; then
    createdb -U "$POSTGRES_USER" smart_koperasi_test
fi
