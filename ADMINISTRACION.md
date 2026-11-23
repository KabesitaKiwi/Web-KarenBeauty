# Panel privado y despliegue

El panel no se enlaza en la web pública. Su ruta se configura con ADMIN_SLUG en .env y no se incluye en el JavaScript público. Conocer la ruta no permite modificar horarios: el servidor exige una sesión válida.

## Entrar

Abre el archivo outputs/Acceso-administrador.html entregado con el proyecto y usa su enlace. En las pruebas, abre el panel en este ordenador. Solicita un código y cópialo desde tu Gmail al panel. No hace falta crear una contraseña.

- Código aleatorio de 8 cifras, caduca a los 10 minutos y solo sirve una vez.
- Máximo 5 intentos por código; límites persistentes por IP y límite global de solicitudes para evitar abuso del correo.
- Sesiones en SQLite, cookie HttpOnly y SameSite=Strict. Cierre por inactividad a los 30 minutos y caducidad máxima de 8 horas.
- Protección CSRF mediante token de sesión, comprobación del origen exacto y JSON obligatorio para operaciones que cambian datos.
- Ruta sin indexar, sin caché, sin inclusión en marcos y sin scripts externos en el panel.

## Disponibilidad

Todos los días nuevos están cerrados. Abre un día, añade franjas y guarda. Puedes seleccionar varios días y aplicarles el mismo horario. Las clientas solo ven días abiertos y horas donde cabe la duración completa. Al cambiar las franjas no se cancela ninguna reserva: se rechaza el cambio si deja una cita fuera. El registro de acciones conserva los cambios realizados.

Las cinco reservas anteriores se migraron de work/bookings.json a work/reservas.sqlite. El JSON queda como copia histórica; la aplicación usa SQLite. No copies manualmente el JSON encima de la base de datos.

## Antes de publicar

- Node.js 24 o posterior; servidor Node con disco persistente para SQLite. No usar almacenamiento efímero ni una base de datos compartida por red.
- NODE_ENV=production. APP_BASE_URL y ADMIN_ORIGIN deben usar el dominio HTTPS definitivo. ADMIN_ORIGIN es el origen exacto desde el que accederás al panel.
- Configurar el proxy HTTPS del alojamiento y TRUST_PROXY_HOPS solo con el número real de proxies de confianza. El backend escucha en 127.0.0.1. No publicar el servidor de desarrollo de Vite.
- Guardar BOOKING_DB_FILE fuera de dist/public y limitar el acceso del sistema de archivos al usuario del servidor. No subir .env, bases de datos, backups ni el archivo privado de acceso a GitHub ni al alojamiento estático.
- En producción, las cookies de acceso incorporan Secure y el prefijo __Host-. El panel rechaza conexiones no HTTPS.
- Proteger también la cuenta de Gmail que recibe los códigos, preferiblemente con verificación en dos pasos. El acceso al panel depende de controlar esa cuenta.
- Preparar copias automáticas fuera del servidor y probar su restauración. npm run backup genera una copia consistente mediante la API de SQLite, incluso si hay un archivo WAL. La copia local no sustituye una copia externa.
- Mantener un único proceso encargado del envío de correos. La reserva se protege con transacciones y una restricción de solapamientos en SQLite; el envío por SMTP sigue siendo una operación externa y no garantiza exactamente un correo ante una caída en el instante de envío.

Estas protecciones reducen riesgos; no sustituyen la revisión de la configuración del alojamiento antes de publicar.

## Cambios posteriores: gestión y avisos

La base conserva las citas canceladas como historial, pero no bloquean horarios. Las nuevas reservas y cambios exigen 15 minutos libres entre clientas. El margen no extiende la hora de cierre: el tratamiento puede terminar a la hora final, puesto que no habrá otra clienta después dentro de esa franja.

Los enlaces de gestión usan BOOKING_MANAGE_SECRET y solo se entregan al crear una reserva y en los correos dirigidos a sus destinatarios. No se incluyen en la información pública del calendario. Mantener el secreto entre despliegues para que los enlaces no caduquen involuntariamente.

Las copias diarias internas están activadas por defecto; configurar BACKUP_DIR fuera de carpetas públicas. El panel permite descargar una copia consistente para guardarla en un lugar privado fuera del servidor. La cola persistente procesa confirmaciones, cambios, cancelaciones y recordatorios. No ejecutar varios workers sin probar y mantener las mismas reglas de bloqueo/almacenamiento; la aceptación de SMTP no demuestra la entrega en bandeja de entrada y una caída justo después del envío puede requerir revisión de duplicados.
# Avisos gratuitos por WhatsApp

La clienta elige WhatsApp al reservar y pulsa **Activar avisos por WhatsApp** al terminar. Debe enviar el mensaje preparado desde el mismo número que indicó al reservar. La confirmación se envía automáticamente al recibirlo. Los cambios, las cancelaciones y el recordatorio de 24 horas pueden llegar por WhatsApp si la clienta escribió al estudio en las 24 horas anteriores al aviso. Responder **BAJA** desactiva los avisos para su número. Los correos se envían de forma independiente si SMTP está configurado.

1. Despliega el servidor de reservas con HTTPS, SQLite persistente y el proceso del servidor en ejecución. La portada privada de ChatGPT Sites es independiente de este servidor Express.
2. En el servidor, configura `WHATSAPP_SENDER_NUMBER` con el número emisor internacional, `WHATSAPP_PHONE_NUMBER_ID` con el ID del mismo número, `WHATSAPP_ACCESS_TOKEN` con su token y `WHATSAPP_APP_SECRET` con el secreto de la aplicación de Meta. Genera un valor aleatorio distinto para `WHATSAPP_VERIFY_TOKEN`. Guarda los secretos en el entorno privado del servidor.
3. Activa `WHATSAPP_NOTIFICATIONS_ENABLED=true` y reinicia el servidor. En Meta, configura la URL pública terminada en `/api/whatsapp/webhook` como devolución de llamada y usa el valor de `WHATSAPP_VERIFY_TOKEN` para la verificación. Suscribe el campo `messages` y la cuenta de WhatsApp a la aplicación. Haz primero una reserva de prueba desde un destinatario autorizado.
4. Para conservar el número que ya se usa en la app móvil, vincúlalo mediante la coexistencia oficial de Meta. En pruebas puedes usar el emisor de prueba con sus destinatarios verificados.

La integración solo envía mensajes de texto de servicio. Cuando la ventana de atención está cerrada, omite el WhatsApp y el correo sigue su flujo habitual.
