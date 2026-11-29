begin;

-- Código de boleto legible: CIYA-2026-000012 (evento, año y consecutivo corto).
-- Se mantiene la compatibilidad con los respaldos y comprobantes antiguos.
create or replace function ciya.ticket_code(ticket_id bigint) returns text
language sql immutable set search_path = '' as $$
  select 'CIYA-2026-' || lpad(ticket_id::text, 6, '0');
$$;

create or replace function ciya.ticket_code(value text) returns text
language sql immutable set search_path = '' as $$
  select case
    when value ~ '^CIYA-[0-9]{19}$' then 'CIYA-2026-' || lpad(right(value, 6), 6, '0')
    else value
  end;
$$;

create or replace function ciya.ticket_codes(codes jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(ciya.ticket_code(value) order by ordinal), '[]'::jsonb)
  from jsonb_array_elements_text(codes) with ordinality as item(value, ordinal);
$$;

create or replace function ciya.normalize_ticket(value jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when value ? 'number' and jsonb_typeof(value->'number') = 'string'
    then value || jsonb_build_object('number', ciya.ticket_code(value->>'number'))
    else value
  end;
$$;

create or replace function ciya.ticket_list(person uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(ciya.ticket_code(t.id) order by t.id),'[]')
  from ciya.tickets t where t.attendee = person;
$$;

create or replace function ciya.snapshot(seal_time timestamptz) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('version',2,'event','ciya-navidad-2026','sealedAt',seal_time,
    'ranking',ciya.ranking(),
    'wishes',coalesce((select jsonb_agg(data order by creado) from ciya.deseos where aprobado),'[]'),
    'tickets',coalesce((select jsonb_agg(jsonb_build_object('number',ciya.ticket_code(t.id),
      'person',a.id,'nombre',a.nombre) order by t.id)
      from ciya.tickets t join ciya.attendees a on a.id=t.attendee where a.checked_in_at is not null and not a.previous_winner),'[]'));
$$;

-- Comprobantes pendientes, solicitudes guardadas y estado publicado: todos
-- pasan al formato nuevo sin perder el historial ni volver a abrir Recepción.
update ciya.receipts r
set tickets = ciya.ticket_codes(r.tickets)
where exists (
  select 1 from jsonb_array_elements_text(r.tickets) as item(value)
  where value ~ '^CIYA-[0-9]{19}$'
);

update ciya.requests r
set result = r.result || jsonb_build_object('tickets', ciya.ticket_codes(r.result->'tickets'))
where jsonb_typeof(r.result->'tickets') = 'array'
  and exists (
    select 1 from jsonb_array_elements_text(r.result->'tickets') as item(value)
    where value ~ '^CIYA-[0-9]{19}$'
  );

update ciya.event e
set snapshot = case when snapshot is null then null else snapshot || jsonb_build_object(
    'tickets',(
      select coalesce(jsonb_agg(ciya.normalize_ticket(ticket) order by position),'[]'::jsonb)
      from jsonb_array_elements(snapshot->'tickets') with ordinality as item(ticket,position)
    )
  ) end,
  official_draw = official_draw || jsonb_build_object(
    'revision',(official_draw->>'revision')::bigint + 1,
    'current',case when jsonb_typeof(official_draw->'current') = 'object'
      then ciya.normalize_ticket(official_draw->'current') else official_draw->'current' end,
    'lastWinner',case when jsonb_typeof(official_draw->'lastWinner') = 'object'
      then ciya.normalize_ticket(official_draw->'lastWinner') else official_draw->'lastWinner' end,
    'history',(
      select coalesce(jsonb_agg(ciya.normalize_ticket(ticket) order by position),'[]'::jsonb)
      from jsonb_array_elements(official_draw->'history') with ordinality as item(ticket,position)
    )
  )
where singleton;

commit;
