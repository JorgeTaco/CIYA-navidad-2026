# Arquitectura

CIYA es una aplicación web estática. El código del sitio vive en `apps/web/` y
se publica en GitHub Pages sin compilación ni servidor propio. Supabase
proporciona autenticación, persistencia en PostgreSQL, funciones RPC y el
trabajador de correo. La publicación del sitio, las migraciones y el despliegue
del trabajador tienen ciclos independientes. El [manual de operación](operacion/runbook.md)
detalla los comandos y la verificación de cada uno.

## Entradas y permisos

| Entrada | Acceso y alcance |
| --- | --- |
| `index.html` y `portal.html` | El Portal es la entrada pública. Incluye acreditación, Muro de la Empatía, Mar de Linternas y Buzón 2027. |
| `index.html?modo=acceso` | Inicio de sesión del equipo de organización. Una cuenta con un solo panel entra directamente. Si tiene varios, pasa por **Sesión activa**. |
| `cronograma.html` | Horario público a partir de `CIYA_DATA.cronograma`. Los enlaces históricos a `bases.html` redirigen a esta página en el artefacto publicado. |
| `recepcion.html` | Rol `recepcion`. Resumen, consulta por carrera, revisión y exportación del Muro de la Empatía. |
| `recepcion.html?modo=donar` | Rol `donaciones` o `recepcion`. Registro por carrera, ciclo y paralelo de juguetes, caramelos o víveres. |
| `canje.html` | Rol `canje` o `recepcion`. Búsqueda de personas acreditadas, canje y consulta del estado de los QR Dorados. |
| `escenario.html` | Rol `escenario`. Ranking, reportes de donaciones, evaluación de villancicos, proyección, Encendido 5 en 1, cierre y reapertura de Recepción, Gran Ruleta y respaldo. |
| `admin.html` | Rol `admin`. Evaluación de puertas, inscripciones y orden de villancicos, fichas y exportación de grupos, consulta y exportación del Buzón 2027. |
| `qr.html` | Rol `admin` para el catálogo de la **Ruta Tecnológica QR**, su impresión y la gestión de los QR Dorados. Los enlaces de actividad y de QR Dorado resuelven su vista pública mediante el identificador del enlace. |
| `deseos.html` | Rol `deseos`. Aprobación, descarte y exportación del Buzón 2027. |

Cada cuenta de Supabase Auth tiene sus asignaciones en `ciya.roles`.
La navegación consulta `ciya_my_roles()` y `ciya_access(panel)`. El servidor
valida el permiso al leer o escribir. `recepcion` incluye las dos mesas de
Donaciones y Canje, de modo que una sola asignación ofrece tres paneles.
`admin` ofrece Administración y la Ruta Tecnológica QR. El catálogo de la Ruta
se muestra como panel en la interfaz y usa la asignación `admin`.

El navegador conserva la sesión y los roles del equipo en `localStorage` para
compartirlos entre pestañas. **Cerrar sesión** retira esas claves y solicita el
cierre de la sesión a Supabase Auth. Las claves de reintento se conservan por
pestaña en `sessionStorage`.

## Lecturas, escrituras y datos de los flujos

El código de integración del navegador vive en `shared/js/store.js`.
`CIYA_STORE.init(panel)` carga el ámbito con `ciya_read` y activa el sondeo cada
tres segundos mientras la pestaña esté visible. `CIYA_STORE.subscribe()` entrega
cambios a las vistas. `CIYA_UI.renderWhenChanged()` ayuda a conservar las
secciones cuya información siga igual. Los ámbitos de lectura incluyen
`public`, `recepcion`, `donaciones`, `canje`, `escenario`, `admin` y `deseos`.
El catálogo QR consulta una RPC privada por separado.

`CIYA_STORE.action(acción, payload, privada)` centraliza los envíos. Las
operaciones de acreditación pública, cierre, canje y envío o revisión del Muro
usan sus RPC específicas. Otras operaciones, como inscripción, donación,
evaluación y moderación del Buzón, pasan por `ciya_write`. Las solicitudes
reintentables conservan su identificador en el navegador. La reapertura y el
sorteo oficial tienen métodos propios en el store.

- **Acreditación y Muro.** `ciya_public_checkin` registra la acreditación. El
  formulario público del Muro exige seleccionar a una persona acreditada.
  `ciya_wall_people` ofrece coincidencias de cédula o nombre con acceso público.
  `ciya_wall_submit` valida la acreditación en el servidor y guarda el mensaje
  para revisión. Recepción recibe los pendientes y decide mediante
  `ciya_wall_review`. El Portal publica el texto aprobado sin mostrar la
  identidad junto al mensaje. El boleto base se asigna al confirmar el mensaje
  durante la atención, con las reglas de elegibilidad de Recepción.
