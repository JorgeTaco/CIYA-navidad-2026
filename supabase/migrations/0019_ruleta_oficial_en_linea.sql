begin;

alter table ciya.event add column if not exists official_draw jsonb not null
  default '{"revision":0,"current":null,"excluded":[],"history":[],"retry":false,"lastWinner":null}'::jsonb;

create or replace function ciya.refresh_draw_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.official_draw := new.official_draw || jsonb_build_object(
    'revision', (old.official_draw->>'revision')::bigint + 1);
  return new;
end $$;

create trigger ciya_draw_revision_on_snapshot
before update of snapshot on ciya.event for each row
when (old.snapshot is distinct from new.snapshot)
execute function ciya.refresh_draw_revision();

create or replace function public.ciya_read(panel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
  sealed jsonb;
  draw_state jsonb;
begin
  if panel is null or panel not in ('public','qr','recepcion','escenario','admin') then
    raise exception 'Panel desconocido.';
  end if;
  if panel not in ('public','qr') then perform ciya.require_role(panel); end if;
  select snapshot, official_draw into sealed, draw_state from ciya.event where singleton;
  result := jsonb_build_object('ranking',coalesce(sealed->'ranking',ciya.ranking()),
    'sealed',sealed is not null, 'recepcionCerrada',sealed is not null,
    'counts',jsonb_build_object('attendees',(select count(*) from ciya.attendees where checked_in_at is not null),
      'tickets',(select count(*) from ciya.tickets t join ciya.attendees a on a.id=t.attendee where a.checked_in_at is not null),
      'donations',(select count(*) from ciya.donations),'groups',(select count(*) from ciya.groups),'wishes',(select count(*) from ciya.deseos where aprobado)));
  if panel in ('public','escenario','admin') then
    result := result || jsonb_build_object(
      'groups', coalesce((select jsonb_agg((case when panel='public'
        then jsonb_build_object('nombre',data->'nombre','carrera',data->'carrera','ciclo',data->'ciclo','categoria',data->'categoria')
        else data end) || jsonb_build_object('id',id,'orden',orden) order by orden) from ciya.groups),'[]'),
      'deseos', coalesce((select jsonb_agg(data || jsonb_build_object('id',id,'aprobado',aprobado,
        'creado',creado) order by creado) from ciya.deseos where aprobado or panel='admin'),'[]'));
  end if;
  if panel in ('escenario','admin') then
    result := result || jsonb_build_object('scores',coalesce((select jsonb_agg(data) from ciya.evaluations where kind='score'),'[]'),
      'puertas',coalesce((select jsonb_agg(data) from ciya.evaluations where kind='door'),'[]'));
  end if;
  if panel='escenario' then
    result := result || jsonb_build_object('snapshot',sealed,'officialDraw',draw_state);
  end if;
  if panel='recepcion' then
    result := result || jsonb_build_object(
      'sealedAt',sealed->'sealedAt',
      'attendees',coalesce((select jsonb_agg(to_jsonb(a)) from (
        select id,cedula,nombre,email,carrera,ciclo,checked_in_at from ciya.attendees
        order by checked_in_at desc nulls last limit 30) a),'[]'),
      'donations',coalesce((select jsonb_agg(to_jsonb(d)) from (
        select d.tipo,d.carrera,d.cantidad,d.creado,a.cedula,a.nombre,
          d.cantidad * case d.tipo when 'juguete' then 5 else 2 end as puntos
        from ciya.donations d join ciya.attendees a on a.id=d.attendee order by creado desc limit 30) d),'[]'),
      'qrClaims',coalesce((select jsonb_agg(jsonb_build_object('slot',slot,'canjeado',winner is not null)
        order by slot) from ciya.gold),'[]'),
      'receipts',coalesce((select jsonb_object_agg(id,status) from (
        select id,status from ciya.receipts order by created_at desc limit 100) r),'{}'));
  end if;
  if panel='admin' then
    result := result || jsonb_build_object('goldLinks',(select jsonb_agg(jsonb_build_object('slot',slot,'secret',secret)
      order by slot) from ciya.gold));
  end if;
  return result;
end $$;

create or replace function public.ciya_official_draw(command text, expected_revision bigint, prize text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  sealed jsonb;
  original jsonb;
  drawing jsonb;
  pending jsonb;
  pool jsonb;
  chosen jsonb;
  record jsonb;
  outcome text;
  clock_ms bigint;
  size integer;
  selected integer;
  sample bigint;
  reward text;
begin
  perform ciya.require_role('escenario');
  if command is null or command not in ('start','advance','delivered','absent') or expected_revision is null then
    raise exception 'Operación de sorteo no válida.';
  end if;

  -- Seal, reopen and all draw transitions serialize on the same event row.
  select snapshot, official_draw into sealed, original from ciya.event where singleton for update;
  if expected_revision is distinct from (original->>'revision')::bigint then
    return jsonb_build_object('snapshot',sealed,'officialDraw',original);
  end if;

  drawing := original;
  pending := nullif(drawing->'current','null'::jsonb);
  clock_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;

  if command='start' then
    if pending is not null then return jsonb_build_object('snapshot',sealed,'officialDraw',drawing); end if;
    if sealed is null then raise exception 'Cierra Recepción Solidaria para cargar los boletos oficiales.'; end if;
  elsif pending is not null then
    if pending->>'expiresAt' is null then
      if command='advance' and (pending->>'revealAt')::bigint <= clock_ms then
        drawing := drawing || jsonb_build_object('current',pending || jsonb_build_object('expiresAt',clock_ms + 45000));
      end if;
    elsif (pending->>'expiresAt')::bigint <= clock_ms then
      outcome := 'sin comparecencia';
    elsif command='delivered' then
      outcome := 'entregado';
    elsif command='absent' then
      outcome := 'ausente';
    end if;
  end if;

  if outcome is not null then
    record := pending || jsonb_build_object('estado',outcome,'creado',clock_ms);
    drawing := drawing || jsonb_build_object(
      'current',null,'history',drawing->'history' || jsonb_build_array(record),
      'retry',outcome <> 'entregado',
      'excluded',case when outcome='entregado' then '[]'::jsonb
        else drawing->'excluded' || jsonb_build_array(pending->>'person') end,
      'lastWinner',case when outcome='entregado' then record end);
  end if;

  if sealed is not null and drawing->'current'='null'::jsonb
      and (command='start' or (drawing->>'retry')::boolean) then
    with unavailable as (
      select person from jsonb_array_elements_text(drawing->'excluded') as excluded(person)
      union
      select item->>'person' from jsonb_array_elements(drawing->'history') as history(item)
        where item->>'estado'='entregado'
    )
    select coalesce(jsonb_agg(t.ticket order by t.position),'[]'::jsonb) into pool
    from jsonb_array_elements(sealed->'tickets') with ordinality as t(ticket,position)
    where not exists (select 1 from unavailable where person=t.ticket->>'person');

    size := jsonb_array_length(pool);
    if size=0 then
      if (drawing->>'retry')::boolean then
        drawing := drawing || '{"retry":false,"excluded":[]}'::jsonb;
      else
        raise exception 'No quedan boletos elegibles.';
      end if;
    else
      -- The first 32 UUID bits are random. Rejection avoids bias at uneven sizes.
      loop
        sample := ('x' || substr(gen_random_uuid()::text,1,8))::bit(32)::bigint;
        exit when sample < 4294967296 - (4294967296 % size);
      end loop;
      selected := (sample % size)::integer;
      chosen := pool->selected;
      reward := case when (drawing->>'retry')::boolean then drawing->'history'->-1->>'premio'
        else nullif(btrim(left(prize,120)),'') end;
      drawing := drawing || jsonb_build_object(
        'current',chosen || jsonb_build_object('premio',coalesce(reward,'Premio Sorpresa CIYA 2026'),
          'revealAt',clock_ms + 4100,'expiresAt',null),
        'wheel',jsonb_build_object('total',size,'index',selected,'names',case when size <= 12 then
          (select jsonb_agg(t.ticket->'nombre' order by t.position)
           from jsonb_array_elements(pool) with ordinality as t(ticket,position)) else '[]'::jsonb end),
        'retry',false,'lastWinner',null);
    end if;
  end if;

  if drawing is distinct from original then
    drawing := drawing || jsonb_build_object('revision',expected_revision + 1);
    update ciya.event set official_draw=drawing where singleton;
  end if;
  return jsonb_build_object('snapshot',sealed,'officialDraw',drawing);
end $$;

revoke all on function public.ciya_official_draw(text,bigint,text) from public, anon, authenticated;
grant execute on function public.ciya_official_draw(text,bigint,text) to authenticated;

commit;
