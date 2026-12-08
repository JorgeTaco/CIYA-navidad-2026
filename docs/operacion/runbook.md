# Operación del evento

## Verificación local y publicación

Ejecuta las comprobaciones desde la raíz del repositorio.

```bash
bash scripts/check.sh
```

El comando revisa la estructura, la sintaxis JavaScript y las pruebas
unitarias de Node y Python. Incluye pruebas de la linterna, del respaldo de
Escenario, de la ruleta y del servidor local. La integración SQL se ejecuta
por separado con las herramientas de servidor de PostgreSQL y una cuenta
local sin privilegios de root.

```bash
bash scripts/check-db.sh
```

El comando crea una base PostgreSQL temporal con el contrato de Auth que
necesitan las pruebas, aplica las migraciones y ejecuta
`tests/integration/*.sql`. Las pruebas cubren la acreditación pública, el
Muro, las mesas, el canje, los permisos, la reapertura y el sorteo oficial,
entre otros flujos. Si falla, el comando conserva los registros en el
directorio temporal que indica en pantalla. Para comprobar las
integraciones de extremo a extremo, usa cuentas y un buzón propios de una
instancia de ensayo. El frontend servido localmente conserva la configuración
Supabase de `apps/web/shared/js/config.js`.

El flujo [Deploy Pages](../../.github/workflows/deploy-pages.yml) se ejecuta
con cada publicación en `main` o por inicio manual autorizado. Prepara el
artefacto desde `apps/web/` con `scripts/deploy-static.sh` y revisa con HTTP
que las entradas publicadas entreguen los HTML esperados. Las redirecciones
históricas preservan consulta y fragmento, incluidos los QR ya impresos.
Si aparece un 404 o una vista anterior, revisa el resultado del flujo y el
commit que figura en el entorno `github-pages`. Una ejecución correcta
verifica los archivos publicados. Las credenciales, RPC y el correo se
comprueban en Supabase de forma independiente.

Para revisar localmente el artefacto de Pages y sus rutas de compatibilidad,
usa un directorio temporal.

```bash
ciya_preview_dir=$(mktemp -d)
bash scripts/deploy-static.sh "$ciya_preview_dir"
python3 -m http.server --bind 127.0.0.1 --directory "$ciya_preview_dir" 8000
```

Abre `http://127.0.0.1:8000/` para revisar la portada y los enlaces. Las
operaciones que escriben datos requieren configurar una instancia de ensayo
en esa copia antes de ejecutarlas.

## Supabase y migraciones

Los comandos de esta sección usan el proyecto de producción configurado
en `scripts/migrate.sh`. La autenticación de CLI corresponde a una cuenta del
equipo Supabase con acceso al proyecto. Las cuentas de la aplicación se
administran aparte en Supabase Auth.

```bash
supabase login
```

Si la CLI está ausente, el repositorio usa la versión de respaldo con `npx`.

```bash
npx --yes supabase@3.4.0 login
```

1. Compara la revisión que se va a publicar con el historial del proyecto.

   ```bash
   bash scripts/migrate.sh --status
   bash scripts/migrate.sh --dry-run
   ```

2. Si una versión aplicada mediante SQL Editor sigue pendiente, verifica sus
   efectos y objetos antes de reconciliar el historial. El comando
   `supabase migration repair <versión> --status applied --remote=<proyecto>`
   registra una versión ya aplicada. Si faltan objetos o no coincide la
   definición, revisa esa diferencia antes de marcar la versión. El script
   detiene la aplicación si encuentra el esquema `ciya` sin la base `0001`
   registrada.
3. Con el cambio de producción autorizado, aplica las versiones pendientes y
   vuelve a comparar.

   ```bash
   bash scripts/migrate.sh --apply
   bash scripts/migrate.sh --status
   ```

Los comandos de estado y simulación leen el historial. `--apply` modifica
el proyecto, con el orden de `supabase/migrations/`. Tras aplicar, comprueba
que las versiones locales de la revisión publicada coincidan con las
registradas en el proyecto.

Los scripts `scripts/recargar-evento.sql` y
`scripts/cargar-datos-prueba.sql` están reservados para instancias de ensayo.
El primero restablece los datos del evento, modifica las cuentas de Auth y
regenera los secretos de los QR. El segundo agrega inscripciones y actividad
simuladas. El respaldo JSON de Escenario cubre la operación de Escenario
durante una caída de internet. Para recuperar la base completa ante un
incidente, consulta las opciones y el estado de los respaldos del proyecto
con el equipo Supabase.

