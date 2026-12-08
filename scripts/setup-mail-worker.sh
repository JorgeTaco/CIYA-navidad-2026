#!/usr/bin/env bash
# Configura el trabajador de correo de comprobantes (cola ciya.receipts →
# Edge Function ciya-receipts → Gmail SMTP con respaldo en Brevo).
#
#   bash scripts/setup-mail-worker.sh            # estado
#   bash scripts/setup-mail-worker.sh --apply    # configura el secreto y el trabajo
#
# Con --apply se leen del entorno, si están definidos:
#   SMTP_USER SMTP_PASS SMTP_HOST SMTP_PORT CIYA_SENDER_EMAIL BREVO_API_KEY
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

remote='--remote=jrrvsouvnuorzucyeuzf'
project='https://jrrvsouvnuorzucyeuzf.supabase.co'
usage() { printf '%s\n' 'Uso: bash scripts/setup-mail-worker.sh [--status | --apply]'; }

if (( $# > 1 )); then usage >&2; exit 2; fi
mode="${1:---status}"
case "$mode" in
  -h|--help) usage; exit 0 ;;
  --status|--apply) ;;
  *) usage >&2; exit 2 ;;
esac

if command -v supabase >/dev/null 2>&1; then
  cli=(supabase)
elif command -v npx >/dev/null 2>&1; then
  cli=(npx --yes supabase@3.4.0)
else
  printf '%s\n' 'Instala Supabase CLI 3.4 o posterior, o Node.js con npx.' >&2
  exit 127
fi

query() { "${cli[@]}" db query "$remote" --agent=no --yes "$1"; }
read_query() { "${cli[@]}" db query "$remote" --read-only --agent=no --output csv "$1"; }

if [[ "$mode" == --apply ]]; then
  # Las variables de entorno tienen prioridad sobre .env.mail.
  if [[ -f .env.mail ]]; then
    while IFS='=' read -r key value; do
      key="${key%$'\r'}"; value="${value%$'\r'}"
      [[ -z "$key" || "$key" == \#* || -z "$value" ]] && continue
      value="${value%\"}"; value="${value#\"}"
      case "$key" in
        SMTP_HOST|SMTP_PORT|SMTP_USER|SMTP_PASS|CIYA_SENDER_EMAIL|BREVO_API_KEY)
          [[ -z "${!key:-}" ]] && printf -v "$key" '%s' "$value" ;;
      esac
    done < .env.mail
  fi

  # Una nueva ejecución conserva la misma clave que consulta el cron.
  query "insert into ciya.secrets(clave,valor)
    values ('ciya_worker_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
    on conflict (clave) do nothing" >/dev/null
  secret_csv="$(read_query "select valor from ciya.secrets where clave='ciya_worker_secret'")"
  secret="${secret_csv#valor$'\n'}"
  if [[ "$secret_csv" != valor$'\n'* || ! "$secret" =~ ^[[:xdigit:]]{64}$ ]]; then
    printf '%s\n' 'No se pudo recuperar la clave de 64 caracteres del trabajador.' >&2
    exit 1
  fi

  env_secrets=("CIYA_WORKER_SECRET=$secret")
  for name in SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASS CIYA_SENDER_EMAIL BREVO_API_KEY; do
    value="${!name:-}"
    [[ -n "$value" ]] && env_secrets+=("$name=$value")
  done
  "${cli[@]}" secrets set "${env_secrets[@]}" "$remote" --agent=no --yes >/dev/null
  if ((${#env_secrets[@]} == 1)); then
    printf '%s\n' 'Se conserva la configuración de los proveedores de correo.'
  fi

  # cron.job es visible para PUBLIC; el trabajo no lleva secretos literales,
  # pero se restringe de todas formas.
  query "revoke select on cron.job, cron.job_run_details from public" >/dev/null
  query "do \$setup\$
  declare
    existing cron.job%rowtype;
    job_command constant text := \$job\$
    select net.http_post(
      url := '$project/functions/v1/ciya-receipts',
      headers := jsonb_build_object('content-type','application/json',
        'x-ciya-worker-secret', (select valor from ciya.secrets where clave='ciya_worker_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000)
    \$job\$;
  begin
    begin
      select * into strict existing from cron.job
      where jobname='ciya-receipts' and database=current_database();
    exception when no_data_found then
      perform cron.schedule('ciya-receipts','* * * * *',job_command);
      return;
    end;

    if not existing.active or existing.schedule <> '* * * * *'
      or btrim(regexp_replace(existing.command,'[[:space:]]+',' ','g'))
        is distinct from btrim(regexp_replace(job_command,'[[:space:]]+',' ','g')) then
      perform cron.alter_job(existing.jobid,schedule := '* * * * *',command := job_command,active := true);
    end if;
  end \$setup\$" >/dev/null
  printf '%s\n' 'Trabajador configurado y cron programado para cada minuto.'
fi

status=0
printf '%s\n' '== Trabajos de correo =='
read_query "select jobname, schedule, active from cron.job order by jobname" || status=1
printf '%s\n' '== Secreto del trabajador =='
read_query "select clave, length(valor) as caracteres from ciya.secrets where clave='ciya_worker_secret'" || status=1
printf '%s\n' '== Secretos de la función =='
if metadata="$("${cli[@]}" secrets list "$remote" --agent=no)"; then
  names="$(awk '$1 ~ /^(CIYA_WORKER_SECRET|SMTP_HOST|SMTP_PORT|SMTP_USER|SMTP_PASS|CIYA_SENDER_EMAIL|BREVO_API_KEY)$/ {print $1}' <<< "$metadata")"
  printf '%s\n' "${names:-Sin secretos de correo configurados.}"
else
  printf '%s\n' 'No se pudieron consultar los secretos de correo.' >&2
  status=1
fi
printf '%s\n' '== Cola de comprobantes =='
read_query "select status, count(*) from ciya.receipts group by status order by status" || status=1
exit "$status"
