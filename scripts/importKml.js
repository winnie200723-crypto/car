// Convert the public THB KML to a compact, local geometry index.
// Usage: node scripts/importKml.js path/to/source.kml
import { readFile, writeFile } from 'node:fs/promises';
const xml = await readFile(process.argv[2], 'utf8');
const decode = s => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&nbsp;/g, ' ').trim();
const output = [];
for (const match of xml.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/g)) {
  const body = match[1], description = body.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] || '';
  const fields = {};
  for (const row of description.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m => decode(m[1]));
    if (cells.length >= 2) fields[cells[0]] = cells[1];
  }
  const raw = body.match(/<coordinates[^>]*>([\s\S]*?)<\/coordinates>/i)?.[1] || '';
  const points = raw.trim().split(/\s+/).map(x => x.split(',').map(Number))
    .filter(([lng, lat]) => lng >= 118 && lng <= 123 && lat >= 21 && lat <= 27)
    .map(([lng, lat]) => [Number(lat.toFixed(6)), Number(lng.toFixed(6))]);
  const name = fields['路線名稱'] || decode(body.match(/<name[^>]*>([\s\S]*?)<\/name>/i)?.[1] || '');
  if (!name || !fields['縣市別'] || !points.length) continue;
  const step = Math.max(1, Math.ceil((points.length - 1) / 79));
  const line = points.filter((_, i) => i % step === 0);
  if (line.at(-1) !== points.at(-1)) line.push(points.at(-1));
  output.push({ name, county: fields['縣市別'], section: fields['起迄地名'] || '',
    stake: fields['路線樁號'] || '', points: line });
}
await writeFile(new URL('../data/official_geometry.json', import.meta.url), JSON.stringify(output));
console.log(`匯入 ${output.length} 筆公路局圖資`);
