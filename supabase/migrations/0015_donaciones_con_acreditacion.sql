begin;

create or replace function public.ciya_reception_search(term text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  query text := btrim(term);
  normalized text;
  by_document boolean;
  result jsonb;
begin
  perform ciya.require_role('recepcion');
  if query is null or length(query) not between 3 and 120 then return '[]'::jsonb; end if;
  by_document := query ~ '^[0-9]+$';
  normalized := lower(translate(query, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun'));

  select coalesce(jsonb_agg(to_jsonb(match) order by match.nombre, match.cedula), '[]'::jsonb)
    into result
  from (
    select a.cedula, a.nombre, a.carrera, a.ciclo
    from ciya.attendees a
    where a.checked_in_at is not null and case when by_document then starts_with(a.cedula, query)
      else strpos(lower(translate(a.nombre, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')), normalized) > 0 end
    order by a.nombre, a.cedula
    limit 8
  ) match;
  return result;
end $$;

create or replace function public.ciya_reception_donation_history(document_number text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  perform ciya.require_role('recepcion');
  if document_number is null or document_number !~ '^[0-9]{10}$' then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(to_jsonb(entry) order by entry.tipo, entry.carrera), '[]'::jsonb)
    into result
  from (
    select d.tipo, d.carrera, sum(d.cantidad) as cantidad
    from ciya.attendees a join ciya.donations d on d.attendee = a.id
    where a.cedula = document_number
    group by d.tipo, d.carrera
  ) entry;
  return result;
end $$;

revoke all on function public.ciya_reception_search(text), public.ciya_reception_donation_history(text)
  from public, anon, authenticated;
grant execute on function public.ciya_reception_search(text), public.ciya_reception_donation_history(text)
  to authenticated;

create or replace function public.ciya_write(action text, payload jsonb, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  prior ciya.requests%rowtype;
  a ciya.attendees%rowtype;
  grant_id uuid;
  id_number text;
  email_address text;
  wall text;
  career text;
  ciclo_value text;
  quantity integer;
  gold_slot integer;
  gold_source text;
  kind text;
  criterion jsonb;
  scores jsonb;
  result jsonb := '{}'::jsonb;
  score_total integer := 0;
  schedule ciya.event%rowtype;
  points integer;
  activity_time timestamptz := clock_timestamp();
begin
  if request_id is null or payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'Solicitud no válida.';
  end if;
  case action
    when 'checkin','donate','redeem','seal' then perform ciya.require_role('recepcion');
    when 'score' then perform ciya.require_role('escenario');
    when 'door','moderate' then perform ciya.require_role('admin');
    when 'wish','group' then null;
    else raise exception 'Operación desconocida.';
  end case;
  perform pg_advisory_xact_lock(hashtextextended(request_id::text,2026));
  select * into prior from ciya.requests where id=request_id;
  if found then
    if prior.owner is distinct from auth.uid() or prior.action <> ciya_write.action or prior.payload <> ciya_write.payload then
      raise exception 'La solicitud ya fue usada para otra operación.';
    end if;
    return prior.result;
  end if;

  if action='checkin' and payload->'donation' <> 'null'::jsonb then
    raise exception 'Registra la donación desde Donar después de acreditar al estudiante.';
  end if;

  if action in ('checkin','donate','redeem','seal') then
    -- Serializes receipt changes against the seal and against other desks.
    select * into schedule from ciya.event where singleton for update;
    activity_time := clock_timestamp();
    if action <> 'seal' then
      if schedule.snapshot is not null then
        raise exception 'Recepción sellada. El registro está cerrado.';
      end if;
      id_number := case action when 'donate' then btrim(payload->>'cedula') else ciya.clean(payload->>'cedula',10) end;
      if coalesce(id_number,'') !~ '^[0-9]{10}$' then raise exception 'La cédula debe tener 10 dígitos.'; end if;
      if action <> 'donate' then
        insert into ciya.attendees(cedula) values (id_number) on conflict do nothing;
      end if;
      select * into a from ciya.attendees where cedula=id_number;
      if action='donate' and a.checked_in_at is null then
        raise exception 'Primero hay que acreditar al estudiante antes de registrar su donación.';
      end if;
    end if;
  end if;

  if action='checkin' then
    if a.checked_in_at is not null and (payload->>'confirmOnly' is distinct from 'true' or
      a.wall_message is not null or nullif(btrim(payload->>'wall'),'') is null) then
      raise exception 'La cédula ya está acreditada.';
    end if;
    wall := nullif(btrim(payload->>'wall'),'');
    if length(wall)>140 then raise exception 'El mensaje admite hasta 140 caracteres.'; end if;
    if a.checked_in_at is null then
      if payload->>'confirmOnly' = 'true' then raise exception 'Acredita al estudiante antes de confirmar el mensaje.'; end if;
      if payload->>'confirmed' is distinct from 'true' then raise exception 'Verifica la acreditación presencial.'; end if;
      email_address := lower(ciya.clean(payload->>'email',254));
      if email_address !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Correo inválido.'; end if;
      if exists (select 1 from ciya.attendees where email=email_address and id<>a.id) then raise exception 'El correo ya está registrado.'; end if;
      ciclo_value := payload->>'ciclo';
      if coalesce(ciclo_value,'') not in ('nivelacion','ciclo1','ciclo2','ciclo3','ciclo4',
        'ciclo5','ciclo6','ciclo7','ciclo8') then
        raise exception 'Selecciona un ciclo válido.';
      end if;
      update ciya.attendees set nombre=ciya.clean(payload->>'nombre',120), email=email_address,
        carrera=ciya.clean(payload->>'carrera',32), ciclo=ciclo_value,
        checked_in_at=activity_time, wall_message=wall where id=a.id;
    else
      update ciya.attendees set wall_message=wall where id=a.id;
    end if;
    if wall is not null then perform ciya.issue(a.id,'wall:'||a.id,1); end if;
  end if;

  if action='donate' then
    quantity := (payload->>'cantidad')::integer;
    kind := payload->>'tipo';
    if kind is null or kind not in ('juguete','caramelos') or quantity is null or quantity not between 1 and 1000
      or payload->>'confirmed' is distinct from 'true' then
      raise exception 'Verifica el tipo, la cantidad y los requisitos de la donación.';
    end if;
    insert into ciya.donations(attendee,carrera,tipo,cantidad)
      values (a.id,payload->>'carrera',kind,quantity) returning id into grant_id;
    perform ciya.issue(a.id,'donation:'||grant_id,quantity * case kind when 'juguete' then 2 else 1 end);
  end if;

  if action='redeem' then
    if payload->>'confirmed' is distinct from 'true' then raise exception 'Confirma la pantalla activa, la credencial y el juego limpio.'; end if;
    select slot into gold_slot from ciya.gold_keys where code=upper(btrim(payload->>'code')) and expires_at>activity_time;
    if gold_slot is null then raise exception 'Clave inválida o vencida. Pide al estudiante que la actualice.'; end if;
    if exists(select 1 from ciya.gold where winner=a.id) then raise exception 'Este estudiante ya canjeó un QR Dorado.'; end if;
    update ciya.gold set winner=a.id,claimed_at=activity_time where slot=gold_slot and winner is null;
    if not found then raise exception 'Este QR Dorado ya fue canjeado.'; end if;
    gold_source := 'gold:'||gold_slot;
    perform ciya.issue(a.id,gold_source,3);
  end if;

  if action in ('checkin','donate','redeem') then
    result := ciya.receipt(a.id);
  elsif action='seal' then
    update ciya.event set snapshot=ciya.snapshot(activity_time) where snapshot is null;
    result := jsonb_build_object('sealed',true);
  elsif action='group' then
    career := payload->>'carrera';
    ciclo_value := payload->>'ciclo';
    if not exists(select 1 from ciya.carreras where id=career)
      or coalesce(payload->>'categoria','') not in ('Acústico / Rock Navideño','Villancico Parodia CIYA','Coro de Carrera') then
      raise exception 'Selecciona la carrera y una categoría oficial.';
    end if;
    if coalesce(ciclo_value,'') not in ('nivelacion','ciclo1','ciclo2','ciclo3','ciclo4',
      'ciclo5','ciclo6','ciclo7','ciclo8') then
      raise exception 'Selecciona un ciclo válido.';
    end if;
    if jsonb_typeof(payload->'integrantes') is distinct from 'array' then raise exception 'Ingresa la nómina de integrantes.'; end if;
    if jsonb_array_length(payload->'integrantes') not between 1 and 100 then raise exception 'Ingresa entre 1 y 100 integrantes.'; end if;
    insert into ciya.groups(data) values (jsonb_build_object('nombre',ciya.clean(payload->>'nombre',120),
      'representante',ciya.clean(payload->>'representante',120),'carrera',career,'ciclo',ciclo_value,
      'cancion',ciya.clean(payload->>'cancion',160),'categoria',payload->>'categoria',
      'integrantes',(select jsonb_agg(ciya.clean(x,120)) from jsonb_array_elements_text(payload->'integrantes') x)));
  elsif action='wish' then
    if coalesce(payload->>'rol','') not in ('estudiante','docente','personal') then raise exception 'Selecciona un rol válido.'; end if;
    insert into ciya.deseos(data) values (jsonb_build_object('nombre',ciya.clean(payload->>'nombre',120),
      'rol',payload->>'rol','carrera',ciya.clean(payload->>'carrera',120),'frase',ciya.clean(payload->>'frase',280)));
  elsif action='moderate' then
    if payload->>'decision'='approve' then
      update ciya.deseos set aprobado=true where id=(payload->>'id')::uuid;
    elsif payload->>'decision'='discard' then
      delete from ciya.deseos where id=(payload->>'id')::uuid;
    else raise exception 'Decisión no válida.';
    end if;
  elsif action in ('score','door') then
    kind := action;
    scores := payload->'criterios';
    if jsonb_typeof(scores) is distinct from 'object' then raise exception 'Criterios inválidos.'; end if;
    if action='score' then
      if not exists(select 1 from ciya.groups where id=(payload->>'subject')::uuid) then raise exception 'Grupo no válido.'; end if;
    elsif not exists(select 1 from ciya.carreras where id=payload->>'subject') then raise exception 'Carrera no válida.';
    end if;
    for criterion in select value from jsonb_array_elements(case action when 'score'
      then '[["creatividad",30],["musical",30],["escena",20],["aplauso",20]]'::jsonb
      else '[["creatividad",30],["sostenibilidad",30],["estetica",25],["equipo",15]]'::jsonb end)
    loop
      points := (scores->>(criterion->>0))::integer;
      if points is null or points<0 or points>(criterion->>1)::integer then raise exception 'Puntaje fuera de rango.'; end if;
      score_total := score_total + points;
    end loop;
    insert into ciya.evaluations values (kind,payload->>'subject',jsonb_build_object(
      'grupoId',payload->>'subject','carrera',payload->>'subject','criterios',
      case when kind='score' then jsonb_build_object('creatividad',(scores->>'creatividad')::integer,
        'musical',(scores->>'musical')::integer,'escena',(scores->>'escena')::integer,'aplauso',(scores->>'aplauso')::integer)
      else jsonb_build_object('creatividad',(scores->>'creatividad')::integer,'sostenibilidad',(scores->>'sostenibilidad')::integer,
        'estetica',(scores->>'estetica')::integer,'equipo',(scores->>'equipo')::integer) end,'total',score_total,
      'aplauso',scores->'aplauso','observaciones',left(payload->>'observaciones',500),'creado',activity_time))
    on conflict on constraint evaluations_pkey do update set data=excluded.data;
  end if;
  insert into ciya.requests values (request_id,auth.uid(),action,payload,result);
  return result;
end $$;

commit;
