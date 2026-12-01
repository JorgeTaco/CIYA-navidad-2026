\set ON_ERROR_STOP on
begin;

do $$
declare
  registered uuid;
  pending uuid;
  wish_request uuid := gen_random_uuid();
  wish_payload jsonb;
  result jsonb;
  matched jsonb;
  phrase text := 'Deseo de ensayo ' || gen_random_uuid()::text;
begin
  insert into ciya.attendees(cedula,nombre,email,checked_in_at)
    values ('0920260601','Autóra acreditada de ensayo','autora@example.invalid',now())
    returning id into registered;
  insert into ciya.attendees(cedula,nombre)
    values ('0920260602','Participante sin acreditar') returning id into pending;

  matched := jsonb_build_array(jsonb_build_object('id',registered,'nombre','Autóra acreditada de ensayo'));
  if not has_function_privilege('anon','public.ciya_wish_authors(text)','EXECUTE')
    or public.ciya_wish_authors('AUTORA  ACREDITADA DE ENSAYO') is distinct from matched
    or public.ciya_wish_authors('A') is distinct from matched
    or public.ciya_wish_authors('0') <> '[]'::jsonb
    or public.ciya_wish_authors('092-026 0601') <> '[]'::jsonb
    or public.ciya_wish_authors('0920260601') <> '[]'::jsonb
    or public.ciya_wish_authors('092026060') <> '[]'::jsonb
    or public.ciya_wish_authors(' ') <> '[]'::jsonb
    or public.ciya_wish_authors('Participante sin acreditar') <> '[]'::jsonb then
    raise exception 'La búsqueda debe encontrar autores acreditados y devolver solo el identificador y el nombre.';
  end if;

  perform set_config('request.jwt.claim.sub','',true);
  wish_payload := jsonb_build_object('autor',registered,'nombre','Nombre enviado por el cliente',
    'rol','docente','carrera','Sistemas y Software','frase',phrase);
  begin
    perform public.ciya_write('wish',wish_payload - 'autor',gen_random_uuid());
    raise exception 'Se aceptó un nombre sin autor registrado.';
  exception when raise_exception then
    if sqlerrm <> 'Selecciona un autor registrado en Recepción.' then raise; end if;
  end;
  begin
    perform public.ciya_write('wish',wish_payload || jsonb_build_object('autor',pending),gen_random_uuid());
    raise exception 'Se aceptó a un participante sin acreditar.';
  exception when raise_exception then
    if sqlerrm <> 'El autor seleccionado ya no está disponible. Vuelve a buscarlo.' then raise; end if;
  end;
  begin
    perform public.ciya_write('wish',wish_payload || '{"rol":"personal"}',gen_random_uuid());
    raise exception 'Se aceptó el rol Personal.';
  exception when raise_exception then
    if sqlerrm <> 'Selecciona Estudiante o Docente.' then raise; end if;
  end;

  result := public.ciya_write('wish',wish_payload,wish_request);
  if public.ciya_write('wish',wish_payload,wish_request) is distinct from result
    or (select count(*) from ciya.deseos where data->>'frase'=phrase) <> 1
    or not exists (select 1 from ciya.deseos where data->>'frase'=phrase
      and data->>'nombre'='Autóra acreditada de ensayo' and data->>'rol'='docente' and not aprobado) then
    raise exception 'El deseo debe quedar una sola vez con el autor acreditado y pendiente de curaduría.';
  end if;
end $$;

rollback;
