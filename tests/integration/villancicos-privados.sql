\set ON_ERROR_STOP on
begin;

do $$
declare
  administrator uuid := gen_random_uuid();
  stage_operator uuid := gen_random_uuid();
  groups_before integer := (public.ciya_read('public') #>> '{counts,groups}')::integer;
  group_name text := 'Grupo de ensayo ' || gen_random_uuid()::text;
  enrollment jsonb;
  published jsonb;
begin
  insert into auth.users (id,email) values
    (administrator,'admin-villancicos@example.invalid'),(stage_operator,'escenario-villancicos@example.invalid');
  insert into ciya.roles values (administrator,'admin'),(stage_operator,'escenario');
  perform set_config('request.jwt.claim.sub','',true);
  perform public.ciya_write('group',jsonb_build_object('nombre',group_name,'representante','Ángela Ríos',
    'carrera','sistemas','ciclo','ciclo4','cancion','Canción de ensayo',
    'categoria','Coro de Carrera','integrantes',jsonb_build_array('Ángela Ríos','Rafael Pérez')),gen_random_uuid());

  published := public.ciya_read('public');
  if (published #>> '{counts,groups}')::integer <> groups_before + 1 or published ? 'groups'
    or to_regprocedure('public.ciya_group_details(uuid)') is not null then
    raise exception 'El portal debe contar los grupos sin publicar el orden ni las fichas.';
  end if;
  begin
    perform public.ciya_read('admin');
    raise exception 'Una persona sin rol pudo consultar las inscripciones de Administración.';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',administrator::text,true);
  select item into enrollment from jsonb_array_elements(public.ciya_read('admin')->'groups') item
    where item->>'nombre'=group_name;
  if enrollment is null or (enrollment->>'orden')::integer < 1
    or enrollment->>'cancion' is distinct from 'Canción de ensayo'
    or enrollment->'integrantes' is distinct from '["Ángela Ríos","Rafael Pérez"]'::jsonb then
    raise exception 'Administración debe recibir el turno y la ficha completa.';
  end if;

  perform set_config('request.jwt.claim.sub',stage_operator::text,true);
  if not (public.ciya_read('escenario')->'groups') @> jsonb_build_array(enrollment) then
    raise exception 'Escenario debe recibir los grupos para gestionar la presentación.';
  end if;
end $$;

rollback;
