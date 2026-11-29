begin;

-- Almacén de secretos que necesita la base de datos (el trabajador de correo).
-- Los valores no se versionan: se cargan en cada entorno con
-- scripts/setup-mail-worker.sh y nunca salen de la base.
create table if not exists ciya.secrets (
  clave text primary key,
  valor text not null,
  creado timestamptz not null default now()
);

revoke all on ciya.secrets from public, anon, authenticated, service_role;

comment on table ciya.secrets is
  'Valores que solo consulta la base (pg_cron/pg_net); no son accesibles por PostgREST.';

commit;
