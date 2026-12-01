\set ON_ERROR_STOP on
begin;

-- Run against a disposable database with the CIYA migrations applied.
do $$
declare
  receptionist uuid := gen_random_uuid();
  administrator uuid := gen_random_uuid();
  existing_person uuid;
  donation_request uuid := gen_random_uuid();
  checkin_payload jsonb := '{"cedula":"0920260001","nombre":"Óscar Muñoz","email":"oscar@example.invalid",
    "carrera":"hidraulica","ciclo":"ciclo4","confirmed":true}';
  gift jsonb := '{"cedula":"0920260001","tipo":"juguete","cantidad":1,"carrera":"hidraulica","confirmed":true}';
  expected_match jsonb := '[{"cedula":"0920260001","nombre":"Óscar Muñoz","carrera":"hidraulica","ciclo":"ciclo4"}]';
  response jsonb;
begin
  if has_function_privilege('anon', 'public.ciya_reception_search(text)', 'EXECUTE')
    or has_function_privilege('anon', 'public.ciya_reception_donation_history(text)', 'EXECUTE') then
    raise exception 'Las consultas de recepción quedaron expuestas a anónimos.';
  end if;
  insert into auth.users(id,email) values
    (receptionist,'recepcion-donaciones@example.invalid'), (administrator,'admin-donaciones@example.invalid');
  insert into ciya.roles values (receptionist,'recepcion'), (administrator,'admin');

  perform set_config('request.jwt.claim.sub',administrator::text,true);
  begin
    perform public.ciya_reception_search('092');
    raise exception 'Una cuenta sin Recepción pudo buscar estudiantes.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ciya_reception_donation_history('0920260001');
    raise exception 'Una cuenta sin Recepción pudo consultar aportes.';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',receptionist::text,true);
  begin
    perform public.ciya_write('donate',gift,donation_request);
    raise exception 'Se aceptó donar antes de acreditar.';
  exception when raise_exception then
    if sqlerrm not like 'Primero hay que acreditar%' then raise; end if;
  end;
  if exists (select 1 from ciya.attendees where cedula='0920260001') then
    raise exception 'Se creó un asistente al intentar donar.';
  end if;

  insert into ciya.attendees(cedula,nombre) values ('0920260001','Óscar Muñoz') returning id into existing_person;
  insert into ciya.donations(attendee,carrera,tipo,cantidad) values (existing_person,'hidraulica','juguete',2);
  if public.ciya_reception_search('oscar') <> '[]'::jsonb
    or public.ciya_reception_search('0920260001') <> '[]'::jsonb
    or public.ciya_reception_donation_history('0920260001') <> '[{"tipo":"juguete","carrera":"hidraulica","cantidad":2}]'::jsonb then
    raise exception 'El registro anterior debe aparecer en el historial y quedar fuera de las coincidencias.';
  end if;
  begin
    perform public.ciya_write('donate',gift,donation_request);
    raise exception 'Se aceptó donar con una ficha anterior sin acreditar.';
  exception when raise_exception then
    if sqlerrm not like 'Primero hay que acreditar%' then raise; end if;
  end;
  begin
    perform public.ciya_write('checkin',checkin_payload || jsonb_build_object('donation',gift),gen_random_uuid());
    raise exception 'Un formulario anterior pudo acreditar y donar en la misma solicitud.';
  exception when raise_exception then
    if sqlerrm not like 'Registra la donación desde Donar%' then raise; end if;
  end;
  if exists (select 1 from ciya.attendees where id=existing_person and checked_in_at is not null) then
    raise exception 'La solicitud combinada acreditó al estudiante parcialmente.';
  end if;

  perform public.ciya_write('checkin',checkin_payload,gen_random_uuid());
  if public.ciya_reception_search('OSCAR munoz') <> expected_match
    or public.ciya_reception_search('0920260') <> expected_match
    or public.ciya_reception_search('0920260001') <> expected_match
    or public.ciya_reception_search('0') <> expected_match
    or public.ciya_reception_search('Ó') <> expected_match
    or public.ciya_reception_search(' ') <> '[]'::jsonb then
    raise exception 'La búsqueda no devolvió las coincidencias esperadas.';
  end if;
  begin
    perform public.ciya_write('donate',gift || '{"cedula":"09202600010"}'::jsonb,donation_request);
    raise exception 'Se aceptó donar con una cédula truncada.';
  exception when raise_exception then
    if sqlerrm <> 'La cédula debe tener 10 dígitos.' then raise; end if;
  end;
  response := public.ciya_write('donate',gift,donation_request);
  if jsonb_array_length(response->'tickets') is distinct from 2
    or public.ciya_write('donate',gift,donation_request) is distinct from response
    or public.ciya_reception_donation_history('0920260001') <> '[{"tipo":"juguete","carrera":"hidraulica","cantidad":3}]'::jsonb
    or (select count(*) from ciya.donations where attendee=existing_person) <> 2 then
    raise exception 'La donación acreditada no conservó los boletos, el historial o la idempotencia.';
  end if;
end $$;

rollback;
