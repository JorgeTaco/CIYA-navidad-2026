begin;

-- Búsqueda pública para el Muro: solo personas ya acreditadas en Recepción.
create or replace function public.ciya_wall_people(term text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  query text := btrim(regexp_replace(coalesce(term, ''), '[[:space:]]+', ' ', 'g'));
  normalized text;
  by_document boolean;
  result jsonb;
begin
  if length(query) not between 1 and 120 then return '[]'::jsonb; end if;
  by_document := query ~ '^[0-9]+$';
  normalized := lower(translate(query, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun'));

  select coalesce(jsonb_agg(to_jsonb(match) order by match.nombre, match.cedula), '[]'::jsonb)
    into result
  from (
    select a.cedula, a.nombre
    from ciya.attendees a
    where a.checked_in_at is not null and case when by_document then starts_with(a.cedula, query)
      else strpos(lower(translate(coalesce(a.nombre, ''), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')), normalized) > 0 end
    order by a.nombre, a.cedula
    limit 8
  ) match;
  return result;
end $$;

revoke all on function public.ciya_wall_people(text) from public, anon, authenticated;
grant execute on function public.ciya_wall_people(text) to anon, authenticated;

commit;
