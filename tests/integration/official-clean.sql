\set ON_ERROR_STOP on
begin;

do $$
declare
  operator_id uuid := gen_random_uuid();
  receptionist uuid := gen_random_uuid();
  draw_state jsonb;
  revision bigint;
  student integer;
begin
  if has_function_privilege('anon','public.ciya_official_draw(text,bigint,text)','EXECUTE') then
    raise exception 'La limpieza de la ruleta está disponible para usuarios anónimos.';
  end if;

  insert into auth.users(id,email) values
    (operator_id,'escenario-limpieza@example.invalid'),(receptionist,'recepcion-limpieza@example.invalid');
  insert into ciya.roles values (operator_id,'escenario'),(operator_id,'recepcion'),(receptionist,'recepcion');
  perform set_config('request.jwt.claim.sub',operator_id::text,true);

  for student in 1..3 loop
    perform public.ciya_write('checkin',jsonb_build_object(
      'cedula','092026010' || student,'nombre','Participante ' || student,
      'email','limpieza-'||student||'@example.invalid','carrera','sistemas',
      'ciclo','ciclo1','confirmed',true,'wall','Buenas fiestas'),gen_random_uuid());
  end loop;
  perform public.ciya_write('seal','{}',gen_random_uuid());

  revision := (public.ciya_read('escenario')->'officialDraw'->>'revision')::bigint;
  perform set_config('request.jwt.claim.sub',receptionist::text,true);
  begin
    perform public.ciya_official_draw('clean',revision);
    raise exception 'Una cuenta de Recepción pudo limpiar la ruleta.';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',operator_id::text,true);
  revision := (public.ciya_read('escenario')->'officialDraw'->>'revision')::bigint;
  draw_state := public.ciya_official_draw('start',revision,'Canasta')->'officialDraw';
  update ciya.event set official_draw=jsonb_set(official_draw,'{current,revealAt}','0') where singleton;
  draw_state := public.ciya_official_draw('advance',(draw_state->>'revision')::bigint)->'officialDraw';
  draw_state := public.ciya_official_draw('delivered',(draw_state->>'revision')::bigint)->'officialDraw';

  revision := (draw_state->>'revision')::bigint;
  draw_state := public.ciya_official_draw('start',revision,'Segundo premio')->'officialDraw';
  update ciya.event set official_draw=jsonb_set(official_draw,'{current,revealAt}','0') where singleton;
  draw_state := public.ciya_official_draw('advance',(draw_state->>'revision')::bigint)->'officialDraw';
  draw_state := public.ciya_official_draw('absent',(draw_state->>'revision')::bigint)->'officialDraw';
  if jsonb_array_length(draw_state->'history') <> 2 then
    raise exception 'El escenario de prueba no dejó dos resultados.';
  end if;

  revision := (draw_state->>'revision')::bigint;
  draw_state := public.ciya_official_draw('clean',revision)->'officialDraw';
  if jsonb_array_length(draw_state->'history') <> 1
     or draw_state->'history'->0->>'estado' <> 'entregado'
     or draw_state->'current' <> 'null'::jsonb
     or (draw_state->>'retry')::boolean
     or jsonb_array_length(draw_state->'excluded') <> 0
     or draw_state ? 'cleaned'
     or (draw_state->>'revision')::bigint <= revision
     or public.ciya_read('escenario')->'officialDraw' is distinct from draw_state then
    raise exception 'La limpieza no conservó solo el premio entregado o no se guardó.';
  end if;

  if public.ciya_read('recepcion')->>'sealedAt' is null
     or (public.ciya_read('public')->>'sealed')::boolean is distinct from true then
    raise exception 'La limpieza cerró o reabrió Recepción.';
  end if;

  draw_state := public.ciya_official_draw('start',(draw_state->>'revision')::bigint,'Tercer premio')->'officialDraw';
  if draw_state->'current' is null then
    raise exception 'No se pudo volver a girar sin sellar de nuevo.';
  end if;
  if draw_state->'current'->>'person'=draw_state->'history'->0->>'person' then
    raise exception 'El premio entregado volvió a entrar en la ruleta.';
  end if;
  if (draw_state->'wheel'->>'total')::integer < 2 then
    raise exception 'La limpieza no devolvió todos los boletos disponibles.';
  end if;
  if draw_state->'current'->>'number' !~ '^CIYA-2026-[0-9]{6,}$'
     or public.ciya_read('escenario')->'snapshot'->'tickets'->0->>'number' !~ '^CIYA-2026-[0-9]{6,}$' then
    raise exception 'Los boletos no usan el código representativo del evento.';
  end if;
end $$;

rollback;
