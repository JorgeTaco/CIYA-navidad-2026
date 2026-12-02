do $recarga$
declare
  administrator uuid;
begin
  lock table auth.users, ciya.roles in share row exclusive mode;

  begin
    select user_id into strict administrator from ciya.roles where panel = 'admin';
  exception
    when no_data_found or too_many_rows then
      raise exception 'La recarga requiere exactamente una cuenta con rol admin.';
  end;

  delete from ciya.roles where user_id = administrator and panel <> 'admin';
  delete from auth.users where id <> administrator;

  truncate ciya.wall_submissions, ciya.receipts, ciya.requests, ciya.gold_keys,
    ciya.gold, ciya.tickets, ciya.donations, ciya.attendees, ciya.evaluations,
    ciya.groups, ciya.deseos, ciya.event restart identity;
  insert into ciya.event default values;
  insert into ciya.gold(slot) select generate_series(1, 3);

  create temporary table population on commit drop as
  select n, c.id as carrera, c.nombre as carrera_nombre,
    '9900' || lpad(n::text, 6, '0') as cedula,
    (array['Valentina','Mateo','Camila','Joaquín','Lucía','Sebastián','Isabela',
      'Daniel','Martina','Nicolás','Sofía','Alejandro','Emilia','Andrés','Antonella',
      'Gabriel','Paula','Diego','Renata','Bruno'])[1 + (n - 1) % 20] || ' ' ||
    (array['Vega','Salazar','Paredes','Molina','Rojas','Herrera','Cárdenas',
      'Flores','Luna','Castillo','Viteri','Arias','Mejía','Ortega','Guerrero'])[1 + (n - 1) / 20]
      || ' ' || (array['Mora','Paz','Ruiz','León','Torres','Cruz','Vera'])[1 + n % 7] as nombre
  from generate_series(1, 300) n
  join (select *, row_number() over (order by id) - 1 as position from ciya.carreras) c
    on c.position = n % 5;

  insert into ciya.attendees(cedula,nombre,email,carrera,ciclo,checked_in_at)
  select cedula,nombre,'registro.' || n || '@example.invalid',carrera,
    'ciclo' || (1 + n % 8), now() - interval '3 minutes' - (301 - n) * interval '12 seconds'
  from pg_temp.population;

  create temporary view people as
  select p.*, a.id, a.email, a.checked_in_at
  from pg_temp.population p join ciya.attendees a using (cedula);

  insert into ciya.donations(attendee,carrera,tipo,cantidad,creado)
  select id,carrera,case when n % 3 = 0 then 'juguete' else 'caramelos' end,
    1 + n % 7,checked_in_at + interval '1 minute'
  from pg_temp.people where n % 7 < 4;
  perform ciya.issue(attendee,'donation:' || id,
      cantidad * case tipo when 'juguete' then 2 else 1 end) from ciya.donations;

  with messages as (
    select *, (array['Gracias a quienes siempre comparten sus apuntes.',
      'Que estas fiestas nos encuentren cerca de quienes queremos.',
      'Hoy me llevo la alegría de haber trabajado en equipo.',
      'Un abrazo a quienes pasaron el semestre lejos de casa.',
      'Que en nuestra facultad siempre haya un lugar para escuchar.',
      'Gracias por hacerme sentir parte desde el primer día.'])[1 + (n / 3) % 6] as message
    from pg_temp.people where n % 3 = 0
  )
  insert into ciya.wall_submissions(id,message,document_number,status,attendee,submitted_at,reviewed_at)
  select gen_random_uuid(),message,cedula,
    case when n % 12 = 0 then 'pending' else 'approved' end,
    id,checked_in_at,case when n % 12 <> 0 then checked_in_at + interval '2 minutes' end
  from messages;
  update ciya.attendees a set wall_message = m.message
  from ciya.wall_submissions m where m.attendee = a.id and m.status = 'approved';
  perform ciya.issue(attendee,'wall:' || attendee,1)
    from ciya.wall_submissions where status = 'approved';

  update ciya.gold g set winner = p.id, claimed_at = p.checked_in_at,
    first_scan_token = gen_random_uuid()
  from pg_temp.people p where g.slot = p.n and g.slot <= 2;
  insert into ciya.gold_keys(code,slot,expires_at)
  select 'CIYA-ORO-0' || slot || '-' || upper(substr(replace(secret::text,'-',''),1,10)),
    slot,'infinity' from ciya.gold where winner is not null;
  perform ciya.issue(winner,'gold:' || slot,3) from ciya.gold where winner is not null;

  insert into ciya.receipts(attendee,email,nombre,tickets,status,created_at,attempts)
  select id,email,nombre,ciya.ticket_list(id),
    case when n % 23 = 0 then 'uncertain' when n % 17 = 0 then 'failed' else 'accepted' end,
    checked_in_at,1
  from pg_temp.people;

  insert into ciya.deseos(data,aprobado,creado)
  select jsonb_build_object('nombre',nombre,'rol',case when n % 11 = 0 then 'docente' else 'estudiante' end,
    'carrera',carrera_nombre,'frase',(array[
    'Quiero abrir un espacio de tutorías entre compañeros para quienes recién llegan.',
    'Espero que podamos construir proyectos que resuelvan problemas de nuestra comunidad.',
    'Deseo que tengamos más oportunidades para compartir lo que hacemos en los laboratorios.',
    'Quiero terminar mi proyecto de grado y celebrar con mi familia.',
    'Que encontremos tiempo para acompañar a quienes están pasando por un momento difícil.',
    'Me gustaría organizar una feria donde todas las carreras puedan trabajar juntas.',
    'Espero participar en más iniciativas de reciclaje y cuidado del agua.'
    ])[1 + (n / 4) % 7]), n % 12 <> 0,checked_in_at
  from pg_temp.people where n % 4 = 0;

  insert into ciya.groups(data)
  select jsonb_build_object('nombre', lineup.group_name,'representante',p.nombre,
    'carrera',p.carrera,'ciclo','ciclo' || (1 + p.n % 8),'cancion',lineup.song,
    'categoria',(array['Acústico / Rock Navideño','Villancico Parodia CIYA','Coro de Carrera'])[1 + p.n % 3],
    'integrantes',(select jsonb_agg(m.nombre order by m.n) from pg_temp.people m
      where m.carrera = p.carrera and m.n between p.n and p.n + 25))
  from unnest(
    array['Coro del Taller','Voces del Alba','Circuito de Luz','Noche Andina','Estrella del Campus',
      'Los del Laboratorio','Brisa de Diciembre','Armonía de Invierno','Ritmo del Valle','Coro Amanecer',
      'Cuerdas del Patio','Voces de la Montaña','Pasos de Belén','Ensamble Horizonte','Luz de los Andes'],
    array['Campana sobre campana','Noche de paz','Los peces en el río','El burrito sabanero',
      'Vamos, pastorcillos','Navidad en el taller','A la nanita nana','Ya viene el niñito',
      'Dulce Jesús mío','Adeste fideles','Mi burrito del campus','La primera Navidad',
      'Pastores venid','Ven a mi casa esta Navidad','Navidad blanca']
  ) with ordinality as lineup(group_name,song,position)
  join pg_temp.people p on p.n = lineup.position;

  insert into ciya.evaluations(kind,subject,data)
  select 'score',id::text,jsonb_build_object('grupoId',id,'criterios',jsonb_build_object(
    'creatividad',22 + orden % 9,'musical',23 + orden % 8,'escena',15 + orden % 6,'aplauso',14 + orden % 7),
    'total',74 + orden % 9 + orden % 8 + orden % 6 + orden % 7,'aplauso',14 + orden % 7,
    'observaciones','Buena coordinación del grupo durante la presentación.','creado',now())
  from ciya.groups where orden <= 12;

  with scores as (select id, row_number() over (order by id) as position from ciya.carreras)
  insert into ciya.evaluations(kind,subject,data)
  select 'door',id,jsonb_build_object('carrera',id,'criterios',jsonb_build_object(
    'creatividad',24 + position,'sostenibilidad',25 + position,'estetica',20 + position,'equipo',10 + position),
    'total',79 + 4 * position,'observaciones','El equipo integró materiales reutilizados en la decoración.','creado',now())
  from scores;

  if (select count(*) from auth.users) <> 1
    or (select count(*) from ciya.attendees) <> 300
    or (select count(*) from ciya.groups) <> 15
    or (select count(*) from ciya.deseos) <> 75 then
    raise exception 'La recarga no produjo los totales esperados.';
  end if;
end;
$recarga$;
