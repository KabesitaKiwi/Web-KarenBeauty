# Karen León · Arte en cada mirada

Base en React y TypeScript con Vite. Backend Express en TypeScript preparado para servir la aplicación compilada.

- `npm install`
- `npm run dev`: desarrollo del frontend.
- `npm run build`: comprobación de tipos y compilación.
- `npm start`: Express sirve `dist/` en el puerto `PORT` o 3000.

Esta primera versión utiliza enlaces externos a Calendly y WhatsApp. No crea ni guarda reservas propias. El alojamiento de la vista inicial sirve los archivos estáticos; Express queda preparado para un alojamiento Node.js posterior.

Los precios y duraciones están en `src/main.tsx`. El enlace actual de Calendly termina en `/30min`: es necesario configurar eventos con las duraciones correspondientes antes de aceptar reservas reales para todos los tratamientos.

Pendiente: texto legal de privacidad con los datos del responsable, configuración definitiva de Calendly y dominio. Las cuatro fotografías proporcionadas se sirven desde `public/images/`. Paleta cálida inspirada en la web original de Canva. Se ha omitido "Nature Photography", aparentemente procedente de una plantilla.
