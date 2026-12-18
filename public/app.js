import { evaluate, distanceKm, interpolatePath } from './rules.js';

const $ = id => document.getElementById(id);
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};
const colors = { red: '#e32c40', yellow: '#d68a00', green: '#15965c' };
const taiwanTime = () => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
}).format(new Date());
let routes = [], selected = null, map, layers, bus, timer, highlighted, alerted = false;
let vehicle = { class: 'A', age: 5, time: taiwanTime() };
try {
  const saved = JSON.parse(localStorage.getItem('busguard-settings') || '{}');
  if (['A', 'B'].includes(saved.class)) vehicle.class = saved.class;
  if (Number.isInteger(saved.age) && saved.age >= 0 && saved.age <= 100) vehicle.age = saved.age;
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(saved.time || '')) vehicle.time = saved.time;
} catch { /* Storage may be unavailable. */ }
$('vehicle').value = vehicle.class;
$('age').value = vehicle.age;
$('time').value = vehicle.time;

function saveSettings() {
  vehicle = {
    class: $('vehicle').value,
    age: Math.max(0, Math.min(100, Math.trunc(Number($('age').value) || 0))),
    time: $('time').value || taiwanTime()
  };
  try { localStorage.setItem('busguard-settings', JSON.stringify(vehicle)); } catch { /* Optional storage. */ }
  stopSimulation();
  render();
}
for (const id of ['vehicle', 'age', 'time']) $(id).addEventListener('change', saveSettings);

function initMap() {
  if (!window.L) {
    $('map').textContent = '地圖載入失敗，請重新建置或重新整理。';
    return;
  }
  map = L.map('map').setView([23.6, 120.7], 10);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
  layers = L.layerGroup().addTo(map);
}
function pin(symbol, highlight = false) {
  return L.divIcon({
    className: '', html: `<div class="map-pin${highlight ? ' highlight' : ''}">${symbol}</div>`,
    iconSize: highlight ? [40, 40] : [32, 32], iconAnchor: highlight ? [20, 20] : [16, 16]
  });
}
function drawMap() {
  if (!map || !selected) return;
  layers.clearLayers();
  bus = null;
  const result = evaluate(selected, vehicle);
  L.polyline(selected.approach, { color: '#62758a', weight: 5, dashArray: '7 8' }).addTo(layers);
  const line = L.polyline(selected.path, { color: colors[result.status], weight: 8, opacity: .9 }).addTo(layers);
  if (selected.rules.permit) line.on('click', () => openPermit(selected));
  else line.bindPopup(el('div', '', `${selected.name} · ${result.label}（示意）`));
  highlighted = L.marker(selected.turnPoint.position, { icon: pin('↶') }).addTo(layers)
    .bindPopup(el('div', '', `${selected.turnPoint.name}。${selected.turnPoint.note}`));
  L.circleMarker(selected.path[0], { radius: 5, color: '#fff', fillColor: colors[result.status], fillOpacity: 1 })
    .addTo(layers).bindPopup('管制路段起點（示意）');
  map.fitBounds([...selected.approach, ...selected.path], { padding: [35, 35], maxZoom: 14 });
}
function selectRoute(id) {
  stopSimulation();
  selected = routes.find(route => route.id === id);
  if (!selected) return;
  $('route-select').value = id;
  render();
  if (selected.rules.permit) openPermit(selected);
}
function renderList() {
  const query = $('search').value.toLowerCase().replace(/\s/g, '');
  const list = $('route-list');
  list.replaceChildren();
  const matches = routes.filter(r => [r.name, r.section, r.area, r.id].join('').toLowerCase().replace(/\s/g, '').includes(query));
  if (!matches.length) list.append(el('p', 'sub', '找不到符合的路段。'));
  for (const route of matches) {
    const result = evaluate(route, vehicle);
    const card = el('button', 'route-card' + (selected?.id === route.id ? ' active' : ''));
    card.type = 'button';
    card.setAttribute('aria-pressed', String(selected?.id === route.id));
    card.append(el('strong', '', route.name), el('span', 'route-pill ' + result.status, result.label),
      el('small', '', route.section));
    card.addEventListener('click', () => selectRoute(route.id));
    list.append(card);
  }
}
function renderDetail() {
  if (!selected) return;
  const result = evaluate(selected, vehicle);
  const detail = $('detail');
  const heading = el('div', 'section-heading');
  heading.append(el('span', 'number', '04'), el('h2', '', `${selected.name} · ${selected.section}`));
  const grid = el('div', 'detail-grid');
  const rules = selected.rules;
  const conditions = [
    rules.bannedClasses.length ? '禁行：' + rules.bannedClasses.map(c => c === 'A' ? '甲類' : '乙類').join('、') : '',
    rules.maxAge != null ? `車齡上限 ${rules.maxAge} 年` : '',
    rules.openWindow ? `開放時段 ${rules.openWindow.join('–')}` : '',
    rules.permit ? '需申請通行許可' : ''
  ].filter(Boolean).join('；');
  for (const [label, value] of [['目前判定', result.reason], ['示範管制條件', conditions], ['路況說明', selected.description],
    ['迴轉指引', selected.turnPoint.note]]) {
    const box = el('div', 'info-box');
    box.append(el('small', '', label), el('strong', '', value));
    grid.append(box);
  }
  detail.replaceChildren(heading, grid);
  if (selected.rules.permit) {
    detail.append(makePermitCard(selected));
  }
}
function render() {
  if (!selected) return;
  const result = evaluate(selected, vehicle);
  $('map-status').className = 'status ' + result.status;
  $('map-status').textContent = result.label;
  renderList();
  renderDetail();
  drawMap();
}
function openPermit(route) {
  const container = $('permit-content');
  container.replaceChildren();
  const permits = route ? [route] : routes.filter(r => r.rules.permit);
  if (!permits.length) container.append(el('p', '', '目前沒有通行證示範資料。'));
  for (const r of permits) {
    if (r.rules.permit) container.append(makePermitCard(r));
  }
  if (!$('permit-dialog').open) $('permit-dialog').showModal();
}
function makePermitCard(r) {
    const p = r.rules.permit;
    const card = el('article', 'permit-card');
    card.append(el('h3', '', `${r.name} · ${r.section}`), el('p', '', r.description),
      el('p', '', '承辦單位：' + p.agency), el('p', '', '申請期限：' + p.lead),
      el('p', '', '聯絡電話：' + (p.phone || '尚未核實，請洽主管機關')),
      el('p', '', p.phoneLabel || '請確認承辦窗口'));
    const link = el('a', '', '公路局官方資訊 ↗');
    link.href = 'https://www.thb.gov.tw/cp.aspx?n=294';
    link.target = '_blank'; link.rel = 'noreferrer';
    const copy = el('button', 'primary', '複製申請摘要');
    copy.addEventListener('click', async () => {
      const summary = `${r.name} ${r.section}\n原因：${r.description}\n單位：${p.agency}\n期限：${p.lead}\n電話：${p.phone || '待確認'}\n車型：${vehicle.class === 'A' ? '甲' : '乙'}類，車齡 ${vehicle.age} 年，預計 ${vehicle.time} 通行`;
      try { await navigator.clipboard.writeText(summary); copy.textContent = '已複製'; }
      catch {
        const area = el('textarea'); area.value = summary; area.readOnly = true;
        card.append(area); area.select(); copy.textContent = '請手動複製摘要';
      }
    });
    card.append(link, el('br'), copy);
    return card;
}
$('permit-open').addEventListener('click', () => openPermit());
$('permit-close').addEventListener('click', () => $('permit-dialog').close());
$('search').addEventListener('input', renderList);
$('route-select').addEventListener('change', e => selectRoute(e.target.value));
$('alert-close').addEventListener('click', () => { $('alert').hidden = true; });

