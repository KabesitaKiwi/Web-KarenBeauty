import {useEffect,useState} from 'react';
export type Contact={phone:string;email:string;calendarConnected:boolean;extrasEnabled?:boolean;whatsappConfigured?:boolean;preview?:boolean;bookingTest?:boolean};
export function useContact(){const [contact,setContact]=useState<Contact>({phone:'',email:'',calendarConnected:false});useEffect(()=>{fetch('/api/config').then(r=>r.ok?r.json():Promise.reject()).then(setContact).catch(()=>{});},[]);return contact;}
export function ContactLink(){const contact=useContact();return contact.email?<p className="test-contact">¿Prefieres escribir? <a href={'mailto:'+contact.email}>Contactar por correo ↗</a></p>:null;}