## Cuentas del equipo y recorrido de atención

Crea las cuentas del equipo en **Supabase → Authentication → Users**.
Asigna en `ciya.roles` los permisos requeridos para cada persona. La persona
asignada solo al canje recibe `canje`. La mesa dedicada a donaciones recibe
`donaciones`. La cuenta con `recepcion` también puede abrir ambas mesas.
`admin` puede consultar y exportar el Buzón, mientras que `deseos` permite
moderarlo. Consulta las entradas y permisos en
[Arquitectura](../arquitectura.md#entradas-y-permisos).

Antes de abrir la atención, comprueba con las cuentas de ensayo que cada
panel abre desde **Sesión activa** y que una mesa dedicada queda limitada a
su función. Desde **Ruta Tecnológica QR**, la organización imprime las
actividades y los tres QR Dorados. Revisa la vista de impresión en A4 con un
QR por hoja y desactiva los encabezados y pies añadidos por el navegador si
aparecen en la previsualización. Conserva el catálogo privado en el equipo
de organización.

1. El asistente entra al Portal y se acredita con cédula, nombres, apellidos,
   correo, carrera y ciclo.
2. En el **Muro de la Empatía** del Portal, busca su cédula o nombre, selecciona
   su registro y envía el mensaje. Desde el editor de Recepción también se
   puede enviar un mensaje o una corrección a revisión.
3. Recepción revisa los pendientes y publica los mensajes aprobados en el
   Portal. Con la atención abierta, **Verificar y aprobar** confirma la
   identidad mediante la credencial del estudiante y asigna el boleto base
   si aún le falta. **Aprobar sin boleto** publica únicamente el texto.
4. Donaciones registra por carrera, ciclo y paralelo las cantidades recibidas.
   El panel principal de Recepción presenta los totales y Escenario puede
   proyectarlos en **Reporte en pantalla**.
5. Canje busca a la persona acreditada y registra el código de diez caracteres
   que muestra el QR Dorado. La mesa puede consultar el estado del QR y el
   primer boleto asignado.

El Buzón 2027 usa su propia revisión. Los asistentes envían desde el Portal
y la persona con el rol `deseos` decide qué mensajes se publican.

## Corrección de un QR Dorado

Si un QR quedó reservado por error o se asoció a la persona equivocada,
la cuenta con permiso `admin` puede abrir **Ruta Tecnológica QR → QR
Dorados → Reiniciar un QR Dorado** mientras Recepción siga abierta y el
reinicio esté habilitado en la interfaz y en el servidor.

1. Selecciona solo el QR afectado. Verifica su estado y el número de boletos
   que se retirarán antes de confirmar.
2. Espera la confirmación. Consulta el estado actualizado en la mesa de Canje.
3. Escanea otra vez el QR impreso, obtén el código vigente y realiza el canje
   correcto. La captura anterior deja de servir tras el reinicio.

Si el botón está deshabilitado, verifica el cierre y la capacidad que informa
la base conectada. Si aparece **Liberar reservas pendientes**, la aplicación
detectó una base con la RPC de compatibilidad y esa acción solo libera
reservas. Revisa la migración de reinicio individual y su habilitación con
el procedimiento de migraciones. Las correcciones ordinarias usan el panel
administrativo para que el servidor valide el QR y sus boletos asociados.

## Correo de acreditación

El asunto es **Acreditación confirmada · CIYA Navidad 2026**. El Portal
confirma la acreditación registrada y deja el envío a la cola del trabajador.
El estado del correo se verifica con los comandos de operación y con el
buzón del destinatario de ensayo.

```bash
bash scripts/setup-mail-worker.sh --status
```

Comprueba el trabajo `ciya-receipts` activo cada minuto, la presencia
del secreto del trabajador, las credenciales del proveedor y los recuentos
por estado. Si la cola se acumula, revisa los registros de la Edge Function y
la ejecución de cron. Si SMTP rechaza la autenticación de Gmail, revisa
`SMTP_USER`, el remitente autorizado en `CIYA_SENDER_EMAIL` y la contraseña
de aplicación. Si el envío queda en `uncertain`, consulta al proveedor y
comprueba el buzón antes de gestionar otro envío. El estado `accepted` indica
que el proveedor aceptó el mensaje.

La copia local de `.env.mail.example` en `.env.mail` o las variables de
entorno pueden proveer las credenciales. Guarda estos valores fuera de Git.
Si corresponde configurar el trabajador, el comando de aplicación conserva
la clave existente o crea una si falta, sincroniza los secretos de la
función y configura cron. La Edge Function se publica mediante su propio
comando. Para la versión con reservas de correo, aplica primero `0053` y
después despliega la función. Usa `--apply` para configurar el trabajador si
el diagnóstico de cron o credenciales indica que hace falta. El siguiente
ejemplo apunta a producción y requiere que el cambio ya esté autorizado.

```bash
npx --yes supabase@3.4.0 functions deploy ciya-receipts --remote=jrrvsouvnuorzucyeuzf --use-api --yes --agent=no
bash scripts/setup-mail-worker.sh --apply
bash scripts/setup-mail-worker.sh --status
```

`setup-mail-worker.sh` apunta al proyecto de producción configurado en el
script. Verifica la recepción del correo mediante una acreditación de ensayo
en una instancia separada y con una dirección controlada. La configuración y
los recuentos de producción se pueden revisar sin crear acreditaciones.

## Cierre y Escenario

1. Al terminar la atención, usa **Escenario → Gran Ruleta → Marcar cierre de
   recepción** y confirma. El cierre fija los datos utilizados por el sorteo
   oficial. Comprueba los recuentos de participantes y boletos.
2. Descarga **Respaldo local → Descargar Respaldo Local (JSON)** antes de
   iniciar los giros. El JSON contiene nombres y boletos, por lo que debe
   quedar bajo custodia del equipo de Escenario.
3. Para un sorteo oficial conectado, selecciona **Boletos de Recepción**,
   escribe el premio y pulsa **Girar ruleta**. Sigue los 45 segundos de
   comparecencia y registra la entrega o la ausencia según corresponda.
4. Si hace falta reanudar la atención, usa **Abrir recepción** en el panel de
   cierre. Al sellar de nuevo, descarga el respaldo actualizado y comprueba
   los recuentos antes de continuar.
5. Para el acto central, proyecta el QR del Mar de Linternas. En
   **Escenario → Encendido 5 en 1**, inicia la cuenta regresiva con el botón
   o la barra espaciadora.

El [cronograma](../../apps/web/cronograma.html) recoge los horarios previstos
en Ecuador continental.

| Hora | Actividad |
| --- | --- |
| 07:00–17:45 | Acreditación, Donaciones y Canje |
| 15:00 | Cierre de montaje de Puertas Decoradas |
| 15:30–16:45 | Evaluación de Puertas Decoradas |
| 18:00–18:30 | Acto inaugural |
| 18:30–19:10 | Villancicos |
| 19:10–19:30 | Acto central y Encendido |
| 19:30–20:00 | Premiación y Gran Ruleta |
| 20:00–20:30 | Estación de recarga térmica y cierre |

## Contingencia sin internet

En la laptop de Escenario, conserva una copia local del repositorio y el JSON
del cierre. Inicia el servidor local desde la raíz.

```bash
python3 tools/local-stage.py
```

El servidor solicita una contraseña local de al menos ocho caracteres ASCII.
En esa misma laptop abre `http://127.0.0.1:8080/escenario.html?modo=local`,
usa el usuario `escenario` y la contraseña que acabas de definir. Ve a
**Respaldo local**, selecciona el JSON y pulsa **Cargar respaldo**.
Compara los boletos y el ranking con los valores del cierre antes de girar.
Usa el historial de premios del modo activo para controlar las entregas. Los
giros locales se conservan en ese navegador por separado del sorteo
conectado. Si cambias de modo después de un giro, verifica las entregas
registradas antes de reanudar.

Para ensayar la contingencia en una instancia de prueba, sella Recepción y
descarga un JSON. Desconecta internet, carga el JSON desde el servidor local
y comprueba el ranking, los reportes y la ruleta. Recarga durante los 45
segundos de comparecencia, verifica el nuevo giro por ausencia y comprueba
que un ganador con premio entregado queda excluido de giros posteriores.
Prueba la proyección 16:9, el audio y los dos controles de Encendido.

Para comprobar la linterna, abre `portal.html?modo=linterna#linterna` desde
el QR en Chrome Android y Safari iOS. Activa modo avión con la vista cargada
y comprueba el cambio de carrera, frase, brillo, orientación y pantalla
completa en la misma pestaña. Las pruebas locales cubren la lógica y el
servidor. La compatibilidad física con cada teléfono, la proyección y la
entrega de correo se comprueban mediante estos ensayos.