function stopSimulation() {
  if (timer) cancelAnimationFrame(timer);
  timer = null;
  alerted = false;
  $('stop').disabled = true;
  $('simulate').disabled = false;
  $('alert').hidden = true;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (bus && layers) layers.removeLayer(bus);
  bus = null;
  if (highlighted) highlighted.setIcon(pin('↶'));
  $('sim-info').textContent = '啟動後，車輛將沿示意路線靠近管制區。';
}
function warn(result) {
  alerted = true;
  const prohibited = result.status === 'red' || (selected.rules.openWindow && result.label === '時段管制');
  const message = prohibited
    ? '注意，前方進入大客車禁行路段，請於前方安全迴轉點掉頭'
    : result.status === 'yellow' ? '注意，前方路段需確認通行許可' : '前方為示範路段，請確認現場標誌';
  $('alert').classList.toggle('caution', !prohibited);
  $('alert').querySelector('strong').textContent = prohibited ? '⚠ 前方禁行警告' : '⚠ 通行提醒';
  $('alert-text').textContent = message;
  $('alert').hidden = false;
  if ($('voice').checked && 'speechSynthesis' in window) {
    const speech = new SpeechSynthesisUtterance(message);
    speech.lang = 'zh-TW'; speechSynthesis.speak(speech);
  }
  if (map) {
    highlighted.setIcon(pin('↶', true));
    highlighted.openPopup();
    map.setView(highlighted.getLatLng(), 15);
  }
}
$('simulate').addEventListener('click', () => {
  if (!selected || !map) return;
  stopSimulation();
  const result = evaluate(selected, vehicle);
  const points = [...selected.approach, ...selected.path.slice(1)];
  const start = selected.path[0];
  bus = L.marker(points[0], { icon: pin('▣') }).addTo(layers);
  $('simulate').disabled = true; $('stop').disabled = false;
  map.fitBounds(points, { padding: [35, 35], maxZoom: 14 });
  const began = performance.now();
  const frame = now => {
    const progress = Math.min(1, (now - began) / 14000);
    const position = interpolatePath(points, progress);
    bus.setLatLng(position);
    const distance = distanceKm(position, start);
    const turnDistance = distanceKm(position, selected.turnPoint.position);
    $('sim-info').textContent = `距管制起點 ${distance.toFixed(2)} 公里 · 距迴轉點 ${turnDistance.toFixed(2)} 公里（直線）`;
    if (!alerted && distance < 1 && result.status !== 'green') {
      warn(result);
      // Pause before entering the restricted section.
      if (result.status !== 'green') {
        timer = null; $('simulate').disabled = false; return;
      }
    }
    if (progress < 1) timer = requestAnimationFrame(frame);
    else { timer = null; $('simulate').disabled = false; $('stop').disabled = true; }
  };
  timer = requestAnimationFrame(frame);
});
$('stop').addEventListener('click', () => { stopSimulation(); drawMap(); });

async function init() {
  initMap();
  try {
    const response = await fetch('/api/routes');
    if (!response.ok) throw new Error('路段資料載入失敗');
    routes = await response.json();
    if (!routes.length) throw new Error('沒有路段資料');
    for (const route of routes) {
      const option = el('option', '', `${route.name} · ${route.section}`);
      option.value = route.id; $('route-select').append(option);
    }
    selectRoute(routes[0].id);
  } catch (error) {
    $('route-list').textContent = error.message;
    $('simulate').disabled = true;
  }
}
init();
