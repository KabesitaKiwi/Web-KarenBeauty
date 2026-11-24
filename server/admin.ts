import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import {randomBytes,randomInt,createHash,createHmac,timingSafeEqual} from 'node:crypto';
import nodemailer from 'nodemailer';
import {Store,minute,type Window} from './store';
import {zone} from './calendar';
import {createBackup} from './backups';
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
const equal=(a:string,b:string)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const cookie=(req:express.Request,name:string)=>(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'';
const validDate=(date:unknown)=>typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date;
export function registerAdmin(app:express.Express,store:Store,sendCode?:((code:string)=>Promise<void>)){
  const slug=process.env.ADMIN_SLUG||'',secret=process.env.ADMIN_AUTH_SECRET||'',origin=process.env.ADMIN_ORIGIN||'http://localhost:5173';
  if(!/^[a-z0-9-]{24,80}$/.test(slug)||!/^[a-f0-9]{64}$/.test(secret))throw new Error('Configura ADMIN_SLUG y ADMIN_AUTH_SECRET antes de iniciar.');
  const production=process.env.NODE_ENV==='production';const url=new URL(origin);if(production&&url.protocol!=='https:')throw new Error('ADMIN_ORIGIN debe usar HTTPS en producción.');
  const base='/'+slug;const name=production?'__Host-kl_admin':'kl_admin';const challengeName=production?'__Host-kl_challenge':'kl_challenge';
  const cookieOptions={httpOnly:true,secure:production,sameSite:'strict' as const,path:'/'};
  const codeHash=(challenge:string,code:string)=>createHmac('sha256',secret).update(challenge+':'+code).digest('hex');
  const testKeyHash=process.env.PREVIEW_ACCESS_HASH;
  const router=express.Router();
  router.use((req,res,next)=>{res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    if(req.headers.host!==url.host){res.sendStatus(404);return;}if(production&&!req.secure){res.sendStatus(400);return;}if(!['GET','HEAD'].includes(req.method)&&(req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site'||!req.is('application/json'))){res.status(403).json({error:'Petición no permitida.'});return;}next();});
  function session(req:express.Request){const token=cookie(req,name);if(!/^[a-f0-9]{64}$/.test(token))return null;const row=store.db.prepare('SELECT id,csrf,created,last_seen,expires FROM admin_sessions WHERE id=?').get(hash(token)) as {id:string;csrf:string;created:number;last_seen:number;expires:number}|undefined;const now=Date.now();if(!row||row.expires<now||row.last_seen<now-30*60000){if(row)store.db.prepare('DELETE FROM admin_sessions WHERE id=?').run(row.id);return null;}store.db.prepare('UPDATE admin_sessions SET last_seen=? WHERE id=?').run(now,row.id);return row;}
  const auth:express.RequestHandler=(req,res,next)=>{const row=session(req);if(!row){res.status(401).json({error:'Inicia sesión para continuar.'});return;}if(!['GET','HEAD'].includes(req.method)&&!equal(row.csrf,req.get('X-CSRF-Token')||'')){res.status(403).json({error:'La sesión no permite esta operación.'});return;}res.locals.session=row;next();};
  router.get('/',(req,res)=>{
    const html=fs.readFileSync(path.resolve('server/admin-ui/panel.html'),'utf8').replaceAll('__BASE__',req.baseUrl);
    if(!testKeyHash){res.type('html').send(html);return;}
    res.type('html').send(html.replace('<button id="request"','<button hidden id="request"').replace('Lo enviaremos al correo del propietario. Caduca en 10 minutos y solo sirve una vez.','Entorno de pruebas. Las franjas y citas pueden borrarse cuando Render reinicie el servidor.').replace('id="login-form" hidden','id="login-form"').replace('Código recibido por correo','Clave de acceso a la agenda de pruebas').replace(/<input id="code"[^>]+>/,'<input id="code" type="password" autocomplete="current-password" maxlength="36" required>'));
  });
  router.get('/panel.js',(_req,res)=>res.sendFile(path.resolve('server/admin-ui/panel.js')));
  router.get('/panel.css',(_req,res)=>res.sendFile(path.resolve('server/admin-ui/panel.css')));
  router.post('/api/code',async(req,res)=>{if(testKeyHash){res.sendStatus(404);return;}const ip=req.ip||req.socket.remoteAddress||'unknown';
    if(!store.rate('admin-code:'+ip,3,15*60000)||!store.rate('admin-code-global',6,3600000)){res.status(429).json({error:'Demasiados códigos solicitados. Espera unos minutos.'});return;}
    if(!sendCode&&(!process.env.SMTP_PASS||!process.env.TEST_EMAIL)){res.status(503).json({error:'El correo de acceso no está configurado.'});return;}
    const token=randomBytes(32).toString('hex'),code=String(randomInt(0,100000000)).padStart(8,'0'),id=hash(token);store.db.prepare('DELETE FROM admin_challenges WHERE expires<?').run(Date.now());store.db.prepare('INSERT INTO admin_challenges(id,code_hash,expires) VALUES(?,?,?)').run(id,codeHash(id,code),Date.now()+10*60000);
    try{if(sendCode)await sendCode(code);else{const smtp=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||465),secure:process.env.SMTP_SECURE!=='false',requireTLS:process.env.SMTP_SECURE==='false',auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS?.replace(/\s/g,'')},connectionTimeout:10000,socketTimeout:20000});try{await smtp.sendMail({from:{name:'Karen León · Acceso privado',address:process.env.SMTP_USER!},to:process.env.TEST_EMAIL,subject:'Tu código de acceso al panel privado · Karen León',text:`Tu código de acceso es: ${code}\n\nCaduca en 10 minutos y solo puede utilizarse una vez. Si no lo has solicitado, ignora este mensaje.`,disableFileAccess:true,disableUrlAccess:true});}finally{smtp.close();}}
      res.cookie(challengeName,token,{...cookieOptions,maxAge:10*60000});res.json({ok:true});
    }catch{store.db.prepare('DELETE FROM admin_challenges WHERE id=?').run(id);res.status(503).json({error:'No se ha podido enviar el código. Inténtalo de nuevo más tarde.'});}
  });
  router.post('/api/login',(req,res)=>{if(!store.rate('admin-verify:'+(req.ip||''),20,15*60000)){res.status(429).json({error:'Demasiados intentos. Espera unos minutos.'});return;}const token=cookie(req,challengeName),code=req.body?.code;const id=hash(token);const row=store.db.prepare('SELECT code_hash,expires,attempts FROM admin_challenges WHERE id=?').get(id) as {code_hash:string;expires:number;attempts:number}|undefined;
    if(testKeyHash){
      if(typeof code!=='string'||!equal(testKeyHash,hash(code))){res.status(401).json({error:'Clave de prueba incorrecta.'});return;}
    }else if(!row||row.expires<Date.now()||row.attempts>=5||typeof code!=='string'||!/^\d{8}$/.test(code)||!equal(row.code_hash,codeHash(id,code))){if(row)store.db.prepare('UPDATE admin_challenges SET attempts=attempts+1 WHERE id=?').run(id);res.status(401).json({error:'Código incorrecto o caducado.'});return;}
    const sessionToken=randomBytes(32).toString('hex'),csrf=randomBytes(32).toString('hex'),now=Date.now();store.transaction(()=>{if(!testKeyHash&&store.db.prepare('DELETE FROM admin_challenges WHERE id=?').run(id).changes!==1)throw new Error('Código ya utilizado.');store.db.prepare('DELETE FROM admin_sessions WHERE expires<?').run(now);store.db.prepare('INSERT INTO admin_sessions(id,csrf,created,last_seen,expires) VALUES(?,?,?,?,?)').run(hash(sessionToken),csrf,now,now,now+8*3600000);store.db.prepare('INSERT INTO audit(time,action) VALUES(?,?)').run(now,'admin_login');});res.clearCookie(challengeName,cookieOptions);res.cookie(name,sessionToken,{...cookieOptions,maxAge:8*3600000});res.json({ok:true,csrf});
  });
  router.get('/api/session',(req,res)=>{const row=session(req);if(!row){res.status(401).json({authenticated:false});return;}res.json({authenticated:true,csrf:row.csrf});});
  router.post('/api/logout',auth,(req,res)=>{store.db.prepare('DELETE FROM admin_sessions WHERE id=?').run(res.locals.session.id);res.clearCookie(name,cookieOptions);res.json({ok:true});});
  router.get('/api/backup',auth,async(_req,res)=>{if(testKeyHash){res.sendStatus(404);return;}const file=await createBackup(store);res.download(file,path.basename(file));});
  router.get('/api/schedule',auth,(req,res)=>{const month=String(req.query.month||'');if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)){res.sendStatus(400);return;}res.json({windows:store.month(month),bookings:store.read().filter(b=>b.date.startsWith(month)&&b.status!=='cancelled').map(({id,date,time,minutes,name,services})=>({id,date,time,minutes,name,services}))});});
  router.put('/api/schedule',auth,(req,res)=>{const {dates,windows}=req.body||{};const today=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    if(!Array.isArray(dates)||!dates.length||dates.length>31||new Set(dates).size!==dates.length||dates.some(d=>!validDate(d)||d<today||Date.parse(d)>Date.now()+90*86400000)||!Array.isArray(windows)||windows.length>8||windows.some(w=>!w||typeof w.start!=='string'||typeof w.end!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(w.start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(w.end)||minute(w.start)>=minute(w.end))){res.status(400).json({error:'Revisa las fechas y las franjas. Deben estar dentro de los próximos 90 días.'});return;}
    const normalized:Window[]=windows.map(w=>({start:minute(w.start),end:minute(w.end)})).sort((a,b)=>a.start-b.start);if(normalized.some((w,i)=>i>0&&w.start<normalized[i-1].end)){res.status(400).json({error:'Las franjas no pueden solaparse.'});return;}
    try{store.setWindows(dates,normalized);res.json({ok:true});}catch(error){if(error instanceof Error&&error.message==='existing_booking'){res.status(409).json({error:'Hay una reserva fuera de esas franjas. No se ha cambiado ningún día ni cancelado la cita. Amplía las franjas para incluirla.'});return;}throw error;}
  });
  router.use((_req,res)=>res.sendStatus(404));app.use([base,'/area-personal'],router);return {base};
}



