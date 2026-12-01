begin;

-- Dos QR no pueden compartir los diez caracteres que se muestran al estudiante.
create unique index gold_keys_codigo_visible on ciya.gold_keys (right(code,10))
  where code ~ '^CIYA-ORO-0[1-3]-[A-F0-9]{10}$';

create or replace function public.ciya_gold(secret uuid, scan_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  slot_number integer;
  reception_sealed boolean;
  dorado ciya.gold%rowtype;
  redemption_code text;
begin
  if scan_token is null then return jsonb_build_object('status','invalid'); end if;

  select g.slot into slot_number from ciya.gold g where g.secret=ciya_gold.secret;
  if not found then return jsonb_build_object('status','invalid'); end if;

  -- La reserva, el canje y el sellado toman los bloqueos en el mismo orden.
  select snapshot is not null into reception_sealed from ciya.event where singleton for share;
  select g.* into dorado from ciya.gold g
    where g.slot=slot_number and g.secret=ciya_gold.secret for update;
  if not found then return jsonb_build_object('status','invalid'); end if;
  if dorado.winner is not null then return jsonb_build_object('status','claimed'); end if;
  if reception_sealed then return jsonb_build_object('status','closed'); end if;
  if dorado.first_scan_token is not null and dorado.first_scan_token <> scan_token then
    return jsonb_build_object('status','scanned');
  end if;

  if dorado.first_scan_token is null then
    loop
      redemption_code := 'CIYA-ORO-0' || slot_number || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
      insert into ciya.gold_keys (code,slot,expires_at) values (redemption_code,slot_number,'infinity')
      on conflict do nothing;
      exit when found;
    end loop;
    update ciya.gold set first_scan_token=scan_token where slot=slot_number;
  else
    select k.code into strict redemption_code from ciya.gold_keys k
    where k.slot=slot_number and k.expires_at>now();
  end if;

  return jsonb_build_object('status','available','code',redemption_code);
end $$;

-- Acepta el código que aparece en pantalla y reutiliza las reglas de canje.
create function public.ciya_redeem_gold(payload jsonb, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  supplied_code text := upper(btrim(payload->>'code'));
  canonical_code text;
  full_code_pattern constant text := '^CIYA-ORO-0[1-3]-[A-F0-9]{10}$';
begin
  perform ciya.require_role('recepcion');
  if request_id is null or jsonb_typeof(payload) is distinct from 'object' then
    raise exception 'Solicitud no válida.';
  end if;
  if coalesce(supplied_code,'') !~ '^(CIYA-ORO-0[1-3]-)?[A-F0-9]{10}$' then
    raise exception 'Clave inválida o vencida. Pide al estudiante que la actualice.';
  end if;

  -- Tras un reinicio, un reintento conserva la clave original y ve la respuesta revocada.
  perform pg_advisory_xact_lock(hashtextextended(request_id::text,2026));
  select r.payload->>'code' into canonical_code from ciya.requests r
    where r.id=request_id and r.action='redeem' and r.owner=auth.uid();
  if found then
    if supplied_code is distinct from canonical_code and supplied_code is distinct from right(canonical_code,10) then
      raise exception 'La solicitud ya fue usada para otra operación.';
    end if;
  else
    select k.code into canonical_code from ciya.gold_keys k
    where k.code ~ full_code_pattern and (k.code=supplied_code or right(k.code,10)=supplied_code);
  end if;
  if canonical_code is null then
    raise exception 'Clave inválida o vencida. Pide al estudiante que la actualice.';
  end if;

  return public.ciya_write('redeem',payload || jsonb_build_object('code',canonical_code),request_id)
    || jsonb_build_object('gold_slot',split_part(canonical_code,'-',3)::integer);
end $$;

revoke all on function public.ciya_redeem_gold(jsonb,uuid) from public, anon, authenticated;
grant execute on function public.ciya_redeem_gold(jsonb,uuid) to authenticated;

commit;
