\set ON_ERROR_STOP on
begin;

-- Run against a disposable database with the CIYA migrations applied.
do $$
declare
  receptionist uuid := gen_random_uuid();
  administrator uuid := gen_random_uuid();
  first_request uuid := gen_random_uuid();
  legacy_request uuid := gen_random_uuid();
  original text := E'Un saludo\npara todos.';
  corrected text := E'Un abrazo\npara todos.';
  first_message jsonb := jsonb_build_object('cedula','0920260002','wall',original,'previous_wall',null);
  edit_message jsonb := jsonb_build_object('cedula','0920260001','wall',corrected,'previous_wall',original);
  legacy_confirmation jsonb := jsonb_build_object('cedula','0920260003','wall',original,'confirmOnly',true);
  result jsonb;
  ticket jsonb;
  receipt_count bigint;
begin
  if has_function_privilege('anon','public.ciya_reception_wall(text)','EXECUTE') then
    raise exception 'La consulta del mensaje quedó expuesta a anónimos.';
  end if;
  insert into auth.users(id,email) values
    (receptionist,'recepcion-muro@example.invalid'), (administrator,'admin-muro@example.invalid');
  insert into ciya.roles values (receptionist,'recepcion'), (administrator,'admin');
  perform set_config('request.jwt.claim.sub',administrator::text,true);
  begin
    perform public.ciya_reception_wall('0920260001');
    raise exception 'Se permitió la lectura sin rol de Recepción.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ciya_write('wall',edit_message,gen_random_uuid());
    raise exception 'Se permitió la edición sin rol de Recepción.';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',receptionist::text,true);
  begin
    perform public.ciya_write('wall',first_message,first_request);
    raise exception 'Se aceptó el mensaje antes de acreditar.';
  exception when raise_exception then
    if sqlerrm <> 'Acredita al estudiante antes de guardar su mensaje.' then raise; end if;
  end;
  if exists (select 1 from ciya.attendees where cedula='0920260002') then
    raise exception 'Se creó un registro anticipado al intentar guardar el mensaje.';
  end if;

  result := public.ciya_write('checkin',jsonb_build_object('cedula','0920260001','nombre','María Pérez',
    'email','maria-muro@example.invalid','carrera','sistemas','ciclo','ciclo4','confirmed',true,'wall',original),gen_random_uuid());
  ticket := result->'tickets';
  result := public.ciya_write('checkin','{"cedula":"0920260002","nombre":"Mateo Pérez","email":"mateo-muro@example.invalid",
    "carrera":"sistemas","ciclo":"ciclo2","confirmed":true}',gen_random_uuid());
  if jsonb_array_length(ticket) is distinct from 1 or result->'tickets' <> '[]'::jsonb
    or public.ciya_reception_wall('0920260001')->>'message' is distinct from original
    or public.ciya_reception_wall('0920260002') <> '{"message":null}'::jsonb then
    raise exception 'La acreditación no aplicó la regla del boleto base o perdió el texto del Muro.';
  end if;

  receipt_count := (select count(*) from ciya.receipts);
  result := public.ciya_write('wall',edit_message,gen_random_uuid());
  if result->>'message' is distinct from corrected or result ? 'receipt'
    or ciya.ticket_list((select id from ciya.attendees where cedula='0920260001')) is distinct from ticket
    or (select count(*) from ciya.receipts) <> receipt_count then
    raise exception 'La edición alteró el boleto original o volvió a emitir el comprobante.';
  end if;
  begin
    perform public.ciya_write('wall',edit_message || '{"wall":"Versión obsoleta"}'::jsonb,gen_random_uuid());
    raise exception 'Una edición obsoleta pisó el texto guardado.';
  exception when raise_exception then
    if sqlerrm not like 'El mensaje cambió en otra mesa.%' then raise; end if;
  end;
  begin
    perform public.ciya_write('wall',first_message || jsonb_build_object('wall',E' \t\n'),gen_random_uuid());
    raise exception 'Se aceptó un mensaje vacío para emitir un boleto.';
  exception when raise_exception then
    if sqlerrm <> 'Escribe un mensaje de entre 1 y 140 caracteres.' then raise; end if;
  end;

  result := public.ciya_write('wall',first_message,first_request);
  if result->>'message' is distinct from original or jsonb_array_length(result #> '{receipt,tickets}') is distinct from 1
    or public.ciya_write('wall',first_message,first_request) is distinct from result
    or (select count(*) from ciya.receipts) <> receipt_count
    or public.ciya_reception_wall('0920260001')->>'message' is distinct from corrected then
    raise exception 'El primer mensaje posterior debe asignar exactamente un boleto sin generar otro correo.';
  end if;

  result := public.ciya_write('checkin','{"cedula":"0920260003","nombre":"María García","email":"legado@example.invalid",
    "carrera":"sistemas","ciclo":"ciclo2","confirmed":true}',gen_random_uuid());
  if result->>'id' is null or (select count(*) from ciya.receipts) <> receipt_count + 1 then
    raise exception 'Una acreditación nueva debe encolar el comprobante.';
  end if;
  result := public.ciya_write('checkin',legacy_confirmation,legacy_request);
  if (select count(*) from ciya.receipts) <> receipt_count + 1 then
    raise exception 'La confirmación del Muro de un cliente antiguo encoló otro correo.';
  end if;
  if result->>'correo' is distinct from 'false' or jsonb_array_length(result->'tickets') is distinct from 1
    or public.ciya_write('checkin',legacy_confirmation,legacy_request) is distinct from result then
    raise exception 'La confirmación del Muro debe devolver un boleto visible y admitir reintentos.';
  end if;

  perform public.ciya_write('seal','{}',gen_random_uuid());
  begin
    perform public.ciya_write('wall',edit_message || jsonb_build_object('previous_wall',corrected),gen_random_uuid());
    raise exception 'Se permitió editar el mensaje después del sellado.';
  exception when raise_exception then
    if sqlerrm not like 'Recepción sellada.%' then raise; end if;
  end;
end $$;

rollback;
