\set ON_ERROR_STOP on
begin;

do $$
declare
  receptionist uuid := gen_random_uuid();
  outsider uuid := gen_random_uuid();
  document_number constant text := '0920260880';
  first_submission uuid := gen_random_uuid();
  correction uuid := gen_random_uuid();
  rejected uuid := gen_random_uuid();
  legacy_submission uuid := gen_random_uuid();
  later_submission uuid := gen_random_uuid();
  initial_payload jsonb := jsonb_build_object('message','Compartimos la Navidad','cedula',document_number);
  review jsonb;
  review_request uuid := gen_random_uuid();
  result jsonb;
  exported jsonb;
  student uuid;
begin
  if has_function_privilege('anon','public.ciya_wall_review(jsonb,uuid)','EXECUTE')
    or has_function_privilege('anon','public.ciya_reception_wall_export()','EXECUTE')
    or has_function_privilege('authenticated','ciya.read_panel(text)','EXECUTE') then
    raise exception 'Las funciones privadas del Muro quedaron expuestas.';
  end if;

  insert into auth.users(id,email) values (receptionist,'revision-muro@example.invalid'), (outsider,'otro-muro@example.invalid');
  insert into ciya.roles values (receptionist,'recepcion'),(outsider,'admin');
  perform set_config('request.jwt.claim.sub',receptionist::text,true);
  perform public.ciya_write('checkin',jsonb_build_object('cedula',document_number,'nombre','Ana Ensayo',
    'email','publico-muro@example.invalid','carrera','sistemas','ciclo','ciclo3','confirmed',true),gen_random_uuid());
  select id into strict student from ciya.attendees where cedula=document_number;
  insert into ciya.attendees(cedula) values ('0920260881');
  insert into ciya.wall_submissions(id,message,status) values
    (legacy_submission,'Envío anterior sin cédula','pending'),
    (gen_random_uuid(),'Publicación anterior sin cédula','approved');

  perform set_config('request.jwt.claim.sub','',true);
  set local role anon;
  if public.ciya_wall_submit(initial_payload,first_submission) is distinct from '{"submitted":true}'::jsonb
    or public.ciya_wall_submit(initial_payload,first_submission) is distinct from '{"submitted":true}'::jsonb then
    raise exception 'El Portal no pudo enviar el mensaje ni confirmar un reintento.';
  end if;
  perform public.ciya_wall_submit(initial_payload || '{"message":"Mensaje descartado"}',rejected);
  begin
    perform public.ciya_wall_submit('{"message":"Un mensaje sin cédula"}',gen_random_uuid());
    raise exception 'Se admitió un mensaje sin cédula.';
  exception when raise_exception then
    if sqlerrm <> 'Ingresa tu cédula de 10 dígitos.' then raise; end if;
  end;
  begin
    perform public.ciya_wall_submit(initial_payload || '{"cedula":"0920260881"}',gen_random_uuid());
    raise exception 'Se admitió un mensaje sin acreditación.';
  exception when raise_exception then
    if sqlerrm <> 'Acredita tu ingreso antes de enviar un mensaje al Muro.' then raise; end if;
  end;
  begin
    perform public.ciya_wall_submit(initial_payload || '{"cedula":"0920260882"}',gen_random_uuid());
    raise exception 'Se admitió una cédula inexistente.';
  exception when raise_exception then
    if sqlerrm <> 'Acredita tu ingreso antes de enviar un mensaje al Muro.' then raise; end if;
  end;
  begin
    perform public.ciya_wall_submit('{"message":"   "}',gen_random_uuid());
    raise exception 'Se admitió un mensaje vacío.';
  exception when raise_exception then
    if sqlerrm not like 'Escribe un mensaje%' then raise; end if;
  end;
  reset role;
  if exists(select 1 from ciya.tickets where attendee=student)
    or exists(select 1 from ciya.attendees where id=student and wall_message is not null) then
    raise exception 'El envío público modificó el registro o asignó un boleto sin revisión.';
  end if;

  perform set_config('request.jwt.claim.sub',outsider::text,true);
  begin
    perform public.ciya_wall_review(jsonb_build_object('id',first_submission,'decision','approve','verified',true),gen_random_uuid());
    raise exception 'Una cuenta sin permiso de Recepción pudo revisar el mensaje.';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.ciya_reception_wall_export();
    raise exception 'Una cuenta sin permiso de Recepción pudo exportar los mensajes.';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',receptionist::text,true);
  if jsonb_array_length(public.ciya_read('recepcion')->'wallPending') is distinct from 3
    or not (public.ciya_read('recepcion')->'wallPending') @>
      jsonb_build_array(jsonb_build_object('id',first_submission,'cedula',document_number,'accredited',true)) then
    raise exception 'Recepción no recibió todos los mensajes pendientes.';
  end if;
  if not (public.ciya_reception_wall_export() @> '[{"message":"Compartimos la Navidad","status":"pending"}]'::jsonb) then
    raise exception 'El reporte privado no incluyó el mensaje pendiente.';
  end if;
  review := jsonb_build_object('id',first_submission,'decision','approve','verified',true);
  result := public.ciya_wall_review(review,review_request);
  if result->>'status' is distinct from 'approved'
    or jsonb_array_length(result #> '{receipt,tickets}') is distinct from 1
    or public.ciya_wall_review(review,review_request) is distinct from result
    or public.ciya_reception_wall(document_number)->>'message' is distinct from 'Compartimos la Navidad' then
    raise exception 'La aprobación verificada no guardó el mensaje o no asignó exactamente un boleto.';
  end if;

  perform public.ciya_wall_submit(initial_payload || '{"message":"Compartimos para ayudar"}',correction);
  if public.ciya_reception_wall(document_number)->>'message' is distinct from 'Compartimos la Navidad' then
    raise exception 'La corrección sustituyó el mensaje antes de revisarse.';
  end if;
  result := public.ciya_wall_review(review || jsonb_build_object('id',correction),gen_random_uuid());
  if result ? 'receipt' or (select count(*) from ciya.tickets where attendee=student) <> 1
    or public.ciya_reception_wall(document_number)->>'message' is distinct from 'Compartimos para ayudar' then
    raise exception 'La corrección no reemplazó el mensaje vigente o duplicó el boleto.';
  end if;

  perform public.ciya_wall_review(jsonb_build_object('id',rejected,'decision','reject','verified',false),gen_random_uuid());
  begin
    perform public.ciya_wall_review(jsonb_build_object('id',legacy_submission,'decision','approve','verified',false),gen_random_uuid());
    raise exception 'Se publicó un envío anterior sin cédula.';
  exception when raise_exception then
    if sqlerrm <> 'Solo se pueden aprobar mensajes de personas acreditadas.' then raise; end if;
  end;
  perform public.ciya_wall_review(jsonb_build_object('id',legacy_submission,'decision','reject','verified',false),gen_random_uuid());
  if public.ciya_read('recepcion')->'wallPending' is distinct from '[]'::jsonb
    or (select count(*) from ciya.receipts where attendee=student) <> 1 then
    raise exception 'La revisión dejó mensajes en la cola o encoló otro correo.';
  end if;

  perform public.ciya_write('seal','{}',gen_random_uuid());
  perform public.ciya_wall_submit(initial_payload || '{"message":"Enviado después del cierre"}',later_submission);
  begin
    perform public.ciya_wall_review(review || jsonb_build_object('id',later_submission),gen_random_uuid());
    raise exception 'Se permitió confirmar un boleto después del cierre.';
  exception when raise_exception then
    if sqlerrm not like 'Recepción está sellada.%' then raise; end if;
  end;
  perform public.ciya_wall_review(review || jsonb_build_object('id',later_submission,'verified',false),gen_random_uuid());
  insert into ciya.attendees(cedula,nombre,wall_message)
  values ('0920260883','Registro anterior','Escrito antes de la revisión');

  exported := public.ciya_reception_wall_export();
  if jsonb_array_length(exported) <> 7
    or not (exported @> '[
      {"message":"Compartimos la Navidad","status":"superseded"},
      {"message":"Compartimos para ayudar","status":"approved","nombre":"Ana Ensayo","carrera":"Sistemas y Software","ciclo":"ciclo3"},
      {"message":"Mensaje descartado","status":"rejected"},
      {"message":"Envío anterior sin cédula","status":"rejected"},
      {"message":"Publicación anterior sin cédula","status":"approved"},
      {"message":"Enviado después del cierre","status":"approved"},
      {"message":"Escrito antes de la revisión","status":"saved"}
    ]'::jsonb) then
    raise exception 'El reporte privado no incluyó todos los mensajes o los duplicó.';
  end if;
  if public.ciya_read('public') ?| array['wallApproved','wallPending']
    or public.ciya_read('public')::text like '%Compartimos para ayudar%' then
    raise exception 'La lectura pública devolvió mensajes del Muro.';
  end if;
end $$;

rollback;
