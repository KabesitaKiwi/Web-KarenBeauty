import express from 'express';
import path from 'node:path';
const app = express();
app.disable('x-powered-by');
app.get('/api/health', (_req, res) => res.json({status:'ok'}));
app.use(express.static(path.resolve('dist')));
app.get('/{*path}', (_req, res) => res.sendFile(path.resolve('dist/index.html')));
app.listen(Number(process.env.PORT || 3000));
