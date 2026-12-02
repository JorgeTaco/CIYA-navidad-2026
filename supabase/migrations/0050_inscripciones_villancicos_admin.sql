begin;

-- Conserva la lógica de escritura y exige el rol de Administración para inscribir grupos.
alter function public.ciya_write(text,jsonb,uuid) set schema ciya;
revoke all on function ciya.ciya_write(text,jsonb,uuid) from public, anon, authenticated, service_role;

create function public.ciya_write(action text, payload jsonb, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if action = 'group' then
    perform ciya.require_role('admin');
  end if;
  return ciya.ciya_write(action, payload, request_id);
end $$;

revoke all on function public.ciya_write(text,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.ciya_write(text,jsonb,uuid) to anon, authenticated;

commit;
