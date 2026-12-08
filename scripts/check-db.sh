#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

if (( $# )); then
  printf '%s\n' 'Uso: bash scripts/check-db.sh (crea su propia base PostgreSQL temporal).' >&2
  exit 2
fi

if command -v pg_config >/dev/null 2>&1; then
  export PATH="$PATH:$(pg_config --bindir)"
fi
for dependency in initdb pg_ctl psql; do
  if ! command -v "$dependency" >/dev/null 2>&1; then
    printf 'Instala las herramientas del servidor PostgreSQL para ejecutar %s.\n' "$dependency" >&2
    exit 127
  fi
done
if (( EUID == 0 )); then
  printf '%s\n' 'Ejecuta la comprobación con una cuenta local sin privilegios de root.' >&2
  exit 2
fi

shopt -s nullglob
migrations=(supabase/migrations/*.sql)
fixtures=(tests/integration/*.sql)
if (( ${#migrations[@]} == 0 || ${#fixtures[@]} == 0 )); then
  printf '%s\n' 'Faltan las migraciones o las pruebas de integración SQL.' >&2
  exit 1
fi

test_dir=$(mktemp -d /tmp/ciya-sql.XXXXXX)
cleanup() {
  local status=$?
  trap - EXIT
  if [[ -f "$test_dir/data/postmaster.pid" ]]; then
    pg_ctl -D "$test_dir/data" -m fast -w stop >/dev/null || status=1
  fi
  if (( status == 0 )); then
    rm -rf -- "$test_dir"
  else
    printf 'Registro de la prueba disponible en %s\n' "$test_dir" >&2
  fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

initdb -D "$test_dir/data" -U ciya_test -A trust --locale=C.UTF-8 >"$test_dir/init.log"
pg_ctl -D "$test_dir/data" -l "$test_dir/postgres.log" -w start \
  -o "-c listen_addresses='' -c unix_socket_directories=$test_dir -p 5432" >/dev/null

unset PGHOSTADDR PGSERVICE PGOPTIONS
sql=(psql -X -v ON_ERROR_STOP=1 -h "$test_dir" -p 5432 -U ciya_test -d postgres)
"${sql[@]}" >"$test_dir/auth.log" <<'SQL'
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),
    nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
SQL

for migration in "${migrations[@]}"; do
  if ! "${sql[@]}" -f "$migration" >"$test_dir/${migration##*/}.log" 2>&1; then
    cat "$test_dir/${migration##*/}.log" >&2
    exit 1
  fi
done
printf 'Migraciones aplicadas en una base temporal: %s\n' "${#migrations[@]}"

failed=0
for fixture in "${fixtures[@]}"; do
  if "${sql[@]}" -f "$fixture" >"$test_dir/${fixture##*/}.log" 2>&1; then
    printf 'OK %s\n' "$fixture"
  else
    cat "$test_dir/${fixture##*/}.log" >&2
    failed=$((failed + 1))
  fi
done
printf 'Pruebas de integración SQL aprobadas: %s/%s\n' "$((${#fixtures[@]} - failed))" "${#fixtures[@]}"
(( failed == 0 ))
