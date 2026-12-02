\set ON_ERROR_STOP on
begin;

do $$
declare
  donation_desk uuid := gen_random_uuid();
  gold_desk uuid := gen_random_uuid();
  reception uuid := gen_random_uuid();
  donation jsonb := '{"carrera":"industrial","ciclo":"ciclo2","paralelo":"B","juguetes":2,"caramelos":4,"viveres":1}';
  document_number text := '0920260770';
  secret uuid;
  ticket_code text;
  redeemed jsonb;
begin
  insert into auth.users(id,email) values
    (donation_desk,'mesa-donaciones@example.invalid'),
    (gold_desk,'mesa-canje@example.invalid'),
    (reception,'mesa-recepcion@example.invalid');
  insert into ciya.roles values (donation_desk,'donaciones'), (gold_desk,'canje'), (reception,'recepcion');
  insert into ciya.attendees(cedula,nombre,carrera,ciclo,checked_in_at)
    values (document_number,'Participante acreditado','industrial','ciclo2',now());
  select g.secret into strict secret from ciya.gold g where g.slot=1;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub',donation_desk::text,true);
  if public.ciya_read('donaciones') <> '{"sealed":false}'::jsonb
    or not (public.ciya_my_roles()->'roles' @> '["donaciones"]'::jsonb) then
    raise exception 'Donaciones debe recibir su estado de cierre y su rol.';
  end if;
  perform public.ciya_write('donate',donation,gen_random_uuid());
  begin
    perform public.ciya_read('recepcion');
    raise exception 'Donaciones obtuvo registros privados de Recepción.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ciya_redeem_gold('{}',gen_random_uuid());
    raise exception 'Donaciones obtuvo permiso de canje.';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',gold_desk::text,true);
  if not (public.ciya_read('canje') ? 'qrClaims')
    or public.ciya_read('canje') ?| array['attendees','goldLinks','wallPending','receipts']
    or jsonb_array_length(public.ciya_reception_search(document_number)) <> 1 then
    raise exception 'Canje no obtuvo la consulta limitada a su mesa.';
  end if;
  set local role anon;
  ticket_code := public.ciya_gold(secret,gen_random_uuid())->>'code';
  set local role authenticated;
  redeemed := public.ciya_redeem_gold(
    jsonb_build_object('cedula',document_number,'confirmed',true,'code',right(ticket_code,10)),gen_random_uuid());
  if jsonb_array_length(redeemed->'tickets') is distinct from 3 then
    raise exception 'La mesa de Canje no pudo entregar los tres boletos.';
  end if;
  begin
    perform public.ciya_write('donate',donation,gen_random_uuid());
    raise exception 'Canje obtuvo permiso de donaciones.';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.ciya_read('recepcion');
    raise exception 'Canje obtuvo registros privados de Recepción.';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',reception::text,true);
  if not public.ciya_access('donaciones') or not public.ciya_access('canje') then
    raise exception 'Recepción perdió su acceso a las mesas existentes.';
  end if;
end $$;

rollback;
