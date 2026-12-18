import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { evaluate, inWindow, distanceKm, interpolatePath } from '../src/rules.js';

const routes = JSON.parse(await readFile(new URL('../data/routes.json', import.meta.url), 'utf8'));
const route = id => routes.find(r => r.id === id);
const vehicle = (changes = {}) => ({ class: 'A', age: 5, time: '12:00', ...changes });

test('六筆路段及示意座標完整', () => {
  assert.equal(routes.length, 6);
  assert.equal(new Set(routes.map(r => r.id)).size, routes.length);
  for (const r of routes) {
    assert.ok(Array.isArray(r.rules.bannedClasses));
    assert.ok(r.approach.length >= 2 && r.path.length >= 2);
    for (const p of [...r.approach, ...r.path, r.turnPoint.position]) {
      assert.ok(p.length === 2 && p.every(Number.isFinite));
      assert.ok(p[0] >= 21 && p[0] <= 26 && p[1] >= 119 && p[1] <= 123);
    }
    assert.deepEqual(r.approach.at(-1), r.path[0]);
  }
});
test('車型與車齡限制', () => {
  assert.equal(evaluate(route('jia162a'), vehicle()).status, 'red');
  assert.equal(evaluate(route('jia162a'), vehicle({ class: 'B' })).status, 'red');
  assert.equal(evaluate(route('prov7'), vehicle({ class: 'B' })).status, 'green');
  assert.equal(evaluate(route('mia124'), vehicle({ age: 12 })).status, 'green');
  assert.equal(evaluate(route('mia124'), vehicle({ age: 13 })).status, 'red');
});
test('時段邊界、跨日與通行證', () => {
  for (const time of ['08:00', '17:30']) {
    assert.equal(evaluate(route('prov24'), vehicle({ class: 'B', time })).status, 'green');
  }
  for (const time of ['07:59', '17:31']) {
    assert.equal(evaluate(route('prov24'), vehicle({ class: 'B', time })).status, 'yellow');
  }
  assert.equal(evaluate(route('prov24'), vehicle()).status, 'red');
  assert.ok(inWindow('01:00', '22:00', '03:00'));
  assert.equal(inWindow('12:00', '22:00', '03:00'), false);
  assert.equal(inWindow('99:00', '08:00', '17:30'), false);
  assert.equal(evaluate(route('prov16'), vehicle()).status, 'yellow');
  assert.equal(evaluate(route('prov26'), vehicle()).status, 'yellow');
});
test('距離與模擬路徑插值', () => {
  const points = [[23, 120], [23.01, 120], [23.02, 120]];
  assert.equal(distanceKm(points[0], points[0]), 0);
  assert.ok(distanceKm(points[0], points[1]) > 1);
  assert.deepEqual(interpolatePath(points, 0), points[0]);
  assert.deepEqual(interpolatePath(points, 1), points[2]);
  assert.ok(Math.abs(interpolatePath(points, .5)[0] - 23.01) < .00001);
});
