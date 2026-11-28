begin;

create or replace function public.ciya_read(panel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
  sealed jsonb;
begin
  if panel is null or panel not in ('public','qr','recepcion','escenario','admin') then
    raise exception 'Panel desconocido.';
  end if;
  if panel not in ('public','qr') then perform ciya.require_role(panel); end if;
  select snapshot into sealed from ciya.event where singleton;
  result := jsonb_build_object('ranking',coalesce(sealed->'ranking',ciya.ranking()),
    'sealed',sealed is not null, 'recepcionCerrada',sealed is not null,
    'counts',jsonb_build_object('attendees',(select count(*) from ciya.attendees where checked_in_at is not null),
      'tickets',(select count(*) from ciya.tickets t join ciya.attendees a on a.id=t.attendee where a.checked_in_at is not null),
      'donations',(select count(*) from ciya.donations),'groups',(select count(*) from ciya.groups),'wishes',(select count(*) from ciya.deseos where aprobado)));
  if panel in ('public','escenario','admin') then
    result := result || jsonb_build_object(
      'groups', coalesce((select jsonb_agg((case when panel='public'
        then jsonb_build_object('nombre',data->'nombre','carrera',data->'carrera','ciclo',data->'ciclo','categoria',data->'categoria')
        else data end) || jsonb_build_object('id',id,'orden',orden) order by orden) from ciya.groups),'[]'),
      'deseos', coalesce((select jsonb_agg(data || jsonb_build_object('id',id,'aprobado',aprobado,
        'creado',creado) order by creado) from ciya.deseos where aprobado or panel='admin'),'[]'));
  end if;
  if panel in ('escenario','admin') then
    result := result || jsonb_build_object('scores',coalesce((select jsonb_agg(data) from ciya.evaluations where kind='score'),'[]'),
      'puertas',coalesce((select jsonb_agg(data) from ciya.evaluations where kind='door'),'[]'));
  end if;
  if panel='escenario' then result := result || jsonb_build_object('snapshot',sealed); end if;
  if panel='recepcion' then
    result := result || jsonb_build_object(
      'sealedAt',sealed->'sealedAt',
      'attendees',coalesce((select jsonb_agg(to_jsonb(a)) from (
        select id,cedula,nombre,email,carrera,ciclo,checked_in_at from ciya.attendees
        order by checked_in_at desc nulls last limit 30) a),'[]'),
      'donations',coalesce((select jsonb_agg(to_jsonb(d)) from (
        select d.tipo,d.carrera,d.cantidad,d.creado,a.cedula,a.nombre,
          d.cantidad * case d.tipo when 'juguete' then 5 else 2 end as puntos
        from ciya.donations d join ciya.attendees a on a.id=d.attendee order by creado desc limit 30) d),'[]'),
      'qrClaims',coalesce((select jsonb_agg(jsonb_build_object('slot',slot,'canjeado',winner is not null)
        order by slot) from ciya.gold),'[]'),
      'receipts',coalesce((select jsonb_object_agg(id,status) from (
        select id,status from ciya.receipts order by created_at desc limit 100) r),'{}'));
  end if;
  if panel='admin' then
    result := result || jsonb_build_object('goldLinks',(select jsonb_agg(jsonb_build_object('slot',slot,'secret',secret)
      order by slot) from ciya.gold));
  end if;
  return result;
end $$;

create or replace function public.ciya_reopen_reception(expected_sealed_at timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  current_snapshot jsonb;
begin
  perform ciya.require_role('recepcion');
  if expected_sealed_at is null then
    raise exception 'Actualiza el estado de Recepción antes de reabrirla.';
  end if;

  -- Shares the event row lock with reception writes and sealing.
  select snapshot into current_snapshot from ciya.event where singleton for update;
  if current_snapshot is not null then
    if (current_snapshot->>'sealedAt')::timestamptz is distinct from expected_sealed_at then
      raise exception 'El cierre cambió en otra mesa. Revisa el estado actual e inténtalo de nuevo.';
    end if;
    update ciya.event set snapshot=null where singleton;
  end if;

  return jsonb_build_object('sealed',false);
end $$;

revoke all on function public.ciya_reopen_reception(timestamptz) from public, anon, authenticated;
grant execute on function public.ciya_reopen_reception(timestamptz) to authenticated;

commit;
