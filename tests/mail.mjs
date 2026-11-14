import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import {createMailer,initialNotifications} from '../server/mail.ts';
const base={id:'test-appointment',services:['lifting-basico'],date:'2026-11-20',time:'16:00',minutes:60,price:30,name:'<Prueba>',email:'customer@example.com',phone:'600000000',notes:'<script>test</script>',created:'2026-11-14T10:00:00Z'};
process.env.BOOKING_MANAGE_SECRET='ab'.repeat(32);
process.env.SMTP_HOST='smtp.example.com';process.env.SMTP_USER='owner@example.com';process.env.SMTP_PASS='fake-for-unit-tests';process.env.TEST_EMAIL='owner@example.com';
let rows=[{...base,notifications:initialNotifications()}];const messages=[];
const read=()=>structuredClone(rows),save=value=>{rows=value;};
const worker=createMailer(read,save,'https://example.com',()=>({sendMail:async message=>{messages.push(message);return {accepted:[message.to],rejected:[]};},close(){}}));
await new Promise(setImmediate);
assert.equal(messages.length,2);assert.equal(messages[0].to,'customer@example.com');assert.equal(messages[1].to,'owner@example.com');assert(!messages[0].html.includes('<Prueba>'));assert(messages[0].html.includes('&lt;Prueba&gt;'));assert(messages[1].html.includes('&lt;script&gt;'));assert(messages.every(message=>message.icalEvent.content.includes('BEGIN:VCALENDAR')));assert.equal(rows[0].notifications.customer.status,'sent');assert.equal(rows[0].notifications.owner.status,'sent');
await worker.run();assert.equal(messages.length,2);worker.stop();
assert.equal(messages[0].icalEvent.method,'REQUEST');
assert.equal(messages[1].icalEvent.method,'PUBLISH');
assert(messages[0].icalEvent.content.includes('ORGANIZER;CN=Karen Leon:mailto:owner@example.com'));
assert(messages[0].icalEvent.content.replace(/\r\n /g,'').includes('RSVP=TRUE:mailto:customer@example.com'));
assert(!messages[0].html.includes('https://example.com/cita/'));
assert(messages[0].html.includes('https://calendar.google.com/calendar/render?'));
assert(messages[0].html.includes('https://example.com/api/bookings/test-appointment/calendar.ics'));
assert(messages[0].html.includes('Añadir a Apple Calendar'));
assert(messages[0].html.includes('Añadir a Google Calendar'));
const composer=nodemailer.createTransport({streamTransport:true,buffer:true,newline:'windows'});
const mime=(await composer.sendMail(messages[0])).message.toString();
assert(mime.includes('text/calendar; charset=utf-8; method=REQUEST'));
assert(mime.includes('application/ics; name=cita-karen-leon.ics'));
composer.close();
rows=[{...base,notifications:initialNotifications()}];let failures=0;
const failed=createMailer(read,save,'https://example.com',()=>({sendMail:async()=>{failures++;throw new Error('simulated SMTP rejection');},close(){}}));
await new Promise(setImmediate);assert.equal(failures,2);assert.equal(rows[0].notifications.customer.status,'pending');assert.equal(rows[0].notifications.customer.attempts,1);
await failed.run();assert.equal(failures,2);
for(let i=0;i<2;i++){for(const value of Object.values(rows[0].notifications))value.nextAttempt=0;await failed.run();}
assert.equal(rows[0].notifications.customer.status,'failed');assert.equal(rows[0].notifications.owner.status,'failed');assert.equal(failures,6);failed.stop();
process.env.SMTP_PASS='';assert.equal(initialNotifications().customer.status,'unconfigured');
console.log('PASS: two separate emails, escaped content, ICS attachment, no duplicate resend, retry delay and failure limit, missing-credential status. No real emails sent.');



