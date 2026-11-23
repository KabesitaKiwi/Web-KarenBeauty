# Estado actualizado

## Reservas

- Servicios preseleccionados desde la portada; alternativas incompatibles se sustituyen.
- Extras de depilación de cejas y de labio para cualquier tratamiento de la sección Pestañas (EXTRAS_ENABLED=true). Cada zona suma 8 € y 10 minutos.
- Panel privado por código enviado al propietario; fechas y franjas manuales, cerradas por defecto.
- Margen fijo de 15 minutos entre citas, tanto al reservar como al cambiar fecha. La última cita puede acabar a la hora final de la franja. Las citas existentes se conservan sin moverlas.
- Enlace privado firmado para cambiar fecha/hora o cancelar antes del inicio. No se puede deducir del identificador público del calendario.
- Cambio atómico: comprueba el nuevo hueco antes de liberar el anterior. Cancelación libera el hueco sin borrar el historial.
- Confirmación, cambio y cancelación generan avisos separados al estudio y a la clienta. Invitaciones ICS conservan UID y aumentan SEQUENCE; las canceladas llevan STATUS:CANCELLED. Las aplicaciones pueden requerir aceptar la actualización; los eventos importados manualmente pueden necesitar sustituirse.
- QR separados para Apple (ICS) y Google (formulario directo).

## Avisos y copias

- Cola de correos persistente en SQLite, con exclusión entre procesadores, reintentos y deduplicación por cita/revisión/tipo/destinatario.
- Recordatorio para la clienta 24 horas antes si reservó o cambió con suficiente antelación. No se envía después del comienzo ni para citas canceladas; se descartan avisos de revisiones anteriores.
- Las reservas de última hora reciben confirmación sin un recordatorio inmediato duplicado.
- El proceso del servidor debe permanecer activo. Tras reinicio se recuperan los avisos pendientes mientras la cita siga siendo futura.
- Copia consistente automática cada 24 horas en BACKUP_DIR (work/backups en local). Descarga de copia desde el panel. Hace falta además una copia externa privada para proteger frente a pérdida del servidor.

## Datos y despliegue

- SQLite: work/reservas.sqlite. Cinco reservas anteriores conservadas. work/bookings.json es solo copia histórica.
- La web sigue en modo de pruebas. Faltan datos definitivos del negocio, dirección, privacidad, dominio y alojamiento.
- Plantilla Docker/Caddy en deploy, sin publicar ni ejecutar Docker en este ordenador. Docker no está disponible aquí para validar esa imagen.
- No hay suscripción privada del propietario: recibe correo y guarda manualmente en su calendario, como pidió.

## Validación

npm test cubre acceso privado, CSRF, intentos, sesión, disponibilidad, margen antes/después, huecos al cierre, cambios simultáneos y fallidos, cancelación, persistencia, actualización/cancelación ICS y recordatorios obsoletos. Prueba visual de cambio y cancelación realizada en agenda aislada, sin modificar citas reales ni enviar correos a terceros.

Pendiente comprobar en iPhone y Android físicos y completar la información definitiva antes de reservas reales. Ver ADMINISTRACION.md, deploy/README.md y el documento Pendiente-publicacion entregado al propietario.
