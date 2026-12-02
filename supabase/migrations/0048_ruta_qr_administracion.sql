begin;

create table ciya.qr_activities (
  id text primary key,
  kind text not null check (kind in ('mensaje','trivia','meme')),
  position integer not null,
  details jsonb not null,
  unique (kind,position)
);
alter table ciya.qr_activities enable row level security;
revoke all on ciya.qr_activities from public, anon, authenticated, service_role;

insert into ciya.qr_activities (id,kind,position,details)
select id,kind,position,details
from jsonb_to_recordset($qr$
[
  {"id":"mensaje-general","kind":"mensaje","position":1,"details":{"titulo":"Mensaje general","ubicacion":"Entrada / Hall","texto":"¡Feliz Navidad, futuro ingeniero! Si sobreviviste a los parciales, a los informes de madrugada y al tráfico, mereces un buen chocolate caliente. Consulta el cronograma para la acreditación en el hall."}},
  {"id":"mensaje-electricidad","kind":"mensaje","position":2,"details":{"titulo":"Electricidad","ubicacion":"Pasillos y laboratorios","texto":"Que esta Navidad tu vida tenga alto voltaje de alegría, cero cortocircuitos en tus proyectos y una buena puesta a tierra para el estrés del semestre."}},
  {"id":"mensaje-electromecanica","kind":"mensaje","position":3,"details":{"titulo":"Electromecánica","ubicacion":"Pasillos y laboratorios","texto":"Que en 2027 todos tus engranajes encajen a la perfección, tu torque profesional siga subiendo y nunca te falte energía para mover el mundo."}},
  {"id":"mensaje-industrial","kind":"mensaje","position":4,"details":{"titulo":"Industrial","ubicacion":"Pasillos y laboratorios","texto":"Eficiencia del 100% en abrazos, cero cuellos de botella en tus metas y mejora continua para este nuevo año. ¡Orgullo Industrial!"}},
  {"id":"mensaje-hidraulica","kind":"mensaje","position":5,"details":{"titulo":"Hidráulica","ubicacion":"Pasillos y laboratorios","texto":"Que tus planes fluyan siempre en régimen laminar, sin pérdidas de carga y con la presión justa para llegar a lo más alto."}},
  {"id":"mensaje-sistemas","kind":"mensaje","position":6,"details":{"titulo":"Sistemas y Software","ubicacion":"Pasillos y laboratorios","texto":"Que tu 2027 compile a la primera, sin errores en producción y con while(vida) { disfrutar(); }. ¡Felices fiestas!"}},
  {"id":"mensaje-solidario","kind":"mensaje","position":7,"details":{"titulo":"Mensaje solidario","ubicacion":"Cerca de los contenedores","texto":"Ese juguete o funda de caramelos que trajiste es el mejor proyecto de ingeniería del semestre: estás diseñando una sonrisa real."}},
  {"id":"trivia-gradas","kind":"trivia","position":1,"details":{"ubicacion":"Gradas","pregunta":"Si Santa Claus tuviera que entregar regalos a todos los niños del mundo en una noche, ¿qué rama de CIYA le salvaría primero la logística?","opciones":["Hidráulica","Industrial","Sistemas"],"correcta":1,"remate":"¡Exacto! Optimización de rutas y cero cuellos de botella en el trineo."}},
  {"id":"trivia-bar","kind":"trivia","position":2,"details":{"ubicacion":"Bar / Cafetería","pregunta":"¿Cuál es el verdadero combustible oficial que mantiene encendidos los laboratorios de CIYA en semana de exámenes?","opciones":["Energía solar","Café cargado y fe","220V trifásico"],"correcta":1,"remate":"Dato científicamente comprobado. ¡Nos vemos en la chocolatada!"}},
  {"id":"trivia-laboratorios","kind":"trivia","position":3,"details":{"ubicacion":"Laboratorios","pregunta":"En el encendido del árbol, ¿cuál es el orden exacto de la reacción en cadena \"5 Carreras, 1 Energía\"?","opciones":["Electricidad → Software → Industrial","Industrial → Hidráulica → Electromecánica → Software → Electricidad","Todos a la vez y que sea lo que Dios quiera"],"correcta":1,"remate":"¡Aprobado! No te pierdas el acto central de 18:25 a 18:55 en el hall."}},
  {"id":"trivia-sistemas","kind":"trivia","position":4,"details":{"ubicacion":"Pasillo Sistemas","pregunta":"¿Qué significa el error HTTP 404 aplicado a tu cuenta bancaria en diciembre?","opciones":["Servidor sobrecargado","Aguinaldo Not Found","Conexión exitosa"],"correcta":1,"remate":"Por suerte, el evento y la chocolatada son a costo $0."}},
  {"id":"trivia-banos","kind":"trivia","position":5,"details":{"ubicacion":"Baños / Espejo","pregunta":"¿Cuántos metros mide el árbol navideño reciclado que armó la facultad este año?","opciones":["2 metros","4 metros","Lo que aguante la estructura"],"correcta":1,"remate":"¡4 metros de puro ingenio CIYA! Pasa a tomarte tu foto en el Rincón Instagrameable."}},
  {"id":"meme-cheems","kind":"meme","position":1,"details":{"plantilla":"El perro Cheems (Antes vs. Ahora)","imagen":"modules/portal-linterna/media/memes/perro_cheems.png","texto":"Coordinando el encendido de cinco carreras. | Yo intentando desenredar las luces del árbol de mi casa."}},
  {"id":"meme-drake","kind":"meme","position":2,"details":{"plantilla":"Drake diciendo No / Sí","imagen":"modules/portal-linterna/media/memes/drake.png","texto":"Comprar adornos caros en el centro comercial. | Armar un árbol de 4 metros con cartón reciclado, cable UTP y botellas PET a costo $0."}},
  {"id":"meme-botones","kind":"meme","position":3,"details":{"plantilla":"Dos botones rojos","imagen":"modules/portal-linterna/media/memes/dos_botones.png","texto":"Estudiar para el examen final. | Ir al concurso de villancicos por el Comodín de Prórroga de 24 horas."}},
  {"id":"meme-spiderman","kind":"meme","position":4,"details":{"plantilla":"Spider-Man señalándose (5 Spider-Mans)","imagen":"modules/portal-linterna/media/memes/spiderman.jpg","texto":"Las 5 carreras de CIYA viendo quién recolectó más juguetes y caramelos para ganar la Copa Solidaria."}},
  {"id":"meme-gato","kind":"meme","position":5,"details":{"plantilla":"Gato en la mesa / Mujer gritando","imagen":"modules/portal-linterna/media/memes/mujer_gritando_y_gato.png","texto":"¡Te dije que el código de la ruleta debía funcionar sin Wi-Fi! | En mi compu sí compilaba."}}
]
$qr$::jsonb) as activity(id text, kind text, position integer, details jsonb);

create function public.ciya_qr_route() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ciya.require_role('admin');
  return (
    select jsonb_build_object(
      'mensajesQR',coalesce(jsonb_agg(details || jsonb_build_object('id',id) order by position)
        filter (where kind='mensaje'),'[]'::jsonb),
      'trivias',coalesce(jsonb_agg(details || jsonb_build_object('id',id) order by position)
        filter (where kind='trivia'),'[]'::jsonb),
      'memes',coalesce(jsonb_agg(details || jsonb_build_object('id',id) order by position)
        filter (where kind='meme'),'[]'::jsonb)
    )
    from ciya.qr_activities
  );
end $$;

-- Cada código existente conserva su ID y permite consultar una actividad.
create function public.ciya_qr_activity(activity_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select details || jsonb_build_object('kind',kind)
  from ciya.qr_activities
  where id=activity_id;
$$;

revoke all on function public.ciya_qr_route() from public, anon, authenticated;
grant execute on function public.ciya_qr_route() to authenticated;

revoke all on function public.ciya_qr_activity(text) from public, anon, authenticated;
grant execute on function public.ciya_qr_activity(text) to anon, authenticated;

commit;
