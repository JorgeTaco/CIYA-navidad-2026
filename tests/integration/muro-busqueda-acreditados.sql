\set ON_ERROR_STOP on
begin;

do $$
declare
  expected jsonb;
  first_match jsonb;
begin
  insert into ciya.attendees(cedula,nombre,checked_in_at)
    values ('0920260901','Ágata Acreditada de ensayo',now()),
           ('0920260902','Bruno Acreditado de ensayo',now()),
           ('0920260903','Carla Sin acreditar');

  first_match := jsonb_build_object('cedula','0920260901','nombre','Ágata Acreditada de ensayo');
  expected := jsonb_build_array(first_match,
    jsonb_build_object('cedula','0920260902','nombre','Bruno Acreditado de ensayo'));

  if not has_function_privilege('anon','public.ciya_wall_people(text)','EXECUTE')
    or public.ciya_wall_people('0920260901') is distinct from jsonb_build_array(first_match)
    or public.ciya_wall_people('ACREDITADA DE ENSAYO') is distinct from jsonb_build_array(first_match)
    or public.ciya_wall_people('AGATA  ACREDITADA') is distinct from jsonb_build_array(first_match)
    or public.ciya_wall_people('092026') is distinct from expected
    or public.ciya_wall_people('0920260903') <> '[]'::jsonb
    or public.ciya_wall_people('Carla Sin acreditar') <> '[]'::jsonb
    or public.ciya_wall_people('') <> '[]'::jsonb
    or public.ciya_wall_people('   ') <> '[]'::jsonb then
    raise exception 'La búsqueda del Muro debe encontrar solo asistentes acreditados por cédula o nombre.';
  end if;

  if jsonb_typeof(public.ciya_wall_people('092026')) <> 'array'
    or jsonb_array_length(public.ciya_wall_people('092026')) > 8 then
    raise exception 'La búsqueda del Muro debe devolver como máximo 8 coincidencias.';
  end if;
end $$;

rollback;
