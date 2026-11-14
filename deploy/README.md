# Preparación de despliegue (todavía no publicado)

Estos archivos son una plantilla para un servidor propio con Docker. No se ha ejecutado ningún despliegue, contratado alojamiento ni cambiado el dominio.

1. Elegir servidor, dominio y ubicación de los datos. Configurar el DNS del dominio hacia el servidor.
2. Copiar .env.production.example a .env.production en este directorio, con permisos solo para el administrador. Rellenar los contactos de producción y secretos nuevos. ADMIN_SLUG debe ser una ruta aleatoria de 24–80 caracteres minúsculos; ADMIN_AUTH_SECRET y BOOKING_MANAGE_SECRET, 32 bytes aleatorios representados con 64 caracteres hexadecimales.
3. Crear un archivo local .env en este directorio con SITE_DOMAIN=dominio-definitivo. No debe incluir protocolo ni ruta.
4. Conservar BOOKING_MANAGE_SECRET una vez se envíen enlaces reales. Cambiarlo invalida todos los enlaces de gestión previos.
5. Revisar la información del negocio y privacidad. La web conserva el modo de pruebas hasta completar esos datos; esta plantilla no convierte por sí sola la web en un servicio preparado para reservas reales.
6. Construir y revisar la imagen con docker compose build desde este directorio. Al autorizar la publicación: docker compose up -d. Caddy gestiona HTTPS para el dominio configurado. El backend no publica su puerto fuera de la red interna y confía en un único proxy.
7. Migrar la base SQLite mediante una copia consistente, con el servidor de origen parado durante el traslado definitivo. El volumen reservas conserva la base al reiniciar o actualizar la imagen. No usar docker compose down -v salvo que se quiera borrar deliberadamente el volumen y se tenga una copia verificada.
8. Guardar también copias cifradas fuera del servidor. Las copias diarias internas no protegen frente a la pérdida completa del alojamiento. El panel permite descargar una copia consistente. Probar la restauración en una instancia aislada antes de publicar.
9. Confirmar acceso privado, cookie Secure, correos, enlaces con dominio definitivo, QR, cancelación, cambio y recordatorio. El proceso Node debe permanecer en marcha para enviar avisos; si se reinicia, la cola y los recordatorios pendientes se recuperan de SQLite.

No hay acceso público a los archivos de la base, secretos o copias: se sirven solo dist y las rutas explícitas del servidor. Evitar añadir reglas de alojamiento estático que expongan el directorio de trabajo.

Esta plantilla no se ha probado con Docker en este ordenador; debe validarse en el alojamiento elegido. Basada en la documentación de Caddy: https://caddyserver.com/docs/automatic-https y Docker Compose: https://docs.docker.com/compose/how-tos/use-secrets/ . Para producción con un gestor de secretos, adaptar las variables a ese gestor en vez de mantenerlas en archivos compartidos.
