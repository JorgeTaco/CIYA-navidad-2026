\set ON_ERROR_STOP on
begin;

do $$
declare
  person uuid := gen_random_uuid();
  legacy_id uuid := gen_random_uuid();
  retry_id uuid := gen_random_uuid();
  interrupted_id uuid := gen_random_uuid();
  expired_legacy_id uuid := gen_random_uuid();
  exhausted_id uuid := gen_random_uuid();
  legacy_batch jsonb;
  retry_receipt jsonb;
  interrupted_receipt jsonb;
  retry_token uuid;
  interrupted_token uuid;
  renewed_token uuid;
begin
  if has_function_privilege('anon', 'public.ciya_receipts_take_one()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.ciya_receipts_finish_attempt(uuid,uuid,text)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.ciya_receipts_take_one()', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.ciya_receipts_finish_attempt(uuid,uuid,text)', 'EXECUTE') then
    raise exception 'Las funciones de la cola deben quedar reservadas al trabajador.';
  end if;

  insert into ciya.attendees(id,cedula,nombre) values (person,'0920261601','Persona de prueba');
  insert into ciya.receipts(id,attendee,email,nombre,tickets,created_at)
  values (legacy_id,person,'recibo@example.invalid','Persona de prueba','[]','1900-01-01'),
    (retry_id,person,'recibo@example.invalid','Persona de prueba','[]','1900-01-02'),
    (interrupted_id,person,'recibo@example.invalid','Persona de prueba','[]','1900-01-03'),
    (expired_legacy_id,person,'recibo@example.invalid','Persona de prueba','[]','1900-01-04'),
    (exhausted_id,person,'recibo@example.invalid','Persona de prueba','[]','1900-01-05');
  update ciya.receipts set status = 'sending', next_attempt = now() - interval '1 second',
    first_attempt = now() - interval '2 minutes', attempts = 1 where id = expired_legacy_id;
  update ciya.receipts set first_attempt = now() - interval '10 minutes', next_attempt = now() + interval '1 minute',
    attempts = 1 where id = exhausted_id;

  legacy_batch := public.ciya_receipts_take();
  if jsonb_array_length(legacy_batch) <> 1
     or (legacy_batch->0->>'id')::uuid is distinct from legacy_id
     or (legacy_batch->0) ? 'lease_token'
     or public.ciya_receipts_finish_attempt(legacy_id, null, 'accepted')
     or not public.ciya_receipts_finish(legacy_id, 'accepted') then
    raise exception 'El trabajador anterior debe conservar el contrato y reclamar solo un comprobante.';
  end if;
  if (select status from ciya.receipts where id = expired_legacy_id) is distinct from 'uncertain'
     or (select status from ciya.receipts where id = exhausted_id) is distinct from 'uncertain' then
    raise exception 'El envío anterior vencido y el plazo de reintentos agotado deben quedar inciertos.';
  end if;

  retry_receipt := public.ciya_receipts_take_one();
  interrupted_receipt := public.ciya_receipts_take_one();
  retry_token := (retry_receipt->>'lease_token')::uuid;
  interrupted_token := (interrupted_receipt->>'lease_token')::uuid;
  if (retry_receipt->>'id')::uuid is distinct from retry_id or retry_token is null
     or (interrupted_receipt->>'id')::uuid is distinct from interrupted_id or interrupted_token is null
     or public.ciya_receipts_take_one() is distinct from 'null'::jsonb
     or public.ciya_receipts_finish(retry_id, 'failed')
     or public.ciya_receipts_finish_attempt(retry_id, gen_random_uuid(), 'failed') then
    raise exception 'Cada reclamo vigente debe ser individual y quedar ligado a su intento.';
  end if;

  if not public.ciya_receipts_finish_attempt(retry_id, retry_token, 'retry') then
    raise exception 'El trabajador debe poder programar un reintento explícito.';
  end if;
  if not exists (select 1 from ciya.receipts where id = retry_id and status = 'pending'
      and next_attempt = statement_timestamp() + interval '75 seconds' and attempts = 1)
     or public.ciya_receipts_take_one() is distinct from 'null'::jsonb then
    raise exception 'El reintento explícito debe esperar el intervalo previsto.';
  end if;
  update ciya.receipts set next_attempt = now() - interval '1 second' where id = retry_id;
  retry_receipt := public.ciya_receipts_take_one();
  renewed_token := (retry_receipt->>'lease_token')::uuid;
  if (retry_receipt->>'id')::uuid is distinct from retry_id or renewed_token is null or renewed_token = retry_token
     or public.ciya_receipts_finish_attempt(retry_id, retry_token, 'failed') then
    raise exception 'El resultado de un intento anterior no debe alterar el nuevo envío.';
  end if;
  if not public.ciya_receipts_finish_attempt(retry_id, renewed_token, 'accepted') then
    raise exception 'El intento vigente debe poder confirmar la entrega.';
  end if;
  if not exists (select 1 from ciya.receipts where id = retry_id and status = 'accepted' and attempts = 2) then
    raise exception 'La entrega confirmada y el número de intentos deben conservarse.';
  end if;

  update ciya.receipts set next_attempt = now() - interval '1 second' where id = interrupted_id;
  if public.ciya_receipts_take_one() is distinct from 'null'::jsonb then
    raise exception 'El trabajador no debe reclamar un comprobante con entrega incierta.';
  end if;
  if public.ciya_receipts_take() is distinct from '[]'::jsonb
     or public.ciya_receipts_finish_attempt(interrupted_id, interrupted_token, 'retry')
     or not exists (select 1 from ciya.receipts where id = interrupted_id and status = 'uncertain' and attempts = 1) then
    raise exception 'Un proceso interrumpido debe quedar incierto sin reenviar el comprobante.';
  end if;
end $$;

rollback;
