#!/usr/bin/env bash
# Configura el trabajador de correo de comprobantes (cola ciya.receipts →
# Edge Function ciya-receipts → Gmail SMTP con respaldo en Brevo).
#
#   bash scripts/setup-mail-worker.sh            # estado
#   bash scripts/setup-mail-worker.sh --apply    # crea el secreto y programa el trabajo
#
# Con --apply se leen del entorno, si están definidos:
#   SMTP_USER SMTP_PASS SMTP_HOST SMTP_PORT CIYA_SENDER_EMAIL BREVO_API_KEY
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

remote='--remote=jrrvsouvnuorzucyeuzf'
project='https://jrrvsouvnuorzucyeuzf.supabase.co'
if command -v supabase >/dev/null 2>&1; then
  cli=(supabase)
elif command -v npx >/dev/null 2>&1; then
  cli=(npx --yes supabase@3.4.0)
else
  printf '%s\n' 'Instala Supabase CLI 3.4 o posterior, o Node.js con npx.' >&2
  exit 127
fi

mode="${1:---status}"
case "$mode" in
  -h|--help) printf '%s\n' "Uso: bash scripts/setup-mail-worker.sh [--status | --apply]"; exit 0 ;;
  --status|--apply) ;;
  *) printf '%s\n' 'Opción desconocida: %s' "$mode" >&2; exit 2 ;;
esac

# Credenciales: .env.mail (ignorado por git) o el entorno, en ese orden de prioridad
# salvo que la variable ya esté exportada.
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

query() { "${cli[@]}" db query "$remote" --agent=no --yes "$1"; }
read_query() { "${cli[@]}" db query "$remote" --read-only --agent=no --output csv "$1"; }

if [[ "$mode" == --apply ]]; then
  secret="$(openssl rand -hex 32)"
  query "delete from ciya.secrets where clave='ciya_worker_secret'" >/dev/null
  query "insert into ciya.secrets(clave,valor) values ('ciya_worker_secret','$secret')" >/dev/null
  "${cli[@]}" secrets set "CIYA_WORKER_SECRET=$secret" "$remote" --yes >/dev/null

  env_secrets=()
  for name in SMTP_HOST SMTP_PORT SMTP_USER SMTP_PASS CIYA_SENDER_EMAIL BREVO_API_KEY; do
    value="${!name:-}"
    [[ -n "$value" ]] && env_secrets+=("$name=$value")
  done
  if ((${#env_secrets[@]})); then
    "${cli[@]}" secrets set "${env_secrets[@]}" "$remote" --yes >/dev/null
  else
    printf '%s\n' 'Aviso: no se definieron SMTP_USER/SMTP_PASS/BREVO_API_KEY; la función quedará en 503.'
  fi

  # cron.job es visible para PUBLIC; el trabajo no lleva secretos literales,
  # pero se restringe de todas formas.
  query "revoke select on cron.job, cron.job_run_details from public" >/dev/null
  query "do \$\$
  begin
    perform cron.unschedule('ciya-receipts');
  exception when others then
    null;
  end \$\$" >/dev/null
  query "select cron.schedule('ciya-receipts','* * * * *', \$job\$
    select net.http_post(
      url := '$project/functions/v1/ciya-receipts',
      headers := jsonb_build_object('content-type','application/json',
        'x-ciya-worker-secret', (select valor from ciya.secrets where clave='ciya_worker_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000)
    \$job\$)" >/dev/null
  printf '%s\n' 'Trabajador configurado: secreto rotado, función actualizada y cron cada minuto.'
fi

printf '%s\n' '== Trabajos de correo =='
read_query "select jobname, schedule, active from cron.job order by jobname" || true
printf '%s\n' '== Secreto del trabajador =='
read_query "select clave, length(valor) as caracteres from ciya.secrets where clave='ciya_worker_secret'" || true
printf '%s\n' '== Secretos de la función =='
"${cli[@]}" secrets list "$remote" --agent=no 2>/dev/null | grep -E 'CIYA_WORKER_SECRET|SMTP_|BREVO_API_KEY|CIYA_SENDER_EMAIL' || printf '%s\n' 'sin secretos de correo configurados'
printf '%s\n' '== Cola de comprobantes =='
read_query "select status, count(*) from ciya.receipts group by status order by status" || true
