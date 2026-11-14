import React,{useEffect,useState} from 'react';
import {duration} from './catalog';
type State='pending'|'sent'|'failed'|'unconfigured';
type CalendarData={status:string;summary:string;date:string;time:string;minutes:number;appointmentUrl:string;icsUrl:string;googleUrl:string;appleQrUrl:string;googleQrUrl:string;notifications:{customer:State;owner:State}};
export function CalendarOptions({id,showQr=true}:{id:string;showQr?:boolean}){
  const [data,setData]=useState<CalendarData|null>(null),[error,setError]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{let active=true;let timer:ReturnType<typeof setTimeout>;let polls=0;setError(false);
    async function load(){try{const response=await fetch(`/api/bookings/${encodeURIComponent(id)}/calendar`);if(!response.ok)throw new Error();const value:CalendarData=await response.json();if(!active)return;setData(value);if(Object.values(value.notifications).includes('pending')&&polls++<45)timer=setTimeout(load,5000);}catch{if(active)setError(true);}}
    void load();return()=>{active=false;clearTimeout(timer);};
  },[id,retry]);
  if(error)return <div role="alert"><p>No se pudo cargar la cita.</p><button className="text-button" onClick={()=>setRetry(n=>n+1)}>Volver a intentar</button></div>;
  if(!data)return <p role="status">Preparando tu cita…</p>;
  if(data.status==='cancelled')return <p className="booking-error">Esta cita está cancelada. Si la guardaste en tu calendario, elimina la entrada anterior.</p>;
  const labels:Record<State,string>={pending:'Pendiente de envío',sent:'Enviado al servidor de correo',failed:'No se ha podido enviar',unconfigured:'Envío aún sin configurar'};
  const local=/^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(data.appointmentUrl),loopback=/^https?:\/\/(localhost|127\.)/.test(data.appointmentUrl);
  return <div className="calendar-options">
    {!showQr&&<><h2>Tu cita, en tu calendario.</h2><p>{data.summary}</p><p>{new Intl.DateTimeFormat('es-ES',{dateStyle:'full'}).format(new Date(data.date+'T12:00:00'))} · {data.time} h · {duration(data.minutes)}</p></>}
    <div className="calendar-choice"><a className="button" href={`/api/bookings/${id}/calendar.ics`}>Añadir a Apple Calendar ↓</a><a className="button secondary" href={data.googleUrl} target="_blank" rel="noreferrer">Google Calendar / Android ↗</a></div>
    <p className="small-note">Apple recibe el archivo de la cita; el dispositivo decide si lo abre en Calendario o lo descarga. Google abre su formulario de guardado directamente.</p>
    {showQr&&<section className="calendar-qr-section"><h3>Escanea el QR de tu calendario.</h3><div className="calendar-qr-pair"><div><h4>Apple Calendar</h4><img src={data.appleQrUrl} width="220" height="220" alt="QR directo al archivo de Apple Calendar"/><p>Abre el archivo de la cita. Confirma Añadir en la aplicación compatible.</p></div><div><h4>Google Calendar / Android</h4><img src={data.googleQrUrl} width="220" height="220" alt="QR directo a Google Calendar"/><p>Abre directamente Google Calendar con la cita preparada para guardar.</p></div></div>{local&&<p className="small-note">Para el QR de Apple durante las pruebas, conecta el móvil a la misma Wi-Fi y mantén este ordenador encendido. El de Google solo necesita conexión a Internet.</p>}{loopback&&<p className="booking-error">El QR de Apple apunta a localhost. Configura una dirección accesible desde el móvil.</p>}</section>}
    {showQr&&<div className="notification-status" aria-live="polite"><h3>Avisos por correo</h3><p>Confirmación a la clienta: <strong>{labels[data.notifications.customer]}</strong></p><p>Aviso al estudio: <strong>{labels[data.notifications.owner]}</strong></p>{Object.values(data.notifications).includes('unconfigured')&&<p className="small-note">La reserva está guardada. Falta activar la cuenta de envío para recibir los correos automáticos.</p>}{Object.values(data.notifications).includes('failed')&&<p className="small-note">La reserva sigue guardada. Revisa la configuración de correo del estudio.</p>}<p className="small-note">El envío no garantiza la entrega en la bandeja de entrada; revisa también spam.</p></div>}
  </div>;
}
export function MobileAppointment(){const id=location.pathname.split('/')[2]||'';return <><header className="booking-header"><a className="brand" href="/">karen león<span>LASH & BROW STUDIO</span></a></header><main className="booking-page"><section className="booking-success"><p className="eyebrow">RESERVA DE PRUEBA</p><CalendarOptions id={id} showQr={false}/><p className="small-note">Esto es una reserva de prueba, no una cita real.</p></section></main></>;}



