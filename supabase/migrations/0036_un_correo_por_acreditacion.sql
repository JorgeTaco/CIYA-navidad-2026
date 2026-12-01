begin;

-- La ruta antigua de confirmación del Muro también llama a esta función.
create or replace function ciya.receipt(person uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare
  a ciya.attendees%rowtype;
  numbers jsonb;
  receipt_id uuid;
begin
  select * into a from ciya.attendees where id = person for update;
  if a.checked_in_at is null then return jsonb_build_object('pendiente',true); end if;
  if exists (select 1 from ciya.receipts r where r.attendee = person) then
    return ciya.comprobante(person);
  end if;
  numbers := ciya.ticket_list(person);
  insert into ciya.receipts(attendee,email,nombre,tickets) values (person,a.email,a.nombre,numbers)
    returning id into receipt_id;
  return jsonb_build_object('id',receipt_id,'nombre',a.nombre,'tickets',numbers);
end $$;

commit;
