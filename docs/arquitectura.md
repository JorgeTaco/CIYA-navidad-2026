# Arquitectura

El sitio es estático y se publica desde `apps/web/`. El backend es el proyecto
Supabase en `supabase/`. No hay servidor propio ni build.

## Contrato con Supabase

`shared/js/store.js` es el único módulo que llama a Supabase. Los demás usan:

- `CIYA_STORE.init(panel)` con `public`, `qr`, `recepcion`, `escenario`, `admin` o `deseos`.
- `CIYA_STORE.action(accion, payload, privada)` para `wish`, `group`, `checkin`,
  `donate`, `redeem`, `seal`, `score`, `door` y `moderate`.
- `CIYA_STORE.gold(secret)`, `CIYA_STORE.ranking()`, `CIYA_STORE.subscribe()` y
  `CIYA_STORE.searchWallPeople(term)` (búsqueda pública para el Muro).
- Administración usa las inscripciones completas de `ciya_read('admin')` para
  el orden, las fichas y el reporte `.xlsx` de villancicos. El reporte se genera
  en el navegador con `xlsx.js`.

Las RPC están definidas en `supabase/migrations/0002_rpc_read_write.sql`,
`0005_role_discovery.sql`, `0006_ciclo.sql`, `0028_orden_villancicos_administracion.sql`
`0040_rol_deseos_buzon.sql` y `0041_muro_buscar_acreditados.sql`. El acceso se
controla con `ciya.roles`, `ciya_access(panel)` y `ciya_my_roles()`. La migración
`0006` agrega el ciclo (Nivelación a 8vo) a acreditaciones y grupos inscritos.
La `0040` añade el valor `deseos` a `ciya.roles.panel` y reserva la acción
`moderate` para ese rol; Administración ya no aprueba deseos. La `0041` expone
`ciya_wall_people(term)` a `anon` para buscar asistentes acreditados por cédula
o nombre; `ciya_wall_submit` sigue validando la cédula en el servidor.

| Vista | Datos que entrega `ciya_read` |
| --- | --- |
| Pública | Marcador de las cinco carreras, totales de participación, estado del cierre y deseos aprobados. |
| Recepción | Hasta 30 registros recientes de acreditación y donación por lista, estado de los QR Dorados y de los últimos 100 comprobantes. |
| Escenario | Grupos, evaluaciones, deseos aprobados y respaldo sellado con los boletos elegibles. |
| Administración | Grupos, evaluaciones, enlaces privados de los QR Dorados y mensajes del Buzón para consulta y descarga. |
| Deseos 2027 | Todos los deseos del Buzón para aprobar, descartar y exportar. |

## Cola de comprobantes

El correo no se envía desde el navegador: solo se encola y una tarea de base de
datos lo entrega.

- `ciya_write('checkin')` llama a `ciya.receipt()`, que inserta en
  `ciya.receipts` con estado `pending` si la persona aún carece de comprobante.
  Las acciones `donate`, `redeem` y
  `wall` llaman a `ciya.comprobante()`, que devuelve el mismo JSON para la
  pantalla **sin** encolar correo (migración `0020`).
- El trabajo `ciya-receipts` de `pg_cron` (cada minuto) llama con `pg_net` a la
  Edge Function del mismo nombre, incluyendo `x-ciya-worker-secret`, tomado de
  `ciya.secrets` (migración `0021`, sin acceso para `anon`, `authenticated` ni
  `service_role`).
- `ciya_receipts_take()` alquila hasta 25 filas con `FOR UPDATE SKIP LOCKED` y
  `ciya_receipts_finish(id, outcome)` recibe `accepted`, `failed`, `retry` o `uncertain`.
- La función (`supabase/functions/ciya-receipts/`) envía con el cliente SMTP
  propio `smtp.js` sobre TLS (una sesión por tanda, con `RSET` tras cada
  rechazo) y, si el resultado es `retry`, reintenta con la API de Brevo.
  Si se pierde la respuesta final después de enviar el contenido, registra
  `uncertain` y deja de reintentar para evitar otro envío. `smtp.js` recibe la
  fábrica de conexiones para que sus pruebas unitarias corran en Node sin red.
