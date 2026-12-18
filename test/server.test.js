import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';

test('服務提供頁面與路段 API', async () => {
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const child = spawn(process.execPath, ['src/server.js'], {
    env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe']
  });
  try {
    await Promise.race([
      once(child.stdout, 'data'),
      once(child, 'exit').then(() => { throw new Error('服務啟動失敗'); })
    ]);
    const base = `http://127.0.0.1:${port}`;
    assert.equal((await fetch(base + '/api/health')).status, 200);
    const routes = await (await fetch(base + '/api/routes')).json();
    assert.equal(routes.length, 6);
    assert.equal((await fetch(base + '/api/routes/jia162a')).status, 200);
    assert.equal((await fetch(base + '/api/routes/missing')).status, 404);
    assert.match(await (await fetch(base)).text(), /BusGuard/);
  } finally {
    child.kill();
  }
});
