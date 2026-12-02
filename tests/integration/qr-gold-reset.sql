\set ON_ERROR_STOP on
begin;

-- Run against a disposable database with the CIYA migrations applied.
do $$
declare
  staff_id uuid := gen_random_uuid();
  operator_id uuid := gen_random_uuid();
  first_request uuid := gen_random_uuid();
  wall_request uuid := gen_random_uuid();
  scan_a uuid := gen_random_uuid();
  scan_b uuid := gen_random_uuid();
  secret_a uuid := (select secret from ciya.gold where slot=1);
  secret_b uuid := (select secret from ciya.gold where slot=2);
  secret_c uuid := (select secret from ciya.gold where slot=3);
  payload_a jsonb;
  visible_payload jsonb;
  response_a jsonb;
  response_b jsonb;
  new_response jsonb;
  new_code text;
  claimed_ticket text;
  wall_payload jsonb := '{"cedula":"0000000111","wall":"Ensayo","previous_wall":null}';
  wall_tickets jsonb;
  pending_receipt uuid;
  sent_receipt uuid;
  reset_result jsonb;
  revision_a text;
  revision_c text;
begin
  if exists (select 1 from ciya.attendees)
    or exists (select 1 from ciya.gold_keys)
    or exists (select 1 from ciya.event where snapshot is not null) then
    raise exception 'La prueba requiere una base de ensayo recién migrada.';
  end if;

  if has_function_privilege('anon', 'public.ciya_gold_test_reset_slot(integer,text)', 'EXECUTE')
    or has_function_privilege('anon', 'public.ciya_redeem_gold(jsonb,uuid)', 'EXECUTE') then
    raise exception 'El canje o el reinicio quedó expuesto a anónimos.';
  end if;
  if ciya.ticket_code(1000001::bigint) is distinct from 'CIYA-2026-1000001'
    or ciya.ticket_code('CIYA-0000000000001000001') is distinct from 'CIYA-2026-1000001' then
    raise exception 'El formato corto trunca los consecutivos de más de seis dígitos.';
  end if;
  insert into auth.users(id,email) values (staff_id,'admin@example.invalid'), (operator_id,'recepcion@example.invalid');
  insert into ciya.roles values (staff_id,'admin'),(staff_id,'recepcion'),(staff_id,'escenario'),
    (operator_id,'recepcion');
  perform set_config('request.jwt.claim.sub',operator_id::text,true);
  begin
    perform public.ciya_gold_test_reset_slot(null,null);
    raise exception 'Recepción pudo consultar la acción de administración.';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',staff_id::text,true);
  if (public.ciya_gold_test_reset_slot(null,null)->>'enabled')::boolean is distinct from true then
    raise exception 'La migración 0017 debe habilitar la corrección de canjes.';
  end if;
  perform public.ciya_write('checkin',
    '{"cedula":"0000000111","nombre":"Ensayo A","email":"a@example.invalid","carrera":"sistemas","ciclo":"ciclo4","confirmed":true}',gen_random_uuid());
  perform public.ciya_write('checkin',
    '{"cedula":"0000000222","nombre":"Ensayo B","email":"b@example.invalid","carrera":"sistemas","ciclo":"ciclo5","wall":"Ensayo","confirmed":true}',gen_random_uuid());
  -- Boletos de una donación individual registrada antes del cambio a cursos.
  perform ciya.issue(id,'donation:' || gen_random_uuid(),2)
  from ciya.attendees where cedula='0000000111';
  payload_a := jsonb_build_object('cedula','0000000111','confirmed',true,
    'code',public.ciya_gold(secret_a,scan_a)->>'code');
  if coalesce(payload_a->>'code','') !~ '^CIYA-ORO-01-[A-F0-9]{10}$'
    or public.ciya_gold(secret_a,scan_a)->>'code' is distinct from payload_a->>'code'
    or public.ciya_gold(secret_a,scan_b) is distinct from '{"status":"scanned"}'::jsonb then
    raise exception 'Solo el dispositivo que reservó el QR debe recuperar su clave aleatoria.';
  end if;
  begin
    perform public.ciya_write('redeem',payload_a || '{"code":"CIYA-ORO-01"}',gen_random_uuid());
    raise exception 'El prefijo predecible todavía permite canjear.';
  exception when raise_exception then
    if sqlerrm not like '%inválida o vencida%' then raise; end if;
  end;
  visible_payload := payload_a || jsonb_build_object('code',right(payload_a->>'code',10));
  response_a := public.ciya_redeem_gold(visible_payload,first_request);
  claimed_ticket := public.ciya_read('recepcion') #>> '{qrClaims,0,primer_boleto}';
  if claimed_ticket is null or not (response_a->'tickets') ? claimed_ticket
    or response_a->>'gold_slot' is distinct from '1'
    or public.ciya_redeem_gold(payload_a,first_request) is distinct from response_a then
    raise exception 'Recepción no recibió el identificador del canje vigente.';
  end if;
  response_b := public.ciya_write('redeem',jsonb_build_object('cedula','0000000222','confirmed',true,
    'code',public.ciya_gold(secret_b,scan_b)->>'code'),gen_random_uuid());
  wall_tickets := public.ciya_write('wall',wall_payload,wall_request) #> '{receipt,tickets}';
  if (select count(*) from ciya.receipts) <> 2
    or jsonb_array_length(response_a->'tickets') is distinct from 5
    or jsonb_array_length(wall_tickets) is distinct from 6 then
    raise exception 'Solo se debe encolar correo al acreditar y el comprobante en pantalla debe incluir todos los boletos.';
  end if;
  revision_a := public.ciya_gold_test_reset_slot(null,null) #>> '{slots,0,revision}';
  update ciya.event set gold_test_reset_enabled=false where singleton;
  begin
    perform public.ciya_gold_test_reset_slot(1,revision_a);
    raise exception 'El reinicio se ejecutó con la corrección de canjes desactivada.';
  exception when raise_exception then
    if sqlerrm not like '%desactivada%' then raise; end if;
  end;
  update ciya.event set gold_test_reset_enabled=true where singleton;
  begin
    perform public.ciya_gold_test_reset_slot(1,'revision-anterior');
    raise exception 'Se aceptó una revisión obsoleta.';
  exception when serialization_failure then null;
  end;
  -- Simula un comprobante anterior que incluía los boletos del canje.
  insert into ciya.receipts(attendee,email,nombre,tickets,status)
    select winner,'a@example.invalid','Ensayo A',wall_tickets,'sending' from ciya.gold where slot=1
    returning id into sent_receipt;
  begin
    perform public.ciya_gold_test_reset_slot(1,revision_a);
    raise exception 'Se reinició con un comprobante en envío.';
  exception when raise_exception then
    if sqlerrm not like '%en proceso de envío%' then raise; end if;
  end;
  update ciya.receipts set status='accepted' where id=sent_receipt;

  insert into ciya.receipts(attendee,email,nombre,tickets)
    select winner,'a@example.invalid','Ensayo A',wall_tickets || (
      select jsonb_agg('CIYA-' || to_char(id,'FM0000000000000000000')) from ciya.tickets where source='gold:1'
    ) from ciya.gold where slot=1 returning id into pending_receipt;
  reset_result := public.ciya_gold_test_reset_slot(1,revision_a);
  if (reset_result->>'tickets_removed')::int is distinct from 3
    or reset_result #>> '{slots,0,status}' is distinct from 'available'
    or reset_result #>> '{slots,1,status}' is distinct from 'claimed'
    or public.ciya_read('recepcion') #>> '{qrClaims,0,canjeado}' is distinct from 'false'
    or (select count(*) from ciya.receipts) <> 4
    or (select tickets from ciya.receipts where id=sent_receipt) is distinct from wall_tickets
    or (select tickets from ciya.receipts where id=pending_receipt) is distinct from
      ciya.ticket_list((select id from ciya.attendees where cedula='0000000111'))
    or public.ciya_write('wall',wall_payload,wall_request) #> '{receipt,tickets}' is distinct from
      ciya.ticket_list((select id from ciya.attendees where cedula='0000000111'))
    or response_b->'tickets' is distinct from ciya.ticket_list((select winner from ciya.gold where slot=2)) then
    raise exception 'El reinicio cambió datos ajenos o dejó boletos revocados en comprobantes pendientes.';
  end if;

  begin
    perform public.ciya_write('redeem',payload_a,gen_random_uuid());
    raise exception 'El código sigue activo antes del escaneo.';
  exception when raise_exception then
    if sqlerrm not like '%inválida o vencida%' then raise; end if;
  end;
  new_code := public.ciya_gold(secret_a,scan_b)->>'code';
  if coalesce(new_code,'') !~ '^CIYA-ORO-01-[A-F0-9]{10}$'
    or new_code = payload_a->>'code'
    or public.ciya_redeem_gold(visible_payload,first_request)->>'revoked' is distinct from 'true'
    or jsonb_array_length(public.ciya_redeem_gold(visible_payload,first_request)->'tickets') is distinct from 2
    or exists (select 1 from ciya.tickets where source='gold:1') then
    raise exception 'El reintento anterior sigue funcionando o el QR no admite otro escaneo.';
  end if;
  begin
    perform public.ciya_redeem_gold(visible_payload,gen_random_uuid());
    raise exception 'Una captura anterior sirve después de una nueva reserva.';
  exception when raise_exception then
    if sqlerrm not like '%inválida o vencida%' then raise; end if;
  end;
  new_response := public.ciya_redeem_gold(payload_a || jsonb_build_object('code',right(new_code,10)),gen_random_uuid());
  if (select count(*) from ciya.tickets where source in ('gold:1','gold:2')) <> 6
    or (select count(*) from ciya.tickets where source like 'wall:%' or source like 'donation:%') <> 4 then
    raise exception 'El siguiente canje no generó exactamente tres boletos nuevos.';
  end if;
  if (new_response->'tickets') ? claimed_ticket
    or public.ciya_read('recepcion') #>> '{qrClaims,0,primer_boleto}' is not distinct from claimed_ticket then
    raise exception 'Recepción no puede distinguir el nuevo canje del anterior.';
  end if;

  perform public.ciya_gold(secret_c,scan_a);
  revision_c := public.ciya_gold_test_reset_slot(null,null) #>> '{slots,2,revision}';
  if (public.ciya_gold_test_reset_slot(3,revision_c)->>'tickets_removed')::int is distinct from 0
    or public.ciya_gold(secret_c,scan_b)->>'status' is distinct from 'available' then
    raise exception 'No se liberó la reserva sin canje.';
  end if;
  perform public.ciya_write('seal','{}',gen_random_uuid());
  begin
    perform public.ciya_gold_test_reset_slot(3,revision_c);
    raise exception 'Se modificó un QR tras sellar la recepción.';
  exception when raise_exception then
    if sqlerrm not like '%Recepción sellada%' then raise; end if;
  end;
end $$;

rollback;
