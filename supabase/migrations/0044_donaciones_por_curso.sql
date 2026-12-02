begin;

alter table ciya.donations
  alter column attendee drop not null,
  add column ciclo text,
  add column paralelo text,
  add constraint donations_contributor_check check (
    (attendee is not null and ciclo is null and paralelo is null)
    or (attendee is null and ciclo is not null and ciclo ~ '^(nivelacion|ciclo[1-8])$'
      and paralelo is not null and paralelo ~ '^[A-Z0-9]{1,12}$')
  );

create function ciya.course_contributions(career_id text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(course) order by course.ciclo,course.paralelo),'[]'::jsonb)
  from (
    select d.ciclo,d.paralelo,
      coalesce(sum(d.cantidad) filter (where d.tipo='juguete'),0) as juguetes,
      coalesce(sum(d.cantidad) filter (where d.tipo='caramelos'),0) as caramelos,
      coalesce(sum(d.cantidad) filter (where d.tipo='viveres'),0) as viveres,
      sum(d.cantidad * case d.tipo when 'juguete' then 5 when 'caramelos' then 2 else 0 end) as puntos
    from ciya.donations d
    where d.carrera=career_id and d.attendee is null
    group by d.ciclo,d.paralelo
  ) course;
$$;
revoke all on function ciya.course_contributions(text) from public, anon, authenticated;

create or replace function ciya.ranking() returns jsonb
language sql stable set search_path = '' as $$
  with totals as (
    select c.id, c.nombre, c.color,
      coalesce(sum(d.cantidad) filter (where d.tipo = 'juguete'),0) as juguetes,
      coalesce(sum(d.cantidad) filter (where d.tipo = 'caramelos'),0) as caramelos,
      count(distinct d.attendee) filter (where d.tipo in ('juguete','caramelos'))
        + count(distinct (d.ciclo,d.paralelo)) filter (
          where d.attendee is null and d.tipo in ('juguete','caramelos')
        ) as donantes
    from ciya.carreras c left join ciya.donations d on d.carrera = c.id
    group by c.id,c.nombre,c.color
  ), scored as (
    select *, juguetes + caramelos as total, juguetes * 5 + caramelos * 2 as puntos from totals
  ), ranked as (
    select *, rank() over (order by puntos desc,juguetes desc,donantes desc) as puesto from scored
  )
  select coalesce(jsonb_agg(to_jsonb(r) order by r.puesto,r.id),'[]') from ranked r;
$$;

