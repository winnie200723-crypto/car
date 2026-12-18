import { evaluate, distanceKm, interpolate } from './rules.js';
const $ = id => document.getElementById(id);
const node = (tag, cls = '', text = '') => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== '') el.textContent = text;
  return el;
};
let routes = [], spots = [], map, markers, selectedLayer, selected, filtered = [], page = 0, frame, bus;
const size = 20, colors = {red:'#e33140',yellow:'#db9300',green:'#15965c'};
let vehicle = {class:'A',age:5,time:'10:00'};
try {
  const saved = JSON.parse(localStorage.getItem('busguard-settings') || '{}');
  if (['A','B'].includes(saved.class)) vehicle.class = saved.class;
  if (Number.isInteger(saved.age) && saved.age >= 0 && saved.age <= 100) vehicle.age = saved.age;
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(saved.time || '')) vehicle.time = saved.time;
} catch { /* Storage is optional. */ }
function syncSettings() {
  $('vehicle').value = vehicle.class; $('age').value = vehicle.age; $('time').value = vehicle.time;
}
syncSettings();
for (const id of ['vehicle','age','time']) $(id).addEventListener('change',()=>{
  vehicle = {class:$('vehicle').value,age:Math.max(0,Math.min(100,Math.trunc(Number($('age').value)||0))),time:$('time').value || '10:00'};
  syncSettings();
  try { localStorage.setItem('busguard-settings',JSON.stringify(vehicle)); } catch {}
  stop(); refresh();
});
function badge(result) { return node('span','pill '+result.status,result.label); }
function matches() {
  const county = $('county').value, source = $('source').value;
  const q = $('query').value.toLowerCase().replace(/\s/g,'').replace(/臺/g,'台');
  return routes.filter(r => (!county || r.counties.includes(county)) && (!source || r.source === source) &&
    (!q || [r.name,r.section,r.township,r.county,r.stake].join('').toLowerCase().replace(/\s/g,'').replace(/臺/g,'台').includes(q)));
}
function pin(text, cls) {
  return L.divIcon({className:'',html:`<div class="${cls}">${text}</div>`,iconSize:[32,32],iconAnchor:[16,16]});
}
function focusRoute(r) {
  selected = r;
  selectedLayer.clearLayers();
  const result = evaluate(r,vehicle);
  if (r.geometry.length > 1) {
    const line = L.polyline(r.geometry,{color:colors[result.status],weight:7,opacity:.95}).addTo(selectedLayer);
    line.on('click',()=>showDetail(r));
    map.fitBounds(line.getBounds(),{padding:[35,35],maxZoom:15});
  } else map.setView([r.lat,r.lng],12);
  L.circleMarker([r.lat,r.lng],{radius:8,color:'#fff',weight:2,fillColor:colors[result.status],fillOpacity:1})
    .addTo(selectedLayer).on('click',()=>showDetail(r));
  renderCards();
}
function renderMap() {
  markers.clearLayers();
  for (const r of filtered) {
    const result = evaluate(r,vehicle);
    const marker = L.circleMarker([r.lat,r.lng],{renderer:map._busCanvas,radius:5,color:colors[result.status],weight:1,fillOpacity:.75});
    marker.bindTooltip(node('span','',`${r.name} · ${r.section || r.township} · ${result.label}`));
    marker.on('click',()=>{stop();focusRoute(r);showDetail(r);});
    marker.addTo(markers);
  }
}
function renderCards() {
  const list = $('route-list'); list.replaceChildren();
  const pages = Math.max(1,Math.ceil(filtered.length/size));
  page = Math.min(page,pages-1);
  for (const r of filtered.slice(page*size,(page+1)*size)) {
    const result = evaluate(r,vehicle);
    const card = node('button','card'+(selected?.id === r.id ? ' selected':''));
    const top = node('div','card-top');
    top.append(node('strong','',r.name),badge(result));
    card.append(top,node('small','',`${r.county} · ${r.township} · ${r.source}`),
      node('small','',r.section || r.stake || '起迄地名未提供'));
    card.addEventListener('click',()=>{stop();focusRoute(r);showDetail(r);});
    list.append(card);
  }
  if (!filtered.length) list.append(node('p','hint','沒有符合的路段。'));
  $('count').textContent = `${filtered.length} 筆`;
  $('page-info').textContent = `${page+1} / ${pages}`;
  $('prev').disabled = page === 0; $('next').disabled = page >= pages-1;
}
function refresh() {
  if (!map) return;
  filtered = matches(); page = 0;
  if (selected && !filtered.some(r=>r.id===selected.id)) { selected = null; selectedLayer.clearLayers(); }
  renderMap(); renderCards(); renderPermits();
  if (selected) focusRoute(selected);
  if (!selected) map.setView([23.7,120.9],7);
}
function fields(container, pairs) {
  for (const [label,value] of pairs) {
    const row = node('p','detail-row');
    row.append(node('b','',label+'　'),document.createTextNode(value || '未提供'));
    container.append(row);
  }
}
function summary(r) {
  return `${r.name} ${r.stake} ${r.section}\n縣市：${r.county} ${r.township}\n提報單位：${r.agency}\n管制措施：${r.measure}\n備註：${r.notes || '未提供'}\n公告：${r.noticeRef || '未提供'}`;
}
function copyButton(r) {
  const button = node('button','primary','一鍵複製申請查詢摘要');
  button.addEventListener('click',async()=>{
    try { await navigator.clipboard.writeText(summary(r)); button.textContent = '已複製摘要'; }
    catch {
      const text = node('textarea'); text.value = summary(r); text.readOnly = true;
      button.after(text); text.select(); button.textContent = '請手動複製';
    }
  });
  return button;
}
function showDetail(r) {
  $('detail-title').textContent = r.name + ' · 路段資訊';
  const body = $('detail-body'); body.replaceChildren();
  const result = evaluate(r,vehicle); body.append(badge(result));
  fields(body,[['判定',result.reason],['地區',r.county+' '+r.township],['路線樁號',r.stake],['起迄地名',r.section],
    ['管制措施',r.measure],['路況',r.roadCondition],['提報單位',r.agency],['備註',r.notes],['公告',r.noticeRef],
    ['座標來源',r.locationType==='official-match'?'公路局圖資配對線段，可能僅為部分路線':'縣市示意點，並非實際路段座標']]);
  if (r.permitRequired) body.append(copyButton(r));
  $('detail').showModal();
}
function renderPermits() {
  const list = $('permit-list'); list.replaceChildren();
  const permits = routes.filter(r=>r.permitRequired);
  $('permit-count').textContent = permits.length + ' 筆';
  for (const r of permits) {
    const card = node('article','permit-card');
    card.append(node('h3','',r.name+' · '+r.section));
    fields(card,[['樁號',r.stake],['提報單位',r.agency],['管制措施',r.measure],['備註',r.notes],['公告',r.noticeRef]]);
    card.append(copyButton(r)); list.append(card);
  }
}
function stop() {
  if (frame) cancelAnimationFrame(frame);
  frame = null; if (bus && map) map.removeLayer(bus); bus = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  $('banner').hidden = true; $('stop').disabled = true; $('simulate').disabled = false;
  $('sim-info').textContent = '選擇路段後啟動模擬。';
}
// The approach is synthetic. It is never a verified turnaround location.
function approach(line) {
  const start = line[0], next = line.find(p=>distanceKm(start,p)>.05);
  if (!next) return null;
  const dx = next[1]-start[1], dy = next[0]-start[0], km = distanceKm(start,next);
  return [start[0]-dy/km*2, start[1]-dx/km*2];
}
$('simulate').addEventListener('click',()=>{
  stop();
  const r = routes.find(x=>x.id===$('demo-select').value);
  if (!r || r.geometry.length < 2) { $('sim-info').textContent='此路段沒有配對線形，無法模擬。'; return; }
  const start = r.geometry[0], from = approach(r.geometry);
  if (!from) return;
  focusRoute(r);
  const turn = interpolate([from,start],.65);
  const turnMarker = L.marker(turn,{icon:pin('↶','turn-icon')}).addTo(selectedLayer)
    .bindPopup('第一優先：迴轉／避車示意點，未經現場核實。第二優先：替代道路尚未核實。');
  bus = L.marker(from,{icon:pin('▣','bus-icon')}).addTo(map);
  map.fitBounds([from,...r.geometry],{padding:[30,30],maxZoom:15});
  $('simulate').disabled = true; $('stop').disabled = false;
  const began = performance.now(), result = evaluate(r,vehicle); let warned = false;
  const animate = now => {
    const progress = Math.min(1,(now-began)/14000);
    const pos = progress < .4 ? interpolate([from,start],progress/.4) : interpolate(r.geometry,(progress-.4)/.6);
    bus.setLatLng(pos);
    const d = distanceKm(pos,start);
    $('sim-info').textContent = `距示意管制起點 ${d.toFixed(2)} 公里 · 迴轉點未核實`;
    if (!warned && d < 1 && (result.status==='red' || result.label==='目前時段禁行')) {
      warned = true; $('banner').hidden = false;
      const message = '注意！前方進入大客車禁行路段，請於前方安全迴轉點掉頭';
      if ($('voice').checked && 'speechSynthesis' in window) {
        const speech = new SpeechSynthesisUtterance(message); speech.lang='zh-TW'; speechSynthesis.speak(speech);
      }
      map.setView(turn,15); turnMarker.openPopup();
      frame = null; $('simulate').disabled = false; return;
    }
    if (progress < 1) frame = requestAnimationFrame(animate);
    else { frame = null; $('simulate').disabled=false; $('stop').disabled=true; }
  };
  frame = requestAnimationFrame(animate);
});
$('stop').addEventListener('click',()=>{stop(); if(selected) focusRoute(selected);});
$('dismiss').addEventListener('click',()=>{$('banner').hidden=true;});
$('detail-close').addEventListener('click',()=>$('detail').close());
for (const id of ['county','source','query']) $(id).addEventListener(id==='query'?'input':'change',()=>{stop();refresh();});
$('prev').addEventListener('click',()=>{page--;renderCards();});
$('next').addEventListener('click',()=>{page++;renderCards();});
$('reset-map').addEventListener('click',()=>{stop(); selected=null; selectedLayer.clearLayers(); map.setView([23.7,120.9],7);renderCards();});
$('demo-select').addEventListener('change',()=>{
  stop(); const r=routes.find(x=>x.id===$('demo-select').value); if(r) focusRoute(r);
});
function tab(permit) {
  stop(); $('map-page').hidden=permit; $('permit-page').hidden=!permit;
  $('map-tab').classList.toggle('active',!permit); $('permit-tab').classList.toggle('active',permit);
  if (!permit) map.invalidateSize();
}
$('map-tab').addEventListener('click',()=>tab(false));
$('permit-tab').addEventListener('click',()=>tab(true));
async function init() {
  try {
    const [a,b] = await Promise.all([fetch('/api/routes'),fetch('/api/uturn-spots')]);
    if (!a.ok || !b.ok) throw new Error('資料載入失敗');
    routes = await a.json(); spots = await b.json();
    map = L.map('map').setView([23.7,120.9],7);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
    map._busCanvas = L.canvas({padding:.5}); markers=L.layerGroup().addTo(map); selectedLayer=L.layerGroup().addTo(map);
    for (const county of [...new Set(routes.flatMap(r=>r.counties))].sort((a,b)=>a.localeCompare(b,'zh-TW'))) {
      const opt=node('option','',county); opt.value=county; $('county').append(opt);
    }
    for (const spot of spots) {
      const opt=node('option','',spot.label); opt.value=spot.routeId; $('demo-select').append(opt);
    }
    refresh();
  } catch (error) { $('count').textContent=error.message; $('sim-info').textContent='請重新整理頁面。'; }
}
init();
