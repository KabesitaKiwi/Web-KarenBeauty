import {Store,type Booking,type EventKind} from './store';
import {instant} from './calendar';
import {bookingMessage,mailConfigured,smtpTransport,type MailTransport} from './mail';
import {sendWhatsApp,whatsappConfigured} from './whatsapp';
type Job={id:number;booking_id:string;revision:number;event:EventKind;audience:string;attempts:number;payload:string};
export function scheduleReminders(store:Store,now=Date.now()){
  store.transaction(()=>{for(const row of store.read()){if(row.status==='cancelled')continue;const start=instant(row.date,row.time),due=start-24*3600000;if(due>now||start<=now||Date.parse(row.updated||row.created)>due)continue;store.enqueue(row,'reminder',{email:mailConfigured(),whatsapp:whatsappConfigured()});}});
}
export function createOutboxWorker(store:Store,base:string,factory?:()=>MailTransport){let busy=false;
  async function run(){if(busy)return;busy=true;let sender:MailTransport|undefined;try{
    scheduleReminders(store);if(!mailConfigured()&&!whatsappConfigured())return;if(mailConfigured()){sender=factory?factory():smtpTransport();store.db.prepare("UPDATE outbox SET status='pending' WHERE status='unconfigured' AND audience IN ('customer','owner')").run();}
    for(let count=0;count<50;count++){
      const job=store.transaction(()=>{const row=store.db.prepare("SELECT * FROM outbox WHERE (status='pending' OR (status='processing' AND locked_until<?)) AND next_attempt<=? ORDER BY id LIMIT 1").get(Date.now(),Date.now()) as Job|undefined;if(row)store.db.prepare("UPDATE outbox SET status='processing',locked_until=? WHERE id=?").run(Date.now()+120000,row.id);return row;});if(!job)break;
      const current=store.find(job.booking_id);if(!current||(current.revision||0)!==job.revision||(job.event==='reminder'&&(current.status==='cancelled'||instant(current.date,current.time)<=Date.now()))){store.db.prepare("UPDATE outbox SET status='suppressed' WHERE id=?").run(job.id);continue;}
      try{const row=JSON.parse(job.payload) as Booking;if(job.audience.endsWith('_whatsapp')){
        const sent=job.audience==='customer_whatsapp'&&await sendWhatsApp(store,current,job.event);
        if(!sent){
          store.db.prepare("UPDATE outbox SET status='suppressed',locked_until=0 WHERE id=?").run(job.id);
          continue;
        }
      }else{if(!mailConfigured()||!sender)throw new Error('Correo no configurado');const result=await sender.sendMail(bookingMessage(row,base,job.event,job.audience==='owner'));if(!result.accepted?.length||result.rejected?.length)throw new Error();}store.db.prepare("UPDATE outbox SET status='sent',attempts=attempts+1,locked_until=0 WHERE id=?").run(job.id);}catch{const attempts=job.attempts+1;store.db.prepare('UPDATE outbox SET status=?,attempts=?,next_attempt=?,locked_until=0 WHERE id=?').run(attempts>=3?'failed':'pending',attempts,Date.now()+attempts*60000,job.id);console.error('No se ha podido enviar un aviso. Se conserva su estado en la cola.');}
    }
  }finally{sender?.close();busy=false;}}
  const timer=setInterval(()=>{void run().catch(()=>console.error('Error en la cola de avisos.'));},15000);timer.unref();void run().catch(()=>console.error('Error en la cola de avisos.'));return {run,stop:()=>clearInterval(timer)};
}
