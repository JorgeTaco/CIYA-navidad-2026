begin;

alter table ciya.receipts add column if not exists lease_token uuid;

create or replace function ciya.claim_receipt(token uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
  worker_time timestamptz := statement_timestamp();
  receipt jsonb;
begin
  -- Un proceso que dejó de responder pudo entregar el comprobante.
  with expired as (
    select r.id from ciya.receipts r
    where (r.status = 'sending' and r.next_attempt <= worker_time)
       or (r.status = 'pending' and r.first_attempt <= worker_time - interval '10 minutes')
    for update skip locked
  )
  update ciya.receipts r set status = 'uncertain', lease_token = null
  from expired where r.id = expired.id;

  with available as (
    select r.id from ciya.receipts r
    where r.status = 'pending' and r.next_attempt <= worker_time
      and (r.first_attempt is null or r.first_attempt > worker_time - interval '10 minutes')
    order by r.created_at, r.id limit 1 for update skip locked
  ), leased as (
    update ciya.receipts r set status = 'sending', next_attempt = worker_time + interval '2 minutes',
      attempts = r.attempts + 1, first_attempt = coalesce(r.first_attempt, worker_time), lease_token = token
    from available where r.id = available.id
    returning r.id, r.email, r.nombre, r.tickets, r.created_at, r.lease_token
  )
  select to_jsonb(leased) into receipt from leased;
  return receipt;
end $$;

create or replace function ciya.finish_receipt(receipt_id uuid, token uuid, outcome text) returns boolean
language plpgsql set search_path = '' as $$
declare
  worker_time timestamptz := statement_timestamp();
begin
  if outcome is null or outcome not in ('accepted', 'failed', 'retry', 'uncertain') then
    raise exception 'Resultado desconocido.';
  end if;
  update ciya.receipts r set
    status = case
      when outcome <> 'retry' then outcome
      when r.first_attempt <= worker_time - interval '10 minutes' then 'uncertain'
      else 'pending'
    end,
    next_attempt = case when outcome = 'retry' then worker_time + interval '75 seconds' else r.next_attempt end,
    lease_token = null
  where r.id = receipt_id and r.status = 'sending' and r.next_attempt > worker_time
    and r.lease_token is not distinct from token;
  return found;
end $$;

-- Las funciones antiguas siguen disponibles mientras se actualiza el trabajador.
create or replace function public.ciya_receipts_take() returns jsonb
language sql security definer set search_path = '' as $$
  select case when r.receipt is null then '[]'::jsonb else jsonb_build_array(r.receipt - 'lease_token') end
  from (select ciya.claim_receipt(null) as receipt) r;
$$;

create or replace function public.ciya_receipts_finish(receipt_id uuid, outcome text) returns boolean
language sql security definer set search_path = '' as $$
  select ciya.finish_receipt(receipt_id, null, outcome);
$$;

create or replace function public.ciya_receipts_take_one() returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(ciya.claim_receipt(gen_random_uuid()), 'null'::jsonb);
$$;

create or replace function public.ciya_receipts_finish_attempt(receipt_id uuid, lease_token uuid, outcome text) returns boolean
language sql security definer set search_path = '' as $$
  select case when lease_token is null then false else ciya.finish_receipt(receipt_id, lease_token, outcome) end;
$$;

revoke all on function ciya.claim_receipt(uuid), ciya.finish_receipt(uuid,uuid,text)
  from public, anon, authenticated, service_role;
revoke all on function public.ciya_receipts_take_one(), public.ciya_receipts_finish_attempt(uuid,uuid,text)
  from public, anon, authenticated;
grant execute on function public.ciya_receipts_take_one(), public.ciya_receipts_finish_attempt(uuid,uuid,text)
  to service_role;

commit;
