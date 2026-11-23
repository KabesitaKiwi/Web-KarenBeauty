import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type {Notifications} from './mail';
export type EventKind='created'|'rescheduled'|'cancelled'|'reminder';
export interface Booking {id:string;requestId:string;services:string[];date:string;time:string;minutes:number;price:number;name:string;email:string;phone:string;notes:string;created:string;whatsappOptIn?:boolean;whatsappOptInVersion?:string;imageConsent?:boolean;imageConsentVersion?:string;notifications?:Notifications;status?:'active'|'cancelled';revision?:number;updated?:string}
export type Window={start:number;end:number};
export const BUFFER_MINUTES=15;
export const minute=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3));
export const clock=(value:number)=>`${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`;
export class Store {
  db:DatabaseSync;
  constructor(file:string,legacy?:string){fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});this.db=new DatabaseSync(file);this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY,request_id TEXT NOT NULL UNIQUE,date TEXT NOT NULL,start INTEGER NOT NULL,end INTEGER NOT NULL,payload TEXT NOT NULL,notifications TEXT NOT NULL DEFAULT '{}',CHECK(start>=0 AND end<=1440 AND start<end));
CREATE INDEX IF NOT EXISTS booking_date ON bookings(date,start,end);
CREATE TABLE IF NOT EXISTS availability(date TEXT NOT NULL,start INTEGER NOT NULL,end INTEGER NOT NULL,PRIMARY KEY(date,start),CHECK(start>=0 AND end<=1440 AND start<end));
CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admin_challenges(id TEXT PRIMARY KEY,code_hash TEXT NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS admin_sessions(id TEXT PRIMARY KEY,csrf TEXT NOT NULL,created INTEGER NOT NULL,last_seen INTEGER NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rate_events(bucket TEXT NOT NULL,time INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rate_bucket ON rate_events(bucket,time);
CREATE TABLE IF NOT EXISTS audit(time INTEGER NOT NULL,action TEXT NOT NULL,date TEXT);
CREATE TABLE IF NOT EXISTS whatsapp_opt_ins(booking_id TEXT PRIMARY KEY REFERENCES bookings(id),phone TEXT NOT NULL,last_inbound INTEGER NOT NULL,active INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS whatsapp_opt_ins_phone ON whatsapp_opt_ins(phone);
CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY,booking_id TEXT NOT NULL,revision INTEGER NOT NULL,event TEXT NOT NULL,audience TEXT NOT NULL,status TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,next_attempt INTEGER NOT NULL DEFAULT 0,locked_until INTEGER NOT NULL DEFAULT 0,payload TEXT NOT NULL,created INTEGER NOT NULL,UNIQUE(booking_id,revision,event,audience));
`);
    const columns=this.db.prepare('PRAGMA table_info(bookings)').all() as {name:string}[];
    if(!columns.some(c=>c.name==='status'))this.db.exec("ALTER TABLE bookings ADD COLUMN status TEXT NOT NULL DEFAULT 'active'");
    if(!columns.some(c=>c.name==='revision'))this.db.exec('ALTER TABLE bookings ADD COLUMN revision INTEGER NOT NULL DEFAULT 0');
    if(!this.db.prepare("SELECT 1 FROM metadata WHERE key='legacy_migrated'").get())this.transaction(()=>{if(legacy&&fs.existsSync(legacy)){const rows:Booking[]=JSON.parse(fs.readFileSync(legacy,'utf8').replace(/^\uFEFF/,''));for(const row of rows)this.insert(row);}this.db.prepare("INSERT INTO metadata(key,value) VALUES('legacy_migrated','1')").run();});
    this.transaction(()=>this.db.exec(`DROP TRIGGER IF EXISTS no_booking_overlap; DROP TRIGGER IF EXISTS no_booking_overlap_update;
CREATE TRIGGER no_booking_overlap BEFORE INSERT ON bookings WHEN NEW.status='active' AND EXISTS(SELECT 1 FROM bookings WHERE status='active' AND date=NEW.date AND start<NEW.end+15 AND end+15>NEW.start) BEGIN SELECT RAISE(ABORT,'booking_overlap'); END;
CREATE TRIGGER no_booking_overlap_update BEFORE UPDATE OF date,start,end,status ON bookings WHEN NEW.status='active' AND EXISTS(SELECT 1 FROM bookings WHERE id<>NEW.id AND status='active' AND date=NEW.date AND start<NEW.end+15 AND end+15>NEW.start) BEGIN SELECT RAISE(ABORT,'booking_overlap'); END;`));
  }
  transaction<T>(work:()=>T):T{this.db.exec('BEGIN IMMEDIATE');try{const result=work();this.db.exec('COMMIT');return result;}catch(error){this.db.exec('ROLLBACK');throw error;}}
  private decode(row:any):Booking {const n=JSON.parse(row.notifications);return {...JSON.parse(row.payload),status:row.status,revision:row.revision,...(n.customer&&n.owner?{notifications:n}:{})};}
  read():Booking[]{return this.db.prepare('SELECT * FROM bookings ORDER BY date,start').all().map(row=>this.decode(row));}
  findRequest(id:string){const row=this.db.prepare('SELECT * FROM bookings WHERE request_id=?').get(id);return row?this.decode(row):undefined;}
  find(id:string){const row=this.db.prepare('SELECT * FROM bookings WHERE id=?').get(id);return row?this.decode(row):undefined;}
  insert(row:Booking){const {notifications,...payload}=row;this.db.prepare('INSERT INTO bookings(id,request_id,date,start,end,payload,notifications,status,revision) VALUES(?,?,?,?,?,?,?,?,?)').run(row.id,row.requestId,row.date,minute(row.time),minute(row.time)+row.minutes,JSON.stringify(payload),JSON.stringify(notifications||{}),row.status||'active',row.revision||0);}
  update(row:Booking){const {notifications,...payload}=row;this.db.prepare('UPDATE bookings SET date=?,start=?,end=?,payload=?,status=?,revision=? WHERE id=?').run(row.date,minute(row.time),minute(row.time)+row.minutes,JSON.stringify(payload),row.status||'active',row.revision||0,row.id);}
  saveNotifications(rows:Booking[]){this.transaction(()=>{const statement=this.db.prepare('UPDATE bookings SET notifications=? WHERE id=?');for(const row of rows)statement.run(JSON.stringify(row.notifications||{}),row.id);});}
  enqueue(row:Booking,event:EventKind,configured:boolean|{email:boolean;whatsapp:boolean}){const legacy=typeof configured==='boolean',email=legacy?configured:configured.email,whatsapp=legacy?false:configured.whatsapp;const audiences:string[]=[];for(const audience of event==='reminder'?['customer','owner']:['customer','owner'])if(email||legacy)audiences.push(audience);if(whatsapp&&row.whatsappOptIn)audiences.push('customer_whatsapp');for(const audience of audiences)this.db.prepare('INSERT OR IGNORE INTO outbox(booking_id,revision,event,audience,status,payload,created) VALUES(?,?,?,?,?,?,?)').run(row.id,row.revision||0,event,audience,legacy?(configured?'pending':'unconfigured'):'pending',JSON.stringify(row),Date.now());}
  notificationStatus(row:Booking){const jobs=this.db.prepare("SELECT audience,status FROM outbox WHERE booking_id=? AND revision=? AND event<>'reminder'").all(row.id,row.revision||0) as {audience:string;status:string}[];const result={customer:row.notifications?.customer.status||'unconfigured',owner:row.notifications?.owner.status||'unconfigured'};for(const j of jobs)result[j.audience as keyof typeof result]=(['processing','suppressed'].includes(j.status)?'pending':j.status) as typeof result.customer;return result;}
  windows(date:string):Window[]{return this.db.prepare('SELECT start,end FROM availability WHERE date=? ORDER BY start').all(date) as Window[];}
  month(month:string){return this.db.prepare('SELECT date,start,end FROM availability WHERE date LIKE ? ORDER BY date,start').all(month+'-%') as (Window&{date:string})[];}
  setWindows(dates:string[],windows:Window[]){this.transaction(()=>{for(const date of dates){const bookings=this.read().filter(b=>b.date===date&&b.status!=='cancelled');if(bookings.some(b=>!windows.some(w=>minute(b.time)>=w.start&&minute(b.time)+b.minutes<=w.end)))throw new Error('existing_booking');}for(const date of dates){this.db.prepare('DELETE FROM availability WHERE date=?').run(date);for(const w of windows)this.db.prepare('INSERT INTO availability(date,start,end) VALUES(?,?,?)').run(date,w.start,w.end);this.db.prepare('INSERT INTO audit(time,action,date) VALUES(?,?,?)').run(Date.now(),'availability_saved',date);}});}
  rate(bucket:string,max:number,period:number){return this.transaction(()=>{const now=Date.now();this.db.prepare('DELETE FROM rate_events WHERE time<?').run(now-86400000);const row=this.db.prepare('SELECT COUNT(*) AS count FROM rate_events WHERE bucket=? AND time>?').get(bucket,now-period) as {count:number};if(row.count>=max)return false;this.db.prepare('INSERT INTO rate_events(bucket,time) VALUES(?,?)').run(bucket,now);return true;});}
  close(){this.db.close();}
}


