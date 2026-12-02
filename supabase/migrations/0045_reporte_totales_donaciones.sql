begin;

create or replace function ciya.ranking() returns jsonb
language sql stable set search_path = '' as $$
  with totals as (
    select c.id, c.nombre, c.color,
      coalesce(sum(d.cantidad) filter (where d.tipo = 'juguete'),0) as juguetes,
      coalesce(sum(d.cantidad) filter (where d.tipo = 'caramelos'),0) as caramelos,
      coalesce(sum(d.cantidad) filter (where d.tipo = 'viveres'),0) as viveres,
      count(distinct d.attendee) filter (where d.tipo in ('juguete','caramelos'))
        + count(distinct (d.ciclo,d.paralelo)) filter (
          where d.attendee is null and d.tipo in ('juguete','caramelos')
        ) as donantes
    from ciya.carreras c left join ciya.donations d on d.carrera = c.id
    group by c.id,c.nombre,c.color
  ), scored as (
    select *, juguetes + caramelos as total, juguetes * 5 + caramelos * 2 as puntos from totals
  ), ranked as (
    select *, rank() over (order by puntos desc,juguetes desc,donantes desc) as puesto from scored
  )
  select coalesce(jsonb_agg(to_jsonb(r) order by r.puesto,r.id),'[]') from ranked r;
$$;

-- Completa los respaldos sellados sin recalcular sus demás cifras.
update ciya.event e
set snapshot = jsonb_set(e.snapshot, '{ranking}', (
  select jsonb_agg(entry.row || jsonb_build_object('viveres', coalesce((
    select sum(d.cantidad)
    from ciya.donations d
    where d.carrera = entry.row->>'id' and d.tipo = 'viveres'
      and d.creado <= (e.snapshot->>'sealedAt')::timestamptz
  ), 0)) order by entry.ordinality)
  from jsonb_array_elements(e.snapshot->'ranking') with ordinality as entry(row, ordinality)
))
where e.snapshot is not null
  and exists (select 1 from jsonb_array_elements(e.snapshot->'ranking') row where not (row ? 'viveres'));

commit;
