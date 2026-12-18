import { cp, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const vendor = path.join(root, 'public/vendor/leaflet');
await mkdir(vendor, { recursive: true });
for (const file of ['leaflet.js', 'leaflet.css', 'images']) {
  await cp(path.join(root, 'node_modules/leaflet/dist', file), path.join(vendor, file), { recursive: true });
}
await copyFile(path.join(root, 'src/rules.js'), path.join(root, 'public/rules.js'));
console.log('Leaflet 與共用規則已建立。');
