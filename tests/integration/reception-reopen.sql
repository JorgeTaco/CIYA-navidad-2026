\set ON_ERROR_STOP on
begin;

do $$
declare
  staff uuid := gen_random_uuid();
  stage_operator uuid := gen_random_uuid();
  other_account uuid := gen_random_uuid();
  first_request uuid := gen_random_uuid();
  attendee_id uuid;
  original_tickets jsonb;
  first_seal timestamptz;
  latest_seal timestamptz;
  download jsonb;
  donation jsonb := '{"carrera":"sistemas","ciclo":"ciclo2","paralelo":"A","juguetes":1,"caramelos":0,"viveres":0}';
begin
  if has_function_privilege('anon','public.ciya_seal_reception(uuid)','EXECUTE')
    or has_function_privilege('anon','public.ciya_reopen_reception(timestamptz)','EXECUTE') then
    raise exception 'Un anónimo puede cambiar el cierre de Recepción.';
  end if;
  insert into auth.users(id,email) values
    (staff,'recepcion-reapertura@example.invalid'), (stage_operator,'escenario-reapertura@example.invalid'),
    (other_account,'admin-reapertura@example.invalid');
  insert into ciya.roles values (staff,'recepcion'), (stage_operator,'escenario'), (other_account,'admin');
  perform set_config('request.jwt.claim.sub',staff::text,true);

  perform public.ciya_write('checkin','{"cedula":"0920260030","nombre":"Ana Pérez","email":"ana-reapertura@example.invalid",
    "carrera":"sistemas","ciclo":"ciclo2","confirmed":true,"wall":"Buen equipo"}',gen_random_uuid());
  select id into strict attendee_id from ciya.attendees where cedula='0920260030';
  original_tickets := ciya.ticket_list(attendee_id);
  perform set_config('request.jwt.claim.sub',stage_operator::text,true);
  if public.ciya_seal_reception(first_request) <> '{"sealed":true}'::jsonb then
    raise exception 'Escenario no pudo sellar Recepción.';
  end if;
  first_seal := (public.ciya_read('escenario') #>> '{snapshot,sealedAt}')::timestamptz;
  perform set_config('request.jwt.claim.sub',staff::text,true);
  if first_seal is null or (public.ciya_read('recepcion')->>'sealedAt')::timestamptz is distinct from first_seal then
    raise exception 'Escenario y Recepción deben leer el mismo cierre.';
  end if;

  perform set_config('request.jwt.claim.sub',other_account::text,true);
  begin
    perform public.ciya_seal_reception(gen_random_uuid());
    raise exception 'Administración pudo sellar Recepción.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ciya_reopen_reception(first_seal);
    raise exception 'Administración pudo reabrir Recepción.';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',staff::text,true);

  begin
    perform public.ciya_write('donate',donation,gen_random_uuid());
    raise exception 'Se recibió una donación antes de reabrir.';
  exception when raise_exception then
    if sqlerrm <> 'Recepción sellada. El registro está cerrado.' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub',stage_operator::text,true);
  if public.ciya_reopen_reception(first_seal) <> '{"sealed":false}'::jsonb
    or public.ciya_reopen_reception(first_seal) <> '{"sealed":false}'::jsonb then
    raise exception 'La reapertura no admitió un reintento.';
  end if;
  perform public.ciya_seal_reception(first_request);
  if public.ciya_read('escenario')->'snapshot' <> 'null'::jsonb then
    raise exception 'Un reintento del cierre anterior volvió a sellar Recepción.';
  end if;
  begin
    perform public.ciya_write('donate',donation,gen_random_uuid());
    raise exception 'El rol de Escenario obtuvo permiso para registrar donaciones.';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',staff::text,true);
  if public.ciya_read('recepcion')->'sealed' <> 'false'::jsonb
    or public.ciya_read('recepcion')->'sealedAt' <> 'null'::jsonb
    or ciya.ticket_list(attendee_id) is distinct from original_tickets then
    raise exception 'La reapertura perdió los boletos o mantuvo el respaldo anterior.';
  end if;
  perform public.ciya_write('donate',donation,gen_random_uuid());
  perform set_config('request.jwt.claim.sub',stage_operator::text,true);
  perform public.ciya_seal_reception(gen_random_uuid());
  download := public.ciya_read('escenario')->'snapshot';
  latest_seal := (download->>'sealedAt')::timestamptz;
  if latest_seal is null or latest_seal <= first_seal or jsonb_array_length(download->'tickets') <> 1
    or not (download->'ranking' @> '[{"id":"sistemas","juguetes":1}]') then
    raise exception 'El nuevo cierre no conservó los boletos o el aporte del curso.';
  end if;
  begin
    perform public.ciya_reopen_reception(first_seal);
    raise exception 'Una solicitud obsoleta cambió un cierre más reciente.';
  exception when raise_exception then
    if sqlerrm not like 'El cierre cambió en otra mesa.%' then raise; end if;
  end;
  if public.ciya_read('escenario')->'snapshot' is distinct from download then
    raise exception 'Un intento obsoleto cambió el respaldo.';
  end if;
end $$;

rollback;
