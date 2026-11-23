import {createHmac,timingSafeEqual} from 'node:crypto';
function signedToken(id:string,purpose:'manage'|'calendar'){const secret=process.env.BOOKING_MANAGE_SECRET||process.env.ADMIN_AUTH_SECRET;if(!secret||secret.length<64)throw new Error('Configura BOOKING_MANAGE_SECRET.');return createHmac('sha256',secret).update(purpose+'-booking:'+id).digest('hex');}
export const managementUrl=(id:string,base:string)=>`${base}/mi-cita/${id}/${managementToken(id)}`;
export function validManagementToken(id:string,value:string){if(!/^[a-f0-9]{64}$/.test(value))return false;return timingSafeEqual(Buffer.from(value),Buffer.from(managementToken(id)));}

export const managementToken=(id:string)=>signedToken(id,'manage');
export const calendarToken=(id:string)=>signedToken(id,'calendar');
export function validCalendarToken(id:string,value:string){return /^[a-f0-9]{64}$/.test(value)&&timingSafeEqual(Buffer.from(value),Buffer.from(calendarToken(id)));}
