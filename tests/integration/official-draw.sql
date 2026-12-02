\set ON_ERROR_STOP on
begin;

do $$
declare
  operator_id uuid := gen_random_uuid();
  receptionist uuid := gen_random_uuid();
  draw_state jsonb;
  started jsonb;
  next_draw jsonb;
  first_person text;
  winner text;
  revision bigint;
  student integer;
begin
  if has_function_privilege('anon','public.ciya_official_draw(text,bigint,text)','EXECUTE') then
    raise exception 'El sorteo oficial está disponible para usuarios anónimos.';
  end if;
  insert into auth.users(id,email) values
    (operator_id,'escenario-sorteo@example.invalid'),(receptionist,'recepcion-sorteo@example.invalid');
  insert into ciya.roles values (operator_id,'escenario'),(operator_id,'recepcion'),(receptionist,'recepcion');
  perform set_config('request.jwt.claim.sub',receptionist::text,true);
  begin
    perform public.ciya_official_draw('start',0,'Premio');
    raise exception 'Una cuenta de Recepción pudo girar la ruleta.';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',operator_id::text,true);
  revision := (public.ciya_read('escenario')->'officialDraw'->>'revision')::bigint;
  begin
    perform public.ciya_official_draw('start',revision,'Premio');
    raise exception 'Se inició un giro con Recepción abierta.';
  exception when raise_exception then
    if sqlerrm <> 'Cierra Recepción Solidaria para cargar los boletos oficiales.' then raise; end if;
  end;

  for student in 1..3 loop
    perform public.ciya_write('checkin',jsonb_build_object(
      'cedula','092026009' || student,'nombre','Participante ' || student,
      'email','sorteo-'||student||'@example.invalid','carrera','sistemas',
      'ciclo','ciclo1','confirmed',true,'wall','Buenas fiestas'),gen_random_uuid());
  end loop;
  -- Boletos de una donación individual registrada antes del cambio a cursos.
  perform ciya.issue(id,'donation:' || gen_random_uuid(),2)
  from ciya.attendees where cedula='0920260091';
  perform public.ciya_write('seal','{}',gen_random_uuid());
  draw_state := public.ciya_read('escenario')->'officialDraw';
  revision := (draw_state->>'revision')::bigint;
  if public.ciya_read('public') ? 'officialDraw' then raise exception 'El historial es público.'; end if;
  started := public.ciya_official_draw('start',revision,'Canasta')->'officialDraw';
  if started->'current'->>'premio' <> 'Canasta' or started->'wheel'->>'total' <> '5'
    or public.ciya_official_draw('start',revision,'Otro premio')->'officialDraw' is distinct from started
    or public.ciya_read('escenario')->'officialDraw' is distinct from started then
    raise exception 'El giro no se guarda o un segundo operador lo pudo reemplazar.';
  end if;

  first_person := started->'current'->>'person';
  update ciya.event set official_draw=jsonb_set(official_draw,'{current,revealAt}','0') where singleton;
  draw_state := public.ciya_official_draw('advance',(started->>'revision')::bigint)->'officialDraw';
  if draw_state->'current'->>'expiresAt' is null then raise exception 'No se habilitó la comparecencia.'; end if;
  next_draw := public.ciya_official_draw('absent',(draw_state->>'revision')::bigint)->'officialDraw';
  winner := next_draw->'current'->>'person';
  if winner is null or winner=first_person or next_draw->'current'->>'premio' <> 'Canasta'
    or next_draw->'history'->0->>'estado' <> 'ausente' then
    raise exception 'El giro por ausencia no respetó la exclusión o el premio.';
  end if;

  update ciya.event set official_draw=jsonb_set(official_draw,'{current,revealAt}','0') where singleton;
  draw_state := public.ciya_official_draw('advance',(next_draw->>'revision')::bigint)->'officialDraw';
  perform public.ciya_reopen_reception((public.ciya_read('recepcion')->>'sealedAt')::timestamptz);
  draw_state := public.ciya_read('escenario')->'officialDraw';
  draw_state := public.ciya_official_draw('delivered',(draw_state->>'revision')::bigint)->'officialDraw';
  if draw_state->'lastWinner'->>'person' is distinct from winner
    or draw_state->'history'->1->>'estado' <> 'entregado' then
    raise exception 'No se pudo resolver el premio durante la reapertura.';
  end if;

  perform public.ciya_write('seal','{}',gen_random_uuid());
  draw_state := public.ciya_read('escenario')->'officialDraw';
  draw_state := public.ciya_official_draw('start',(draw_state->>'revision')::bigint,'Segundo premio')->'officialDraw';
  if draw_state->'current'->>'person'=winner or draw_state->'current'->>'premio' <> 'Segundo premio'
    or jsonb_array_length(draw_state->'history') <> 2 then
    raise exception 'Se perdió el historial o se repitió un ganador al volver a cerrar.';
  end if;

  update ciya.event set official_draw=jsonb_set(official_draw,'{current,expiresAt}','0') where singleton;
  draw_state := public.ciya_official_draw('advance',(draw_state->>'revision')::bigint)->'officialDraw';
  if draw_state->'history'->2->>'estado' <> 'sin comparecencia' then
    raise exception 'Los 45 segundos de comparecencia no habilitaron otro giro.';
  end if;
end $$;

rollback;
