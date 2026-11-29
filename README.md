# CIYA Navidad 2026

Aplicación web responsive para **CIYA 4.0 Ingenio que Ilumina la Navidad**, del
viernes 4 de diciembre de 2026. El frontend es HTML, CSS y JavaScript sin build;
el backend es el proyecto Supabase de `supabase/`.

## Rediseño visual

- El HTML de referencia proporcionado define la paleta azul hielo, azul marino, rojo carmesí y verde, la tipografía y la composición del portal. El motivo de circuitos se sirve como SVG local. Plus Jakarta Sans y los Material Symbols Outlined utilizados se sirven en WOFF2 con sus licencias en `apps/web/shared/fonts/`.
- El selector de acceso permanece en la portada. El portal presenta la ilustración, métricas, tarjetas de actividades, Mar de Linternas y accesos rápidos. Las métricas indican si están consultando, en vivo o mostrando la última consulta disponible. El botón principal abre el **Cronograma**, y las URL antiguas de bases siguen redirigiendo al programa.
- La inscripción de villancicos y la acreditación de recepción piden **Carrera** y
  **Ciclo** (Nivelación, 1er a 8vo ciclo). El ciclo se valida en `ciya_write` y se
  conserva en la base con la migración `0006_ciclo.sql`; la lista de asistentes
  muestra el ciclo registrado.
- En el portal de **Estudiantes y docentes**, las matrices de Villancicos y
  Puertas Decoradas muestran los criterios y sus descripciones. Las
  ponderaciones y el total de 100 puntos se usan en los formularios de
  calificación de Escenario y Administración.
- **Recepción Solidaria** abre en **Resumen**, con el ranking, la exportación
  CSV, las listas de registros y el sellado. **Acreditar**, **Donar** y
  **Canjear** abren vistas propias mediante `recepcion.html?modo=acreditar`,
  `?modo=donar` y `?modo=canjear`. Cada vista muestra su formulario y el
  comprobante de la operación. En **Acreditar** se puede registrar el mensaje
  del Muro de la Empatía o buscar a un estudiante acreditado para cargar y editar
  su mensaje. El primer mensaje verificado otorga el boleto base.
- Cada boleto se identifica con un código corto y legible, por ejemplo
  `CIYA-2026-000012`: evento, año y consecutivo. Los comprobantes y respaldos
  guardados con el formato anterior se convierten automáticamente (migración
  `0024`).
- Los tres **QR Dorados** oficiales se obtienen en **Administración →
  Impresión privada de los QR Dorados**. Cada tarjeta muestra el número
  y el QR para escanear o imprimir. El primer escaneo de cada QR reserva el código en
  Supabase para ese navegador. El primer navegador puede volver a abrirlo
  mientras conserve sus datos del sitio. Los demás ven «Este QR Dorado solo
  se puede escanear una vez. Ya no está disponible para canje». Al primer
  escaneo se muestra el mensaje
  «¡BINGO!», el código de canje en un recuadro y la indicación de llevar una
  captura a Recepción Solidaria mientras el registro esté abierto. La **Ruta QR** y los
  enlaces antiguos de prueba remiten a los QR Dorados impresos en la
  facultad.
- **Recepción Solidaria → Canjear** admite `CIYA-ORO-01`, `CIYA-ORO-02`
  y `CIYA-ORO-03`. El operador verifica la captura y la credencial. El
  primer canje de cada QR registra al ganador y asigna tres boletos, con un
  máximo de un QR por estudiante.
- En el **Resumen** de Recepción Solidaria, las tarjetas desplegables de
  **Asistentes registrados** y **Donaciones registradas** destacan sus
  totales con iconos y colores. Los registros se leen en tablas de ancho
  completo en escritorio y en fichas apiladas en móvil.
- La portada de acceso contiene el selector de módulos. La navegación pública se muestra abajo en móvil y en la cabecera en escritorio con Portal, Ruta QR y Cronograma. Las cuentas con varios roles regresan desde Recepción, Escenario o Administración a **Sesión activa** para abrir otro módulo. En la consola local se oculta esa barra.
- Los paneles de organización usan el inicio de sesión de la portada. Si
  se abre un panel sin sesión, la portada devuelve a la vista solicitada
  después de autenticar una cuenta con el rol correspondiente.
- El Mar de Linternas usa los tonos y el marco LED del ejemplo. Los botones **Mín.**, **Med.** y **Máx.** ajustan el brillo visual y guardan la preferencia localmente. La URL directa dibuja solo la linterna y permite cambiar de mensaje, carrera y nivel de brillo tras desconectar la red. La pausa de la marquesina, las partes de movimiento reducido y la pantalla completa siguen disponibles en sus modos correspondientes.
- Ruta QR, Cronograma, Recepción, Administración y Escenario comparten tarjetas, formularios, tablas y estados visuales. El servidor de escenario sirve las fuentes desde la laptop. Se conservan los contratos de Supabase, los archivos de respaldo y las exportaciones.
- El sitio se abre en **modo claro** en PC, laptops y tabletas, y en **modo
  oscuro** en teléfonos, independientemente del tema del sistema operativo.
  El selector de tema guarda la elección en el navegador y la aplica en las
  siguientes visitas.

### Mejoras de uso durante el evento

- En **Recepción → Acreditar** y **Canjear**, la cédula conserva solo dígitos
  al escribir o pegar, incluidos los ceros iniciales. Rechaza entradas que
  superen los 10 dígitos e indica cuántos faltan. El campo se marca como
  inválido al salir de él o al intentar enviar si la cédula está incompleta.
  **Registrar donación de este estudiante**, en el comprobante, abre **Donar**
  con el estudiante seleccionado.
- El código de canje de QR Dorado conserva letras, números y guiones y
  convierte las letras a mayúsculas. Las cantidades de **Donar** y las
  calificaciones de Puertas y Villancicos admiten solo dígitos, con los
  rangos de cada formulario.
- Los dos campos del Muro de la Empatía muestran el conteo hasta 140
  caracteres, y las observaciones de Puertas Decoradas hasta 400. Los
  contadores se actualizan al editar, cargar o limpiar el contenido y se
  resaltan al superar el 90 %.
