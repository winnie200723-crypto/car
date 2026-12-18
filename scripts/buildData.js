import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export function parseCSV(input) {
  const text = input.replace(/^\uFEFF/, '');
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else if (quoted || cell === '') quoted = !quoted;
      else cell += c;
    } else if (!quoted && c === ',') { row.push(cell.trim()); cell = ''; }
    else if (!quoted && (c === '\n' || c === '\r')) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
      row = []; cell = '';
    } else cell += c;
  }
  if (quoted) throw new Error('CSV 引號未閉合');
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  const headers = rows.shift() || [];
  return rows.map(values => Object.fromEntries(headers.map((h, i) => [h, values[i] || ''])));
}
const centers = {
  臺北市:[25.0375,121.5637],新北市:[25.0169,121.4628],桃園市:[24.9936,121.3010],
  臺中市:[24.1477,120.6736],臺南市:[22.9999,120.2269],高雄市:[22.6273,120.3014],
  基隆市:[25.1276,121.7392],新竹市:[24.8138,120.9675],嘉義市:[23.4801,120.4491],
  新竹縣:[24.8387,121.0177],苗栗縣:[24.5602,120.8214],彰化縣:[24.0756,120.5440],
  南投縣:[23.9157,120.6839],雲林縣:[23.7092,120.4313],嘉義縣:[23.4518,120.2550],
  屏東縣:[22.6761,120.4946],宜蘭縣:[24.7021,121.7378],花蓮縣:[23.9872,121.6015],
  臺東縣:[22.7972,121.0714],澎湖縣:[23.5712,119.5793],金門縣:[24.4321,118.3171],連江縣:[26.1505,119.9320]
};
const norm = s => (s || '').replace(/臺/g,'台').replace(/[\s（）()~～－–—至\-、，,]/g,'').toLowerCase();
const roadKey = s => {
  const key = norm(s).replace(/^[一-龥](?=\d)/, '');
  return /^(?:台)?\d+[甲乙丙丁]?$/.test(key) ? key + '線' : key;
};
const countyKey = s => norm(s).replace(/台/g,'臺');
const timePart = /(?:上午|下午|早上|晚上)?\s*(?:[01]?\d|2[0-3])[:：時](?:[0-5]?\d)?(?:分)?\s*(?:至|到|~|～|－|–|-)\s*(?:上午|下午|早上|晚上)?\s*(?:[01]?\d|2[0-3])[:：時](?:[0-5]?\d)?(?:分)?/;
function normalizeTimeRange(value) {
  if (!value) return null;
  const times = value.split(/至|到|~|～|－|–|-/).map(part => {
    const m = part.match(/(\d{1,2})[:：時](\d{1,2})?/);
    if (!m) return null;
    let h = Number(m[1]), min = Number(m[2] || 0);
    if (/下午|晚上/.test(part) && h < 12) h += 12;
    if (h > 23 || min > 59) return null;
    return String(h).padStart(2,'0') + ':' + String(min).padStart(2,'0');
  });
  return times.length === 2 && times.every(Boolean) ? times.join('-') : null;
}
export function parseRules(measure = '', notes = '') {
  const all = measure + ' ' + notes;
  const main = measure.split(/[（(]/)[0];
  let a = false, b = false;
  for (const clause of main.split(/[。；;\n]/)) {
    if (!/禁行|禁止|不得|不准|禁駛|禁入|禁行路段/.test(clause)) continue;
    const before = clause.split(/大客車|客車|遊覽車/)[0];
    if (/甲/.test(before)) a = true;
    if (/乙/.test(before)) b = true;
    if (!/[甲乙丙]/.test(before) && /大客車|遊覽車/.test(clause) && !/車齡|出廠/.test(clause)) a = b = true;
  }
  const exception = measure.match(/[（(]([^）)]*(?:除外|不在此限)[^）)]*)[）)]/)?.[1] || '';
  if (/乙類/.test(exception)) b = false;
  if (/甲類/.test(exception)) a = false;
  const age = all.match(/車齡\s*(?:逾|超過|大於|高於|滿)\s*(\d+)\s*年/)?.[1]
    || all.match(/(?:出廠|車齡)[^，。；]{0,8}?(\d+)\s*年以上/)?.[1];
  const ranges = [...all.matchAll(new RegExp(timePart.source,'g'))];
  const time = normalizeTimeRange(ranges[0]?.[0] || '');
  const timeMode = time ? (/開放[^。；]{0,45}[:：]?\s*(?:上午|下午|早上|晚上|\d)/.test(all)
    || /其餘時段禁行/.test(all) ? 'open' : /禁行|禁止|不得通行/.test(all) ? 'closed' : 'unknown') : null;
  const timeContext = time ? all.slice(0, all.search(timePart)).slice(-45) : '';
  const timeClass = ranges.length > 1 ? null : timeContext.lastIndexOf('乙類') > timeContext.lastIndexOf('甲類') ? 'B'
    : timeContext.lastIndexOf('甲類') >= 0 ? 'A' : null;
  const permit = /申請|通行證|造冊|報備|核准/.test(all);
  const conditional = /時段|時間|每日|每週|假日|例假|開放|除外|但書|限制|限行|限通行|管制/.test(all);
  return { banClassA:a, banClassB:b, maxVehicleAge:age ? Number(age) : null,
    timeRestriction:time, timeMode:ranges.length > 1 ? 'unknown' : timeMode, timeClass, permitRequired:permit,
    needsReview:conditional || (!a && !b && !age) };
}
export function normalizeRow(row, source, index, geometry = []) {
  const county = row['縣市別'] || '', name = row['路線路名'] || '';
  const section = row['起迄地名'] || '', stake = row['路線樁號'] || '';
  const measure = row['管制通行措施'] || '', notes = row['備註'] || '';
  const noticeRef = [row['公告日期及文號'], notes].filter(Boolean).join('；');
  const matches = geometry.filter(g => countyKey(g.county) === countyKey(county) && roadKey(g.name) === roadKey(name)
    && ((section && norm(g.section) === norm(section)) || (stake && norm(g.stake) === norm(stake))));
  const line = matches.length ? matches.map(m => m.points).sort((a,b) => b.length-a.length)[0] : [];
  const base = centers[county] || centers[county.replace(/台/g,'臺')]
    || centers[Object.keys(centers).find(c => countyKey(county).includes(countyKey(c)))] || [23.7,120.9];
  const hash = createHash('sha256').update(source + index + name + section).digest();
  const point = line.length ? line[Math.floor(line.length / 2)] :
    [base[0] + (hash.readUInt16BE(0)/65535-.5)*.12, base[1] + (hash.readUInt16BE(2)/65535-.5)*.12];
  const counties = (county.replace(/台/g,'臺').match(/[^縣市]+[縣市]/g) || [county]);
  return { id: (source === '省道' ? 'p' : 'c') + String(index+1).padStart(4,'0'), source, county, counties,
    township:row['鄉鎮市區'] || '', name, section, stake, measure, notes, roadCondition:row['路況概述'] || '',
    agency:row['提報單位'] || '', noticeRef, ...parseRules(measure, notes),
    lat:point[0], lng:point[1], locationType:line.length ? 'official-match' : 'county-approximate', geometry:line };
}
async function build() {
  const geometry = JSON.parse(await readFile(path.join(root,'data/official_geometry.json'),'utf8'));
  const sources = [['省道','省道大客車禁行路段調查表1120330-修.csv'],['縣鄉道','縣鄉道等禁行路段1150213.csv']];
  const routes = [];
  for (const [source, file] of sources) {
    const rows = parseCSV(await readFile(path.join(root,file),'utf8'));
    if (!rows.length || !('管制通行措施' in rows[0])) throw new Error(`CSV 欄位錯誤 ${file}`);
    routes.push(...rows.map((r,i) => normalizeRow(r,source,i,geometry)));
    console.log(`${source} ${rows.length} 筆`);
  }
  await mkdir(path.join(root,'data'),{recursive:true});
  await writeFile(path.join(root,'data/routes_normalized.json'),JSON.stringify(routes));
  const vendor = path.join(root,'public/vendor/leaflet');
  await mkdir(vendor,{recursive:true});
  for (const file of ['leaflet.js','leaflet.css','images'])
    await cp(path.join(root,'node_modules/leaflet/dist',file),path.join(vendor,file),{recursive:true});
  console.log(`完成 ${routes.length} 筆，公路局圖資配對 ${routes.filter(r=>r.locationType==='official-match').length} 筆`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await build();
