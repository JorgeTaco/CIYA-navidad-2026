# Operación del evento

## Antes del evento

1. Aplicar las migraciones pendientes con `bash scripts/migrate.sh --apply`.
   La `0017` habilita el reinicio individual de QR Dorados. Verificar con una
   cuenta de Administración que aparezca **Reiniciar un QR Dorado** en
   **Sesión activa → Ruta Tecnológica QR → QR Dorados**.
2. Crear cuentas y asignar `recepcion`, `escenario` o `admin` en `ciya.roles`.
3. Configurar `supabaseUrl` y `supabaseAnonKey` en `apps/web/shared/js/config.js`.
4. Correos: copiar `.env.mail.example` a `.env.mail`, completar
   `SMTP_USER`/`SMTP_PASS` (y opcionalmente `BREVO_API_KEY`) y ejecutar
   `bash scripts/setup-mail-worker.sh --apply`. Verificar con
   `bash scripts/setup-mail-worker.sh` que el trabajo `ciya-receipts` aparece
   activo cada minuto y que la cola está en `pending`. Acreditar un estudiante
   de prueba y confirmar que el estado llega a `Correo aceptado por el
   proveedor`. Si falla la autenticación de Gmail, revisar que
   `CIYA_SENDER_EMAIL` sea idéntico a `SMTP_USER` y que la contraseña de
   aplicación tenga 16 caracteres.
5. Imprimir los códigos de la ruta y los QR Dorados desde **Ruta Tecnológica QR**.

## Día del evento

Los horarios son los previstos para la atención y las presentaciones en el
hall. El sistema permite registrar y sellar en cualquier fecha.

- 07:00–17:45: acreditación con carrera y ciclo (Nivelación a 8vo), donaciones y canjes.
- 15:00: cierre de montaje de Puertas Decoradas.
- 15:30–16:45: evaluación de Puertas Decoradas.
- Si hay un canje incorrecto, una cuenta administradora puede abrir
  **Reiniciar un QR Dorado**, elegir el QR afectado y confirmar la cantidad de
  boletos a retirar. Luego se vuelve a escanear el QR impreso y se realiza el
  canje correcto en Recepción. Resolver los canjes pendientes antes del sellado.
- Al terminar la atención, abrir **Escenario → Gran Ruleta → Boletos de
  Recepción**, pulsar **Marcar cierre de recepción** y confirmar. Revisar los
  contadores, escribir el premio y pulsar **Girar ruleta**. Si se necesitan
  registrar más datos, usar **Abrir recepción** en esa misma pestaña.
- Escenario sin red: `python3 tools/local-stage.py` y abrir
  `http://127.0.0.1:8080/escenario.html?modo=local`.
- 18:00–18:30: acto inaugural.
- 18:30–19:10: villancicos.
- Antes del acto central, proyectar el QR de la linterna.
- 19:10–19:30: acto central y encendido. Desde **Escenario → Encendido 5 en 1**,
  pulsa **Iniciar cuenta regresiva** o usa la barra espaciadora.
- 19:30–20:00: premiación y ruleta con 45 segundos de comparecencia.
- 20:00–20:30: estación de recarga térmica y cierre.

El archivo de respaldo contiene nombres y números de boleto. Guardarlo en la
laptop de escenario.

## Comprobación offline en el ensayo

1. Ejecutar `bash scripts/check.sh` para comprobar el respaldo, la ruleta,
   el servidor local, la linterna y la cuenta de Encendido.
2. En la instancia de ensayo, sellar recepción, comprobar los boletos en la
   ruleta conectada y descargar el JSON desde **Respaldo local**. Para ensayar la
   contingencia, abrir la consola local e importar ese archivo.
3. Desconectar internet de la laptop. Comparar el marcador y el número de boletos
   con el cierre. Girar, recargar durante los 45 segundos de comparecencia y
   comprobar el nuevo giro por ausencia. Entregar un premio y verificar que el
   ganador salga de los sorteos posteriores.
4. Probar la proyección 16:9 y el audio. Iniciar los diez segundos de Encendido
   con el botón y repetir con la barra espaciadora. Confirmar la secuencia
   proyectada de las cinco carreras.
5. En el ensayo del 3 de diciembre, abrir `portal.html?modo=linterna#linterna`
   desde el QR en Chrome Android y Safari iOS. Activar Modo Avión con la página
   cargada y comprobar cambio de carrera, frase, brillo, orientación y pantalla
   completa en la misma pestaña.
6. Ensayar el correo: acreditar tres estudiantes con correos reales y comprobar
   en **Acreditar → Último comprobante** que cada envío pasa a `Correo aceptado
   por el proveedor` y que llega el mensaje. Revisar también `bash
   scripts/setup-mail-worker.sh` (cola y cron) antes del evento.