- **Administración → Compilando Deseos 2027** abre en **Pendientes** con el
  total de la cola y permite filtrar por **Aprobados** o **Todos** y buscar
  por nombre o frase. La selección se conserva durante la sincronización.
  Cada mensaje muestra su estado y solo los pendientes ofrecen **Aprobar**.
  Los CSV se generan con el conjunto completo de registros que corresponda.
- Al cerrar el diálogo de descarte de un deseo o de reinicio de un QR Dorado,
  el foco vuelve al botón que lo abrió o al encabezado de la sección si el
  botón ya no está disponible.
- El **Buzón 2027** muestra el conteo de la frase hasta 280 caracteres y lo
  restablece al enviarla. **Mar de Linternas** muestra el conteo del mensaje
  propio hasta 60 caracteres, incluso al recuperar un mensaje guardado o
  elegir una frase predefinida. En **Ruta de Códigos QR → Zona Instagrameable**
  se genera el QR imprimible que abre directamente el formulario del buzón.
- En **Escenario**, las flechas izquierda y derecha activan las pestañas
  anterior y siguiente con retorno entre extremos. **Inicio** y **Fin**
  llevan a la primera y a la última. Cada pestaña se identifica con su panel
  para lectores de pantalla.
- En la proyección de **Deseos 2027**, cada frase y su autor entran con una
  transición breve al cambiar durante la rotación de 8 segundos. Un sondeo
  que mantiene la misma frase conserva su presentación. La transición
  respeta la preferencia de movimiento reducido y funciona con el respaldo
  de la consola local.

### Diseño de las pantallas de Escenario

- Las seis vistas de proyección usan el fondo claro, los acentos en rojo y
  verde, el acebo y los destellos dorados de `villancicos_ciya.html`. La
  vista previa conserva el formato 16:9 en escritorio y se adapta a una
  columna para Villancicos en pantallas estrechas.
- En **Villancicos**, los datos del grupo acompañan un aplausómetro dorado y
  circular con el cronómetro al centro. Las ondas exteriores reaccionan al
  nivel y al espectro del micrófono o al nivel ajustado con el control manual.
  Encima del círculo se muestra el mayor nivel en dBFS captado por el
  micrófono mientras el grupo está en pantalla. Cada pico queda en el
  navegador de Escenario y se recupera al cambiar de grupo o recargar.
  Los dBFS indican el nivel digital del micrófono. En los últimos 10 segundos
  de una cuenta activa, el cronómetro se vuelve rojo y palpita.
- La nieve cae dentro de la superficie proyectada y continúa en pantalla
  completa y al cambiar de actividad. Con movimiento reducido, la nieve se
  queda estática y el aviso del cronómetro se muestra en rojo. La consola
  local dibuja estos efectos con sus propios recursos.
- En **Encendido 5 en 1**, el operador inicia la cuenta de 10 segundos con
  el botón **Iniciar cuenta regresiva** o con la barra espaciadora al tener
  activa esa pestaña. **Cuando el cronómetro marca 5** se enciende la primera
  carrera y cada segundo se enciende la siguiente, hasta la quinta con el 1;
  las cinco quedan marcadas al llegar a cero. En ese momento la proyección
  reemplaza el `0` por la frase **¡ENCENDAMOS EL ÁRBOL!**. El control de la
  cuenta vive en `pantalla-gigante` y también funciona en la consola sin red.
- El audio del encendido es **un único cue continuo** (`CIYA_SOUND.encendido()`):
  diez pips ascendentes con cascabeles sobre un colchón grave, y termina con la
  cuenta. **No hay pips de carrera, cohete, villancio ni sonido final**: la
  animación de las carreras va dentro del cronómetro y no añade audio fuera de
  él. Todo se agenda en el reloj del `AudioContext`, sin archivos ni descargas,
  así que suena igual con la consola sin red. El cue se puede cortar con
  `stop()` si se reinicia. No hay botón de **Activar audio**: la consola
  habilita el sonido con la primera pulsación o tecla, como exigen los
  navegadores; si el dispositivo la rechaza, lo reintenta en la siguiente
  interacción.
- La **Gran Ruleta Digital** usa el marco rojo iluminado, el lazo y el
  puntero verde de `preview.html`. La rueda muestra los nombres abreviados
  de hasta 12 titulares a la vez para que se lean dentro de sus sectores.
  Al preparar el sorteo, **Siguiente grupo de nombres** permite ver más
  boletos. En **Proyección a pantalla completa**, la rueda se amplía y
  dibuja el nombre completo de cada titular en su sector, incluso cuando
  la cantidad de boletos reduce el tamaño del texto. La selección incluye
  todos los boletos elegibles.
- El puntero se detiene en el sector del boleto sorteado y se muestra el
  nombre completo en un panel centrado debajo de la rueda, que queda en el
  centro de la proyección. El lazo también permite iniciar el sorteo. Los giros oficiales conectados se guardan en
  Supabase y se recuperan al recargar Escenario o iniciar sesión en otra
  pestaña.
- En pantalla completa, **Girar ruleta** aparece junto a la rueda. Cuando
  se revela el ganador, ahí aparecen **Premio entregado** y **Ausente ·
  volver a girar**. Los controles operan el mismo sorteo que la consola y
  los avisos de error también se muestran dentro de la proyección.
- En el teléfono (≤620 px) la proyección se apila, la rueda ocupa todo el
  ancho disponible y el resultado usa tamaños fijos en `rem` (el contenedor
  pasa a `inline-size`, así que las medidas `cqh` del proyector ya no se
  aplican). Los tres botones anteriores también aparecen en la proyección,
  a ancho completo y con 44 px de altura táctil, sin depender de pantalla
  completa; el ganador y el premio se ajustan aunque el nombre sea largo.
  El historial de premios del panel se convierte en tarjetas etiquetadas
  en lugar de desplazarse horizontalmente.
- El meme de Cheems de la **Ruta QR** muestra la coordinación del
  Encendido 5 en 1. Se conserva el enlace de los QR impresos.

