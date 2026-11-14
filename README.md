# Karen León · Arte en cada mirada

Web React/TypeScript con Vite y Express. Requiere Node.js 24 o posterior.

- npm install
- Configurar .env siguiendo ADMINISTRACION.md.
- npm run dev:api: API y panel privado en 127.0.0.1:3000.
- npm run dev: web en http://localhost:5173.
- npm run build y npm start: servir la aplicación compilada.
- npm test: pruebas aisladas con correo simulado.
- npm run backup: copia consistente de SQLite en work/backups.

Las reservas y la disponibilidad se guardan en work/reservas.sqlite. Los días están cerrados hasta que el propietario guarda sus franjas en el panel. La ruta privada y los secretos solo se configuran en .env.

Ver CONTINUAR.md para el estado y ADMINISTRACION.md para el acceso y el despliegue.

Ahora hay enlaces privados para cambiar/cancelar y un margen de 15 minutos entre citas. La cola SQLite conserva los avisos y genera el recordatorio de 24 horas. Las copias diarias locales se activan por defecto; pueden descargarse desde el panel. La configuración Docker/Caddy de deploy es una plantilla pendiente de probar en el alojamiento elegido.
