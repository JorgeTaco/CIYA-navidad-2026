begin;

create function public.ciya_reception_career_records(career_id text) returns jsonb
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
          sum(d.cantidad * case d.tipo when 'juguete' then 5 else 2 end) as puntos
        from ciya.donations d join ciya.attendees a on a.id = d.attendee
        where d.carrera = career_id
        group by a.id, a.nombre, a.cedula
      ) donor
    ), '[]'::jsonb)
  );
end $$;

revoke all on function public.ciya_reception_career_records(text) from public, anon, authenticated;
grant execute on function public.ciya_reception_career_records(text) to authenticated;

commit;