### Portada de acceso

La pantalla de acceso presenta un árbol de Navidad luminoso acompañado por
una guirnalda. El portal y la portada comparten una versión transparente en
WebP de la ilustración proporcionada. El fondo toma un tono azul hielo en modo
claro y azul profundo en modo oscuro, incluso al cambiar de tema en la página.
El árbol permanece fijo. El halo del fondo, los destellos, la estrella y
las luces se animan de forma continua. Con movimiento reducido, la
ambientación se muestra estática.
La introducción del portal muestra el título y su descripción junto al árbol.
El formulario de organización y la entrada libre de estudiantes y docentes
tienen tarjetas y botones diferenciados. El
botón de inicio de sesión muestra el estado del envío, y la selección de
paneles para cuentas con varios roles comparte el mismo diseño. La línea que
separa la cabecera del contenido lleva en la portada y en el portal una
guirnalda de focos que enciende y cambia de color en secuencia, sin JS y con
respeto a movimiento reducido. El emblema de copo de nieve de la cabecera se
sustituyó por el logo de la Universidad Técnica de Cotopaxi en todas las
páginas: el PNG transparente `shared/media/utc-logo.png` se aplica como fondo
CSS de `.brand-mark`, sin elemento `<img>`. La portada usa los recursos
gráficos y las fuentes locales del sitio.

Se comprobó en Chromium de 360 a 1440 px, incluida la navegación con teclado,
la entrada libre con y sin configuración de Supabase y los recorridos de
organización con autenticación simulada.

## Qué cambió en esta reorganización

El comportamiento funcional se conservó. Cambió la ubicación y la propiedad de
cada archivo:

- Las páginas funcionales viven en `apps/web/` y cada módulo renderiza su contenido
  en un punto de montaje. `cronograma.html` muestra las actividades del evento
  con filtros por momento del día y detalles desplegables.
- `assets/css/app.css` se dividió en `shared/css/` (tokens, base, componentes y
  responsive) y en los CSS de cada módulo. Se respetó el orden original de la
  cascada cargando `responsive.css` al final.
- `assets/js/` se distribuyó entre `shared/js/` y los cuatro módulos. La lógica
  de inscripción y buzón salió de `portal.js` hacia `formularios-datos/`, y la
  cuenta de Encendido se organiza en `pantalla-gigante/js/encendido.js`.
- `supabase-schema.sql` se dividió en migraciones ordenadas; `legacy-import.sql`
  pasó a ser la cuarta, `0005_role_discovery.sql` la quinta y
  `0006_ciclo.sql` la sexta y `0007_group_details.sql` la séptima. Cada migración es una transacción independiente.
- `tests/draw.test.cjs` pasó a `tests/unit/` y ahora apunta a las nuevas rutas.
- `tools/local-stage.py` sirve `apps/web/` en `127.0.0.1:8080` y su lista de
  archivos permitidos incluye los nuevos CSS y JS.
- Se agregaron `scripts/check.sh`, `scripts/deploy-static.sh`,
  `tools/check-structure.py` y `.github/workflows/deploy-pages.yml`, que publica
  `apps/web/` como raíz de GitHub Pages. El detalle de arquitectura, decisiones
  y operación vive en `docs/`; hay un único `README.md` en la raíz.

## Estructura

```text
CIYA-navidad-2026/
├─ README.md                       # este documento: cambio, uso, operación y límites
├─ .env.example                    # nombres de variables; los secretos van a Supabase
├─ .env.mail.example               # credenciales de correo paso a paso (copia a .env.mail)
├─ .gitignore                      # .env.mail y temporales de la CLI
├─ .github/workflows/
│  └─ deploy-pages.yml             # publica apps/web/ en GitHub Pages
├─ docs/
│  ├─ arquitectura.md              # contratos web ↔ RPC y entre módulos
│  ├─ decisiones/                  # ADR-001: Supabase como backend
│  ├─ operacion/                   # runbook del 4 de diciembre
│  └─ fuentes/                     # SRS v2, bases oficiales y ruta QR
├─ apps/web/                       # FRONTEND: publicar esta carpeta tal cual
│  ├─ index.html                   # puerta de entrada: login por rol y acceso asistentes
│  ├─ portal.html                  # portal estudiantil + linterna + puntos de montaje
│  ├─ qr.html                      # ruta QR y QR Dorados
│  ├─ cronograma.html              # programa interactivo de actividades
│  ├─ recepcion.html               # acreditación, donaciones, canjes y cierre
│  ├─ admin.html                   # curaduría, puertas, impresión e importación
│  ├─ escenario.html               # proyección, ranking, villancicos, ruleta y encendido
│  ├─ shared/
│  │  ├─ css/ tokens.css · base.css · components.css · responsive.css
│  │  ├─ fonts/                     # fuentes WOFF2 locales y licencias
│  │  └─ js/  config.js · data.js · store.js · ui.js · sound.js
│  └─ modules/
│     ├─ portal-linterna/          # portal, ruta QR y letrero de focos
│     ├─ cronograma/               # cronograma.css y cronograma.js
│     ├─ formularios-datos/        # acceso.css, forms.css, recepcion.css, admin.css / acceso.js, inscripciones.js, buzon.js, recepcion.js, admin.js
│     └─ pantalla-gigante/         # ranking, villancicos, ruleta, respaldo y encendido
├─ supabase/                       # BACKEND: proyecto Supabase
│  ├─ config.toml                  # verify_jwt=false para ciya-receipts
│  ├─ migrations/
│  │  ├─ 0001_schema_core.sql      # esquema, tablas, roles y horarios
│  │  ├─ 0002_rpc_read_write.sql   # RPC de lectura, escritura, acceso y sorteo
│  │  ├─ 0003_receipts.sql         # cola de comprobantes y permisos
│  │  ├─ 0004_legacy_import.sql    # importación del respaldo v1
│  │  ├─ 0005_role_discovery.sql   # RPC ciya_my_roles para acceso por rol
│  │  ├─ 0006_ciclo.sql            # ciclo de asistentes y grupos inscritos
│  │  ├─ 0007_group_details.sql    # ficha pública de un grupo inscrito
│  │  ├─ 0008_recepcion_sin_horario.sql # captura en recepción hasta el sellado
│  │  ├─ 0009_registros_sin_horario.sql # inscripción y QR Dorados sin bloqueo de horario
│  │  ├─ 0010_qr_dorados_codigo_fijo.sql # códigos fijos emitidos al escanear el QR oficial
│  │  ├─ 0011_qr_dorados_primer_escaneo.sql # reserva por primer navegador
│  │  ├─ 0012_qr_dorados_reinicio_pruebas.sql # reinicio de reservas para desarrollo
│  │  ├─ 0013_operacion_sin_fecha.sql # cierre manual en cualquier fecha
│  │  ├─ 0014_qr_dorados_reinicio_individual.sql # reinicio por QR de prueba
│  │  ├─ 0015_donaciones_con_acreditacion.sql # búsqueda y acreditación previa para donar
│  │  ├─ 0016_edicion_muro_empatia.sql # consulta y edición de mensajes por Recepción
│  │  ├─ 0017_habilitar_reinicio_qr_operacion.sql # corrección de canjes por Administración
│  │  ├─ 0018_reabrir_recepcion.sql # reapertura y renovación del respaldo de Escenario
│  │  ├─ 0019_ruleta_oficial_en_linea.sql # sorteo oficial dentro de Escenario
│  │  ├─ 0020_comprobante_solo_acreditacion.sql # correo solo al acreditar
│  │  └─ 0021_worker_secreto.sql    # almacén de secretos de pg_cron/pg_net
│  └─ functions/ciya-receipts/      # Edge Function: Gmail SMTP con respaldo Brevo
├─ tests/
│  ├─ unit/                        # draw, ui, smtp, qr, lantern-matrix, ignition, sound
│  └─ integration/                 # recorridos SQL de QR, donaciones, muro y ruleta
├─ tools/
│  ├─ local-stage.py               # consola local con Basic auth
│  └─ check-structure.py           # IDs y recursos locales
└─ scripts/
   ├─ check.sh                     # node --check + node --test + estructura
   ├─ migrate.sh                   # consulta y aplicación de migraciones de Supabase
   ├─ setup-mail-worker.sh         # secreto, cron y secretos del correo
   └─ deploy-static.sh             # copia apps/web/ al destino indicado
```

