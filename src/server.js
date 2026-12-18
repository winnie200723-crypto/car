import express from 'express';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const app = express();
const repository = {
  async list() {
    return JSON.parse(await readFile(new URL('data/routes.json', root), 'utf8'));
  }
};

app.disable('x-powered-by');
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/api/routes', async (_req, res, next) => {
  try { res.json(await repository.list()); } catch (error) { next(error); }
});
app.get('/api/routes/:id', async (req, res, next) => {
  try {
    const route = (await repository.list()).find(item => item.id === req.params.id);
    if (!route) return res.status(404).json({ error: '找不到路段' });
    res.json(route);
  } catch (error) { next(error); }
});
app.use('/api', (_req, res) => res.status(404).json({ error: '找不到 API' }));
app.use(express.static(fileURLToPath(new URL('public/', root))));
app.use((_req, res) => res.status(404).send('找不到頁面'));
app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: '服務暫時無法使用' });
});
const port = process.env.PORT || 3000;
app.listen(port, '0.0.0.0', () => console.log(`BusGuard TW listening on ${port}`));
