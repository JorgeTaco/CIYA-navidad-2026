begin;

create or replace function public.ciya_read(panel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if panel = 'deseos' then
    perform ciya.require_role('deseos');
    result := ciya.read_panel('public') || jsonb_build_object(
      'deseos', coalesce((
        select jsonb_agg(data || jsonb_build_object('id',id,'aprobado',aprobado,
          'creado',creado) order by creado)
        from ciya.deseos
      ),'[]'::jsonb));
    return result;
  end if;

  result := ciya.read_panel(panel);

  if panel='recepcion' then
    result := result || jsonb_build_object('topDonationCourses', (
      with totals as (
        select d.carrera, d.ciclo, d.paralelo,
          coalesce(sum(d.cantidad) filter (where d.tipo = 'juguete'), 0) as juguetes,
          coalesce(sum(d.cantidad) filter (where d.tipo = 'caramelos'), 0) as caramelos,
          coalesce(sum(d.cantidad) filter (where d.tipo = 'viveres'), 0) as viveres,
          sum(d.cantidad) as total
        from ciya.donations d
        where d.attendee is null
        group by d.carrera, d.ciclo, d.paralelo
      )
      select coalesce(jsonb_agg(to_jsonb(t) order by t.carrera,t.ciclo,t.paralelo),'[]')
      from totals t
      where t.total = (select max(total) from totals)
    ));
    result := result || jsonb_build_object('wallPending',coalesce((
      select jsonb_agg(to_jsonb(p) order by p.submitted_at,p.id) from (
        select s.id,s.message,s.document_number as cedula,s.submitted_at,a.nombre,
          a.checked_in_at is not null as accredited
        from ciya.wall_submissions s
        left join ciya.attendees a on a.cedula=s.document_number and a.checked_in_at is not null
        where s.status='pending' order by s.submitted_at,s.id limit 30
      ) p
    ),'[]'));
  end if;
  return result;
end $$;
revoke all on function public.ciya_read(text) from public, anon, authenticated;
grant execute on function public.ciya_read(text) to anon, authenticated;

create function public.ciya_reception_wall_export() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ciya.require_role('recepcion');

  return (
    with messages as (
      select s.id, s.message, s.status, s.submitted_at,
        a.nombre, c.nombre as carrera, a.ciclo
      from ciya.wall_submissions s
      left join ciya.attendees a on a.cedula = s.document_number
      left join ciya.carreras c on c.id = a.carrera
      union all
      select a.id, a.wall_message, 'saved', null::timestamptz, a.nombre, c.nombre, a.ciclo
      from ciya.attendees a
      left join ciya.carreras c on c.id = a.carrera
      where nullif(btrim(a.wall_message), '') is not null
        and not exists (
          select 1 from ciya.wall_submissions s
          where s.message = a.wall_message and (s.attendee = a.id or s.document_number = a.cedula)
        )
    )
    select coalesce(jsonb_agg(to_jsonb(m) - 'id' order by m.submitted_at nulls last, m.id), '[]'::jsonb)
    from messages m
  );
end $$;

revoke all on function public.ciya_reception_wall_export() from public, anon, authenticated;
grant execute on function public.ciya_reception_wall_export() to authenticated;

commit;
