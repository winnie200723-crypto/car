import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
test('網頁與 API',async()=>{
  const probe=createServer(); probe.listen(0,'127.0.0.1'); await once(probe,'listening');
  const port=probe.address().port; await new Promise(r=>probe.close(r));
  const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe']});
  try {
    await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('啟動失敗');})]);
    const base=`http://127.0.0.1:${port}`;
    assert.equal((await (await fetch(base+'/api/health')).json()).count,806);
    assert.equal((await (await fetch(base+'/api/routes?source=省道')).json()).length,27);
    assert.equal((await fetch(base+'/api/routes/missing')).status,404);
    assert.match(await (await fetch(base)).text(),/BusGuard/);
  } finally { child.kill(); }
});