create or replace function public.ciya_reception_career_records(career_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ciya.require_role('recepcion');
  if not exists (select 1 from ciya.carreras where id = career_id) then
    raise exception 'Selecciona una carrera válida.';
  end if;

  return jsonb_build_object(
    'attendees', coalesce((
      select jsonb_agg(to_jsonb(person) order by person.nombre, person.cedula)
      from (
        select a.nombre, a.cedula, a.ciclo, a.checked_in_at
        from ciya.attendees a
        where a.carrera = career_id and a.checked_in_at is not null
      ) person
    ), '[]'::jsonb),
    'donors', coalesce((
      select jsonb_agg(to_jsonb(donor) order by donor.nombre, donor.cedula)
      from (
        select a.nombre, a.cedula,
          coalesce(sum(d.cantidad) filter (where d.tipo = 'juguete'), 0) as juguetes,
          coalesce(sum(d.cantidad) filter (where d.tipo = 'caramelos'), 0) as caramelos,
          coalesce(sum(d.cantidad) filter (where d.tipo = 'viveres'), 0) as viveres,
          sum(d.cantidad * case d.tipo when 'juguete' then 5 when 'caramelos' then 2 else 0 end) as puntos
        from ciya.donations d join ciya.attendees a on a.id = d.attendee
        where d.carrera = career_id
        group by a.id, a.nombre, a.cedula
      ) donor
    ), '[]'::jsonb),
    'courses', ciya.course_contributions(career_id)
  );
end $$;

create or replace function public.ciya_public_career_records(career_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from ciya.carreras where id = career_id) then
    raise exception 'Selecciona una carrera válida.';
  end if;

  return jsonb_build_object(
    'attendees', coalesce((
      select jsonb_agg(jsonb_build_object('nombre', a.nombre) order by a.nombre, a.id)
      from ciya.attendees a
      where a.carrera = career_id and a.checked_in_at is not null
    ), '[]'::jsonb),
    'donors', coalesce((
      select jsonb_agg(jsonb_build_object(
        'nombre', donor.nombre, 'juguetes', donor.juguetes, 'caramelos', donor.caramelos, 'viveres', donor.viveres, 'puntos', donor.puntos
      ) order by donor.nombre, donor.id)
      from (
        select a.id, a.nombre,
          coalesce(sum(d.cantidad) filter (where d.tipo = 'juguete'), 0) as juguetes,
          coalesce(sum(d.cantidad) filter (where d.tipo = 'caramelos'), 0) as caramelos,
          coalesce(sum(d.cantidad) filter (where d.tipo = 'viveres'), 0) as viveres,
          sum(d.cantidad * case d.tipo when 'juguete' then 5 when 'caramelos' then 2 else 0 end) as puntos
        from ciya.donations d join ciya.attendees a on a.id = d.attendee
        where d.carrera = career_id
        group by a.id, a.nombre
      ) donor
    ), '[]'::jsonb),
    'courses', ciya.course_contributions(career_id)
  );
end $$;

create or replace function public.ciya_write(action text, payload jsonb, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  prior ciya.requests%rowtype;
  a ciya.attendees%rowtype;
  id_number text;
  email_address text;
  wall text;
  career text;
  author_name text;
  ciclo_value text;
  paralelo_value text;
  amount text;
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
    when 'checkin','donate','redeem','seal','wall' then perform ciya.require_role('recepcion');
    when 'score' then perform ciya.require_role('escenario');
    when 'door' then perform ciya.require_role('admin');
    when 'moderate' then perform ciya.require_role('deseos');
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

  if action='donate' then
    select * into strict schedule from ciya.event where singleton for update;
    if schedule.snapshot is not null then
      raise exception 'Recepción sellada. El registro está cerrado.';
    end if;
    activity_time := clock_timestamp();
    career := payload->>'carrera';
    ciclo_value := payload->>'ciclo';
    paralelo_value := upper(btrim(payload->>'paralelo'));
    if not exists (select 1 from ciya.carreras where id=career)
      or coalesce(ciclo_value,'') !~ '^(nivelacion|ciclo[1-8])$'
      or coalesce(paralelo_value,'') !~ '^[A-Z0-9]{1,12}$' then
      raise exception 'Ingresa una carrera, un ciclo y un paralelo válidos.';
    end if;
    foreach amount in array array['caramelos','juguetes','viveres'] loop
      if jsonb_typeof(payload->amount) is distinct from 'number'
        or coalesce(payload->>amount,'') !~ '^(0|[1-9][0-9]{0,2}|1000)$' then
        raise exception 'Las cantidades deben ser enteros entre 0 y 1000.';
      end if;
    end loop;

    insert into ciya.donations(carrera,ciclo,paralelo,tipo,cantidad,creado)
    select career,ciclo_value,paralelo_value,items.tipo,items.cantidad,activity_time
    from (values ('caramelos',(payload->>'caramelos')::integer),
      ('juguete',(payload->>'juguetes')::integer), ('viveres',(payload->>'viveres')::integer)
    ) items(tipo,cantidad)
    where items.cantidad > 0;
    if not found then
      raise exception 'Ingresa al menos una cantidad mayor que cero.';
    end if;
    result := jsonb_build_object('registrada',true);
    insert into ciya.requests values (request_id,auth.uid(),action,payload,result);
    return result;
  end if;

  if action='checkin' and payload->'donation' <> 'null'::jsonb then
    raise exception 'Registra la donación desde Donar después de acreditar al estudiante.';
  end if;

  if action in ('checkin','redeem','seal','wall') then
    -- Serializes receipt changes against the seal and against other desks.
    select * into schedule from ciya.event where singleton for update;
    activity_time := clock_timestamp();
    if action <> 'seal' then
      if schedule.snapshot is not null then
        raise exception 'Recepción sellada. El registro está cerrado.';
      end if;
      id_number := case when action='wall' then btrim(payload->>'cedula')
        else ciya.clean(payload->>'cedula',10) end;
      if coalesce(id_number,'') !~ '^[0-9]{10}$' then raise exception 'La cédula debe tener 10 dígitos.'; end if;
      if action<>'wall' then
        insert into ciya.attendees(cedula) values (id_number) on conflict do nothing;
      end if;
      select * into a from ciya.attendees where cedula=id_number;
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
  elsif action='wall' then
    if a.checked_in_at is null then
      raise exception 'Acredita al estudiante antes de guardar su mensaje.';
    end if;
    wall := nullif(btrim(payload->>'wall', E' \t\n\r'),'');
    if jsonb_typeof(payload->'wall') is distinct from 'string' or wall is null or length(wall)>140 then
      raise exception 'Escribe un mensaje de entre 1 y 140 caracteres.';
    end if;
    if coalesce(jsonb_typeof(payload->'previous_wall'),'') not in ('null','string')
      or a.wall_message is distinct from payload->>'previous_wall' then
      raise exception 'El mensaje cambió en otra mesa. Vuelve a elegir al estudiante para cargarlo.';
    end if;

    update ciya.attendees set wall_message=wall where id=a.id and wall_message is distinct from wall;
    result := jsonb_build_object('message',wall);
    if a.wall_message is null then
      perform ciya.issue(a.id,'wall:'||a.id,1);
      result := result || jsonb_build_object('receipt',ciya.comprobante(a.id));
    end if;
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

  if action='checkin' then
    -- Única operación que emite el comprobante por correo.
    result := ciya.receipt(a.id);
  elsif action='redeem' then
    result := ciya.comprobante(a.id);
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
    if coalesce(payload->>'rol','') not in ('estudiante','docente') then
      raise exception 'Selecciona Estudiante o Docente.';
    end if;
    if coalesce(payload->>'autor','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
      raise exception 'Selecciona un autor registrado en Recepción.';
    end if;
    select attendee.nombre into author_name
    from ciya.attendees attendee
    where attendee.id=(payload->>'autor')::uuid and attendee.checked_in_at is not null
      and btrim(attendee.nombre)<>'';
    if not found then
      raise exception 'El autor seleccionado ya no está disponible. Vuelve a buscarlo.';
    end if;
    insert into ciya.deseos(data) values (jsonb_build_object('nombre',author_name,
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
    elsif not exists (select 1 from ciya.carreras where id=payload->>'subject') then raise exception 'Carrera no válida.';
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
