begin;

create or replace function ciya.top_donation_courses(cutoff timestamptz) returns jsonb
language sql stable set search_path = '' as $$
  with totals as (
    select d.carrera, d.ciclo, d.paralelo,
      coalesce(sum(d.cantidad) filter (where d.tipo = 'juguete'), 0) as juguetes,
      coalesce(sum(d.cantidad) filter (where d.tipo = 'caramelos'), 0) as caramelos,
      coalesce(sum(d.cantidad) filter (where d.tipo = 'viveres'), 0) as viveres,
      sum(d.cantidad) as total
    from ciya.donations d
    where d.attendee is null and (cutoff is null or d.creado <= cutoff)
    group by d.carrera, d.ciclo, d.paralelo
  )
  select coalesce(jsonb_agg(to_jsonb(t) order by t.carrera,t.ciclo,t.paralelo),'[]')
  from totals t
  where t.total = (select max(total) from totals);
$$;

revoke all on function ciya.top_donation_courses(timestamptz) from public, anon, authenticated;

create or replace function public.ciya_read(panel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
  is_sealed boolean;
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

  if panel in ('donaciones','canje') then
    perform ciya.require_role(panel);
    select snapshot is not null into strict is_sealed from ciya.event where singleton;
    result := jsonb_build_object('sealed',is_sealed);
    if panel = 'canje' then
      result := result || jsonb_build_object('qrClaims', coalesce((
        select jsonb_agg(jsonb_build_object('slot',g.slot,'canjeado',g.winner is not null,
          'primer_boleto',(select ciya.ticket_code(t.id) from ciya.tickets t
            where t.attendee=g.winner and t.source='gold:'||g.slot and t.item=1))
          order by g.slot)
        from ciya.gold g
      ), '[]'::jsonb));
    end if;
    return result;
  end if;

  result := ciya.read_panel(panel);

  if panel in ('recepcion','escenario') then
    result := result || jsonb_build_object('topDonationCourses', ciya.top_donation_courses(
      coalesce(result->>'sealedAt', result #>> '{snapshot,sealedAt}')::timestamptz
    ));
  end if;

  if panel='recepcion' then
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

commit;
