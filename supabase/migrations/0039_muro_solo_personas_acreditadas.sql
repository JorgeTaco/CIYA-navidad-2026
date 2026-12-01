begin;

-- La cédula es obligatoria para enviar y publicar. Los mensajes anteriores se conservan.
create or replace function public.ciya_wall_submit(payload jsonb, request_id uuid) returns jsonb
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
  if jsonb_typeof(payload->'cedula') is distinct from 'string'
    or coalesce(supplied_document,'') !~ '^[0-9]{10}$' then
    raise exception 'Ingresa tu cédula de 10 dígitos.';
  end if;
  if not exists (select 1 from ciya.attendees a where a.cedula=supplied_document and a.checked_in_at is not null) then
    raise exception 'Acredita tu ingreso antes de enviar un mensaje al Muro.';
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

create or replace function public.ciya_wall_review(payload jsonb, request_id uuid) returns jsonb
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

  if decision='approve' then
    select * into student from ciya.attendees
    where cedula=pending.document_number and checked_in_at is not null for update;
    if not found then raise exception 'Solo se pueden aprobar mensajes de personas acreditadas.'; end if;
  end if;

  if verified then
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
  update ciya.wall_submissions set status=result->>'status', attendee=case when verified then student.id end, reviewed_at=clock_timestamp()
    where id=pending.id;
  if awarded then result := result || jsonb_build_object('receipt',ciya.comprobante(student.id)); end if;
  insert into ciya.requests values (request_id,auth.uid(),'wall_review',payload,result);
  return result;
end $$;

create or replace function public.ciya_read(panel text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb := ciya.read_panel(panel);
begin
  if panel='public' then
    result := result || jsonb_build_object('wallApproved',coalesce((
      select jsonb_agg(s.message order by s.reviewed_at desc,s.id)
      from ciya.wall_submissions s
      where s.status='approved' and exists (
        select 1 from ciya.attendees a where a.cedula=s.document_number and a.checked_in_at is not null
      )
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

commit;
