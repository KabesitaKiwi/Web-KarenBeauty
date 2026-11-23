import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Store} from '../server/store.ts';
const file=`work/api-test-${randomUUID()}.json`;
let child;
async function start(){child=spawn(process.execPath,['node_modules/tsx/dist/cli.mjs','server/index.ts'],{env:{...process.env,PORT:'3001',EXTRAS_ENABLED:'true',AUTO_BACKUP_ENABLED:'false',BOOKING_DATA_FILE:file,SMTP_PASS:'',SMTP_USER:'',ADMIN_SLUG:'test-admin-abcdefghijklmnopqrstuv',ADMIN_AUTH_SECRET:'ab'.repeat(32),ADMIN_ORIGIN:'http://127.0.0.1:3001'},stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('Server timeout')),10000);child.stdout.on('data',()=>{clearTimeout(timeout);resolve();});child.once('error',reject);});}
async function stop(){const exited=new Promise(resolve=>child.once('exit',resolve));child.kill();await exited;}
const api=async(route,body)=>{const r=await fetch('http://127.0.0.1:3001'+route,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});return {status:r.status,body:await r.json()};};
try{await start();let d=new Date(Date.now()+7*86400000);while(d.getUTCDay()===0)d=new Date(d.getTime()+86400000);const date=d.toISOString().slice(0,10);
const data={services:['lifting-premium','extra-depilacion-cejas','extra-depilacion-labio'],date,time:'10:00',name:'Test',email:'test@example.com',phone:'600000000',notes:'',consent:true,requestId:randomUUID(),price:1,minutes:1};
assert.deepEqual((await api('/api/availability?date='+date+'&services=lifting-premium')).body.slots,[]);const seed=new Store(file+'.sqlite');seed.setWindows([date],[{start:600,end:840},{start:960,end:1200}]);seed.close();
const openDays=await api('/api/open-days?month='+date.slice(0,7));assert.equal(openDays.status,200);assert(openDays.body.dates.includes(date));assert.equal((await api('/api/open-days?month=2026-13')).status,400);assert.equal((await api('/api/open-days?month=invalid')).status,400);
const avail=await api(`/api/availability?date=${date}&services=lifting-premium,extra-depilacion-cejas,extra-depilacion-labio`);assert(avail.body.slots.includes('10:00'));assert(!avail.body.slots.includes('13:00'));
const attempts=await Promise.all([api('/api/bookings',data),api('/api/bookings',{...data,requestId:randomUUID()})]);assert.deepEqual(attempts.map(r=>r.status).sort(),[201,409]);const created=attempts.find(r=>r.status===201);assert.equal(created.body.price,51);assert.equal(created.body.minutes,95);
const after=await api(`/api/availability?date=${date}&services=depilacion`);assert(!after.body.slots.includes('10:00'));assert(!after.body.slots.includes('11:00'));assert(!after.body.slots.includes('11:15'));assert(!after.body.slots.includes('11:45'));assert(after.body.slots.includes('12:00'));
const inspection=new Store(file+'.sqlite');const stored=inspection.read()[0];inspection.close();assert.equal((await api('/api/bookings',{...data,requestId:stored.requestId})).body.id,stored.id);
assert.equal((await api('/api/bookings',{...data,services:['laminado','extra-depilacion-labio'],requestId:randomUUID()})).status,400);
assert.equal((await api('/api/bookings',{...data,services:['lifting-coreano','lifting-premium'],requestId:randomUUID()})).status,400);
assert.equal((await api('/api/bookings',{...data,consent:false,requestId:randomUUID()})).status,400);
const token=created.body.calendarToken;assert.equal((await fetch('http://127.0.0.1:3001/api/bookings/'+created.body.id+'/calendar')).status,404);const calendar=await api('/api/bookings/'+created.body.id+'/calendar?token='+token);assert.equal(calendar.body.notifications.customer,'unconfigured');assert.equal(new URL(calendar.body.appointmentUrl).pathname,'/cita/'+created.body.id);assert.equal(new URL(calendar.body.googleUrl).searchParams.get('action'),'TEMPLATE');const qr=await fetch('http://127.0.0.1:3001/api/bookings/'+created.body.id+'/qr.svg?calendar=apple&token='+token);assert.equal(qr.status,200);assert((await qr.text()).includes('<svg'));
const offset = new Intl.DateTimeFormat('en',{timeZone:'Europe/Madrid',timeZoneName:'shortOffset'}).formatToParts(new Date(date+'T10:00:00Z')).find(part=>part.type==='timeZoneName').value;const utcHour=String(10-Number(offset.slice(3))).padStart(2,'0');const endHour=String(Number(utcHour)+1).padStart(2,'0');
const ics=await(await fetch(`http://127.0.0.1:3001/api/bookings/${created.body.id}/calendar.ics?token=${token}`)).text();assert(ics.includes('BEGIN:VCALENDAR'));assert(ics.includes(`DTSTART:${date.replaceAll('-','')}T${utcHour}0000Z`));assert(ics.includes(`DTEND:${date.replaceAll('-','')}T${endHour}3500Z`));
await stop();await start();const persisted=await api(`/api/availability?date=${date}&services=depilacion`);assert(!persisted.body.slots.includes('10:00'));
console.log('PASS: durations, extras, price recalculation, concurrent conflict, boundary availability, idempotency, validation, ICS Madrid timezone and persistence after restart.');
}finally{if(child&&!child.killed)await stop();for(const suffix of ['','.sqlite','.sqlite-wal','.sqlite-shm'])if(fs.existsSync(file+suffix))fs.unlinkSync(file+suffix);}
