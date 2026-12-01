# CIYA Navidad 2026 — Manual de uso

**Evento:** viernes 4 de diciembre de 2026 · CIYA 4.0 *Ingenio que Ilumina la Navidad*.
**Sitio público:** <https://jorgetaco.github.io/CIYA-navidad-2026/>

Este documento dice **qué hacer, en qué pantalla y de dónde sale cada dato**. Es un manual de operación, no un documento de diseño.

## Índice

1. [Preparación inicial (primera vez)](#1-preparación-inicial-primera-vez)
2. [Uso para asistentes](#2-uso-para-asistentes)
3. [Recepción Solidaria](#3-recepción-solidaria)
4. [Escenario / Pantalla gigante](#4-escenario--pantalla-gigante)
5. [Administración](#5-administración)
6. [Día del evento y ensayo](#6-día-del-evento-y-ensayo)
7. [Verificación y solución de problemas](#7-verificación-y-solución-de-problemas)
8. [Dónde está cada cosa](#8-dónde-está-cada-cosa)

---

## 1. Preparación inicial (primera vez)

Haz estos siete pasos **en orden**, una sola vez, antes de usar la plataforma.

### Paso 1 · Comprobar que el proyecto esté sano

```bash
cd /home/eser/Documentos/GitHub/CIYA-navidad-2026
git pull --ff-only
bash scripts/check.sh
```

✅ Resultado esperado: sintaxis JS correcta, todas las pruebas en verde y el mensaje `Estructura y recursos locales correctos.`

> Si clonas en otra máquina: `git clone https://github.com/JorgeTaco/CIYA-navidad-2026.git && cd CIYA-navidad-2026`. El frontend no necesita `npm install` ni compilación.

### Paso 2 · Abrir el sitio en el navegador

```bash
cd /home/eser/Documentos/GitHub/CIYA-navidad-2026/apps/web
python3 -m http.server 8000
```

Abre estas URL y comprueba que cargan:

| URL | Para qué sirve |
| --- | --- |
| `http://127.0.0.1:8000/index.html` | Abre el Portal, con **Acceso de organización** al pie de página |
| `http://127.0.0.1:8000/portal.html` | Portal del asistente |
| `http://127.0.0.1:8000/qr.html` | Ruta de Códigos QR |
| `http://127.0.0.1:8000/cronograma.html` | Programa del evento |
| `http://127.0.0.1:8000/recepcion.html` | Recepción Solidaria (pide cuenta) |
| `http://127.0.0.1:8000/canje.html` | Mesa de canje de QR Dorados (pide cuenta de Recepción) |
| `http://127.0.0.1:8000/deseos.html` | Curaduría del Buzón 2027 (pide cuenta con rol **Deseos 2027**) |
| `http://127.0.0.1:8000/escenario.html` | Pantalla gigante (pide cuenta) |
| `http://127.0.0.1:8000/admin.html` | Administración (pide cuenta) |

Comprobación rápida:

```bash
curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8000/index.html
```

✅ Debe imprimir `200`.

### Paso 3 · Conectar Supabase

**3.1 Datos del proyecto.** Están en `apps/web/shared/js/config.js`:

- Proyecto: `jrrvsouvnuorzucyeuzf`
- URL: `https://jrrvsouvnuorzucyeuzf.supabase.co`
- La *anon key* ya está escrita en ese archivo. **No pegues ahí la `service_role` ni contraseñas.**

**3.2 Iniciar sesión con la CLI.**

```bash
cd /home/eser/Documentos/GitHub/CIYA-navidad-2026
supabase login
```

Si no tienes la CLI instalada: `npx --yes supabase@3.4.0 login`.

**3.3 Aplicar migraciones.**

```bash
bash scripts/migrate.sh            # ver pendientes (no cambia nada)
bash scripts/migrate.sh --status   # comparar local vs remoto
bash scripts/migrate.sh --apply    # aplicar las que falten, en orden
```

**3.4 Verificar que quedaron 42/42.** En Supabase → SQL Editor:

```sql
select version from supabase_migrations.schema_migrations order by version;
select count(*) as aplicadas from supabase_migrations.schema_migrations;
```

✅ Esperado: versiones `0001` a `0042` y `aplicadas = 42`.

> Si ejecutaste una migración a mano desde SQL Editor y el script la sigue viendo pendiente, concíliala **una sola vez** con `supabase migration repair 0015 --status applied --remote=jrrvsouvnuorzucyeuzf` (cambia `0015` por la versión verificada).

**3.5 Quién habilita cada migración** (útil para saber por qué aparece o no un botón):

| Migración | Qué habilita |
| --- | --- |
| `0001_schema_core.sql` | Tablas de `ciya`, roles y horarios base |
| `0002_rpc_read_write.sql` | Lectura, escritura, acceso por rol y sorteo |
| `0003_receipts.sql` | Cola de comprobantes por correo |
| `0004_legacy_import.sql` | Importador v1: histórico; RPC retirado por `0025` |
| `0005_role_discovery.sql` | Detección de roles al iniciar sesión |
| `0006_ciclo.sql` | Ciclo Nivelación a 8vo en acreditaciones y grupos |
| `0007_group_details.sql` | Ficha pública histórica de villancicos, retirada por `0028` |
| `0008_recepcion_sin_horario.sql` | Registros en cualquier fecha hasta el sellado |
| `0009_registros_sin_horario.sql` | Inscripción y canjes fuera del horario del evento |
| `0010_qr_dorados_codigo_fijo.sql` | Código fijo `CIYA-ORO-NN` por QR oficial |
| `0011_qr_dorados_primer_escaneo.sql` | Reserva del código al primer escaneo |
| `0012_qr_dorados_reinicio_pruebas.sql` | Reinicio de QR para administradores |
| `0013_operacion_sin_fecha.sql` | Sellado manual en cualquier fecha |
| `0014_qr_dorados_reinicio_individual.sql` | Reinicio de un QR con revocación de boletos |
| `0015_donaciones_con_acreditacion.sql` | Búsqueda de estudiante y acreditación obligatoria para donar |
| `0016_edicion_muro_empatia.sql` | Edición del mensaje del Muro y boleto base único |
| `0017_habilitar_reinicio_qr_operacion.sql` | Botón **Reiniciar un QR Dorado** en Administración |
| `0018_reabrir_recepcion.sql` | Botón **Abrir recepción** |
| `0019_ruleta_oficial_en_linea.sql` | Ruleta conectada: giros y premios guardados en Supabase |
| `0020_comprobante_solo_acreditacion.sql` | Correo solo al acreditar |
| `0021_worker_secreto.sql` | Tabla de secretos para la función de correo |
| `0022_limpieza_ruleta_oficial.sql` | Botón **Limpiar datos** en la ruleta conectada |
| `0023_limpieza_ruleta_con_boletos.sql` | La limpieza devuelve boletos excepto los entregados |
| `0024_codigo_boleto_representativo.sql` | Código de boleto `CIYA-2026-000012` |
| `0025_retirar_importador_v1.sql` | Retiro del RPC del importador antiguo |
| `0026_autores_registrados_buzon.sql` | Búsqueda de autores acreditados y validación de Estudiante o Docente |
| `0027_busqueda_desde_primer_caracter.sql` | Búsqueda desde el primer carácter en Buzón y Recepción |
| `0028_orden_villancicos_administracion.sql` | Acceso al orden de presentación y las fichas con roles de Administración y Escenario |
| `0029_registros_copa_por_carrera.sql` | Consulta privada de asistentes acreditados y donantes por carrera en Recepción |
| `0030_registros_publicos_copa.sql` | Consulta pública de nombres y aportes por carrera en el Portal |
| `0031_acreditacion_publica.sql` | Acreditación desde el Portal con comprobante por correo y validación de duplicados |
| `0032_nombres_y_apellidos_acreditacion.sql` | Validación de dos nombres y dos apellidos para acreditarse desde el Portal |
| `0033_correccion_boletos_qr.sql` | Retiro de boletos revocados al corregir un canje y conservación del consecutivo completo |
| `0034_comprobante_resultado_incierto.sql` | Registro de envíos SMTP cuya aceptación no se puede confirmar |
| `0035_claves_aleatorias_qr_dorados.sql` | Claves aleatorias para los QR Dorados y sustitución de reservas con código fijo |
| `0036_un_correo_por_acreditacion.sql` | Evita encolar otro correo al confirmar el Muro desde un cliente antiguo |
| `0037_canje_qr_con_codigo_visible.sql` | Canje de los QR Dorados con los diez caracteres visibles en la captura |
| `0038_muro_publico_revisado.sql` | Envío público, revisión y publicación de mensajes del Muro de la Empatía |
| `0039_muro_solo_personas_acreditadas.sql` | Cédula acreditada obligatoria para enviar y publicar mensajes del Muro |
| `0040_rol_deseos_buzon.sql` | Rol propio para la curaduría del Buzón y panel separado de Deseos 2027 |
| `0041_muro_buscar_acreditados.sql` | Búsqueda pública de asistentes acreditados para el Muro de la Empatía |
| `0042_cierre_desde_escenario.sql` | Permite al rol Escenario cerrar y reabrir la recepción desde la Gran Ruleta |

**3.6 Desplegar la función de correo.**

```bash
supabase link --project-ref jrrvsouvnuorzucyeuzf
supabase functions deploy ciya-receipts
```

### Paso 4 · Crear cuentas y asignar roles

Los **asistentes no necesitan cuenta**. Solo el personal de organización.

**4.1 Crear el usuario.** En Supabase → **Authentication → Users → Add user**, crea una cuenta con correo y contraseña para cada persona de Recepción, Escenario, Administración o curaduría del Buzón.

**4.2 Asignar el rol.** En SQL Editor, ejecuta una de estas según el panel que debe abrir (sustituye el correo):

```sql
-- Recepción
insert into ciya.roles (user_id, panel)
select id, 'recepcion' from auth.users where email = '<correo-del-organizador>';

-- Escenario
insert into ciya.roles (user_id, panel)
select id, 'escenario' from auth.users where email = '<correo-del-organizador>';

-- Administración
insert into ciya.roles (user_id, panel)
select id, 'admin' from auth.users where email = '<correo-del-organizador>';

-- Deseos 2027 (curaduría del Buzón; persona designada)
insert into ciya.roles (user_id, panel)
select id, 'deseos' from auth.users where email = '<correo-del-curador>';
```

Una misma cuenta puede tener varios roles; repite las sentencias que hagan falta.

**4.3 Confirmar los roles asignados:**

```sql
select u.email, r.panel
from ciya.roles r
join auth.users u on u.id = r.user_id
order by u.email, r.panel;
```

**4.4 Probar el ingreso.** Al pie del Portal, pulsa **Acceso de organización**. En el formulario, escribe tu correo y contraseña y pulsa **Iniciar sesión**. El equipo puede guardar el enlace en favoritos. [Acceso de organización](https://jorgetaco.github.io/CIYA-navidad-2026/index.html?modo=acceso#acceso-login)

- Con un solo rol entra directo a su panel.
- Con varios roles aparece **Sesión activa** y la opción **Elige un módulo** con las tarjetas **Portal**, **Recepción**, **Escenario**, **Administración** y **Deseos 2027**. Esta última solo aparece si la cuenta tiene el rol `deseos`.
- Si el correo no existe o la contraseña está mal, el error aparece bajo el formulario.
- Si la cuenta existe pero no tiene rol: *Esta cuenta no tiene un rol de organización asignado.*
- Si intentas abrir un panel sin permiso: *Acceso restringido por rol* y botones para ir a un panel permitido o **Cambiar de cuenta**.
- Para salir: **Cerrar sesión** en la cabecera.

### Paso 5 · Configurar el correo de comprobantes

El correo **se envía solo al acreditar**. Confirma el registro, indica la fecha y hora de Ecuador y muestra los boletos registrados en ese momento. Si aún no hay boletos, indica cómo obtener el boleto base en Recepción Solidaria. Donar, canjear y el Muro muestran el comprobante en pantalla.

**5.1 Preparar Gmail (enviador principal).**

1. Entra a <https://myaccount.google.com/security> y activa **Verificación en 2 pasos**.
2. En la misma página abre **Contraseñas de aplicaciones** y crea una. Copia las 16 letras que muestra (se ve una sola vez).
3. El remitente visible debe ser **exactamente** la misma cuenta de Gmail; si no, Gmail rechaza el envío.

**5.2 Preparar Brevo (respaldo automático).**

1. Entra a <https://app.brevo.com> → **SMTP & API → API Keys → Generate a new API key** (v3).
2. Deja **Emails transaccionales = Todos** y los demás permisos en **Ninguno**.
3. En **Settings → Senders**, agrega el mismo correo de Gmail y confirma el enlace que llega a ese buzón.

**5.3 Llenar el archivo local.**

```bash
cd /home/eser/Documentos/GitHub/CIYA-navidad-2026
cp .env.mail.example .env.mail
```

Edita `.env.mail` con estos nombres exactos:

```text
SMTP_USER=tu.correo@gmail.com
SMTP_PASS=la-contraseña-de-aplicación-de-16-caracteres
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
CIYA_SENDER_EMAIL=tu.correo@gmail.com
BREVO_API_KEY=la-api-key-de-brevo
```

⚠️ `.env.mail` está ignorado por git. **Nunca lo pegues en el chat, en el repositorio ni en `config.js`.**

**5.4 Aplicar y verificar.**

```bash
bash scripts/setup-mail-worker.sh --apply   # sube secretos y programa el cron cada minuto
bash scripts/setup-mail-worker.sh           # muestra trabajos, secretos y estado de la cola
```

✅ En la salida debe aparecer el trabajo `ciya-receipts` con `* * * * *` y `active = true`, el secreto `ciya_worker_secret` de 64 caracteres y los secretos `SMTP_*`, `CIYA_SENDER_EMAIL` y `BREVO_API_KEY`.

Comprobación de la función (sin secretos debe responder `403`; `503` significa que faltan secretos; `404` que no está desplegada):

```bash
curl -sS -o /dev/null -w '%{http_code}\n' -X POST \
  'https://jrrvsouvnuorzucyeuzf.supabase.co/functions/v1/ciya-receipts' \
  -H 'content-type: application/json' -d '{}'
```

**5.5 Prueba real.** Completa el formulario en `portal.html#acreditacion` con un correo real. Verifica la confirmación en la portada y que al buzón llegue el asunto **Comprobante · Gran Ruleta Digital CIYA 2026**.

### Paso 6 · Publicar el sitio

1. En GitHub: **Settings → Pages → Build and deployment → Source → GitHub Actions**.
2. Haz `push` a `main` o ejecuta manualmente el workflow **Deploy Pages** (`.github/workflows/deploy-pages.yml`). El workflow corre `bash scripts/check.sh` y publica `apps/web/` como raíz.
3. Verifica: <https://jorgetaco.github.io/CIYA-navidad-2026/> y <https://jorgetaco.github.io/CIYA-navidad-2026/portal.html>.
4. Para publicar en otro servidor: `bash scripts/deploy-static.sh /ruta/al/destino`.

### Paso 7 · Consola local para contingencia (sin internet)

```bash
cd /home/eser/Documentos/GitHub/CIYA-navidad-2026
python3 tools/local-stage.py
```

1. El script pide: `Contraseña local de escenario (mínimo 8 caracteres ASCII):`. Escríbela y recuérdala.
2. Usuario: `escenario`. Contraseña: la que acabas de escribir.
3. Abre **exactamente** `http://127.0.0.1:8080/escenario.html?modo=local`.
   - El «Host» debe ser `127.0.0.1:8080`; con `localhost` da error 400.
   - Sin credenciales da 401. Solo se sirve esa página; el resto da 404.
   - En modo local no se usa Supabase: el avance se guarda en este navegador.

> El respaldo sellado de la ruleta se carga en **Escenario → Respaldo local** antes de desconectar el internet.

---

## 2. Uso para asistentes

### 2.1 Entrar

1. Abre la portada. El Portal se muestra directamente y tiene acceso libre para estudiantes y docentes.
2. Usa **Inscribirse a villancicos** para registrar a tu grupo.
3. También puedes abrir `portal.html?modo=linterna#linterna`, `portal.html?modo=villancicos`, `portal.html?modo=buzon` y `qr.html`.

### 2.2 Portal (`portal.html`)

| Sección | Qué ves | De dónde sale |
| --- | --- | --- |
| **Métricas del evento** | Asistentes, Boletos registrados, Grupos participantes, Deseos aprobados | Datos de Supabase; muestra *En vivo*, *Última consulta* o *Métricas no disponibles* |
| **Acreditación** | Formulario de registro individual y comprobante por correo | Formulario debajo de la cabecera de la portada. Requiere las migraciones `0031` y `0032` |
| **Actividades centrales** | **Mar de Linternas**, **Ruta Tecnológica QR**, **Buzón Digital 2027**, **Villancicos CIYA** | Enlaces internos del portal |
| **Registro para el Gran Sorteo** | 1 boleto por acreditación y mensaje confirmado del Muro, 2 por juguete, 1 por funda de caramelos y 3 por QR Dorado | Reglas del evento |
| **Muro de la Empatía** | Mensajes aprobados y formulario para personas acreditadas | Busca tu registro por cédula o nombre |
| **Puertas Decoradas por Carrera** | **Espacios asignados** y **Matriz de evaluación** | Datos del evento |
| **Copa Solidaria Inter-Carreras** | Puntos por carrera y botón **Ver registros** | Donaciones contabilizadas en Recepción |

**Ver registros** abre un diálogo en la misma página del Portal sin iniciar sesión. **Registrados** muestra los nombres de los asistentes acreditados de la carrera. **Donantes** muestra quiénes aportaron a su favor y sus totales de juguetes, fundas y puntos. La consulta del Portal requiere la migración `0030`. Las cédulas, los ciclos y las fechas de acreditación se consultan en **Recepción**.

En **Acreditación**, debajo de la cabecera del Portal, completa **Primer nombre**, **Segundo nombre**, **Primer apellido** y **Segundo apellido**. Escribe cada apellido compuesto en un solo campo, por ejemplo, «De la Cruz» o «García-López». El formulario conserva las tildes y los apóstrofes, y valida los cuatro campos antes de guardar el nombre completo.

Ingresa tu cédula de 10 dígitos, carrera, ciclo y correo. Confirma que los datos te pertenecen y pulsa **Registrar mi acreditación**. Puedes registrarte sin iniciar sesión y en cualquier fecha mientras Recepción esté abierta. Cada cédula y correo admite una acreditación. El Portal confirma el registro y genera el comprobante por correo. Recepción confirma el mensaje del **Muro de la Empatía** para asignar el boleto base.

El indicador de sincronización está arriba: **Consultando**, **Sincronización activa**, **Sin sincronización** o **Configuración requerida**.

### 2.3 Mar de Linternas

Entrar: tarjeta **Mar de Linternas** del portal o botón **Abrir Modo Linterna** en `qr.html`.

1. En **Carrera** elige uno de los chips: **Electricidad**, **Electromecánica**, **Industrial**, **Hidráulica**, **Sistemas y Software**.
2. En **Mensaje navideño** elige una frase: *Feliz Navidad CIYA*, *Orgullo Industrial*, *Compilando el 2027*, *5 carreras, 1 energía*, *Ingenio que ilumina* o *Cero errores, mucha luz*.
3. O escribe tu propio texto en **Mensaje propio (hasta 60 caracteres)**; el contador está junto al campo.
4. Ajusta **Brillo visual** con **Mín.**, **Med.** o **Máx.**
5. Pulsa **Pantalla completa** para proyectar. Para salir usa **Salir de pantalla completa** o `Escape`.
6. Si el texto es largo aparecen **Pausar** / **Reanudar** y **Siguiente parte**.
7. Para volver: **Volver al portal**.

📌 La selección se conserva al recargar en este navegador. Si se corta el internet con la pestaña abierta, la linterna sigue funcionando. El QR para imprimir o proyectar está en **Ruta QR**.

### 2.4 Inscripción de villancicos

Entrar con **Inscribirse a villancicos** en el Portal.

1. Completa los datos de la inscripción:
   - **Nombre artístico del grupo**
   - **Nómina de integrantes (uno por línea)**
   - **Representante del grupo**
   - **Carrera representada** y **Ciclo**
   - **Obra musical seleccionada**
   - **Modalidad**: *Acústico / Rock Navideño*, *Villancico Parodia CIYA* o *Coro de Carrera*
2. Pulsa **Inscribir grupo**. El formulario confirma *Grupo inscrito en el orden de presentación*.

La organización consulta el turno y la ficha en **Administración → Villancicos**. En **Escenario → Villancicos** se proyecta el grupo activo.

### 2.5 Buzón 2027 — captura de deseos con autor

Entrar con **Buzón Digital 2027** en el portal, con **Ir al Buzón 2027** en `qr.html` o escaneando el QR de la **Zona Instagrameable**.

1. Encabezado: **Buzón «Compilando Deseos 2027»**.
2. Completa los cuatro campos obligatorios:
   - **Nombre del autor**. La búsqueda comienza con la primera letra del nombre. Selecciona tu registro entre las coincidencias de **Recepción Solidaria**. **Cambiar autor** vuelve a abrir la búsqueda y conserva el borrador del deseo.
   - **Rol**. Selecciona *Estudiante* o *Docente*. El rol se declara al enviar el deseo.
   - **Carrera / Área**: las cinco carreras, *Decanato / Administración*, *Laboratorios CIYA* o *Otra área* (si eliges esta última aparece **Especifica el área**)
   - **Frase inspiradora o meta para 2027** (hasta 280 caracteres, con contador)
3. Pulsa **Enviar al buzón**. Confirmación: *Frase enviada a curaduría.*
4. **Frases aprobadas** muestra las últimas tres con formato *«frase» — nombre*.

📍 La frase **no aparece de inmediato** en pantalla grande: primero debe ser aprobada por la persona a cargo en **Deseos 2027 → Buzón «Compilando Deseos 2027» → Aprobar** (panel independiente de Administración). Después se proyecta en **Escenario → Deseos 2027**.

Aplica las migraciones pendientes hasta `0027` antes de publicar este formulario. La búsqueda del
Buzón filtra por nombre y devuelve hasta ocho coincidencias con el nombre y un
identificador interno. Al fallar una consulta, el estado de búsqueda se limpia
y se puede volver a escribir. Supabase toma el nombre del registro seleccionado
y valida el rol al guardar.

### 2.6 Ruta de Códigos QR (`qr.html`)

Barra superior: **Portal**, **Ruta QR**, **Cronograma**. Botón **Volver al portal**.

| Sección | Qué contiene | QR / acción |
| --- | --- | --- |
| **Mensajes navideños** | 7 mensajes en entrada, hall, pasillos, laboratorios y contenedores | Cada tarjeta tiene su QR y la pista *Escanea con tu teléfono para abrir el mensaje* |
| **Trivias relámpago** | 5 trivias en gradas, cafetería, laboratorios, pasillo de Sistemas y baños | QR con botones **A**, **B**, **C** y respuesta correcta/incorrecta |
| **Memes de la Ruta QR** | 5 memes: Cheems, Drake, dos botones rojos, Spider-Man y gato | QR que abre la imagen |
| **QR Dorados** | Explica que hay tres ocultos en la facultad | Aquí **no** está el QR: se imprime desde Administración |
| **Zona Instagrameable · Buzón 2027** | QR imprimible del buzón | Etiqueta **Código QR del Buzón 2027**, botón **Abrir el buzón** y enlace a `portal.html?modo=buzon` |
| **Mar de Linternas** | QR para proyectar antes del apagón | Abre `portal.html?modo=linterna#linterna` |
| **Impresión de la ruta** | Una hoja A4 por código | Botón **Imprimir códigos QR** |

Al final están **Abrir Modo Linterna** e **Ir al Buzón 2027**.

**Cómo usar un QR Dorado (lado del estudiante):**

1. Escanea el QR impreso en la facultad; abre `qr.html#dorado=<secreto>`.
2. En el teléfono aparece **¡BINGO! ENCONTRASTE UN QR DORADO CIYA 2026** y la clave de canje de diez caracteres, por ejemplo `A7D409BC82`. El primer escaneo genera la clave y el mismo navegador puede volver a consultarla.
3. Toma una captura y preséntate en **Mesa de Recepción Solidaria** mientras el registro esté abierto. Vale solo para el primer estudiante que lo canjee.

---

## 3. Recepción Solidaria

Pulsa **Acceso de organización** al pie del Portal y usa una cuenta con rol **Recepción**. En **Sesión activa**, elige **Recepción** para abrir el Muro, el resumen y las donaciones, o **Canje de QR Dorados** para la mesa encargada del canje.

### 3.1 Acreditar

Cada estudiante completa su acreditación en [la portada del Portal](apps/web/portal.html#acreditacion). El registro queda disponible para buscarlo en **Muro**, **Donar** y **Canjear**.

### 3.2 Revisar mensajes del Muro

1. Desde [el Muro del Portal](apps/web/portal.html#muro), escribe tu cédula o tu nombre en **Cédula o nombre del asistente acreditado** y elige tu registro entre las coincidencias; el campo se llena solo y no admite texto escrito a mano. Si te acreditaste en esta misma pestaña, tu registro queda seleccionado automáticamente. Luego envía un texto de hasta 140 caracteres. Solo aparecen personas ya acreditadas en Recepción (máximo 8 coincidencias).
2. En **Recepción → Inicio → Mensajes pendientes de revisión**, aprueba o descarta cada texto. **Verificar y aprobar** asocia el mensaje a una acreditación después de comprobar la identidad y asigna un único boleto base.
3. Para corregir un mensaje de un estudiante, búscalo por cédula o nombre. Envía la corrección a revisión. Al aprobar la versión nueva con identidad verificada, el Portal la muestra en lugar de la anterior.
4. El Portal muestra el texto aprobado. Recepción puede seguir publicando mensajes sin boleto después del sellado.

### 3.3 Donar

1. En **Cédula o nombre del estudiante**, la búsqueda comienza con el primer dígito o letra. Solo se puede donar si el asistente está acreditado. Si aún falta el registro, **Persona sin acreditar** abre un diálogo con acceso al formulario del Portal.
2. Elige **Tipo**: *Juguete funcional* o *Funda de caramelos*.
3. Indica **Cantidad** (1–1000) y **Carrera beneficiada**.
4. Marca **Aporte válido con mensaje de empatía** y pulsa **Contabilizar donación**.

📍 Cada juguete suma **5 puntos** y cada funda **2 puntos** a la Copa Solidaria; los boletos extra aparecen en el comprobante en pantalla, sin correo.

### 3.4 Canjear un QR Dorado

1. En **Sesión activa → Canje de QR Dorados**, escribe los diez caracteres que aparecen en la captura, por ejemplo `A7D409BC82`.
2. En **Cédula del estudiante**, escribe los primeros dígitos para ver coincidencias de personas acreditadas. Selecciona un resultado para completar la cédula o escribe los 10 dígitos manualmente. La búsqueda usa la migración `0027`.
3. Marca **Captura del QR Dorado, credencial estudiantil y juego limpio verificados**.
4. Pulsa **Validar y asignar 3 boletos**.

En **Estado de los QR Dorados** ves **QR 1 · Sin canjear** o **QR 1 · Canjeado** (y así hasta el 3). Si el QR se reinició desde Administración, el comprobante indica: *Este canje se reinició. Sus boletos de QR fueron retirados.*

### 3.5 Comprobantes

Al acreditar el ingreso en el **Portal**, el comprobante queda en la cola de envío. En **Recepción**, el primer mensaje confirmado del Muro, cada donación y cada canje actualizan **Último comprobante** con los boletos acumulados y el botón **Copiar comprobante**. Los códigos usan el formato `CIYA-2026-000012`.

### 3.6 Resumen y exportación

En **Resumen**:

- En **Copa Solidaria Inter-Carreras**, pulsa **Ver registros** a la derecha de una carrera. **Registrados** lista a los asistentes acreditados que pertenecen a esa carrera. **Donantes** muestra una fila por persona que aportó a favor de la carrera, con los juguetes, las fundas y los puntos acumulados. La consulta incluye todos los registros de la carrera y requiere la migración `0029`.
- **Descargar ranking CSV** genera `ciya2026-ranking.csv` (*Puesto, Carrera, Puntos, Juguetes, Fundas, Total, Donantes únicos*).

El cierre y la reapertura se gestionan en [Escenario → Gran Ruleta](#46-gran-ruleta-digital).

---

## 4. Escenario / Pantalla gigante

Pulsa **Acceso de organización** al pie del Portal y usa una cuenta con rol **Escenario**. La cabecera tiene el botón **Proyección a pantalla completa**.

### 4.1 Pestañas

En este orden: **Villancicos**, **Ranking**, **Deseos 2027**, **Encendido 5 en 1**, **Gran Ruleta**, **Respaldo local**.

- Teclado en la barra: **Izquierda/Derecha** cambian de pestaña; **Home** va a la primera y **End** a la última.
- El audio se habilita con la primera tecla o clic; no hay botón **Activar audio**.

### 4.2 Villancicos

1. Elige el **Grupo en escenario** de la lista ordenada por turno.
2. Cronómetro: **Iniciar 3:00**, **Pausar** y **Reiniciar**. Al terminar aparece *Tiempo de presentación agotado*.
3. **Aplausómetro**: **Activar micrófono** / **Detener**, o mueve **Nivel manual** (0–100). La proyección muestra **Pico del grupo** en dBFS o *Nivel manual N / 100*.
4. En **Calificación del jurado** llena creatividad (0–30), musicalidad (0–30), escena (0–20) y aplauso (0–20); el total se ve sobre 100. Pulsa **Guardar calificación**.
5. La tabla de calificaciones y la ficha del grupo se proyectan en pantalla grande.

### 4.3 Ranking

Muestra la **Copa Solidaria Inter-Carreras** con puesto, carrera, puntos, juguetes, fundas y artículos. Regla visible: *juguete 5 pts, funda de caramelos 2 pts; desempate por juguetes operativos y donantes únicos*. Los datos vienen de las donaciones de Recepción o del respaldo sellado.

### 4.4 Deseos 2027

1. Pulsa **Iniciar rotación** para mostrar una frase aprobada cada 8 segundos; **Detener** para parar.
2. La lista muestra *«frase» — nombre*. Si no hay: *No hay frases aprobadas todavía*.
3. En proyección se ve **Compilando / Deseos 2027** con la frase y *nombre · rol · carrera*.

📍 Las frases llegan desde **Deseos 2027 → Buzón «Compilando Deseos 2027»** (curaduría separada) y fueron escritas en el portal o en el QR de la Zona Instagrameable.

### 4.5 Encendido 5 en 1

1. Pulsa **Iniciar cuenta regresiva**, o la **barra espaciadora** con esta pestaña activa (si el foco está en un campo, botón o enlace, la tecla no dispara).
2. Opcional con placa: **Conectar sensor serial** (Chrome/Edge de escritorio, 9600 baudios, tokens `SENSOR`, `TRIGGER`, `DISPARO`, `IGNITE`, `1`) y **Armar disparo del sensor** → cambia a **Desarmar disparo**. El estado pasa de **Sin conectar** a **Sensor conectado**.
3. La cuenta va de 10 a 0, muestra **LISTO** y termina con **¡ENCENDAMOS EL ÁRBOL!**
4. La secuencia proyectada es **Industrial → Hidráulica → Electromecánica → Sistemas y Software → Electricidad** (primera carrera con el 5, última con el 1).

### 4.6 Gran Ruleta Digital

**Origen de los participantes** (`Boletos de Recepción` o `Lista manual`).

**Con Boletos de Recepción**, usa **Cierre de recepción** en la consola conectada con el rol **Escenario** y la migración `0042`.

1. Pulsa **Marcar cierre de recepción** y confirma con **Sellar recepción**. La ruleta carga los boletos oficiales y el archivo queda disponible en **Respaldo local**.
2. Para habilitar los registros de nuevo, pulsa **Abrir recepción** y confirma. Al cerrar otra vez, se cargan los boletos actualizados y se genera un nuevo respaldo.

Para operar sin red, carga el JSON desde **Respaldo local**.

**Con Lista manual:**

1. Escribe el **Nombre del participante** y pulsa **Agregar participante**. Cada entrada se puede quitar con **Quitar**.
2. No se repiten nombres; si ya ganó aparece **Premio entregado** y no vuelve a entrar.

**Para girar:**

1. Revisa los contadores **Boletos válidos**, **Participantes** y **Premios entregados**.
2. Escribe el **Premio en juego** (por defecto *Premio Sorpresa CIYA 2026*).
3. Pulsa **Girar ruleta** (o la rueda en proyección). El giro dura unos 4 segundos.
4. Tras el resultado: **Premio entregado** o **Ausente · volver a girar**. Hay 45 segundos de comparecencia (*Preséntate en N s*); si no comparece, el boleto vuelve al sorteo.
5. **Limpiar datos** abre el diálogo *Limpiar datos de la ruleta* → **Limpiar datos**. Confirmación: *Datos limpiados. Los premios entregados se conservan.* La limpieza **no reabre Recepción**.
6. La tabla **Participantes y premios** muestra Participante, Boleto, Premio, Estado y Fecha.

### 4.7 Respaldo local

1. Pulsa **Descargar Respaldo Local (JSON)**. El archivo se llama `ciya2026-escenario-v2.json` y se guarda en la carpeta de descargas del navegador; cópialo a la laptop de escenario.
   - Si Recepción no cerró: *Recepción debe sellar los datos para generar el respaldo.*
   - Si hay un giro en curso: *Descarga el respaldo entre premios.*
2. Para restaurar, elige el archivo en **Restaurar desde archivo** y pulsa **Cargar respaldo**. Confirmación: *Respaldo validado. El giro usa este archivo en esta pestaña; recarga para volver al conectado.*
3. El JSON contiene ranking, frases aprobadas y boletos con código `CIYA-2026-000001` en adelante y el nombre del asistente.

---

## 5. Administración y curaduría del Buzón

### 5.1 Buzón «Compilando Deseos 2027» (panel separado)

Pulsa **Acceso de organización** al pie del Portal y elige **Deseos 2027** en **Sesión activa**. Solo aparece si la cuenta tiene el rol `deseos`; es un panel independiente de **Administración** y lo maneja la persona designada para el Buzón.

1. Filtros: **Pendientes (N)** (por defecto), **Aprobados** y **Todos**.
2. Busca por **Buscar por nombre o frase** (sin tildes ni mayúsculas).
3. Cada tarjeta muestra nombre, rol, carrera/área, frase, fecha y estado.
4. Pulsa **Aprobar** para publicarla en el portal y en Escenario → **Deseos 2027**. Confirmación: *Decisión guardada.*
5. Pulsa **Descartar** y confirma en el diálogo *Descartar mensaje* → **Descartar mensaje**.
6. Exportaciones: **Exportar aprobados CSV** (`ciya2026-deseos-aprobados.csv`) y **Exportar todos CSV** (`ciya2026-deseos-todos.csv`). Columnas: Nombre, Rol, Carrera/Área, Frase, Estado, Fecha.

### 5.2 Administración (jurado)

Pulsa **Acceso de organización** al pie del Portal y usa una cuenta con rol **admin**. El panel abre **Curaduría y Evaluación** con puertas decoradas, villancicos y QR Dorados. La aprobación de deseos ya no está aquí: está en **Deseos 2027** con el rol `deseos`.

### 5.3 Evaluación de Puertas Decoradas

1. Elige **Carrera evaluada**.
2. Llena **Creatividad e identidad de carrera (0–30)**, **Sostenibilidad y uso de reciclaje (0–30)**, **Estética, impacto visual y acabado (0–25)** y **Trabajo en equipo y cumplimiento de normas (0–15)**. El total aparece como *Total: N / 100*.
3. Escribe **Observaciones** (hasta 400 caracteres) y pulsa **Guardar evaluación**.
4. **Resultado de puertas** muestra el orden con barras por carrera y las observaciones.

### 5.4 Villancicos

1. En **Orden de presentación**, revisa los grupos ordenados por turno. **Ver ficha** muestra el representante, la carrera, el ciclo, la modalidad, la obra musical y la nómina de integrantes.
2. Pulsa **Descargar inscritos en Excel** para obtener `ciya2026-villancicos-inscritos.xlsx`. La hoja **Inscritos** incluye una fila por grupo con el turno, el nombre, el representante, la carrera, el ciclo, la modalidad, la obra musical, el número de integrantes y sus nombres.
3. **Calificaciones de villancicos registradas** muestra Grupo, Creatividad, Musical, Escena, Aplauso y Total (sobre 100). Las notas se guardan en **Escenario → Villancicos**.

Aplica la migración `0028` al publicar para que el orden y la nómina se consulten desde los paneles autorizados. El portal público recibe el total de grupos.

### 5.5 Impresión privada de los QR Dorados

1. En **Impresión privada de los QR Dorados** verás **QR Dorado 1**, **2** y **3**. Cada QR codifica `qr.html#dorado=<secreto>` y sale de la base de datos; **mantén privado este listado**.
2. Pulsa **Imprimir QR Dorados**. La impresión se abre con un QR por hoja A4.
3. Coloca los QR impresos en los puntos ocultos de la facultad. El estudiante verá su clave de canje en el teléfono al escanear.

**Corregir un canje:**

1. En la misma sección, **Reiniciar un QR Dorado** (habilitado con la migración `0017` mientras Recepción esté abierta).
2. En el diálogo *Reiniciar un QR Dorado*, elige el QR en **QR Dorado** (los disponibles no se pueden elegir) y revisa el aviso de boletos que se retirarán.
3. Pulsa **Confirmar reinicio**. Confirmación: *QR Dorado N reiniciado. Se retiraron X boletos. Vuelve a escanear el QR impreso.*
4. En la mesa de **Canje de QR Dorados**, el QR vuelve a aparecer como **Sin canjear**. Pide al estudiante que escanee de nuevo y valida su identidad.

---

## 6. Día del evento y ensayo

### 6.1 Horarios (hora Ecuador, UTC−05:00)

| Hora | Acción |
| --- | --- |
| 08:00 – 17:45 | Donaciones y canjes en Recepción |
| 15:30 – 16:45 | Evaluación de puertas en Administración |
| Mientras Recepción esté abierta | Acreditación desde el Portal con carrera y ciclo |
| 17:45 – 18:25 | Villancicos: cronómetro y aplausómetro en Escenario |
| 18:20 | Proyectar el QR de la linterna |
| 18:25 – 18:55 | Acto central y Encendido 5 en 1 |
| 18:55 – 19:25 | Gran Ruleta (45 s de comparecencia por premio) |

Al terminar la acreditación, abre **Escenario → Gran Ruleta → Boletos de Recepción** y pulsa **Marcar cierre de recepción**. Revisa los contadores, escribe el premio y pulsa **Girar ruleta**. Guarda el JSON de **Respaldo local** en la laptop de escenario.

### 6.2 Ensayo del 3 de diciembre

1. `bash scripts/check.sh`.
2. En la instancia de ensayo: sellar Recepción, comprobar boletos en la ruleta conectada, descargar el JSON desde **Respaldo local** y cargarlo en la consola local.
3. Desconectar el internet de la laptop: comparar marcador y boletos con el cierre; girar, recargar durante los 45 s y comprobar el giro por ausencia; entregar un premio y verificar que no vuelva a salir.
4. Probar proyección 16:9 y audio. Iniciar los 10 s de Encendido con el botón y con la barra espaciatoria; confirmar las cinco carreras.
5. Abrir `portal.html?modo=linterna#linterna` desde un QR en Chrome Android y Safari iOS; activar **Modo Avión** con la página cargada y cambiar carrera, frase, brillo, orientación y pantalla completa en la misma pestaña.
6. Acreditar tres estudiantes desde el Portal. Confirmar la llegada de los comprobantes a sus correos y revisar la cola y el cron con `bash scripts/setup-mail-worker.sh`.

---

## 7. Verificación y solución de problemas

### 7.1 Comprobación general

```bash
cd /home/eser/Documentos/GitHub/CIYA-navidad-2026
bash scripts/check.sh
```

### 7.2 Consultas de solo lectura en Supabase → SQL Editor

```sql
-- Conteos generales
select
  (select count(*) from ciya.attendees where checked_in_at is not null) as asistentes,
  (select count(*) from ciya.tickets t join ciya.attendees a on a.id=t.attendee
    where a.checked_in_at is not null) as boletos,
  (select count(*) from ciya.donations) as donaciones,
  (select count(*) from ciya.groups) as grupos,
  (select count(*) from ciya.deseos where aprobado) as deseos_aprobados;

-- Asistentes acreditados
select id, cedula, nombre, email, carrera, ciclo, checked_in_at, wall_message
from ciya.attendees order by checked_in_at desc nulls last limit 30;

-- Boletos con código legible
select t.id, ciya.ticket_code(t.id) as codigo, a.cedula, a.nombre, t.source, t.item
from ciya.tickets t join ciya.attendees a on a.id = t.attendee
order by t.id desc limit 30;

-- Donaciones y puntos
select d.tipo, d.carrera, d.cantidad, a.nombre,
       d.cantidad * case d.tipo when 'juguete' then 5 else 2 end as puntos
from ciya.donations d join ciya.attendees a on a.id = d.attendee
order by d.creado desc limit 30;

-- Deseos del buzón
select id, aprobado, data->>'nombre' as nombre, data->>'rol' as rol,
       data->>'carrera' as carrera, data->>'frase' as frase
from ciya.deseos order by creado desc limit 30;

-- Correo
select status, count(*) from ciya.receipts group by status order by status;

-- Cierre y sorteo oficial
select singleton, snapshot is not null as sellado, sealedAt,
       official_draw->>'revision' as revision
from ciya.event;
```

> Solo hay datos sembrados por las migraciones: cinco carreras, tres QR Dorados y el evento. Asistentes, boletos, grupos, deseos y donaciones se crean desde los formularios.

### 7.3 Síntomas y acción

| Síntoma | Acción |
| --- | --- |
| **Configuración requerida** | Revisa `supabaseUrl` y `supabaseAnonKey` en `apps/web/shared/js/config.js` |
| **Sin sincronización** | Confirma que `ciya_read` responde y que las migraciones están aplicadas |
| *Esta cuenta no tiene un rol de organización asignado.* | Ejecuta el `insert into ciya.roles …` del Paso 4 |
| *Acceso restringido por rol* | Inicia sesión con una cuenta que tenga el rol del panel |
| *Recepción está sellada* | En **Escenario → Gran Ruleta → Boletos de Recepción**, pulsa **Abrir recepción** (requiere migración `0042`) |
| **Correo pendiente** mucho tiempo | `bash scripts/setup-mail-worker.sh`; revisa secretos y que `CIYA_SENDER_EMAIL = SMTP_USER` |
| *Ese es un código de prueba* | Usa los diez caracteres que muestra el teléfono |
| *El reinicio está desactivado* | Aplica la migración `0017` y vuelve a entrar en Administración |
| Ruleta sin boletos | Pulsa **Marcar cierre de recepción** en **Gran Ruleta** o carga el JSON en **Respaldo local** |

---

## 8. Dónde está cada cosa

```text
CIYA-navidad-2026/
├─ README.md                       # este manual
├─ .env.mail.example               # plantilla de credenciales de correo
├─ .github/workflows/deploy-pages.yml
├─ docs/
│  ├─ arquitectura.md
│  ├─ decisiones/
│  ├─ operacion/runbook.md         # guion de operación del 4 de diciembre
│  └─ fuentes/                     # SRS, bases oficiales y ruta QR
├─ scripts/
│  ├─ check.sh                     # comprobación completa
│  ├─ migrate.sh                   # migraciones de Supabase
│  ├─ setup-mail-worker.sh         # correo y cron
│  ├─ deploy-static.sh
│  └─ ...
├─ tools/
│  ├─ check-structure.py
│  └─ local-stage.py               # consola local sin red (puerto 8080)
├─ supabase/
│  ├─ migrations/                  # 0001 … 0042 (históricas; no borrar)
│  └─ functions/ciya-receipts/     # envío de comprobantes
└─ apps/web/                       # publicar esta carpeta tal cual
   ├─ index.html                   # enlace al Portal y acceso de organización
   ├─ portal.html                  # asistentes
   ├─ qr.html                      # ruta QR y QR Dorados
   ├─ cronograma.html
   ├─ recepcion.html
   ├─ canje.html
   ├─ deseos.html                  # curaduría separada del Buzón 2027
   ├─ escenario.html
   ├─ admin.html
   └─ modules/
      ├─ formularios-datos/        # acceso, inscripciones, buzón, recepción, admin, deseos
      ├─ portal-linterna/          # portal, linterna, QR y media
      └─ pantalla-gigante/         # ranking, villancicos, encendido, ruleta, respaldo
```
