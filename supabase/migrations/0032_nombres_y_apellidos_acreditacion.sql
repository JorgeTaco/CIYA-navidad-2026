begin;

alter function public.ciya_public_checkin(jsonb,uuid) set schema ciya;
alter function ciya.ciya_public_checkin(jsonb,uuid) rename to register_public_checkin;
revoke all on function ciya.register_public_checkin(jsonb,uuid) from public, anon, authenticated;

create function public.ciya_public_checkin(payload jsonb, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  name_fields constant text[] := array['primer_nombre','segundo_nombre','primer_apellido','segundo_apellido'];
  field text;
  part text;
  full_name text;
  previous_result jsonb;
begin
  if request_id is null or jsonb_typeof(payload) is distinct from 'object' then
    raise exception 'Solicitud de acreditación no válida.';
  end if;
  if payload ? 'nombre' then
    -- Recupera una respuesta ya registrada con el formulario anterior.
    select r.result into previous_result from ciya.requests r
    where r.id = request_id and r.action = 'public_checkin' and r.payload = ciya_public_checkin.payload
      and r.owner is not distinct from auth.uid();
    if found then return previous_result; end if;
    raise exception 'Actualiza la página e ingresa tus dos nombres y dos apellidos.';
  end if;
  if payload - (name_fields || array['cedula','email','carrera','ciclo','confirmed']) <> '{}'::jsonb then
    raise exception 'Solicitud de acreditación no válida.';
  end if;

  foreach field in array name_fields loop
    part := normalize(btrim(regexp_replace(payload->>field, '[[:space:]]+', ' ', 'g')), NFC);
    if jsonb_typeof(payload->field) is distinct from 'string'
      or part !~ '^[[:alpha:]]+([’''-][[:alpha:]]+)*[.]?( [[:alpha:]]+([’''-][[:alpha:]]+)*[.]?)*$' then
      raise exception 'Revisa el %.', replace(field, '_', ' ');
    end if;
    full_name := concat_ws(' ', full_name, part);
  end loop;

  return ciya.register_public_checkin((payload - name_fields) || jsonb_build_object('nombre',full_name), request_id);
end $$;

revoke all on function public.ciya_public_checkin(jsonb,uuid) from public, anon, authenticated;
grant execute on function public.ciya_public_checkin(jsonb,uuid) to anon, authenticated;

commit;
