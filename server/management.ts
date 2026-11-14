import {createHmac,timingSafeEqual} from 'node:crypto';
export function managementToken(id:string){const secret=process.env.BOOKING_MANAGE_SECRET||process.env.ADMIN_AUTH_SECRET;if(!secret||secret.length<64)throw new Error('Configura BOOKING_MANAGE_SECRET.');return createHmac('sha256',secret).update('manage-booking:'+id).digest('hex');}
export const managementUrl=(id:string,base:string)=>`${base}/mi-cita/${id}/${managementToken(id)}`;
export function validManagementToken(id:string,value:string){if(!/^[a-f0-9]{64}$/.test(value))return false;return timingSafeEqual(Buffer.from(value),Buffer.from(managementToken(id)));}
