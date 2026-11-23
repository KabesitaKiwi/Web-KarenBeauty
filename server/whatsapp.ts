import {createHmac,timingSafeEqual} from 'node:crypto';
import express from 'express';
import {instant} from './calendar';
import type {Booking,EventKind,Store} from './store';

const windowMs=24*60*60*1000;

export function whatsappPhone(raw:string){
  const digits=raw.replace(/\D/g,'');
  if(raw.trim().startsWith('+'))return digits;
  if(digits.startsWith('00'))return digits.slice(2);
  return digits.length===9?'34'+digits:digits;
}

export function whatsappConfigured(){
  return process.env.WHATSAPP_NOTIFICATIONS_ENABLED==='true'&&Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN&&process.env.WHATSAPP_PHONE_NUMBER_ID&&
    process.env.WHATSAPP_APP_SECRET&&process.env.WHATSAPP_VERIFY_TOKEN&&
    process.env.WHATSAPP_SENDER_NUMBER);
}

export function whatsappOptInUrl(booking:Booking){
  if(!whatsappConfigured()||!booking.whatsappOptIn||booking.status==='cancelled')return undefined;
  return 'https://wa.me/'+whatsappPhone(process.env.WHATSAPP_SENDER_NUMBER!)+'?text='+
    encodeURIComponent('Quiero recibir avisos de mi cita de Karen León. Reserva '+booking.id);
}

type WhatsAppMessage={from?:string;type?:string;timestamp?:string;text?:{body?:string}};
type WhatsAppEvent={entry?:{changes?:{field?:string;value?:{
  metadata?:{phone_number_id?:string};messages?:WhatsAppMessage[]
}}[]}[]};

export function registerWhatsAppWebhook(app:express.Express,store:Store,notify:()=>void){
  const path='/api/whatsapp/webhook';
  app.get(path,(req,res)=>{
    if(!whatsappConfigured()||req.query['hub.mode']!=='subscribe'||
      req.query['hub.verify_token']!==process.env.WHATSAPP_VERIFY_TOKEN||
      typeof req.query['hub.challenge']!=='string')return res.sendStatus(403);
    res.type('text/plain').send(req.query['hub.challenge']);
  });
  app.post(path,express.raw({type:'application/json',limit:'1mb',inflate:false}),(req,res)=>{
    if(!whatsappConfigured()||!Buffer.isBuffer(req.body))return res.sendStatus(403);
    const signature=req.get('X-Hub-Signature-256')||'';
    const expected=createHmac('sha256',process.env.WHATSAPP_APP_SECRET!).update(req.body).digest();
    if(!/^sha256=[a-f0-9]{64}$/i.test(signature)||
      !timingSafeEqual(expected,Buffer.from(signature.slice(7),'hex')))return res.sendStatus(403);
    let event:WhatsAppEvent;
    try{event=JSON.parse(req.body.toString('utf8'));}catch{return res.sendStatus(400);}
    const now=Date.now();
    store.transaction(()=>{
      for(const entry of event.entry??[])for(const change of entry.changes??[]){
        if(change.field!=='messages'||change.value?.metadata?.phone_number_id!==process.env.WHATSAPP_PHONE_NUMBER_ID)continue;
        for(const message of change.value?.messages??[]){
          const phone=message.from||'';
          const timestamp=Number(message.timestamp)*1000;
          if(!/^\d{7,15}$/.test(phone)||!Number.isSafeInteger(timestamp)||
            timestamp>now||now-timestamp>=windowMs||message.type==='system')continue;
          const body=message.text?.body?.trim()||'';
          if(/^(baja|stop)$/i.test(body)){
            store.db.prepare('UPDATE whatsapp_opt_ins SET active=0,last_inbound=? WHERE phone=? AND last_inbound<=?')
              .run(timestamp,phone,timestamp);
            continue;
          }
          store.db.prepare('UPDATE whatsapp_opt_ins SET last_inbound=? WHERE phone=? AND active=1 AND last_inbound<?')
            .run(timestamp,phone,timestamp);
          const id=/^Quiero recibir avisos de mi cita de Karen León\. Reserva ([\da-f-]{36})$/i.exec(body)?.[1];
          const booking=id?store.find(id):undefined;
          if(!booking?.whatsappOptIn||booking.status==='cancelled'||whatsappPhone(booking.phone)!==phone||
            timestamp<Math.floor(Date.parse(booking.created)/1000)*1000||
            instant(booking.date,booking.time)<=now)continue;
          const alreadyLinked=store.db.prepare('SELECT 1 FROM whatsapp_opt_ins WHERE booking_id=?').get(booking.id);
          const result=store.db.prepare(`INSERT INTO whatsapp_opt_ins(booking_id,phone,last_inbound,active)
            VALUES(?,?,?,1) ON CONFLICT(booking_id) DO UPDATE SET last_inbound=excluded.last_inbound,active=1
            WHERE whatsapp_opt_ins.last_inbound<excluded.last_inbound`).run(booking.id,phone,timestamp);
          if(result.changes&&!alreadyLinked)store.enqueue(booking,'created',{email:false,whatsapp:true});
        }
      }
    });
    res.sendStatus(200);
    notify();
  });
}

export async function sendWhatsApp(store:Store,row:Booking,event:EventKind){
  if(!whatsappConfigured()||!row.whatsappOptIn)return false;
  const optIn=store.db.prepare('SELECT phone,last_inbound FROM whatsapp_opt_ins WHERE booking_id=? AND active=1')
    .get(row.id) as {phone:string;last_inbound:number}|undefined;
  if(!optIn||Date.now()-optIn.last_inbound>=windowMs)return false;
  const day=new Intl.DateTimeFormat('es-ES',{dateStyle:'full',timeZone:'Europe/Madrid'})
    .format(new Date(row.date+'T12:00:00Z'));
  const appointment=`Tu cita de Karen León del ${day} a las ${row.time} h`;
  const messages={
    created:appointment+' está confirmada.',
    rescheduled:'Tu cita de Karen León se ha cambiado al '+day+' a las '+row.time+' h.',
    cancelled:appointment+' se ha cancelado.',
    reminder:'Te recordamos tu cita de Karen León del '+day+' a las '+row.time+' h.',
  };
  const version=process.env.WHATSAPP_GRAPH_VERSION||'v25.0';
  const response=await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,{
    method:'POST',
    signal:AbortSignal.timeout(15_000),
    headers:{Authorization:`Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,'Content-Type':'application/json'},
    body:JSON.stringify({
      messaging_product:'whatsapp',to:optIn.phone,type:'text',
      text:{body:messages[event]+' Responde BAJA para dejar de recibir avisos por WhatsApp.'},
    }),
  });
  if(!response.ok)throw new Error('Meta WhatsApp API no aceptó el aviso.');
  return true;
}
