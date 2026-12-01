begin;

-- El consecutivo se rellena a seis posiciones y conserva todos sus dígitos.
create or replace function ciya.ticket_code(ticket_id bigint) returns text
language sql immutable set search_path = '' as $$
  select 'CIYA-2026-' || lpad(ticket_id::text, greatest(6, length(ticket_id::text)), '0');
$$;

create or replace function ciya.ticket_code(value text) returns text
language sql immutable set search_path = '' as $$
  select case when value ~ '^CIYA-[0-9]{19}$'
    then 'CIYA-2026-' || lpad(digits, greatest(6, length(digits)), '0')
    else value end
  from (select ltrim(substr(value, 6), '0') as digits) as legacy;
$$;

create or replace function public.ciya_gold_test_reset_slot(target_slot integer, expected_revision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  schedule ciya.event%rowtype;
  qr ciya.gold%rowtype;
  current_revision text;
  winner_cedula text;
  void_numbers text[] := array[]::text[];
  tickets_removed integer := 0;
  receipt_status text;
  slots jsonb;
begin
  perform ciya.require_role('admin');

  if target_slot is null then
    select * into strict schedule from ciya.event where singleton;
  else
    -- Match the lock order used by scan, redemption and seal.
    select * into strict schedule from ciya.event where singleton for update;
    if schedule.gold_test_reset_enabled is distinct from true then
      raise exception 'La corrección de canjes de QR Dorados está desactivada en esta base.';
    end if;
    if schedule.snapshot is not null then
      raise exception 'Recepción sellada. Ya no se pueden reiniciar los QR Dorados.';
    end if;
    select g.* into qr from ciya.gold g where g.slot = target_slot for update;
    if not found then raise exception 'Selecciona un QR Dorado válido.'; end if;
    select g.xmin::text into current_revision from ciya.gold g where g.slot = target_slot;
    if expected_revision is distinct from current_revision then
      raise exception 'El QR Dorado cambió desde que lo seleccionaste. Revisa su estado.'
        using errcode = '40001';
    end if;
    if qr.winner is null and qr.first_scan_token is null
      and not exists (select 1 from ciya.gold_keys where slot = target_slot) then
      raise exception 'Este QR Dorado ya está disponible.';
    end if;

    if qr.winner is not null then
      select a.cedula into winner_cedula from ciya.attendees a where a.id = qr.winner;
      -- Los comprobantes y reintentos anteriores pueden conservar cualquiera de los dos formatos.
      select count(*)::integer,
        coalesce(array_agg(ciya.ticket_code(t.id)), array[]::text[])
        || coalesce(array_agg('CIYA-' || to_char(t.id,'FM0000000000000000000')), array[]::text[])
        into tickets_removed, void_numbers from ciya.tickets t
        where t.attendee = qr.winner and t.source = 'gold:' || target_slot;

      -- Prevent the mail worker from leasing a pending receipt with old ticket numbers.
      for receipt_status in
        select r.status from ciya.receipts r
        where r.attendee = qr.winner and r.tickets ?| void_numbers
        order by r.id for update
      loop
        if receipt_status = 'sending' then
          raise exception 'Hay un comprobante en proceso de envío. Vuelve a intentar cuando termine.';
        end if;
      end loop;
      update ciya.receipts r set tickets = r.tickets - void_numbers
        where r.attendee = qr.winner and r.status = 'pending' and r.tickets ?| void_numbers;

      -- Keep request IDs occupied so a delayed retry cannot redeem the QR again.
      update ciya.requests r set result = r.result
        || case when (r.result->'tickets') ?| void_numbers
          then jsonb_build_object('tickets',(r.result->'tickets') - void_numbers) else '{}'::jsonb end
        || case when (r.result #> '{receipt,tickets}') ?| void_numbers
          then jsonb_build_object('receipt',r.result->'receipt'
            || jsonb_build_object('tickets',(r.result #> '{receipt,tickets}') - void_numbers))
          else '{}'::jsonb end
        || case when r.action = 'redeem' then '{"revoked":true}'::jsonb else '{}'::jsonb end
      where btrim(r.payload->>'cedula') = winner_cedula and (
        (r.action = 'redeem' and r.result->>'revoked' is distinct from 'true')
        or (r.result->'tickets') ?| void_numbers
        or (r.result #> '{receipt,tickets}') ?| void_numbers
      );
      delete from ciya.tickets t where t.attendee = qr.winner and t.source = 'gold:' || target_slot;
    end if;

    update ciya.gold set winner = null, claimed_at = null, first_scan_token = null
      where slot = target_slot;
    delete from ciya.gold_keys where slot = target_slot;
  end if;

  select jsonb_agg(jsonb_build_object(
    'slot', g.slot, 'revision', g.xmin::text,
    'status', case
      when g.winner is not null then 'claimed'
      when g.first_scan_token is not null or exists (select 1 from ciya.gold_keys k where k.slot = g.slot)
        then 'reserved'
      else 'available'
    end,
    'ticket_count', (select count(*) from ciya.tickets t
      where t.attendee = g.winner and t.source = 'gold:' || g.slot)
  ) order by g.slot) into slots from ciya.gold g;

  return jsonb_build_object(
    'enabled', schedule.gold_test_reset_enabled and schedule.snapshot is null,
    'sealed', schedule.snapshot is not null,
    'slots', slots,
    'reset_slot', target_slot,
    'tickets_removed', tickets_removed
  );
end $$;

revoke all on function public.ciya_gold_test_reset_slot(integer,text) from public, anon, authenticated;
grant execute on function public.ciya_gold_test_reset_slot(integer,text) to authenticated;

-- Recepción puede detectar un nuevo canje aunque el QR siga marcado como canjeado.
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
      'deseos', coalesce((select jsonb_agg(data || jsonb_build_object('id',id,'aprobado',aprobado,
        'creado',creado) order by creado) from ciya.deseos where aprobado or panel='admin'),'[]'));
  end if;
  if panel in ('escenario','admin') then
    result := result || jsonb_build_object(
      'groups',coalesce((select jsonb_agg(data || jsonb_build_object('id',id,'orden',orden)
        order by orden) from ciya.groups),'[]'),
      'scores',coalesce((select jsonb_agg(data) from ciya.evaluations where kind='score'),'[]'),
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
      'qrClaims',coalesce((select jsonb_agg(jsonb_build_object('slot',g.slot,'canjeado',g.winner is not null,
        'primer_boleto',(select ciya.ticket_code(t.id) from ciya.tickets t
          where t.attendee=g.winner and t.source='gold:'||g.slot and t.item=1))
        order by g.slot) from ciya.gold g),'[]'),
      'receipts',coalesce((select jsonb_object_agg(id,status) from (
        select id,status from ciya.receipts order by created_at desc limit 100) r),'{}'));
  end if;
  if panel='admin' then
    result := result || jsonb_build_object('goldLinks',(select jsonb_agg(jsonb_build_object('slot',slot,'secret',secret)
      order by slot) from ciya.gold));
  end if;
  return result;
end $$;

commit;
