begin;

create function public.ciya_gold_test_reset_slot(target_slot integer, expected_revision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  schedule ciya.event%rowtype;
  qr ciya.gold%rowtype;
  current_revision text;
  winner_cedula text;
  void_numbers text[] := array[]::text[];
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
      raise exception 'El reinicio de QR Dorados solo se habilita en una base de pruebas.';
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
      select coalesce(array_agg('CIYA-' || to_char(t.id,'FM0000000000000000000')), array[]::text[])
        into void_numbers from ciya.tickets t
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
        || case when r.action = 'redeem' then '{"revoked":true}'::jsonb else '{}'::jsonb end
      where btrim(r.payload->>'cedula') = winner_cedula and (
        (r.action = 'redeem' and r.result->>'revoked' is distinct from 'true')
        or (r.result->'tickets') ?| void_numbers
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
    'tickets_removed', cardinality(void_numbers)
  );
end $$;

revoke all on function public.ciya_gold_test_reset_slot(integer,text) from public, anon, authenticated;
grant execute on function public.ciya_gold_test_reset_slot(integer,text) to authenticated;

commit;