## Contratos entre módulos

- `CIYA_STORE` en `shared/js/store.js` es el único acceso a Supabase.
- Cada shell expone un punto de montaje y su JS dueño: `CIYA_ACCESO.mount()` en
  `#acceso-root` (`index.html`), `CIYA_PORTAL.mount()` en `#portal-root`
  (`portal.html`), `CIYA_RECEPCION.mount()` en `#recepcion-root`,
  `CIYA_ADMIN.mount()` en `#admin-root` y `CIYA_STAGE.mount()` en
  `#escenario-root`. La ruta QR usa `qr.js` sobre `#qr-root`.
- `CIYA_UI.initNav()` filtra las pestañas de navegación según el rol de la
  sesión (`asistente`, `recepcion`, `escenario`, `admin`), de modo que cada
  usuario vea únicamente las vistas correspondientes a su rol.
- `CIYA_INSCRIPCIONES.init()` y `CIYA_BUZON.init()` montan sus formularios dentro
  del portal en `#inscripciones-root` y `#buzon-root`; `portal.js` no contiene esa
  lógica.
- `CIYA_IGNITE.mount()` dibuja el panel de Encendido dentro de
  `#encendido-root`. `CIYA_IGNITE.setup()` enlaza el botón y el atajo de
  teclado. `CIYA_STAGE_RENDER` actualiza la proyección durante la cuenta y la
  secuencia.
- `CIYA_DRAW` valida el respaldo sellado versión 2 y gestiona la ruleta.

## Actores del sistema (stakeholders)

| Actor | Acceso y responsabilidad | Implementación |
| --- | --- | --- |
| Estudiantes y Docentes (Asistentes) | Portal móvil responsive: Mar de Linternas, inscripción de villancicos, buzón “Compilando Deseos 2027” y Ruta de Códigos QR. | `apps/web/portal.html`, `modules/portal-linterna/`, `modules/formularios-datos/js/inscripciones.js`, `modules/formularios-datos/js/buzon.js` y `qr.html`; acciones públicas `group` y `wish`. |
| Equipo de Recepción (Delegados Estudiantiles de Industrial) | Panel para acreditar asistentes, confirmar mensajes del muro, registrar donaciones, canjear QR Dorados y gestionar el cierre en cualquier fecha. | `recepcion.html` y `recepcion.js`; rol `recepcion`; acciones `checkin`, `donate`, `redeem` y `seal`; RPC `ciya_reopen_reception`. |
| Equipo de Producción / Escenario (Sistemas y Software) | Consola de proyección para ranking en vivo, villancicos, Encendido 5 en 1 y Gran Ruleta Digital. | `escenario.html` y `modules/pantalla-gigante/`; rol `escenario`; sorteo conectado y respaldo local. |
| Docentes Organizadores y Asociación Estudiantil (Curadores) | Vista privada del buzón para moderar, aprobar y exportar las frases en enero. | `admin.html` y `admin.js`; rol `admin`; acción `moderate`; CSV de deseos aprobados o todos. |

Las funciones `ciya_access` y `ciya_write` validan los roles en Supabase.
`0008_recepcion_sin_horario.sql` habilita la captura de acreditaciones,
mensajes del muro y donaciones fuera de horario. `0009_registros_sin_horario.sql`
extiende esa disponibilidad a la inscripción de villancicos y a la emisión y
el canje de claves de QR Dorados. `0010_qr_dorados_codigo_fijo.sql` hace que
el código fijo se habilite al escanear el QR oficial y siga aceptándose
hasta el primer canje o el sellado. `0011_qr_dorados_primer_escaneo.sql`
reserva cada QR en una transacción y cambia la RPC a
`ciya_gold(secret, scan_token)`. Los códigos emitidos antes de la migración
se consideran escaneados y se pueden canjear con la captura original.
`0013_operacion_sin_fecha.sql` habilita también el sellado en cualquier fecha.
El cierre y la reapertura se reflejan en las vistas al sincronizar. La curaduría y
la exportación pueden realizarse desde que se reciben las frases.

