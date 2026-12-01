begin;

create or replace function public.ciya_receipts_finish(receipt_id uuid, outcome text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if outcome is null or outcome not in ('accepted','failed','retry','uncertain') then
    raise exception 'Resultado desconocido.';
  end if;
  update ciya.receipts set status=case when outcome='retry' then 'sending' else outcome end
  where id=receipt_id and status='sending';
  return found;
end $$;

commit;
