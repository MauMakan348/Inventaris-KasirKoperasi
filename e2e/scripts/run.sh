#!/bin/sh
set -eu

repo_root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
export E2E_BACKEND_PORT="${E2E_BACKEND_PORT:-8100}"
export E2E_FRONTEND_PORT="${E2E_FRONTEND_PORT:-5183}"
export E2E_DATABASE="${E2E_DATABASE:-smart_koperasi_e2e}"
export E2E_PASSWORD="${E2E_PASSWORD:-$(openssl rand -hex 8)}"
export E2E_AUTH_CACHE="${E2E_AUTH_CACHE:-/tmp/opencode/kudakan-e2e-auth-$$.json}"
rm -f "$E2E_AUTH_CACHE"
export DB_CONNECTION=pgsql
export DB_HOST="${DB_HOST:-127.0.0.1}"
export DB_PORT="${DB_PORT:-5433}"
export DB_USERNAME="${DB_USERNAME:-smart_koperasi}"
export DB_DATABASE="$E2E_DATABASE"
export DB_PASSWORD="${DB_PASSWORD:-}"
export SEED_DEFAULT_PASSWORD="$E2E_PASSWORD"
export FRONTEND_URL="http://localhost:${E2E_FRONTEND_PORT}"

"$repo_root/e2e/scripts/prepare-db.sh"
cd "$repo_root/e2e"
npx playwright test "$@"
