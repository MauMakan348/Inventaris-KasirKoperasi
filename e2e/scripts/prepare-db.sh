#!/bin/sh
set -eu

database="${E2E_DATABASE:-smart_koperasi_e2e}"

case "$database" in
    *[!A-Za-z0-9_]*|''|*_e2e_e2e) echo "Refusing E2E database '$database': name must end with _e2e and use safe characters." >&2; exit 1 ;;
    *_e2e) ;;
    *) echo "Refusing E2E database '$database': name must end with _e2e." >&2; exit 1 ;;
esac

repo_root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)

# Nilai yang diekspor pemanggil (run.sh atau shell) menang atas backend/.env,
# supaya runner bisa diarahkan ke instance PostgreSQL lain tanpa mengubah .env.
provided_connection=${DB_CONNECTION-}
provided_host=${DB_HOST-}
provided_port=${DB_PORT-}
provided_username=${DB_USERNAME-}
provided_password=${DB_PASSWORD-}

set -a
[ -f "$repo_root/backend/.env" ] && . "$repo_root/backend/.env"
set +a

[ -z "$provided_connection" ] || DB_CONNECTION=$provided_connection
[ -z "$provided_host" ] || DB_HOST=$provided_host
[ -z "$provided_port" ] || DB_PORT=$provided_port
[ -z "$provided_username" ] || DB_USERNAME=$provided_username
[ -z "$provided_password" ] || DB_PASSWORD=$provided_password

export DB_CONNECTION=pgsql
export DB_HOST="${DB_HOST:-127.0.0.1}"
export DB_PORT="${DB_PORT:-5433}"
export DB_USERNAME="${DB_USERNAME:-smart_koperasi}"
export DB_PASSWORD="${DB_PASSWORD:-}"
export DB_DATABASE="$database"
export SEED_DEFAULT_PASSWORD="${E2E_PASSWORD:?E2E_PASSWORD wajib diisi}"
export PGPASSWORD="$DB_PASSWORD"

if ! psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USERNAME" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$database'" | grep -q 1; then
    createdb -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USERNAME" "$database"
fi

cd "$repo_root/backend"
php artisan migrate:fresh --force
php artisan db:seed --class=DatabaseSeeder --force
php artisan db:seed --class=HorseItemSeeder --force
php artisan cache:clear
[ -L public/storage ] || php artisan storage:link
