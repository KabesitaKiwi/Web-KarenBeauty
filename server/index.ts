import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {loadEnvFile} from 'node:process';
import {treatments, compatible} from '../src/catalog';
import QRCode from 'qrcode';
import {instant,zone,calendarFile,calendarUrls,summary} from './calendar';
import {initialNotifications,mailConfigured} from './mail';
import {createOutboxWorker} from './deliveries';
import {registerWhatsAppWebhook,whatsappConfigured,whatsappOptInUrl} from './whatsapp';
import {calendarToken,managementUrl,validCalendarToken} from './management';
import {registerBookingManagement} from './bookingManagement';
import {Store,BUFFER_MINUTES,type Booking} from './store';
import {registerAdmin} from './admin';
import {startDailyBackups} from './backups';

if(fs.existsSync('.env'))loadEnvFile('.env');
const app=express();
app.disable('x-powered-by');
const dataPath=path.resolve(process.env.BOOKING_DB_FILE||(process.env.BOOKING_DATA_FILE?process.env.BOOKING_DATA_FILE+'.sqlite':'work/reservas.sqlite'));
if(['dist','public'].some(folder=>dataPath.startsWith(path.resolve(folder)+path.sep)))throw new Error('La base de datos debe estar fuera de las carpetas públicas.');
const store=new Store(dataPath,process.env.BOOKING_DATA_FILE||'work/bookings.json');
const baseUrl=(process.env.APP_BASE_URL||'http://localhost:5173').replace(/\/$/,'');
const bookingEmail=/^[a-z\d.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z\d](?:[a-z\d-]*[a-z\d])?$/i;
const bookingTest=Boolean(process.env.PREVIEW_ACCESS_HASH);
if(bookingTest)app.use((_req,res,next)=>{res.setHeader('X-Robots-Tag','noindex, nofollow');next();});
const config={bookingTest,phone:process.env.CONTACT_WHATSAPP||process.env.TEST_WHATSAPP||'',email:process.env.CONTACT_EMAIL||process.env.TEST_EMAIL||'',calendarConnected:false,emailConfigured:mailConfigured(),whatsappConfigured:whatsappConfigured(),extrasEnabled:process.env.EXTRAS_ENABLED==='true'};
const read=()=>store.read();
const save=(rows:Booking[])=>store.saveNotifications(rows);
if(process.env.NODE_ENV==='production'){
  if(!process.env.APP_BASE_URL?.startsWith('https://'))throw new Error('APP_BASE_URL debe usar HTTPS en producción.');
  const hops=Number(process.env.TRUST_PROXY_HOPS||0);if(!Number.isInteger(hops)||hops<0||hops>2)throw new Error('TRUST_PROXY_HOPS inválido.');if(hops)app.set('trust proxy',hops);
}
app.use((_req,res,next)=>{res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');res.setHeader('X-Frame-Options','DENY');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');if(process.env.NODE_ENV==='production'){res.setHeader('Strict-Transport-Security','max-age=31536000');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");}next();});
const mailer=createOutboxWorker(store,baseUrl);
registerWhatsAppWebhook(app,store,()=>{void mailer.run();});
app.use(express.json({limit:'12kb'}));
registerAdmin(app,store);
if(process.env.AUTO_BACKUP_ENABLED!=='false')startDailyBackups(store);
function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function validDate(date:string){return /^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date&&date>=today()&&Date.parse(date)<Date.now()+90*86400000;}
function slots(date:string,minutes:number,rows=read()){
  if(!validDate(date))return [];
  const result:string[]=[];
  // Cerrado por defecto: solo se ofrecen las franjas abiertas por el administrador.
  for(const {start:open,end:close} of store.windows(date))for(let start=open;start+minutes<=close;start+=15){
    const time=`${String(Math.floor(start/60)).padStart(2,'0')}:${String(start%60).padStart(2,'0')}`;
    if(instant(date,time)<=Date.now())continue;
    if(rows.some(b=>b.status!=='cancelled'&&b.date===date&&start<Number(b.time.slice(0,2))*60+Number(b.time.slice(3))+b.minutes+BUFFER_MINUTES&&start+minutes+BUFFER_MINUTES>Number(b.time.slice(0,2))*60+Number(b.time.slice(3))))continue;
    result.push(time);
  }return result;
}
function selection(raw:unknown){if(!Array.isArray(raw)||!raw.length||raw.length>6||raw.some(id=>typeof id!=='string')||new Set(raw).size!==raw.length||!raw.some(id=>!id.startsWith('extra-'))||raw.some(id=>treatments.find(t=>t.id===id)?.category==='Anterior')||!compatible(raw))return null;if(process.env.EXTRAS_ENABLED!=='true'&&raw.some(id=>id.startsWith('extra-')))return null;const chosen=treatments.filter(t=>raw.includes(t.id));return chosen.length===raw.length?chosen:null;}
registerBookingManagement(app,store,slots,validDate,baseUrl,()=>{void mailer.run();});
app.get('/api/open-days',(req,res)=>{const month=String(req.query.month||'');if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)){res.status(400).json({error:'Mes inválido.'});return;}res.setHeader('Cache-Control','no-store');res.json({dates:[...new Set(store.month(month).map(w=>w.date))]});});
app.get('/api/config',(_req,res)=>res.json(config));
app.get('/api/health',(_req,res)=>res.json({status:'ok'}));
app.get('/api/availability',(req,res)=>{const chosen=selection(String(req.query.services||'').split(','));const date=String(req.query.date||'');if(!chosen||!validDate(date)){res.status(400).json({error:'Selecciona un servicio y una fecha válida dentro de los próximos 90 días.'});return;}res.json({slots:slots(date,chosen.reduce((sum,t)=>sum+t.minutes,0))});});
app.post('/api/bookings',(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const origin=req.get('Origin');
  if(!req.is('application/json')||(process.env.NODE_ENV==='production'&&origin&&origin!==new URL(baseUrl).origin)){res.sendStatus(403);return;}
  const b=req.body||{};const chosen=selection(b.services);
  if(!chosen||typeof b.date!=='string'||!validDate(b.date)||typeof b.time!=='string'||!/^\d{2}:\d{2}$/.test(b.time)||typeof b.name!=='string'||b.name.trim().length<2||b.name.length>120||typeof b.email!=='string'||b.email.length>200||!bookingEmail.test(b.email)||typeof b.phone!=='string'||!/^\+?[\d\s()-]{9,25}$/.test(b.phone)||typeof b.notes!=='string'||b.notes.length>1000||b.consent!==true||typeof b.requestId!=='string'||! /^[\da-f-]{36}$/i.test(b.requestId)){res.status(400).json({error:'Revisa los datos, el servicio y la aceptación de la política de privacidad.'});return;}
  if(bookingTest&&(!b.email.toLowerCase().endsWith('@example.com')||b.phone!=='600000000'||b.notes.trim())){res.status(400).json({error:'Usa un correo @example.com, el teléfono 600000000 y deja las notas vacías.'});return;}
  if(!store.findRequest(b.requestId)&&(!store.rate('booking-ip:'+(req.ip||''),12,3600000)||!store.rate('booking-email:'+b.email.trim().toLowerCase(),6,3600000))){res.status(429).json({error:'Demasiadas solicitudes de reserva. Inténtalo más tarde.'});return;}
  const minutes=chosen.reduce((n,t)=>n+t.minutes,0),price=chosen.reduce((n,t)=>n+t.price,0);
  const booking:Booking={id:randomUUID(),requestId:b.requestId,services:chosen.map(t=>t.id),date:b.date,time:b.time,minutes,price,name:b.name.trim(),email:b.email.trim(),phone:b.phone.trim(),notes:b.notes.trim(),whatsappOptIn:whatsappConfigured()&&b.whatsappConsent===true,whatsappOptInVersion:whatsappConfigured()&&b.whatsappConsent===true?'whatsapp-booking-v2':undefined,imageConsent:b.imageConsent===true,imageConsentVersion:b.imageConsent===true?'image-v1':undefined,created:new Date().toISOString(),notifications:initialNotifications()};
  try{const saved=store.transaction(()=>{
    const existing=store.findRequest(b.requestId);if(existing){if(existing.date!==b.date||existing.time!==b.time||existing.email!==booking.email||JSON.stringify(existing.services)!==JSON.stringify(booking.services))throw new Error('request_conflict');return existing;}
    if(!slots(b.date,minutes).includes(b.time))throw new Error('booking_overlap');
    store.insert(booking);store.enqueue(booking,'created',{email:mailConfigured(),whatsapp:false});return booking;
  });res.status(saved.id===booking.id?201:200).json({id:saved.id,price:saved.price,minutes:saved.minutes,manageUrl:managementUrl(saved.id,baseUrl),calendarToken:calendarToken(saved.id),whatsappUrl:whatsappOptInUrl(saved)});void mailer.run();
  }catch(error){if(error instanceof Error&&/booking_overlap|request_conflict/.test(error.message)){res.status(409).json({error:'Ese hueco ya no está disponible o la selección ha cambiado. Elige otra hora.'});return;}throw error;}
});
const authorizeCalendar:express.RequestHandler<{id:string}>=(req,res,next)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  const token=req.query.token;
  if(typeof token!=='string'||!validCalendarToken(req.params.id,token)){res.sendStatus(404);return;}
  next();
};
app.get('/api/bookings/:id/calendar',authorizeCalendar,(req,res)=>{
  const b=store.find(req.params.id);if(!b){res.sendStatus(404);return;}
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
  res.json({status:b.status||'active',summary:summary(b),date:b.date,time:b.time,minutes:b.minutes,...calendarUrls(b,baseUrl),appleQrUrl:`/api/bookings/${b.id}/qr.svg?calendar=apple&token=${calendarToken(b.id)}`,googleQrUrl:`/api/bookings/${b.id}/qr.svg?calendar=google&token=${calendarToken(b.id)}`,notifications:store.notificationStatus(b)});
});
app.get('/api/bookings/:id/qr.svg',authorizeCalendar,async(req,res)=>{
  const b=store.find(req.params.id);if(!b){res.sendStatus(404);return;}
  if(b.status==='cancelled'){res.status(410).json({error:'Esta cita está cancelada.'});return;}
  if(req.query.calendar!=='apple'&&req.query.calendar!=='google'){res.status(400).json({error:'Elige apple o google.'});return;}
  const urls=calendarUrls(b,baseUrl);
  res.setHeader('Cache-Control','no-store');res.type('svg').send(await QRCode.toString(req.query.calendar==='apple'?urls.icsUrl:urls.googleUrl,{type:'svg',width:240,margin:3,errorCorrectionLevel:'M'}));
});
app.get('/api/bookings/:id/calendar.ics',authorizeCalendar,(req,res)=>{
  const b=store.find(req.params.id);if(!b){res.sendStatus(404);return;}
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','text/calendar; charset=utf-8');res.setHeader('Content-Disposition','inline; filename="cita-karen-leon.ics"');res.send(calendarFile(b));
});
app.use('/api',(_req,res)=>res.status(404).json({error:'Ruta no encontrada.'}));
app.use(['/mi-cita','/cita'],(_req,res,next)=>{res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');next();});
app.use(express.static(path.resolve('dist')));
app.get('/{*path}',(_req,res)=>res.sendFile(path.resolve('dist/index.html')));
app.use((error:Error,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{console.error('Error interno de la aplicación.');res.status(500).json({error:'No hemos podido guardar la reserva. Inténtalo de nuevo.'});});
app.listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1',()=>console.log('Reservas: http://127.0.0.1:'+ (process.env.PORT||3000)));














