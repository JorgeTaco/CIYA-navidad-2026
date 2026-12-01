begin;

-- Invalida las credenciales anteriores que todavía podían canjearse.
select 1 from ciya.event where singleton for update;
update ciya.gold set first_scan_token = null where winner is null and first_scan_token is not null;
delete from ciya.gold_keys k using ciya.gold g where g.slot = k.slot and g.winner is null;

-- Los registros ya canjeados pueden conservar el formato histórico.
alter table ciya.gold_keys add constraint gold_keys_random_code
  check (code ~ ('^CIYA-ORO-0' || slot || '-[A-F0-9]{10}$')) not valid;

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
    redemption_code := 'CIYA-ORO-0' || slot_number || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
    insert into ciya.gold_keys (code,slot,expires_at) values (redemption_code,slot_number,'infinity');
    update ciya.gold set first_scan_token=scan_token where slot=slot_number;
  else
    select k.code into strict redemption_code from ciya.gold_keys k
    where k.slot=slot_number and k.expires_at>now();
  end if;

  return jsonb_build_object('status','available','code',redemption_code);
end $$;

commit;
