begin;

create function public.ciya_public_career_records(career_id text) returns jsonb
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
        'nombre', donor.nombre, 'juguetes', donor.juguetes, 'caramelos', donor.caramelos, 'puntos', donor.puntos
      ) order by donor.nombre, donor.id)
      from (
        select a.id, a.nombre,
          coalesce(sum(d.cantidad) filter (where d.tipo = 'juguete'), 0) as juguetes,
          coalesce(sum(d.cantidad) filter (where d.tipo = 'caramelos'), 0) as caramelos,
          sum(d.cantidad * case d.tipo when 'juguete' then 5 else 2 end) as puntos
        from ciya.donations d join ciya.attendees a on a.id = d.attendee
        where d.carrera = career_id
        group by a.id, a.nombre
      ) donor
    ), '[]'::jsonb)
  );
end $$;

revoke all on function public.ciya_public_career_records(text) from public, anon, authenticated;
grant execute on function public.ciya_public_career_records(text) to anon, authenticated;

commit;
