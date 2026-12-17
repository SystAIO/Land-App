/** Quick assertion script for the demo dataset (no app runtime needed). */
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTs(file) {
  const source = fs.readFileSync(file, 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
  }).outputText;
  const mod = new Module(file);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  mod._compile(js, file);
  return mod.exports;
}

const root = path.join(__dirname, '..', 'src');
const catalog = loadTs(path.join(root, 'constants', 'catalog.ts'));
const demo = loadTs(path.join(root, 'data', 'demoData.ts'));

const first = catalog.CITIES[0];
if (first.city !== 'Dhanbad') throw new Error(`Expected Dhanbad first, got ${first.city}`);

const dhanbad = demo.SEED_PROPERTIES.filter((p) => p.city === 'Dhanbad');
if (dhanbad.length < 5) throw new Error(`Expected >=5 Dhanbad listings, got ${dhanbad.length}`);

const types = new Set(dhanbad.map((p) => p.property_type));
const expected = ['plot', 'flat', 'house', 'commercial', 'agricultural', 'on_road'];
const missing = expected.filter((t) => !types.has(t));
if (missing.length) throw new Error(`Missing Dhanbad property types: ${missing.join(', ')}`);

for (const p of dhanbad) {
  if (!p.id.startsWith('seed-prop-dhanbad-')) throw new Error(`Unmarked id: ${p.id}`);
  if (!(p.latitude > 23.7 && p.latitude < 23.95)) throw new Error(`Bad latitude: ${p.id}`);
  if (!(p.longitude > 86.3 && p.longitude < 86.55)) throw new Error(`Bad longitude: ${p.id}`);
  if (!p.images || p.images.length < 4) throw new Error(`Missing images: ${p.id}`);
  if (p.status !== 'approved') throw new Error(`Not approved: ${p.id}`);
}

const geo = loadTs(path.join(root, 'utils', 'geo.ts'));
const marker = geo.markerCoordinate({
  latitude: 23.3700501,
  longitude: 85.3250387,
  boundary: [
    { latitude: 23.3683546, longitude: 85.3229070 },
    { latitude: 23.3684995, longitude: 85.3234247 },
    { latitude: 23.3681967, longitude: 85.3234438 },
  ],
});
if (!(marker.latitude > 23.368 && marker.latitude < 23.369)) {
  throw new Error(`Marker not centred on boundary: ${marker.latitude}`);
}
if (!(marker.longitude > 85.322 && marker.longitude < 85.324)) {
  throw new Error(`Marker not centred on boundary: ${marker.longitude}`);
}

console.log(
  `OK — Dhanbad first; ${dhanbad.length} marked Dhanbad listings covering ${expected.join(', ')}; marker follows boundary centroid`
);
