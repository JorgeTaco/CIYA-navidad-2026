\set ON_ERROR_STOP on
begin;

do $$
declare
  receptionist uuid := gen_random_uuid();
  administrator uuid := gen_random_uuid();
  outside_donor uuid;
  results jsonb;
  public_results jsonb;
  donor jsonb;
  ranking_entry jsonb;
  empty_records constant jsonb := '{"attendees":[],"donors":[],"courses":[]}';
begin
  if has_function_privilege('anon','public.ciya_reception_career_records(text)','EXECUTE') then
    raise exception 'Los registros por carrera deben ser privados.';
  end if;
  insert into auth.users(id,email) values
    (receptionist,'receptoria-copa@example.invalid'),(administrator,'admin-copa@example.invalid');
  insert into ciya.roles values (receptionist,'recepcion'),(administrator,'admin');
  perform set_config('request.jwt.claim.sub',administrator::text,true);
  begin
    perform public.ciya_reception_career_records('electricidad');
    raise exception 'La cuenta sin rol de Recepción pudo consultar a los asistentes.';
  exception when insufficient_privilege then null;
  end;

  with students as (
    insert into ciya.attendees(cedula,nombre,carrera,ciclo,checked_in_at)
    select '09202608' || lpad(number::text,2,'0'), 'Estudiante de ensayo ' || number,
      'electricidad','ciclo4',now()
    from generate_series(1,35) as number
    returning id
  )
  insert into ciya.donations(attendee,carrera,tipo,cantidad)
    select id,'electricidad','juguete',1 from students;
  insert into ciya.attendees(cedula,nombre,carrera) values ('0920260890','Sin acreditar','electricidad');
  insert into ciya.attendees(cedula,nombre,carrera,ciclo,checked_in_at)
    values ('0920260891','Donante de otra carrera','industrial','ciclo3',now()) returning id into outside_donor;
  insert into ciya.donations(attendee,carrera,tipo,cantidad) values
    (outside_donor,'electricidad','juguete',2), (outside_donor,'electricidad','caramelos',3),
    (outside_donor,'electricidad','viveres',3),
    (outside_donor,'industrial','juguete',4);
  insert into ciya.donations(carrera,ciclo,paralelo,tipo,cantidad) values
    ('electricidad','ciclo2','B','caramelos',2), ('electricidad','ciclo2','B','viveres',4);

  perform set_config('request.jwt.claim.sub',receptionist::text,true);
  results := public.ciya_reception_career_records('electricidad');
  select item into donor from jsonb_array_elements(results->'donors') item where item->>'cedula'='0920260891';
  select item into ranking_entry from jsonb_array_elements(ciya.ranking()) item where item->>'id'='electricidad';
  if jsonb_array_length(results->'attendees') is distinct from 35 or jsonb_array_length(results->'donors') is distinct from 36
    or exists (select 1 from jsonb_array_elements(results->'attendees') item where item->>'cedula' in ('0920260890','0920260891'))
    or donor is distinct from '{"nombre":"Donante de otra carrera","cedula":"0920260891","juguetes":2,"caramelos":3,"viveres":3,"puntos":16}'::jsonb
    or results->'courses' is distinct from '[{"ciclo":"ciclo2","paralelo":"B","juguetes":0,"caramelos":2,"viveres":4,"puntos":4}]'::jsonb
    or (ranking_entry->>'donantes')::integer is distinct from 37
    or (ranking_entry->>'puntos')::integer is distinct from 195 then
    raise exception 'La carrera debe mostrar sus acreditados y agrupar a los donantes por beneficiario, con los puntos del ranking.';
  end if;

  if public.ciya_reception_career_records('sistemas') is distinct from empty_records then
    raise exception 'Una carrera sin actividad debe mostrar listas vacías.';
  end if;

  perform set_config('request.jwt.claim.sub','',true);
  set local role anon;
  public_results := public.ciya_public_career_records('electricidad');
  if public_results is distinct from jsonb_build_object(
    'attendees', (select jsonb_agg(jsonb_build_object('nombre',item->'nombre') order by item->>'nombre')
      from jsonb_array_elements(results->'attendees') item),
    'donors', (select jsonb_agg(jsonb_build_object('nombre',item->'nombre',
      'juguetes',item->'juguetes','caramelos',item->'caramelos','viveres',item->'viveres','puntos',item->'puntos') order by item->>'nombre')
      from jsonb_array_elements(results->'donors') item),
    'courses', results->'courses'
  ) then
    raise exception 'La consulta pública debe mostrar los nombres y aportes de la carrera con los campos autorizados.';
  end if;
  if public.ciya_public_career_records('sistemas') is distinct from empty_records then
    raise exception 'La consulta pública de una carrera sin actividad debe mostrar listas vacías.';
  end if;
  reset role;
end $$;

rollback;