- **Donaciones.** El registro de la mesa se agrega por carrera, ciclo y paralelo.
  Recepción y Escenario reciben el curso o los cursos con mayor aporte en
  unidades. Si hay un cierre, se usa el corte del sellado para ese cálculo.
- **QR Dorados.** La consulta del QR para el participante y el canje de la mesa
  usan RPC distintas. El catálogo privado y la impresión resuelven los enlaces
  de cada QR. El reinicio individual requiere Administración, Recepción
  abierta y las banderas de interfaz y servidor habilitadas.
- **Escenario.** El cierre conserva un respaldo con la fecha de corte, el
  ranking y los boletos elegibles. La ruleta oficial conectada mantiene su
  historial en Supabase. `CIYA_DRAW` valida el respaldo de versión 2 para el
  sorteo local. Cargar un JSON en Escenario cambia la ruleta de esa pestaña a
  la copia local.
- **Administración y Buzón.** Administración recibe la inscripción completa
  para las fichas, el orden y el Excel de villancicos. La vista de Deseos 2027
  consulta `ciya_read('deseos')` para la curaduría. La consulta administrativa
  usa `ciya_read('admin')`. Los Excel se generan en el navegador con `xlsx.js`.

El contrato SQL se reconstruye aplicando `supabase/migrations/` en orden. Las
definiciones posteriores sustituyen funciones de archivos previos. Para ubicar
los cambios finales de cada flujo, empieza por `0041` para búsqueda del Muro,
`0042` para cierre desde Escenario, `0044` para donaciones por curso, `0048`
para el catálogo QR, `0050` para inscripciones privadas, `0051` para roles de
mesa y `0052` para reportes de donaciones. La última definición de
`public.ciya_read(panel)` del conjunto base está en `0052`.

## Correo de acreditación

`ciya_public_checkin` deja un comprobante en `ciya.receipts` a través de
`ciya.receipt()`. La regla de un correo de acreditación por persona se
consolidó en `0036`. Las operaciones posteriores de Muro, donación o canje
devuelven su comprobante a pantalla cuando corresponde.

El trabajo `ciya-receipts` de `pg_cron` llama cada minuto mediante `pg_net` a
la Edge Function `supabase/functions/ciya-receipts/`. El secreto del trabajador
se guarda en `ciya.secrets` y se configura también en la función.
Desde `0053`, `ciya_receipts_take_one` reserva un comprobante durante dos
minutos y genera un identificador por intento. `ciya_receipts_finish_attempt`
registra el resultado mientras la reserva siga vigente y el identificador
coincida. Las RPC anteriores conservan sus firmas para actualizar la base y
la función en dos pasos. El trabajador usa SMTP sobre TLS si está configurado
y puede recurrir a la API de Brevo según el resultado del envío.

Un registro `accepted` indica que el proveedor aceptó el mensaje. El estado
`uncertain` señala que el trabajador no pudo confirmar el resultado y evita
un reenvío automático en ese caso. El procedimiento de diagnóstico figura en
el [manual de operación](operacion/runbook.md#correo-de-acreditación). El
orden de actualización y reversión se detalla en el
[informe de mantenimiento](operacion/mantenimiento.md).

## Montaje y dependencias

Los HTML son entradas con puntos de montaje. `index.html` usa
`#acceso-root`, `portal.html` usa `#portal-root`, y
`cronograma.html` agrupa las actividades por fase en `#schedule-list`.
Las vistas privadas montan sus propios paneles y validan el acceso antes de
consultar los datos privados. Donaciones y Canje comparten el módulo de
Recepción con ámbitos distintos.

Los scripts clásicos compartidos conservan el orden `config.js`,
`data.js`, `store.js` y `ui.js` en las entradas que usan los cuatro.
La entrada de acceso usa `config.js`, `store.js` y `ui.js`. La última hoja
de estilo es `shared/css/responsive.css`. El chequeo
`tools/check-structure.py` valida el orden y las referencias locales.

- El Portal carga `lantern-matrix.js` antes de `portal.js`. El módulo del
  Portal crea `#buzon-root` antes de inicializar el Buzón.
- Administración carga `inscripciones.js` antes de `admin.js` y monta
  `#inscripciones-root` tras verificar el acceso. Administración y Deseos
  cargan `xlsx.js` antes de los módulos que preparan las exportaciones.
- Escenario carga `encendido.js` antes de `escenario.js`. El módulo de
  Escenario crea `#encendido-root` y conecta los controles de cuenta regresiva
  con la proyección.
- La vista exclusiva de linterna evita iniciar el sondeo de Supabase. Usa
  recursos locales de la aplicación y sigue operando en la pestaña una vez
  cargada. La apertura o recarga del sitio público depende de que el navegador
  pueda recuperar los archivos.
