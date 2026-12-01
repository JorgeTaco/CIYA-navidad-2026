begin;

create function public.ciya_public_checkin(payload jsonb, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  prior ciya.requests%rowtype;
  student_id uuid;
  document_number text := btrim(payload->>'cedula');
  student_name text := normalize(btrim(payload->>'nombre'), NFC);
  email_address text := lower(btrim(payload->>'email'));
  career_id text := payload->>'carrera';
  cycle_id text := payload->>'ciclo';
  result constant jsonb := '{"registered":true}'::jsonb;
begin
  if request_id is null or jsonb_typeof(payload) is distinct from 'object'
    or payload - array['cedula','nombre','email','carrera','ciclo','confirmed'] <> '{}'::jsonb then
    raise exception 'Solicitud de acreditación no válida.';
  end if;
  if payload->'confirmed' is distinct from 'true'::jsonb then
    raise exception 'Confirma que los datos de la acreditación te pertenecen.';
  end if;
  if jsonb_typeof(payload->'cedula') is distinct from 'string'
    or coalesce(document_number,'') !~ '^[0-9]{10}$' then
    raise exception 'La cédula debe tener exactamente 10 dígitos.';
  end if;
  if jsonb_typeof(payload->'nombre') is distinct from 'string' or char_length(student_name) > 120
    or student_name !~ '[[:alpha:]]' or student_name ~ '[^[:alpha:] .’''-]' then
    raise exception 'Ingresa tu nombre completo con un máximo de 120 caracteres.';
  end if;
  if jsonb_typeof(payload->'email') is distinct from 'string' or char_length(email_address) > 254
    or email_address !~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:[.][a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$' then
    raise exception 'Ingresa un correo válido.';
  end if;
  if not exists (select 1 from ciya.carreras where id = career_id) then
    raise exception 'Selecciona una carrera válida.';
  end if;
  if coalesce(cycle_id,'') not in ('nivelacion','ciclo1','ciclo2','ciclo3','ciclo4','ciclo5','ciclo6','ciclo7','ciclo8') then
    raise exception 'Selecciona un ciclo válido.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(request_id::text,2026));
  select * into prior from ciya.requests where id = request_id;
  if found then
    if prior.owner is distinct from auth.uid() or prior.action <> 'public_checkin' or prior.payload <> payload then
      raise exception 'La solicitud ya fue usada para otra operación.';
    end if;
    return prior.result;
  end if;

  -- Usa el mismo bloqueo que Recepción para coordinar el registro con el sellado.
  perform 1 from ciya.event where singleton for update;
  if exists (select 1 from ciya.event where singleton and snapshot is not null) then
    raise exception 'Recepción está sellada. El registro está cerrado.';
  end if;

  begin
    insert into ciya.attendees as a (cedula,nombre,email,carrera,ciclo,checked_in_at)
      values (document_number,student_name,email_address,career_id,cycle_id,clock_timestamp())
    on conflict (cedula) do update set nombre=excluded.nombre, email=excluded.email,
      carrera=excluded.carrera, ciclo=excluded.ciclo, checked_in_at=excluded.checked_in_at
      where a.checked_in_at is null
    returning id into student_id;
  exception when unique_violation then
    raise exception 'La cédula o el correo ya están registrados. Si necesitas ayuda, acércate a Recepción.';
  end;
  if student_id is null then
    raise exception 'La cédula o el correo ya están registrados. Si necesitas ayuda, acércate a Recepción.';
  end if;

  perform ciya.receipt(student_id);
  insert into ciya.requests values (request_id,auth.uid(),'public_checkin',payload,result);
  return result;
end $$;

revoke all on function public.ciya_public_checkin(jsonb,uuid) from public, anon, authenticated;
grant execute on function public.ciya_public_checkin(jsonb,uuid) to anon, authenticated;

commit;
