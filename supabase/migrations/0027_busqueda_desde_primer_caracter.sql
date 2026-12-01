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
  if query is null or length(query) not between 1 and 120 then return '[]'::jsonb; end if;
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

create or replace function public.ciya_wish_authors(term text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  query text := btrim(regexp_replace(term, '[[:space:]]+', ' ', 'g'));
  normalized text;
  result jsonb;
begin
  if query is null or length(query) not between 1 and 120 then return '[]'::jsonb; end if;
  normalized := lower(translate(query, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun'));
  if normalized ~ '[0-9]' or normalized !~ '[[:alpha:]]' then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(to_jsonb(match) order by match.nombre, match.id), '[]'::jsonb)
  into result
  from (
    select a.id, a.nombre
    from ciya.attendees a
    where a.checked_in_at is not null and btrim(a.nombre)<>''
      and strpos(lower(translate(a.nombre, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')), normalized) > 0
    order by a.nombre, a.id
    limit 8
  ) match;
  return result;
end $$;

commit;
