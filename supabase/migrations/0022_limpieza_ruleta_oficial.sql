begin;

-- Limpieza de prueba de la ruleta conectada. Conserva como entregados solo los
-- premios ya adjudicados y deja la ruleta sin participantes ni giros pendientes.
-- Un respaldo nuevo reabre la ruleta limpia.
create or replace function ciya.refresh_draw_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.official_draw := new.official_draw || jsonb_build_object(
    'revision', (old.official_draw->>'revision')::bigint + 1,
    'cleaned', false);
  return new;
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
  if command is null or command not in ('start','advance','delivered','absent','clean') or expected_revision is null then
    raise exception 'Operación de sorteo no válida.';
  end if;

  -- Seal, reopen, giro y limpieza se serializan sobre la misma fila del evento.
  select snapshot, official_draw into sealed, original from ciya.event where singleton for update;
  if expected_revision is distinct from (original->>'revision')::bigint then
    return jsonb_build_object('snapshot',sealed,'officialDraw',original);
  end if;

  drawing := original;
  pending := nullif(drawing->'current','null'::jsonb);
  clock_ms := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;

  if command='clean' then
    drawing := jsonb_build_object(
      'current', null,
      'excluded', '[]'::jsonb,
      'history', coalesce((select jsonb_agg(item) from jsonb_array_elements(
        coalesce(original->'history','[]'::jsonb)) as item where item->>'estado'='entregado'),'[]'::jsonb),
      'retry', false,
      'lastWinner', null,
      'cleaned', true
    );
  else
    if command='start' then
      if pending is not null then return jsonb_build_object('snapshot',sealed,'officialDraw',drawing); end if;
      if sealed is null then raise exception 'Cierra Recepción Solidaria para cargar los boletos oficiales.'; end if;
      if (drawing->>'cleaned')::boolean then
        raise exception 'Cierra Recepción de nuevo para cargar boletos y volver a girar.';
      end if;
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
          'retry',false,'lastWinner',null,'cleaned',false);
      end if;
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
