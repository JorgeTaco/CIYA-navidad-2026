\set ON_ERROR_STOP on
begin;

do $$
declare
  receptionist uuid := gen_random_uuid();
  administrator uuid := gen_random_uuid();
  donation_request uuid := gen_random_uuid();
  gift jsonb := '{"carrera":"hidraulica","ciclo":"ciclo4","paralelo":"a","juguetes":2,"caramelos":3,"viveres":5}';
  response jsonb;
  initial_tickets bigint := (select count(*) from ciya.tickets);
  previous_rank jsonb := (select item from jsonb_array_elements(ciya.ranking()) item where item->>'id'='hidraulica');
  updated_rank jsonb;
begin
  insert into auth.users(id,email) values
    (receptionist,'recepcion-donaciones@example.invalid'), (administrator,'admin-donaciones@example.invalid');
  insert into ciya.roles values (receptionist,'recepcion'), (administrator,'admin');

  perform set_config('request.jwt.claim.sub',administrator::text,true);
  begin
    perform public.ciya_write('donate',gift,donation_request);
    raise exception 'Una cuenta sin Recepción pudo registrar una donación.';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',receptionist::text,true);
  begin
    perform public.ciya_write('donate',gift || '{"juguetes":0,"caramelos":0,"viveres":0}',donation_request);
    raise exception 'Se registró una donación vacía.';
  exception when raise_exception then
    if sqlerrm <> 'Ingresa al menos una cantidad mayor que cero.' then raise; end if;
  end;
  begin
    perform public.ciya_write('donate',gift || '{"juguetes":1.5}',donation_request);
    raise exception 'Se registró una cantidad fraccionaria.';
  exception when raise_exception then
    if sqlerrm <> 'Las cantidades deben ser enteros entre 0 y 1000.' then raise; end if;
  end;
  begin
    perform public.ciya_write('donate','{"carrera":"hidraulica","cedula":"0920260001","tipo":"juguete","cantidad":2}',donation_request);
    raise exception 'Se recibió una donación individual nueva.';
  exception when raise_exception then
    if sqlerrm <> 'Ingresa una carrera, un ciclo y un paralelo válidos.' then raise; end if;
  end;

  response := public.ciya_write('donate',gift,donation_request);
  if response is distinct from '{"registrada":true}'::jsonb
    or public.ciya_write('donate',gift,donation_request) is distinct from response
    or not (public.ciya_reception_career_records('hidraulica')->'courses' @>
      '[{"ciclo":"ciclo4","paralelo":"A","juguetes":2,"caramelos":3,"viveres":5,"puntos":16}]')
    or not (public.ciya_public_career_records('hidraulica')->'courses' @>
      '[{"ciclo":"ciclo4","paralelo":"A","juguetes":2,"caramelos":3,"viveres":5,"puntos":16}]')
    or (select count(*) from ciya.tickets) <> initial_tickets then
    raise exception 'La donación no conservó las cantidades, la idempotencia o los boletos.';
  end if;

  select item into updated_rank from jsonb_array_elements(ciya.ranking()) item where item->>'id'='hidraulica';
  if (updated_rank->>'puntos')::integer <> (previous_rank->>'puntos')::integer + 16
    or (updated_rank->>'donantes')::integer <> (previous_rank->>'donantes')::integer + 1 then
    raise exception 'El ranking no contó una sola vez al curso o asignó puntos incorrectos.';
  end if;
end $$;

rollback;
