import {randomBytes} from 'node:crypto';
const origin=process.env.RENDER_EXTERNAL_URL;
if(!origin?.startsWith('https://'))throw new Error('Configura la URL HTTPS de Render.');
Object.assign(process.env,{
  APP_BASE_URL:origin,ADMIN_ORIGIN:origin,HOST:'0.0.0.0',TRUST_PROXY_HOPS:'1',
  BOOKING_DB_FILE:'/tmp/agenda-pruebas.sqlite',AUTO_BACKUP_ENABLED:'false',
  ADMIN_SLUG:'pruebas-'+randomBytes(16).toString('hex'),
  ADMIN_AUTH_SECRET:randomBytes(32).toString('hex'),
  BOOKING_MANAGE_SECRET:randomBytes(32).toString('hex'),
  PREVIEW_ACCESS_HASH:'85f1b7579289672f5ef2f43e9d6aedfd35667c6ed430fd204703855f14deeb5d',
  SMTP_PASS:'',CONTACT_EMAIL:'karenleon.beauty@gmail.com',
  WHATSAPP_NOTIFICATIONS_ENABLED:'false',EXTRAS_ENABLED:'true',
});
await import('./index');
