#!/usr/bin/env bash
set -euo pipefail

usage() {
  printf '%s\n' \
    'Uso: bash scripts/migrate.sh [--dry-run | --apply | --status]' \
    '  --dry-run   Muestra las migraciones pendientes (opción predeterminada).' \
    '  --apply     Aplica las pendientes en orden.' \
    '  --status    Compara las versiones locales y las registradas en Supabase.'
}

mode="${1:---dry-run}"
if (( $# > 1 )); then usage >&2; exit 2; fi
case "$mode" in
  -h|--help) usage; exit 0 ;;
  --dry-run|--apply|--status) ;;
  *) usage >&2; exit 2 ;;
esac

cd "$(dirname "${BASH_SOURCE[0]}")/.."
remote='--remote=jrrvsouvnuorzucyeuzf'
if command -v supabase >/dev/null 2>&1; then
  cli=(supabase)
elif command -v npx >/dev/null 2>&1; then
  cli=(npx --yes supabase@3.4.0)
else
  printf '%s\n' 'Instala Supabase CLI 3.4 o posterior, o Node.js con npx.' >&2
  exit 127
fi

if [[ "$mode" == --status ]]; then
  exec "${cli[@]}" migration list "$remote" --agent=no
fi

query() {
  "${cli[@]}" db query "$remote" --read-only --agent=no --output csv "$1"
}

missing_baseline() {
  printf '%s\n' \
    'El esquema ciya existe, pero falta la migración 0001 en el historial de Supabase.' \
    'Usa --status y concilia las migraciones aplicadas desde SQL Editor antes de continuar. Consulta el README.' >&2
  exit 1
}

# SQL Editor can create the schema without recording the migrations in the CLI history.
state="$(query "select case
  when to_regnamespace('ciya') is null then 'new'
  when to_regclass('supabase_migrations.schema_migrations') is null then 'untracked'
  else 'tracked'
end as state")"
case "$state" in
  $'state\nnew') ;;
  $'state\nuntracked') missing_baseline ;;
  $'state\ntracked')
    baseline="$(query "select version from supabase_migrations.schema_migrations where version = '0001'")"
    if [[ "$baseline" != $'version\n0001' ]]; then missing_baseline; fi
    ;;
  *) printf '%s\n' 'No se pudo interpretar el estado del esquema en Supabase.' >&2; exit 1 ;;
esac

if [[ "$mode" == --dry-run ]]; then
  exec "${cli[@]}" db push "$remote" --skip-vault --agent=no --dry-run
fi
exec "${cli[@]}" db push "$remote" --skip-vault --agent=no --yes
