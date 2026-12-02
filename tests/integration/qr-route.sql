\set ON_ERROR_STOP on
begin;

do $$
declare
  administrator uuid := gen_random_uuid();
  receptionist uuid := gen_random_uuid();
  catalog jsonb;
  activity jsonb;
begin
  if has_function_privilege('anon','public.ciya_qr_route()','EXECUTE')
    or has_table_privilege('anon','ciya.qr_activities','SELECT')
    or has_table_privilege('authenticated','ciya.qr_activities','SELECT') then
    raise exception 'El catálogo de impresión quedó expuesto.';
  end if;

  set local role anon;
  activity := public.ciya_qr_activity('mensaje-solidario');
  if activity->>'kind' is distinct from 'mensaje'
    or activity->>'titulo' is distinct from 'Mensaje solidario'
    or public.ciya_qr_activity('trivia-gradas')->>'kind' is distinct from 'trivia'
    or public.ciya_qr_activity('meme-cheems')->>'kind' is distinct from 'meme'
    or public.ciya_qr_activity('codigo-inexistente') is not null then
    raise exception 'Los QR impresos no abren la actividad correspondiente.';
  end if;
  reset role;

  insert into auth.users(id,email) values
    (administrator,'ruta-qr-admin@example.invalid'), (receptionist,'ruta-qr-recepcion@example.invalid');
  insert into ciya.roles values (administrator,'admin'), (receptionist,'recepcion');

  perform set_config('request.jwt.claim.sub',receptionist::text,true);
  set local role authenticated;
  begin
    perform public.ciya_qr_route();
    raise exception 'Recepción pudo abrir el catálogo de Administración.';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub',administrator::text,true);
  catalog := public.ciya_qr_route();
  if jsonb_array_length(catalog->'mensajesQR') is distinct from 7
    or jsonb_array_length(catalog->'trivias') is distinct from 5
    or jsonb_array_length(catalog->'memes') is distinct from 5 then
    raise exception 'Faltan actividades en el catálogo imprimible.';
  end if;
end $$;

rollback;
