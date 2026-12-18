import express from 'express';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const app = express();
const root = new URL('./',import.meta.url);
const load = async file => JSON.parse(await readFile(new URL(file,root),'utf8'));
const routes = await load('data/routes_normalized.json');
const spots = await load('data/uturn_spots.json');
app.disable('x-powered-by');
app.get('/api/health',(_req,res)=>res.json({status:'ok',count:routes.length}));
app.get('/api/routes', (req,res) => {
  const q = String(req.query.q || '').trim().toLowerCase().replace(/\s/g,'');
  const result = routes.filter(r => (!req.query.county || r.counties.includes(String(req.query.county).replace(/台/g,'臺')))
    && (!req.query.source || r.source === req.query.source)
    && (!q || [r.name,r.section,r.township,r.county,r.stake].join('').toLowerCase().replace(/\s/g,'').includes(q)));
  res.json(result);
});
app.get('/api/routes/:id',(req,res)=>{
  const route=routes.find(r=>r.id===req.params.id);
  if (!route) return res.status(404).json({error:'找不到路段'});
  res.json(route);
});
app.get('/api/uturn-spots',(_req,res)=>res.json(spots));
app.use(express.static(fileURLToPath(new URL('public/',root))));
app.use((_req,res)=>res.status(404).send('找不到頁面'));
const port=process.env.PORT || 3000;
app.listen(port,'0.0.0.0',()=>console.log(`BusGuard TW listening on ${port}`));