## Requisitos funcionales — Módulo A: Portal y Mar de Linternas

| RF | Cumplimiento | Evidencia |
| --- | --- | --- |
| RF-01 Acceso inmediato sin instalación | Sí | Sitio estático servido por URL/QR desde GitHub Pages; HTML/CSS/JS puro, sin build, `manifest`, service worker ni tiendas de aplicaciones. |
| RF-02 Selección de carrera | Sí | Los focos del letrero y su rótulo usan el color de la carrera seleccionada. |
| RF-03 Mensajes personalizables | Sí | Frases predefinidas o texto libre de hasta 60 caracteres en una matriz de focos. El letrero se adapta automáticamente al giro del dispositivo. En horizontal usa una línea y en vertical aprovecha hasta tres. Los mensajes que exceden el espacio se desplazan con pausa o se muestran por partes si el dispositivo solicita movimiento reducido. |
| RF-04 Pantalla completa y ejecución local | Sí | El botón “Pantalla completa” usa `requestFullscreen()` con vista CSS de respaldo. El QR `portal.html?modo=linterna#linterna` abre el letrero y el navegador dibuja los focos con recursos locales. |
| RF-05 Ruta de códigos QR | Sí | `qr.html` y `qr.js` sirven mensajes, trivias y memes; `ciya.gold` tiene 3 ranuras y admin genera las URLs `qr.html#dorado=<secret>` para los QR Dorados. |

Matiz de RF-04: al no existir service worker —la PWA fue excluida del SRS—, la
continuidad tras cortar el Wi-Fi depende de que la página ya haya sido cargada y
quede en caché del navegador. La prueba real en Chrome Android, Safari iOS y Edge
está prevista en el ensayo del 3 de diciembre (`docs/operacion/runbook.md`).

## Cómo ejecutar el proyecto

El frontend **no lee `.env`**: `.env.example` lista las variables y
`.env.mail` (ignorado por git) guarda las credenciales de correo que se suben
como secretos de la Edge Function. Los dos valores públicos que necesita el
navegador **ya están llenos**
en `apps/web/shared/js/config.js`: la URL del proyecto
`jrrvsouvnuorzucyeuzf` y su anon key. El intervalo de sincronización es
`syncIntervalMs: 3000`. No vuelvas a pegar la
anon key: es pública por diseño y ya activa el modo remoto. **Nunca** pongas
`service_role`, tokens de Brevo ni secretos en ese archivo ni en el frontend.

### Aplicar migraciones en Supabase

La primera vez, inicia sesión con `supabase login` desde una cuenta con acceso
para desplegar migraciones en el proyecto CIYA. Usa Supabase CLI 3.4 o posterior.
Si usas Node.js con `npx`, puedes iniciar sesión con
`npx --yes supabase@3.4.0 login`. El script usa esa versión cuando la CLI no
está instalada como comando.

```bash
bash scripts/migrate.sh              # muestra qué migraciones se aplicarían
bash scripts/migrate.sh --apply      # aplica solo las pendientes en orden
bash scripts/migrate.sh --status     # muestra el historial local y remoto
```

El comando apunta al proyecto CIYA `jrrvsouvnuorzucyeuzf` y usa el historial de
Supabase para omitir las versiones registradas. Si una migración falla, el
comando devuelve el error y se detiene. Ejecuta una sola aplicación a la vez en
el proyecto. Si la CLI solicita la contraseña de la base, puedes proporcionarla
con `SUPABASE_DB_PASSWORD` en el entorno. Para una ejecución automatizada, la CLI
puede usar `SUPABASE_ACCESS_TOKEN` desde el almacén de secretos del entorno.