- Recepción muestra los estados en vivo. La cola también pasa a `uncertain`
  las filas que llevan 10 minutos en proceso y agotan su plazo de reintento.

## Contratos entre módulos

- Cada HTML funcional en `apps/web/` es un shell delgado con un punto de montaje:
  `#acceso-root` (`index.html`), `#portal-root` (`portal.html`), `#qr-root`,
  `#recepcion-root`, `#admin-root`, `#deseos-root`, `#escenario-root` y
  `#schedule-list` (`cronograma.html`). Cada módulo renderiza su vista dinámica. El cronograma
  toma los horarios de `CIYA_DATA.cronograma` y los agrupa por fase.
- `index.html` abre el Portal. Con `?modo=acceso` autentica las cuentas de
  organización mediante `CIYA_STORE.loginAccount()` y muestra los paneles
  asignados al rol. Conserva los enlaces `#acceso-login` y `#acceso-panels`.
  `CIYA_UI.initNav()` adapta el menú al rol y solo muestra **Cerrar sesión**
  cuando hay una cuenta de organización autenticada.
  Las cuentas de organización conservan la sesión y los roles en `localStorage`
  para compartirlos entre pestañas. Las claves de reintento se guardan por pestaña.
- `CIYA_PORTAL.mount()` crea `#buzon-root` para `CIYA_BUZON.init()`.
- `CIYA_ADMIN.mount()` crea `#inscripciones-root`. El panel monta el formulario
  con `CIYA_INSCRIPCIONES.init()` tras verificar el rol de Administración.
  La migración `0050` aplica ese permiso a `ciya_write('group')`.
- `CIYA_RECEPCION.mount()`, `CIYA_ADMIN.mount()` y `CIYA_DESIOS.mount()` renderizan
  sus paneles antes de pedir cuenta y suscribirse al store. El panel de deseos
  usa `ciya_read('deseos')` para la curaduría. La sección de consulta en Administración usa `ciya_read('admin')`. Ambas vistas agrupan los mensajes por carrera y generan Excel con `xlsx.js`.
- `CIYA_IGNITE.mount()` dibuja los controles de cuenta en `#encendido-root`,
  que `CIYA_STAGE.mount()` crea dentro del panel “Encendido 5 en 1”.
  `CIYA_IGNITE.setup()` configura el botón y la barra espaciadora.
  `CIYA_STAGE_RENDER` actualiza la proyección al avanzar la cuenta y la
  secuencia.
- `CIYA_DRAW` valida y gestiona el sorteo con el respaldo sellado versión 2.

## Orden de carga

Sin build, el orden de `<link>` y `<script>` en cada HTML define la cascada y la
disponibilidad de los objetos globales. Los scripts clásicos cargan
`config.js`, `data.js`, `store.js` y `ui.js` en ese orden, antes de los módulos.
La portada de acceso usa `config.js`, `store.js` y `ui.js`. La última hoja de
estilos es `shared/css/responsive.css`. `tools/check-structure.py` comprueba
estos requisitos y las dependencias de los puntos de montaje.

- `portal.html`: `lantern-matrix.js` antes de `portal.js` para dibujar el letrero.
  `portal.js` se carga antes de `buzon.js` para crear `#buzon-root`.
- `admin.html` carga `inscripciones.js` antes de `admin.js` para que
  Administración pueda inicializar el formulario después de confirmar el acceso.
- `deseos.html` y `admin.html` cargan `xlsx.js` antes de `deseos.js` y usan `deseos.css` para la lista por carrera.
- `escenario.html`: `encendido.js` antes que `escenario.js`, para que exista
  `CIYA_IGNITE` cuando `CIYA_STAGE.mount()` llame a `CIYA_IGNITE.mount()` y luego
  a `CIYA_IGNITE.setup()`.

La migración gradual a módulos ES queda para después del evento.
