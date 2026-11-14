import {DatabaseSync,backup} from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
const source=path.resolve(process.env.BOOKING_DB_FILE||'work/reservas.sqlite');
if(!fs.existsSync(source))throw new Error('No existe la base de datos.');
const folder=path.resolve(process.env.BACKUP_DIR||'work/backups');fs.mkdirSync(folder,{recursive:true,mode:0o700});
const target=path.join(folder,`reservas-${new Date().toISOString().replaceAll(':','-')}.sqlite`);
const db=new DatabaseSync(source,{readOnly:true});try{await backup(db,target);console.log('Copia de seguridad creada en work/backups.');}finally{db.close();}