**Si se usó SQL Editor:** un cambio aplicado ahí puede existir en la base y
aparecer como pendiente. Antes de aplicar, usa `--status` y concilia el historial
una vez. Comprueba en el proyecto qué archivos completos se ejecutaron y usa
`supabase migration repair VERSION_VERIFICADA --status applied --remote=jrrvsouvnuorzucyeuzf`
solo para esas versiones. `VERSION_VERIFICADA` representa el número de migración,
por ejemplo `0015` si ya comprobaste ese archivo. El comando de reparación registra
el historial. Mantén como pendientes los archivos que aún falten. Consulta la
[guía de historial de migraciones de Supabase](https://supabase.com/docs/guides/deployment/database-migrations#diagnosing-and-fixing-sync-errors).

### Ejecutar el sitio con Supabase configurado

No se necesita Node, npm ni build. Con el repositorio ya clonado:

```bash
cd /home/eser/Documentos/GitHub/CIYA-navidad-2026
git pull --ff-only
cd apps/web
python3 -m http.server 8000
```

Abrir `http://127.0.0.1:8000/index.html`. En el portal y los paneles conectados,
el indicador muestra **Sincronización activa** cuando `ciya_read` responde y
**Sin sincronización** si se pierde la conexión.

En la pantalla de acceso hay dos entradas:

- **Estudiantes y Docentes**: botón **Ingresar como Estudiante / Docente**. Lleva
  a `portal.html`, desde donde se usan la linterna
  (`portal.html?modo=linterna#linterna`), la Ruta QR (`qr.html`) y el cronograma
  (`cronograma.html`). El acceso es libre.
- **Organización**: correo y contraseña de una cuenta creada en Supabase Auth
  con al menos un rol en `ciya.roles` (`recepcion`, `escenario` o `admin`). Si la
  cuenta tiene un solo rol, entra directo a ese panel; si tiene varios, muestra
  las tarjetas de los paneles permitidos.

Las URL públicas también se pueden abrir directamente:

```text
http://127.0.0.1:8000/portal.html
http://127.0.0.1:8000/qr.html
http://127.0.0.1:8000/cronograma.html
```

Para copiar el frontend a un servidor estático:

```bash
cd /home/eser/Documentos/GitHub/CIYA-navidad-2026
bash scripts/deploy-static.sh /ruta/al/destino
```

El script prepara el frontend y las redirecciones de compatibilidad en
`/ruta/al/destino`. El esquema de Supabase y la Edge Function se despliegan por
separado.

Para la consola de escenario sin red:

```bash
cd /home/eser/Documentos/GitHub/CIYA-navidad-2026
python3 tools/local-stage.py
```

Pedir una contraseña local de al menos 8 caracteres ASCII y abrir
`http://127.0.0.1:8080/escenario.html?modo=local` con usuario `escenario`. Ese
servidor sirve únicamente los archivos de escenario y no almacena nada en la nube.

### Si el backend aún no está listo

Para preparar el proyecto por primera vez, instala la CLI, inicia sesión, aplica
las migraciones y vincula la copia local para desplegar la función de
comprobantes. [Instalación de Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)

```bash
cd /home/eser/Documentos/GitHub/CIYA-navidad-2026
supabase login
bash scripts/migrate.sh --apply
supabase link --project-ref jrrvsouvnuorzucyeuzf
supabase functions deploy ciya-receipts
```

El historial de `supabase/migrations/` incluye estas versiones.

| Archivo | Qué crea |
|---------|----------|
| `0001_schema_core.sql` | Schema `ciya`, tablas, roles y horarios |
| `0002_rpc_read_write.sql` | Funciones RPC de lectura, escritura, acceso y sorteo |
| `0003_receipts.sql` | Cola de comprobantes por correo |
| `0004_legacy_import.sql` | Importador de respaldo v1 (histórico; RPC retirado por `0025`) |
| `0005_role_discovery.sql` | RPC `ciya_my_roles()` para acceso por rol |
| `0006_ciclo.sql` | Ciclo de Nivelación a 8vo en acreditaciones y grupos |
| `0007_group_details.sql` | Ficha pública de villancicos con representante, obra musical y nómina |
| `0008_recepcion_sin_horario.sql` | Acreditación, registro del muro y donaciones en cualquier fecha hasta el sellado |
| `0009_registros_sin_horario.sql` | Inscripción de villancicos y emisión y canje de QR Dorados fuera del horario del evento |
| `0010_qr_dorados_codigo_fijo.sql` | Código fijo por QR oficial, válido desde el escaneo hasta el primer canje o el sellado |
| `0011_qr_dorados_primer_escaneo.sql` | Reserva del código para el primer navegador y aviso en escaneos posteriores |
| `0012_qr_dorados_reinicio_pruebas.sql` | Botón de reinicio para administradores en una base habilitada para pruebas |
| `0013_operacion_sin_fecha.sql` | Sellado manual en cualquier fecha y estado de cierre basado en el respaldo sellado |
| `0014_qr_dorados_reinicio_individual.sql` | Reinicio de un QR de prueba con revocación de sus boletos |
| `0015_donaciones_con_acreditacion.sql` | Búsqueda por cédula o nombre, consulta de aportes previos y acreditación obligatoria en Donar |
| `0016_edicion_muro_empatia.sql` | Consulta y edición del mensaje del Muro para acreditados, con asignación única del boleto base |
| `0017_habilitar_reinicio_qr_operacion.sql` | Habilita la corrección de canjes de QR Dorados para Administración |
| `0018_reabrir_recepcion.sql` | Permite reabrir Recepción y generar un respaldo actualizado al volver a cerrar |
| `0019_ruleta_oficial_en_linea.sql` | Usa el cierre más reciente y guarda los giros y premios del sorteo oficial en Supabase |
| `0020_comprobante_solo_acreditacion.sql` | El correo del comprobante se emite solo en la acreditación; donar y canjear muestran comprobante en pantalla |
| `0021_worker_secreto.sql` | Tabla `ciya.secrets` que solo consulta la base para llamar a la función de correo |
| `0022_limpieza_ruleta_oficial.sql` | Botón de limpieza aplicado al sorteo oficial conectado |
| `0023_limpieza_ruleta_con_boletos.sql` | La limpieza devuelve los boletos salvo los entregados, sin reabrir Recepción |
| `0024_codigo_boleto_representativo.sql` | Código `CIYA-2026-000012` y conversión de comprobantes y respaldos anteriores |
| `0025_retirar_importador_v1.sql` | Retira el RPC `ciya_import_v1` ya sin interfaz ni uso |

Para cambios posteriores del esquema, agrega una migración nueva y aplica las
pendientes con `bash scripts/migrate.sh --apply`.

Crear cuentas en **Authentication → Users** y asignar roles. Ejemplo para
recepción:

```sql
insert into ciya.roles (user_id, panel)
select id, 'recepcion' from auth.users where email = '<correo-del-organizador>';
```

Repetir con `escenario` y `admin` según corresponda; una misma cuenta puede
tener varios roles.

### Correos de comprobantes

Acreditación, donación y canje muestran el comprobante en pantalla. El **correo
solo sale al acreditar** (`0020_comprobante_solo_acreditacion.sql`), de modo que
el volumen diario alcance para todos los asistentes.

El recorrido completo es:

1. `ciya_write('checkin')` inserta la fila en `ciya.receipts` con estado
   `pending`.
2. `pg_cron` ejecuta cada minuto el trabajo `ciya-receipts`, que llama con
   `pg_net` a la Edge Function usando el secreto de `ciya.secrets` (`0021`).
3. La función toma hasta 25 comprobantes (`ciya_receipts_take`), los envía por
   **SMTP de Gmail** con una única sesión TLS reutilizada y, si ese intento
   queda en `retry`, los reenvía por la **API de Brevo**.
4. Cada intento se registra con `ciya_receipts_finish` y la recepción muestra
   el estado en vivo (`Correo pendiente`, `Correo en proceso`, `Correo aceptado
   por el proveedor`, `No se pudo enviar el correo` o `Envío sin confirmación`).

Ambos proveedores son gratuitos y no piden tarjeta: Gmail aporta **500
correos/día** y Brevo **300/día**; entre los dos cubren más de 300 asistentes
por jornada. La cola reintenta durante 10 minutos y después queda en
`uncertain`, visible en el panel.

**Configuración** (una sola vez, sin tocar el repositorio):

```bash
cp .env.mail.example .env.mail     # rellena SMTP_USER, SMTP_PASS y, si quieres, BREVO_API_KEY
bash scripts/setup-mail-worker.sh --apply
bash scripts/setup-mail-worker.sh          # estado: cron, secretos y cola
```

El script genera y rota `CIYA_WORKER_SECRET`, sube las credenciales como
secretos de la función, restringe el acceso a `cron.job` y (re)programa el
trabajo cada minuto. **Nunca** pongas esas credenciales en
`apps/web/shared/js/config.js`: ese archivo solo admite la URL y la anon key,
que son públicas por diseño.

**Gmail (envío principal).** `CIYA_SENDER_EMAIL` debe ser exactamente
`SMTP_USER`: Gmail rechaza cualquier otro remitente. Activa la verificación en
2 pasos en https://myaccount.google.com/security y genera una **contraseña de
aplicación** de 16 caracteres en *Contraseñas de aplicaciones*; se muestra una
sola vez. Esa contraseña va en `SMTP_PASS` (no la contraseña normal de Gmail).

**Brevo (respaldo).** En https://app.brevo.com ve a *SMTP & API → API Keys →
Generate a new API key* (v3) y, al crearla, deja **un solo permiso activo**:

| Recurso de la clave | Permiso | Motivo |
| --- | --- | --- |
| **Emails transaccionales** | **Todos** | La función solo llama a `POST /v3/smtp/email`. En esa pantalla no hay una opción «Enviar» aislada: `Todos` es la que habilita el envío. |
| SMS y WhatsApp transaccionales | Ninguno | No se usan. |
| Campañas de email, SMS y WhatsApp | Ninguno | No se usan. |
| Contacto, oportunidad y conversaciones | Ninguno | No se usan. |
| E-commerce, fidelización, eventos y objetos | Ninguno | No se usan. |
| Cuenta, organización, webhooks, wallet y Brevo Functions | Ninguno | No se usan. |

Es una clave de mínimo privilegio: aunque se filtrara, solo podría enviar
correos transaccionales, no leer contactos ni gastar en SMS. Pega la key en
`BREVO_API_KEY` de `.env.mail`.

Después, en *Settings → Senders*, añade el correo remitente (el mismo que
`CIYA_SENDER_EMAIL`) y **confirma el enlace de verificación** que Brevo te
envía. Sin ese paso la API responde error aunque los permisos estén bien.

`.env.example` y `.env.mail.example` son plantillas **versionadas** y no
contienen valores reales; los secretos van en `.env.mail` (ignorado por git) y
de ahí los sube el script. Nunca los pegues en
`apps/web/shared/js/config.js`.

**Prueba de extremo a extremo**: en `recepcion.html?modo=acreditar`, acredita un
estudiante con un correo real y comprueba en **Resumen** que el estado pasa a
`Correo aceptado por el proveedor`; la bandeja debe recibir el asunto
«Comprobante · Gran Ruleta Digital CIYA 2026».

El resto de la operación está en `docs/operacion/runbook.md`; los nombres de
variables están en `.env.example` y `.env.mail.example`.

### Sin modo demo

El portal, la linterna, el cronograma y los QR informativos pueden abrirse sin
cuenta ni configuración de Supabase. El ranking en vivo, los formularios, el
canje y los paneles de organización requieren conexión al proyecto configurado.
La consola de escenario puede importar un respaldo sellado y operar sin red
mediante `tools/local-stage.py`.

### Publicación en GitHub Pages

El repositorio incluye `.github/workflows/deploy-pages.yml`, que toma `apps/web/`
y lo publica como raíz del sitio. En GitHub entrar a **Settings → Pages → Build
and deployment → Source** y elegir **GitHub Actions**. Después, cada push a
`main` —o la ejecución manual del workflow— actualiza
`https://jorgetaco.github.io/CIYA-navidad-2026/`.

El workflow ejecuta `scripts/check.sh`, empaqueta el frontend y comprueba las
rutas publicadas. La entrada está en `/` y el portal en `/portal.html`, ambos
bajo la URL del proyecto. Los enlaces anteriores bajo `/apps/web/` redirigen a
la ruta correspondiente y conservan sus parámetros y fragmentos.

## Operación

- El respaldo sellado de la ruleta se carga en **Escenario → Respaldo local**.
- En **Administración → Curaduría y Evaluación → Buzón «Compilando Deseos
  2027»**, el botón **Descartar** abre una ventana modal dentro de la
  aplicación. **Cancelar** o **Escape** cierran la ventana y conservan
  el mensaje. **Descartar mensaje** confirma la eliminación. **Aprobar**
  aplica la decisión directamente.
- El cronograma indica los horarios previstos para la atención presencial.
  Los formularios admiten registros en cualquier fecha y hora. **Recepción
  Solidaria** admite acreditaciones, mensajes del Muro de la Empatía,
  donaciones y canjes hasta sellar los datos.
- Cuando terminen los registros, pulsa **Marcar cierre de recepción** en
  **Recepción Solidaria**: la confirmación aparece dentro de la aplicación,
  sin diálogo del navegador, y puedes aceptar, cancelar, pulsar Escape o
  tocar fuera del cuadro. **Boletos de Recepción** se actualiza automáticamente
  con el cierre. Para corregir o agregar registros, usa **Resumen → Abrir
  recepción**, que usa la misma confirmación integrada.
  Al cerrar otra vez, los nuevos boletos quedan disponibles para los siguientes
  giros y se conserva el historial de premios entregados.
- Sin red: `python3 tools/local-stage.py` y abrir
  `http://127.0.0.1:8080/escenario.html?modo=local` con usuario `escenario`.
- 18:20: proyectar el QR de la linterna. 18:25–18:55: acto central.
  18:55–19:25: ruleta con 45 segundos de comparecencia.

Las horas son de Ecuador continental (UTC−05:00). Ante discrepancias entre los
documentos fuente prevalece el cronograma de las bases oficiales.

### Preparar la ruleta

- En **Escenario → Gran Ruleta**, selecciona **Lista manual** en **Origen de
  los participantes**. Escribe cada nombre y pulsa **Agregar participante**.
  Cada persona de la lista recibe un boleto. Puedes usar **Quitar** para
  corregir la lista entre giros. La lista y sus resultados se guardan en
  la pestaña actual y se recuperan al recargar.
- Escribe el nombre en **Premio en juego**. El campo está disponible desde
  que abres la ruleta y queda bloqueado durante el giro y los 45 segundos de
  comparecencia. Pulsa **Girar ruleta**. Después elige **Premio entregado**
  o **Ausente · volver a girar**. Para sortear otro premio, edita el campo
  antes del siguiente giro.
- **Limpiar datos** cancela el giro, limpia el premio escrito y devuelve todos
  los boletos a la ruleta, salvo los de quien tiene estado **entregado**: ese
  se mantiene en la lista y en el historial con su etiqueta, pero queda fuera
  del giro. No reabre Recepción ni pide sellar de nuevo. Se puede pulsar también
  con **Boletos de Recepción**: la limpieza se aplica al sorteo conectado y se
  refleja en las pestañas conectadas (migración `0023`). Pide confirmación
  dentro de la aplicación. La tabla **Participantes y premios**, con el estado
  de cada boleto, aparece al final de la consola en una sección de todo el
  ancho, con texto y filas más grandes para facilitar la lectura.
- Para el sorteo oficial, sella **Recepción Solidaria** y abre **Escenario →
  Gran Ruleta → Boletos de Recepción**. Los contadores reflejan el último cierre
  y los boletos extra. Escribe el premio y gira desde esa misma vista.
- Las pestañas conectadas comparten el giro y sus resultados. Entregar un premio
  excluye los boletos de esa persona de los siguientes giros. Si Recepción
  vuelve a abrir, puedes resolver el premio en curso y los siguientes giros
  quedan disponibles al nuevo cierre.
- Como contingencia, **Respaldo local** permite descargar el JSON entre giros.
  La copia incluye las exclusiones de los ganadores registrados al descargarla.
  El selector de archivo y **Cargar respaldo** están habilitados también con
  conexión: al validar el JSON, la ruleta de esa pestaña pasa a funcionar con el
  archivo local; recarga la página para volver al sorteo conectado.

## Verificación

### Corregir un canje de QR Dorado

La migración `0017` habilita la corrección para las cuentas con rol `admin`
mientras Recepción siga abierta. La opción está disponible en pruebas y durante
el evento. Entra en **Administración → Impresión privada de los QR Dorados →
Reiniciar un QR Dorado**. Elige el QR y revisa cuántos boletos se retirarán antes
de confirmar.
Recepción mostrará el QR como **Sin canjear** al sincronizar. Vuelve a escanear
el mismo QR impreso para habilitar el siguiente canje y valida la identidad del
estudiante en Recepción. Si un comprobante afectado se está enviando, espera a
que termine y vuelve a abrir el selector.
El guion `tests/integration/qr-gold-reset.sql` comprueba el recorrido en una
base de ensayo recién migrada y revierte sus datos ficticios al terminar.

### Comprobaciones del proyecto

```bash
cd /home/eser/Documentos/GitHub/CIYA-navidad-2026
bash scripts/check.sh
```

Ese comando revisa la sintaxis de todos los JS, valida IDs duplicados, recursos
locales, orden de carga y migraciones. Ejecuta `node --test tests/unit/*.test.cjs`
y `unittest` de Python. El conjunto offline cubre la linterna, el respaldo
sellado, la recuperación del sorteo, el audio local y el inicio del encendido.
Las pruebas Python comprueban la autenticación del servidor de escenario y la
carga de todos sus archivos mediante una conexión de bucle local.

Para comprobar el rediseño se comparó el portal con la referencia a 390 px. En
Chromium se recorrieron las vistas públicas y los tres paneles a 360, 768 y
1440 px, con respuestas de prueba para los roles, los formularios y los QR
Dorados. También se comprobó la recuperación de las métricas después de un
corte, el brillo y la orientación de la linterna sin red. La consola de
laptop se probó sin acceso externo con JSON de prueba, ranking, ruleta, audio
y la cuenta de Encendido. Las pruebas del servidor local incluyen las fuentes de
escenario.

## Límites y decisiones a vigilar

- **Orden de scripts**: sin build, el orden de `<link>` y `<script>` en cada HTML
  define la cascada. Hoy funciona con este número de archivos; si el proyecto
  crece, conviene migrar a `type="module"` con `import`, sin necesidad de build.
- **`shared/`** no debe ser un basurero: solo queda ahí lo usado por dos o más
  módulos. Lo que usa un solo módulo se queda dentro de ese módulo. Los helpers
  `format.js` y `dom.js` siguen dentro de `ui.js` porque todavía no hay código
  suficiente para extraerlos.
- Las páginas de `apps/web/` cargan CSS y JS y definen contenedores. La lógica
  y el contenido dinámico viven en `modules/`. En `portal.html` se carga
  `lantern-matrix.js` antes de `portal.js`, seguido de `inscripciones.js` y
  `buzon.js`. En `escenario.html`, `encendido.js` se carga antes de `escenario.js`
  para exponer `CIYA_IGNITE` y permitir `CIYA_STAGE.mount()`.
- **Migraciones**: nunca editar una migración ya aplicada; agregar una nueva,
  por ejemplo `0006_...`. Los secretos solo en entorno o Vault, nunca en el
  repositorio.
- **Pruebas**: la cobertura actual vive en `tests/unit`. No hay carpetas
  auxiliares vacías: los nuevos casos se agregan ahí cuando se necesiten.
- **Offline**: no hay service worker porque el SRS excluyó la PWA. Desconectar
  la red después de cargar depende de la caché del navegador; está previsto
  documentar la comprobación en el ensayo del 3 de diciembre.
