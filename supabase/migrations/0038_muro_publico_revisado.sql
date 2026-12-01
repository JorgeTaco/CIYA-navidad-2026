begin;

create table ciya.wall_submissions (
  id uuid primary key,
  message text not null check (char_length(message) between 1 and 140),
  document_number text check (document_number ~ '^[0-9]{10}$'),
  status text not null default 'pending' check (status in ('pending','approved','rejected','superseded')),
  attendee uuid references ciya.attendees(id),
  submitted_at timestamptz not null default clock_timestamp(),
  reviewed_at timestamptz
);

create index wall_submissions_pending on ciya.wall_submissions(submitted_at,id) where status='pending';
create index wall_submissions_approved on ciya.wall_submissions(reviewed_at desc,id) where status='approved';
create unique index wall_submissions_one_published_version on ciya.wall_submissions(attendee)
  where status='approved' and attendee is not null;
alter table ciya.wall_submissions enable row level security;
revoke all on ciya.wall_submissions from public, anon, authenticated, service_role;

create function public.ciya_wall_submit(payload jsonb, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  message_text text := btrim(payload->>'message', E' \t\n\r');
  supplied_document text := nullif(btrim(payload->>'cedula'), '');
  prior ciya.wall_submissions%rowtype;
begin
  if request_id is null or jsonb_typeof(payload) is distinct from 'object'
    or payload - array['message','cedula'] <> '{}'::jsonb then
    raise exception 'Solicitud del Muro no válida.';
  end if;
  if jsonb_typeof(payload->'message') is distinct from 'string'
    or coalesce(char_length(message_text),0) not between 1 and 140 then
    raise exception 'Escribe un mensaje de entre 1 y 140 caracteres.';
  end if;
  if payload ? 'cedula' and (jsonb_typeof(payload->'cedula') not in ('null','string')
    or (supplied_document is not null and supplied_document !~ '^[0-9]{10}$')) then
    raise exception 'La cédula debe tener 10 dígitos.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(request_id::text,2026));
  select * into prior from ciya.wall_submissions where id=request_id;
  if found then
    if prior.message is distinct from message_text or prior.document_number is distinct from supplied_document then
      raise exception 'La solicitud ya fue usada para otro mensaje.';
    end if;
    return '{"submitted":true}'::jsonb;
  end if;

  insert into ciya.wall_submissions(id,message,document_number) values (request_id,message_text,supplied_document);
  return '{"submitted":true}'::jsonb;
end $$;

create function public.ciya_wall_review(payload jsonb, request_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  pending ciya.wall_submissions%rowtype;
  prior ciya.requests%rowtype;
  student ciya.attendees%rowtype;
  submission_id text := payload->>'id';
  decision text := payload->>'decision';
  verified boolean := payload->'verified' = 'true'::jsonb;
  is_sealed boolean;
  result jsonb;
  awarded boolean;
begin
  perform ciya.require_role('recepcion');
  if request_id is null or jsonb_typeof(payload) is distinct from 'object'
    or payload - array['id','decision','verified'] <> '{}'::jsonb
    or coalesce(submission_id,'') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or coalesce(decision,'') not in ('approve','reject')
    or jsonb_typeof(payload->'verified') is distinct from 'boolean'
    or (decision='reject' and verified) then
    raise exception 'Revisión del Muro no válida.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(request_id::text,2026));
  select * into prior from ciya.requests where id=request_id;
  if found then
    if prior.owner is distinct from auth.uid() or prior.action <> 'wall_review' or prior.payload <> ciya_wall_review.payload then
      raise exception 'La solicitud ya fue usada para otra operación.';
    end if;
    return prior.result;
  end if;

  select snapshot is not null into strict is_sealed from ciya.event where singleton for update;
  if verified and is_sealed then raise exception 'Recepción está sellada. Puedes publicar el mensaje sin asignar boleto.'; end if;

  select * into pending from ciya.wall_submissions where id=submission_id::uuid for update;
  if not found or pending.status <> 'pending' then raise exception 'Este mensaje ya salió de la cola de revisión.'; end if;

  if verified then
    select * into student from ciya.attendees
    where cedula=pending.document_number and checked_in_at is not null for update;
    if not found then raise exception 'Acredita y verifica al estudiante antes de asignarle el boleto base.'; end if;
    if exists (select 1 from ciya.wall_submissions where attendee=student.id and status='approved'
      and (submitted_at,id) > (pending.submitted_at,pending.id)) then
      raise exception 'Ya se publicó una versión más reciente para este estudiante.';
    end if;
    update ciya.wall_submissions set status='superseded'
      where attendee=student.id and status='approved';
    update ciya.attendees set wall_message=pending.message where id=student.id;
    awarded := not exists (select 1 from ciya.tickets where source='wall:'||student.id);
    if awarded then perform ciya.issue(student.id,'wall:'||student.id,1); end if;
  end if;

  result := jsonb_build_object('status', case decision when 'approve' then 'approved' else 'rejected' end);
  update ciya.wall_submissions set status=result->>'status', attendee=student.id, reviewed_at=clock_timestamp()
    where id=pending.id;
  if awarded then result := result || jsonb_build_object('receipt',ciya.comprobante(student.id)); end if;
  insert into ciya.requests values (request_id,auth.uid(),'wall_review',payload,result);
  return result;
end $$;

-- Amplía el estado sincronizado sin cambiar las vistas ni la autorización anteriores.
alter function public.ciya_read(text) set schema ciya;
alter function ciya.ciya_read(text) rename to read_panel;
revoke all on function ciya.read_panel(text) from public, anon, authenticated;

create function public.ciya_read(panel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb := ciya.read_panel(panel);
begin
  if panel='public' then
    result := result || jsonb_build_object('wallApproved',coalesce((
      select jsonb_agg(s.message order by s.reviewed_at desc,s.id)
      from ciya.wall_submissions s where s.status='approved'
    ),'[]'));
  elsif panel='recepcion' then
    result := result || jsonb_build_object('wallPending',coalesce((
      select jsonb_agg(to_jsonb(p) order by p.submitted_at,p.id) from (
        select s.id,s.message,s.document_number as cedula,s.submitted_at,a.nombre,
          a.checked_in_at is not null as accredited
        from ciya.wall_submissions s
        left join ciya.attendees a on a.cedula=s.document_number and a.checked_in_at is not null
        where s.status='pending' order by s.submitted_at,s.id limit 30
      ) p
    ),'[]'));
  end if;
  return result;
end $$;

revoke all on function public.ciya_wall_submit(jsonb,uuid), public.ciya_wall_review(jsonb,uuid), public.ciya_read(text)
  from public, anon, authenticated;
grant execute on function public.ciya_wall_submit(jsonb,uuid), public.ciya_read(text) to anon, authenticated;
grant execute on function public.ciya_wall_review(jsonb,uuid) to authenticated;

commit;
