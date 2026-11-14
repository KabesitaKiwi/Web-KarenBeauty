import fs from 'node:fs';
import path from 'node:path';
import {backup} from 'node:sqlite';
import type {Store} from './store';
let running=false;
export async function createBackup(store:Store){const folder=path.resolve(process.env.BACKUP_DIR||'work/backups');fs.mkdirSync(folder,{recursive:true,mode:0o700});const file=path.join(folder,`reservas-${new Date().toISOString().replaceAll(':','-')}.sqlite`);await backup(store.db,file);return file;}
export function startDailyBackups(store:Store){async function run(){if(running)return;const value=store.db.prepare("SELECT value FROM metadata WHERE key='last_backup'").get() as {value:string}|undefined;if(value&&Date.now()-Number(value.value)<86400000)return;running=true;try{await createBackup(store);store.db.prepare("INSERT INTO metadata(key,value) VALUES('last_backup',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(String(Date.now()));}catch{console.error('No se ha podido crear la copia diaria. Revisa el almacenamiento del servidor.');}finally{running=false;}}
const timer=setInterval(()=>{void run();},300000);timer.unref();void run();return ()=>clearInterval(timer);}
