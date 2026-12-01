begin;

create function public.ciya_seal_reception(request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  prior ciya.requests%rowtype;
  result constant jsonb := '{"sealed":true}'::jsonb;
begin
  perform ciya.require_role('escenario');
  if request_id is null then raise exception 'Solicitud de cierre no válida.'; end if;

  perform pg_advisory_xact_lock(hashtextextended(request_id::text,2026));
  select * into prior from ciya.requests where id=request_id;
  if found then
    if prior.owner is distinct from auth.uid() or prior.action <> 'seal_reception' then
      raise exception 'La solicitud ya fue usada para otra operación.';
    end if;
    return prior.result;
  end if;

  -- El registro, el cierre y los giros comparten el bloqueo del evento.
  perform 1 from ciya.event where singleton for update;
  update ciya.event set snapshot=ciya.snapshot(clock_timestamp()) where singleton and snapshot is null;
  insert into ciya.requests values (request_id,auth.uid(),'seal_reception','{}'::jsonb,result);
  return result;
end $$;

revoke all on function public.ciya_seal_reception(uuid) from public, anon, authenticated;
grant execute on function public.ciya_seal_reception(uuid) to authenticated;

create or replace function public.ciya_reopen_reception(expected_sealed_at timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current_snapshot jsonb;
begin
  if not exists (select 1 from ciya.roles where user_id=auth.uid() and panel in ('recepcion','escenario')) then
    raise exception 'La cuenta no tiene acceso a este panel.' using errcode = '42501';
  end if;
  if expected_sealed_at is null then
    raise exception 'Actualiza el estado de Recepción antes de reabrirla.';
  end if;

  select snapshot into current_snapshot from ciya.event where singleton for update;
  if current_snapshot is not null then
    if (current_snapshot->>'sealedAt')::timestamptz is distinct from expected_sealed_at then
      raise exception 'El cierre cambió en otra mesa. Revisa el estado actual e inténtalo de nuevo.';
    end if;
    update ciya.event set snapshot=null where singleton;
  end if;

  return jsonb_build_object('sealed',false);
end $$;

commit;
