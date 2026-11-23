# Preparación de despliegue (todavía no publicado)

Estos archivos son una plantilla para un servidor propio con Docker. No se ha ejecutado ningún despliegue, contratado alojamiento ni cambiado el dominio.

1. Confirmar el registro y acceso al DNS de `karenlash.es` y elegir alojamiento. Configurar el DNS hacia el alojamiento elegido.
2. Copiar .env.production.example a .env.production en este directorio, con permisos solo para el administrador. Rellenar los contactos de producción y secretos nuevos. ADMIN_SLUG debe ser una ruta aleatoria de 24–80 caracteres minúsculos; ADMIN_AUTH_SECRET y BOOKING_MANAGE_SECRET, 32 bytes aleatorios representados con 64 caracteres hexadecimales.
3. Crear un archivo local .env en este directorio con SITE_DOMAIN=karenlash.es. No debe incluir protocolo ni ruta.
4. Conservar BOOKING_MANAGE_SECRET una vez se envíen enlaces reales. Cambiarlo invalida los enlaces firmados de gestión y calendario.
5. Completar los datos del titular, el domicilio, la información del alojamiento y los plazos de conservación antes de abrir reservas al público.
6. Construir y revisar la imagen con docker compose build desde este directorio. Al autorizar la publicación: docker compose up -d. Caddy gestiona HTTPS para el dominio configurado. El backend no publica su puerto fuera de la red interna y confía en un único proxy.
7. Migrar la base SQLite mediante una copia consistente, con el servidor de origen parado durante el traslado definitivo. El volumen reservas conserva la base al reiniciar o actualizar la imagen. No usar docker compose down -v salvo que se quiera borrar deliberadamente el volumen y se tenga una copia verificada.
8. Guardar también copias cifradas fuera del servidor. Las copias diarias internas no protegen frente a la pérdida completa del alojamiento. El panel permite descargar una copia consistente. Probar la restauración en una instancia aislada antes de publicar.
9. Confirmar acceso privado, cookie Secure, correos, enlaces con dominio definitivo, QR, cancelación, cambio y recordatorio. El proceso Node debe permanecer en marcha para enviar avisos; si se reinicia, la cola y los recordatorios pendientes se recuperan de SQLite.

No hay acceso público a los archivos de la base, secretos o copias: se sirven solo dist y las rutas explícitas del servidor. Evitar añadir reglas de alojamiento estático que expongan el directorio de trabajo.

Esta plantilla no se ha probado con Docker en este ordenador; debe validarse en el alojamiento elegido. Basada en la documentación de Caddy: https://caddyserver.com/docs/automatic-https y Docker Compose: https://docs.docker.com/compose/how-tos/use-secrets/ . Para producción con un gestor de secretos, adaptar las variables a ese gestor en vez de mantenerlas en archivos compartidos.

## Prueba en Render antes de activar reservas reales

El Blueprint `render.yaml` configura una instancia Node en Frankfurt y un disco persistente de 1 GB. Usa una base nueva en `/var/data` y conserva las copias SQLite en ese disco. Mantén las citas de prueba locales fuera de esa base.

1. Desde la cuenta de Render, conecta el repositorio con la versión que incluya el Blueprint. Revisa el coste del servicio Starter y del disco antes de confirmar.
2. Indica en `APP_BASE_URL` y `ADMIN_ORIGIN` el mismo origen HTTPS, sin barra final. Para la prueba usa la URL pública del servicio. Añade `karenlash.es` como dominio personalizado, aplica los registros que indique Render y cambia ambos orígenes a `https://karenlash.es` tras verificar el dominio. Conserva el secreto de gestión al cambiar de dominio.
3. Añade una ruta privada y secretos nuevos según los requisitos de arriba. Configura el buzón y la contraseña de aplicación desde el panel de Render, y el correo y teléfono de prueba. Las variables SMTP ya apuntan a Gmail. Los avisos de WhatsApp se mantienen desactivados durante la prueba.
4. Comprueba `/api/health`, inicia sesión en el panel, abre dos franjas y prueba una cita de principio a fin usando el correo propio. Comprueba que la cita persiste después de reiniciar y que una copia SQLite puede abrirse en una instancia separada. Descarga una copia privada fuera del alojamiento.
5. Completa los datos del negocio y los textos legales. Haz una comprobación desde el dominio definitivo, retira las citas de prueba de la agenda del alojamiento y abre únicamente las franjas autorizadas.

Las actualizaciones de Render se despliegan manualmente.
