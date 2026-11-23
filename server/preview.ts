import express from 'express';
import path from 'node:path';

const app=express();
app.disable('x-powered-by');
app.use((_req,res,next)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  next();
});
app.get('/api/health',(_req,res)=>res.json({status:'ok'}));
app.get('/api/config',(_req,res)=>res.json({
  email:'karenleon.beauty@gmail.com',phone:'',calendarConnected:false,preview:true,
}));
app.use('/api',(_req,res)=>res.sendStatus(404));
app.use(express.static(path.resolve('dist')));
app.get('/{*path}',(_req,res)=>res.sendFile(path.resolve('dist/index.html')));
app.listen(Number(process.env.PORT||3000),'0.0.0.0');
