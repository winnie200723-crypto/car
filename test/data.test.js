import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseCSV, parseRules } from '../scripts/buildData.js';
import { evaluate, distanceKm, interpolate } from '../public/rules.js';
const routes = JSON.parse(await readFile(new URL('../data/routes_normalized.json',import.meta.url),'utf8'));
test('CSV 支援 BOM、引號及換行',()=>{
  assert.deepEqual(parseCSV('\uFEFF名稱,內容\r\n甲,"第一行\n第二行,及""引號"""'),[{名稱:'甲',內容:'第一行\n第二行,及"引號"'}]);
});
test('完整保留兩份資料的筆數及座標來源',()=>{
  assert.equal(routes.length,806);
  assert.equal(routes.filter(r=>r.source==='省道').length,27);
  assert.equal(routes.filter(r=>r.source==='縣鄉道').length,779);
  assert.equal(new Set(routes.map(r=>r.id)).size,806);
  for (const r of routes) {
    assert.ok(Number.isFinite(r.lat) && Number.isFinite(r.lng));
    assert.ok(['official-match','county-approximate'].includes(r.locationType));
  }
  for (const id of ['p0001','p0024','c0521','p0015','p0027','c0400'])
    assert.equal(routes.find(r=>r.id===id)?.locationType,'official-match',id);
});
test('車型、車齡與時段規則',()=>{
  const age=parseRules('車齡逾12年大客車禁行路段');
  assert.equal(age.maxVehicleAge,12); assert.equal(age.banClassA,false);
  assert.equal(evaluate(age,{class:'A',age:13,time:'10:00'}).status,'red');
  const r=routes.find(x=>x.id==='p0024');
  assert.equal(r.timeRestriction,'08:00-17:30');
  assert.equal(evaluate(r,{class:'A',age:5,time:'10:00'}).status,'red');
  assert.equal(evaluate(r,{class:'B',age:5,time:'07:00'}).label,'目前時段禁行');
  assert.equal(evaluate(r,{class:'B',age:5,time:'10:00'}).status,'yellow');
  assert.equal(parseRules('申請通行證').permitRequired,true);
});
test('模擬座標插值',()=>{
  const points=[[23,120],[23.01,120]];
  assert.ok(distanceKm(...points)>1);
  assert.deepEqual(interpolate(points,0),points[0]);
  assert.deepEqual(interpolate(points,1),points[1]);
});
