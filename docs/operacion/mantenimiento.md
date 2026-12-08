# Revisión de estabilidad de la versión final

La revisión del 7 de diciembre de 2026 parte del commit `3118c0a` de `main`.
GitHub Pages publicó ese commit y Supabase registraba las migraciones `0001`
a `0052`. La propuesta se preparó en la rama local `mantenimiento-final`,
en un directorio de trabajo separado. [Ejecución de GitHub Pages](https://github.com/JorgeTaco/CIYA-navidad-2026/actions/runs/46947669885)

## Correcciones

| Hallazgo | Corrección |
| --- | --- |
| Una ejecución reservaba una tanda de comprobantes por adelantado. Otra podía volver a reclamar registros aún en envío, y el cierre se basaba solo en el ID del comprobante. | `0053` y el trabajador reservan un registro por vez con bloqueo por fila y una clave por intento. El cierre exige una reserva vigente y la misma clave. [Migración](../../supabase/migrations/0053_intentos_de_comprobantes.sql) · [Trabajador](../../supabase/functions/ciya-receipts/index.ts) |
| Si vencía el plazo de conexión SMTP, un socket podía abrirse después y quedar sin cerrar. | La sesión cierra el socket cuando llega esa respuesta tardía. [Sesión SMTP](../../supabase/functions/ciya-receipts/smtp.js) |
| La consulta de estado del trabajador podía terminar con código de éxito aunque fallara una consulta. Volver a configurarlo cambiaba la clave de cron y volvía a crear el trabajo. | El diagnóstico devuelve un código de error ante consultas fallidas y lista solo los nombres de los secretos de correo. La configuración conserva la clave y corrige el trabajo existente cuando hace falta. [Herramienta de correo](../../scripts/setup-mail-worker.sh) |
| El comprobador de estructura podía aprobar una copia sin las entradas web requeridas. El comando general recurría a un parser que fallaba con sintaxis que el proyecto ya usa y omitía las pruebas de Node. | Se exige la presencia de las entradas declaradas y se indican las dependencias necesarias para completar la comprobación. [Estructura](../../tools/check-structure.py) · [Pruebas](../../scripts/check.sh) |
| Las pruebas SQL del Muro y de los registros por carrera tenían datos de ensayo inválidos o expectativas de una versión anterior del esquema. | Se corrigieron las muestras y se verifica el límite de coincidencias, los aportes vinculados y por curso, los totales con víveres y los campos que pueden salir por la consulta pública. [Muro](../../tests/integration/muro-busqueda-acreditados.sql) · [Registros por carrera](../../tests/integration/reception-career-records.sql) |

La migración `0053` añade una columna anulable y funciones. Su instalación
conserva las filas existentes. Una reserva vence tras dos minutos.
Si queda un envío sin confirmación, el siguiente ciclo lo clasifica como
`uncertain` y se detiene el reenvío automático. Los rechazos transitorios
confirmados vuelven a `pending` con una espera de 75 segundos dentro de la
ventana de 10 minutos. Los límites de SMTP se aplican por operación. Una
entrega anormalmente lenta puede vencer antes de que el proveedor responda.
Comprueba el buzón y el proveedor antes de gestionar otro envío de un caso
incierto. [Pruebas de reservas y resultados](../../tests/integration/receipt-leases.sql)

## Comprobaciones y límites

```bash
git status --short
git diff --stat
git ls-files --others --exclude-standard
bash scripts/check.sh
bash scripts/check-db.sh
```

- Las 53 migraciones se aplicaron desde cero en PostgreSQL 18.7 y pasaron las
  15 pruebas de integración SQL. Una prueba adicional con dos transacciones
  simultáneas comprobó que ambas reciben comprobantes distintos.
- Pasaron 138 pruebas de Node y 13 de Python. También pasó la comprobación
  de tipos del trabajador con Deno. Las respuestas de correo, los errores de
  la CLI y la configuración de cron se probaron con sustitutos locales, sin
  enviar correo.
- El artefacto estático conserva los 63 archivos de `apps/web/` byte por byte.
  Las 11 rutas que comprueba el workflow respondieron por HTTP en el servidor
  de ensayo. Las redirecciones antiguas preservan los parámetros y el fragmento.
- La base temporal reproduce los roles y la identidad que necesitan las pruebas
  SQL. El ensayo con Supabase Auth, cron real y un buzón controlado queda para
  una instancia separada. El historial y el despliegue de producción se
  consultaron en modo de lectura.
- El diagnóstico del proyecto activo confirmó que el cron de correo estaba
  habilitado cada minuto y que la cola solo contenía envíos aceptados en el
  momento de la consulta. La simulación de migración enumeró únicamente `0053`.

La búsqueda pública de acreditados para el Muro sigue devolviendo nombre y
cédula a la interfaz de autocompletado. Reducir esa respuesta requiere cambiar
también el formulario y revisar el procedimiento de identificación. La
publicación de mensajes aprobados tiene su propia consulta y muestra solo los
textos. [Contratos de Supabase](../arquitectura.md#lecturas-escrituras-y-datos-de-los-flujos)

## Orden de publicación tras la aprobación

1. En una instancia de ensayo, aplica `0053`, despliega el trabajador y verifica
   una acreditación con un buzón controlado. Revisa la ejecución de cron y el
   estado `accepted`. Comprueba que un segundo ciclo no genere otro correo para
   esa acreditación.
2. Comprueba en producción el historial y el plan con `bash scripts/migrate.sh
   --status` y `bash scripts/migrate.sh --dry-run`. En el momento de esta revisión
   la única migración pendiente de la propuesta era `0053`.
3. Aplica la migración autorizada con `bash scripts/migrate.sh --apply`, vuelve a
   verificar el historial y despliega `ciya-receipts`. Las RPC compatibles
   permiten que la función anterior opere durante el intervalo. Comprueba el
   estado con `bash scripts/setup-mail-worker.sh --status`. Si el trabajo y las
   credenciales ya están configurados, basta el diagnóstico. [Operación del correo](runbook.md#correo-de-acreditación)
4. Incorpora la revisión aprobada en `main` y verifica la ejecución de **Deploy
   Pages**. El workflow vuelve a generar el artefacto y comprueba las rutas
   publicadas. Supabase se actualiza por separado.

Si el trabajador nuevo falla, se puede restaurar la versión anterior de la
Edge Function conservando `0053` y las RPC compatibles. Revisa la cola y los
casos `uncertain` antes de procesarlos. `scripts/recargar-evento.sql` borra datos
del evento y cuentas, por lo que se reserva para una instancia desechable.
