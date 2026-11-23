import express from 'express';
import {Store,type Booking} from './store';
import {validManagementToken,managementUrl} from './management';
import {instant,summary} from './calendar';
import {mailConfigured} from './mail';
import {whatsappConfigured} from './whatsapp';
export function registerBookingManagement(app:express.Express,store:Store,slots:(date:string,minutes:number,rows?:Booking[])=>string[],validDate:(date:string)=>boolean,base:string,notify:()=>void){
  const auth:express.RequestHandler=(req,res,next)=>{res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Robots-Tag','noindex, nofollow');const id=String(req.params.id),token=req.get('X-Booking-Token')||'';if(!/^[\da-f-]{36}$/i.test(id)||!validManagementToken(id,token)||!store.find(id)){res.status(404).json({error:'Este enlace no es válido.'});return;}
    if(req.method!=='GET'){const origin=req.get('Origin');const allowed=[new URL(base).origin,new URL(process.env.ADMIN_ORIGIN||base).origin];if(!req.is('application/json')||(origin&&!allowed.includes(origin))){res.status(403).json({error:'Petición no permitida.'});return;}if(!store.rate('manage:'+id,12,3600000)){res.status(429).json({error:'Demasiadas solicitudes. Inténtalo más tarde.'});return;}}next();};
  const view=(b:Booking)=>({id:b.id,summary:summary(b),services:b.services,date:b.date,time:b.time,minutes:b.minutes,price:b.price,status:b.status||'active',revision:b.revision||0,canEdit:b.status!=='cancelled'&&instant(b.date,b.time)>Date.now()});
  app.get('/api/bookings/:id/manage',auth,(req,res)=>res.json(view(store.find(String(req.params.id))!)));
  app.get('/api/bookings/:id/manage/open-days',auth,(req,res)=>{const b=store.find(String(req.params.id))!,month=String(req.query.month||'');if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||b.status==='cancelled'||instant(b.date,b.time)<=Date.now()){res.status(400).json({error:'No se pueden consultar días para esta cita.'});return;}const available=new Set(store.month(month).map(w=>w.date));res.setHeader('Cache-Control','no-store');res.json({dates:[...available].filter(date=>validDate(date)&&slots(date,b.minutes,store.read().filter(row=>row.id!==b.id)).some(time=>date!==b.date||time!==b.time))});});
  app.get('/api/bookings/:id/manage/availability',auth,(req,res)=>{const b=store.find(String(req.params.id))!,date=String(req.query.date||'');if(!validDate(date)||b.status==='cancelled'||instant(b.date,b.time)<=Date.now()){res.status(400).json({error:'No se puede cambiar esta cita.'});return;}res.json({slots:slots(date,b.minutes,store.read().filter(row=>row.id!==b.id)).filter(time=>date!==b.date||time!==b.time)});});
  app.post('/api/bookings/:id/manage/:action',auth,(req,res)=>{const action=String(req.params.action);if(!['cancel','reschedule'].includes(action)){res.sendStatus(404);return;}
    try{const saved=store.transaction(()=>{const b=store.find(String(req.params.id))!;if(action==='cancel'&&b.status==='cancelled')return b;if(b.status==='cancelled'||instant(b.date,b.time)<=Date.now())throw new Error('not_editable');if(!Number.isInteger(req.body?.revision)||req.body.revision!==(b.revision||0))throw new Error('stale');
      let next:Booking;
      if(action==='cancel')next={...b,status:'cancelled',revision:(b.revision||0)+1,updated:new Date().toISOString()};else{
        const date=req.body.date,time=req.body.time;if(typeof date!=='string'||!validDate(date)||typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new Error('invalid');
        if(date===b.date&&time===b.time)throw new Error('invalid');
        if(!slots(date,b.minutes,store.read().filter(row=>row.id!==b.id)).includes(time))throw new Error('booking_overlap');
        next={...b,date,time,revision:(b.revision||0)+1,updated:new Date().toISOString()};
      }
      store.update(next);store.enqueue(next,action==='cancel'?'cancelled':'rescheduled',{email:mailConfigured(),whatsapp:whatsappConfigured()});store.db.prepare('INSERT INTO audit(time,action,date) VALUES(?,?,?)').run(Date.now(),action==='cancel'?'booking_cancelled':'booking_rescheduled',next.date);return next;
    });res.json({...view(saved),manageUrl:managementUrl(saved.id,base)});notify();
    }catch(error){const message=error instanceof Error?error.message:'';if(/booking_overlap|stale/.test(message)){res.status(409).json({error:'El hueco o la cita han cambiado. Actualiza la información y elige otra hora.'});return;}if(/invalid|not_editable/.test(message)){res.status(400).json({error:'Solo puedes cambiar o cancelar una cita activa antes de su inicio.'});return;}throw error;}
  });
}
