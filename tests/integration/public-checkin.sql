\set ON_ERROR_STOP on
begin;

do $$
declare
  receptionist uuid := gen_random_uuid();
  request_key uuid := gen_random_uuid();
  payload jsonb := '{"cedula":"0920260990","nombre":"Ana María Muñoz","email":"ANA-ACREDITACION@example.invalid",
    "carrera":"sistemas","ciclo":"ciclo3","confirmed":true}';
  invalid jsonb;
  result jsonb;
  student uuid;
begin
  insert into auth.users(id,email) values (receptionist,'recepcion-acreditacion@example.invalid');
  insert into ciya.roles values (receptionist,'recepcion');
  insert into ciya.attendees(cedula) values ('0920260990') returning id into student;

  perform set_config('request.jwt.claim.sub','',true);
  set local role anon;
  for invalid in select value from jsonb_array_elements('[
    {"cedula":"09202609900"},
    {"nombre":"Nombre 12"},
    {"email":"sin-dominio"},
    {"email":"<incorrecto>@example.invalid"},
    {"carrera":"carrera-invalida"},
    {"ciclo":"ciclo9"},
    {"confirmed":false},
    {"wall":"Mensaje sin confirmar"}
  ]'::jsonb) loop
    begin
      perform public.ciya_public_checkin(payload || invalid, gen_random_uuid());
      raise exception 'Se aceptaron datos inválidos.';
    exception when raise_exception then
      if sqlerrm = 'Se aceptaron datos inválidos.' then raise; end if;
    end;
  end loop;

  result := public.ciya_public_checkin(payload, request_key);
  if result is distinct from '{"registered":true}'::jsonb
    or public.ciya_public_checkin(payload, request_key) is distinct from result then
    raise exception 'La acreditación pública debe confirmar el registro y admitir reintentos.';
  end if;
  begin
    perform public.ciya_public_checkin(payload || '{"nombre":"Nombre cambiado"}'::jsonb, request_key);
    raise exception 'El reintento permitió cambiar los datos.';
  exception when raise_exception then
    if sqlerrm not like 'La solicitud ya fue usada%' then raise; end if;
  end;
  for invalid in select value from jsonb_array_elements('[
    {"email":"otra-acreditacion@example.invalid"},
    {"cedula":"0920260991"}
  ]'::jsonb) loop
    begin
      perform public.ciya_public_checkin(payload || invalid, gen_random_uuid());
      raise exception 'Se aceptaron datos duplicados.';
    exception when raise_exception then
      if sqlerrm not like 'La cédula o el correo ya están registrados%' then raise; end if;
    end;
  end loop;
  begin
    perform public.ciya_write('wall', '{"cedula":"0920260990","wall":"Soy un mensaje"}', gen_random_uuid());
    raise exception 'El Portal pudo confirmar un mensaje del Muro.';
  exception when insufficient_privilege then null;
  end;
  reset role;

  if not exists(select 1 from ciya.attendees where id=student and checked_in_at is not null
      and nombre='Ana María Muñoz' and email='ana-acreditacion@example.invalid' and carrera='sistemas'
      and ciclo='ciclo3' and wall_message is null)
    or (select count(*) from ciya.receipts where attendee=student) <> 1
    or exists(select 1 from ciya.tickets where attendee=student) then
    raise exception 'La acreditación debe completar la ficha, generar un solo comprobante y reservar el boleto base al Muro.';
  end if;

  perform set_config('request.jwt.claim.sub',receptionist::text,true);
  if not (public.ciya_reception_search('0920260990') @> '[{"cedula":"0920260990"}]') then
    raise exception 'Recepción no encontró la nueva acreditación.';
  end if;
  result := public.ciya_write('wall',
    '{"cedula":"0920260990","wall":"Un mensaje de empatía","previous_wall":null}',gen_random_uuid());
  if (select count(*) from ciya.tickets where attendee=student) <> 1 or not result ? 'receipt'
    or (select count(*) from ciya.receipts where attendee=student) <> 1 then
    raise exception 'El primer mensaje confirmado debe asignar un boleto base sin generar otro correo.';
  end if;
  perform public.ciya_write('seal','{}',gen_random_uuid());
  perform set_config('request.jwt.claim.sub','',true);
  set local role anon;
  begin
    perform public.ciya_public_checkin(payload ||
      '{"cedula":"0920260992","email":"acreditacion-cerrada@example.invalid"}'::jsonb, gen_random_uuid());
    raise exception 'Se pudo acreditar después del sellado.';
  exception when raise_exception then
    if sqlerrm not like 'Recepción está sellada%' then raise; end if;
  end;
  reset role;
end $$;

rollback;
