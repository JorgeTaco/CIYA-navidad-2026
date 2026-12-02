-- Ejecuta el bloque completo en SQL Editor con Recepción abierta.
do $carga$
begin
  perform 1 from ciya.event where singleton and snapshot is null for update;
  if not found then
    raise exception 'Abre Recepción antes de cargar los datos para que aparezcan en Escenario.';
  end if;

  create temporary table population on commit drop as
  select n, c.id as carrera, c.nombre as carrera_nombre,
    '9901' || lpad(n::text, 6, '0') as cedula,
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
  select cedula,nombre,'asistencia.' || n || '@example.invalid',carrera,
    'ciclo' || (1 + n % 8), now() - interval '3 minutes' - (301 - n) * interval '12 seconds'
  from pg_temp.population
  on conflict (cedula) do nothing;

  create temporary view people as
  select p.*, a.id, a.email, a.checked_in_at
  from pg_temp.population p join ciya.attendees a using (cedula)
  where a.email = 'asistencia.' || p.n || '@example.invalid';

  with carreras(carrera, orden) as (
    values ('electricidad', 1),
           ('electromecanica', 2),
           ('hidraulica', 3),
           ('industrial', 4),
           ('sistemas', 5)
  ),
  cursos as (
    select carrera, 'ciclo' || ciclo as ciclo, paralelo,
           15 + (orden * 11 + ciclo * 7 + grupo * 5) % 61 as juguetes,
           25 + (orden * 17 + ciclo * 13 + grupo * 9) % 91 as caramelos,
           8 + (orden * 7 + ciclo * 11 + grupo * 3) % 47 as viveres
    from carreras
    cross join generate_series(1, 4) as serie(ciclo)
    cross join (values ('A', 1), ('B', 2)) as paralelos(paralelo, grupo)
  )
  insert into ciya.donations (id, carrera, ciclo, paralelo, tipo, cantidad)
  select md5(concat_ws(':', 'ciya-carga-cursos-v1', carrera, ciclo, paralelo, tipo))::uuid,
         carrera, ciclo, paralelo, tipo, cantidad
  from cursos
  cross join lateral (
    values ('juguete', juguetes),
           ('caramelos', caramelos),
           ('viveres', viveres)
  ) as aporte(tipo, cantidad)
  on conflict (id) do nothing;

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
  select md5('ciya-muro-v1:' || n)::uuid,message,cedula,
    case when n % 12 = 0 then 'pending' else 'approved' end,
    id,checked_in_at,case when n % 12 <> 0 then checked_in_at + interval '2 minutes' end
  from messages
  on conflict do nothing;
  update ciya.attendees a set wall_message = m.message
  from ciya.wall_submissions m join pg_temp.people p on m.id = md5('ciya-muro-v1:' || p.n)::uuid
  where m.attendee = a.id and m.status = 'approved' and a.wall_message is null;
  perform ciya.issue(attendee,'wall:' || attendee,1)
    from ciya.wall_submissions m
    join pg_temp.people p on m.id = md5('ciya-muro-v1:' || p.n)::uuid
    where status = 'approved';

  with claimed as (
    update ciya.gold g set winner = p.id, claimed_at = p.checked_in_at,
    first_scan_token = gen_random_uuid()
    from pg_temp.people p
    where g.slot = p.n and g.slot <= 2 and g.winner is null and g.first_scan_token is null
      and not exists (select 1 from ciya.gold_keys k where k.slot = g.slot)
    returning g.slot, g.secret
  )
  insert into ciya.gold_keys(code,slot,expires_at)
  select 'CIYA-ORO-0' || slot || '-' || upper(substr(replace(secret::text,'-',''),1,10)),
    slot,'infinity' from claimed;
  perform ciya.issue(g.winner,'gold:' || g.slot,3)
  from ciya.gold g join pg_temp.people p on g.winner = p.id and g.slot = p.n
  where g.slot <= 2;

  insert into ciya.receipts(attendee,email,nombre,tickets,status,created_at,attempts)
  select id,email,nombre,ciya.ticket_list(id),
    case when n % 23 = 0 then 'uncertain' when n % 17 = 0 then 'failed' else 'accepted' end,
    checked_in_at,1
  from pg_temp.people p
  where not exists (select 1 from ciya.receipts r where r.attendee = p.id);

  insert into ciya.deseos(id,data,aprobado,creado)
  select md5('ciya-deseo-v1:' || n)::uuid,jsonb_build_object('nombre',nombre,'rol',case when n % 11 = 0 then 'docente' else 'estudiante' end,
    'carrera',carrera_nombre,'frase',(array[
    'Quiero abrir un espacio de tutorías entre compañeros para quienes recién llegan.',
    'Espero que podamos construir proyectos que resuelvan problemas de nuestra comunidad.',
    'Deseo que tengamos más oportunidades para compartir lo que hacemos en los laboratorios.',
    'Quiero terminar mi proyecto de grado y celebrar con mi familia.',
    'Que encontremos tiempo para acompañar a quienes están pasando por un momento difícil.',
    'Me gustaría organizar una feria donde todas las carreras puedan trabajar juntas.',
    'Espero participar en más iniciativas de reciclaje y cuidado del agua.'
    ])[1 + (n / 4) % 7]), n % 12 <> 0,checked_in_at
  from pg_temp.people where n % 4 = 0
  on conflict (id) do nothing;

  insert into ciya.groups(id,data)
  select md5('ciya-villancico-v1:' || p.n)::uuid,jsonb_build_object('nombre', lineup.group_name,'representante',p.nombre,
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
  join pg_temp.people p on p.n = lineup.position
  on conflict (id) do nothing;

  insert into ciya.evaluations(kind,subject,data)
  select 'score',g.id::text,jsonb_build_object('grupoId',g.id,'criterios',jsonb_build_object(
    'creatividad',22 + p.n % 9,'musical',23 + p.n % 8,'escena',15 + p.n % 6,'aplauso',14 + p.n % 7),
    'total',74 + p.n % 9 + p.n % 8 + p.n % 6 + p.n % 7,'aplauso',14 + p.n % 7,
    'observaciones','Buena coordinación del grupo durante la presentación.','creado',now())
  from ciya.groups g join pg_temp.people p on g.id = md5('ciya-villancico-v1:' || p.n)::uuid
  where p.n <= 12
  on conflict (kind,subject) do nothing;

  with scores as (select id, row_number() over (order by id) as position from ciya.carreras)
  insert into ciya.evaluations(kind,subject,data)
  select 'door',id,jsonb_build_object('carrera',id,'criterios',jsonb_build_object(
    'creatividad',24 + position,'sostenibilidad',25 + position,'estetica',20 + position,'equipo',10 + position),
    'total',79 + 4 * position,'observaciones','El equipo integró materiales reutilizados en la decoración.','creado',now())
  from scores
  on conflict (kind,subject) do nothing;

  drop view pg_temp.people;
  drop table pg_temp.population;
end;
$carga$;
