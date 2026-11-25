#!/bin/sh
set -eu

if [ -z "${APP_KEY:-}" ]; then
    echo 'ERROR: APP_KEY wajib diisi.' >&2
    exit 1
fi

if [ -z "${SEED_DEFAULT_PASSWORD:-}" ]; then
    echo 'ERROR: SEED_DEFAULT_PASSWORD wajib diisi.' >&2
    exit 1
fi

php artisan migrate --force

user_count="$(php artisan tinker --execute='echo App\Models\User::count();' | tr -d '[:space:]')"

if [ "$user_count" = "0" ]; then
    php artisan db:seed --class=DatabaseSeeder --force
fi

# Aman diulang: perbaiki symlink yang hilang atau menunjuk path host.
if [ ! -L public/storage ] || [ ! -e public/storage ]; then
    rm -f public/storage
    php artisan storage:link
fi

exec "$@"
