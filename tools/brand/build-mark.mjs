// Draws the Velvet Ox bull as clean vector art from bull.mjs, then has VectorCraft tidy it and write the files.
//   node tools/brand/build-mark.mjs
// Needs VectorCraft (ArtCraft suite). Output, on a clear background: src/assets/brand/velvet-ox.svg, and
// velvet-ox-small.svg with fewer, heavier lines for the header and anything under about 80 px.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { horn, plates, spine, trims } from './bull.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const vectorcraft = process.env.VECTORCRAFT_CLI || 'C:/Program Files/ArtCraft/VectorCraft/vectorcraft-cli.exe';
const [L, T, W, H] = [140, 136, 744, 752]; // the logo's own bounds inside its 1024 px square

const n = (v) => +v.toFixed(1);
const at = ([x, y]) => [n(x + 512 - L), n(y + 512 - T)];
const mirror = (pts) => pts.map(([x, y, z]) => [-x, y, z]);
const poly = (pts) => 'M' + pts.map((q) => at(q).join(' ')).join('L') + 'Z';
const grey = (t) => { const k = 20 + t * 78; return '#' + [k, k * 1.03, k * 1.1].map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); };

/** A line that swells in the middle and tapers at both ends, as in the logo. Drawn as a filled shape. */
function trim({ pts, w, ends }, weight) {
  const q = pts.map(at);
  const lengths = q.map((b, i) => (i ? Math.hypot(b[0] - q[i - 1][0], b[1] - q[i - 1][1]) : 0));
  const total = lengths.reduce((a, b) => a + b);
  const dense = [];
  q.forEach((b, i) => {
    if (!i) return;
    const a = q[i - 1], steps = Math.max(1, Math.round(lengths[i] / 60));
    for (let s = i === 1 ? 0 : 1; s <= steps; s += 1) dense.push([a[0] + (b[0] - a[0]) * s / steps, a[1] + (b[1] - a[1]) * s / steps]);
  });
  let run = 0;
  const sides = [[], []];
  dense.forEach((b, i) => {
    if (i) run += Math.hypot(b[0] - dense[i - 1][0], b[1] - dense[i - 1][1]);
    const prev = dense[Math.max(0, i - 1)], next = dense[Math.min(dense.length - 1, i + 1)];
    const len = Math.hypot(next[0] - prev[0], next[1] - prev[1]) || 1;
    const nx = -(next[1] - prev[1]) / len, ny = (next[0] - prev[0]) / len;
    const half = w * (ends + (1 - ends) * Math.max(0, Math.sin(Math.PI * run / total)) ** 0.7) * weight;
    sides[0].push([n(b[0] + nx * half), n(b[1] + ny * half)]);
    sides[1].unshift([n(b[0] - nx * half), n(b[1] - ny * half)]);
  });
  return 'M' + [...sides[0], ...sides[1]].map((v) => v.join(' ')).join('L') + 'Z';
}

const both = (pts) => [pts, mirror(pts)];
const base = [ // the dark shape behind the plates, so the gaps read as gaps on any background
  [[-143.7, -196], [-63.7, -226], [0, -208.7], [63.7, -226], [143.7, -196], [172, -56], [177, 13], [209.3, 187.3], [118.7, 266.3], [0, 366.3], [-118.7, 266.3], [-209.3, 187.3], [-177, 13], [-172, -56]],
];
const facets = [
  ...both(horn.outer.concat([...horn.ridge].reverse())).map((d) => [d, horn.outerTone]),
  ...both(horn.ridge.concat([...horn.inner].reverse())).map((d) => [d, horn.innerTone]),
  ...plates.flatMap(({ pts, tone }) => both(pts).map((d) => [d, tone])),
];
const lines = [...trims.flatMap((t) => [t, { ...t, pts: mirror(t.pts) }]), spine];


const svg = (small) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs><linearGradient id="b" x1="0" y1="0" x2="${W}" y2="${H}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f6d9b0"/><stop offset=".5" stop-color="#d9ae7c"/><stop offset="1" stop-color="${small ? '#c4925f' : '#a97b52'}"/></linearGradient></defs>
<g id="head" fill="#0b0c0f">${base.map((d) => `<path d="${poly(d)}"/>`).join('')}</g>
<g id="plates">${facets.map(([d, tone]) => `<path fill="${grey(small ? tone * 1.15 + 0.3 : tone)}" d="${poly(d)}"/>`).join('')}</g>
<g id="trim" fill="url(#b)">${lines.filter((t) => !small || t.key).map((t) => `<path d="${trim(small ? { ...t, ends: Math.max(t.ends, 0.35) } : t, small ? 2.1 : 0.62)}"/>`).join('')}</g>
</svg>`;

const work = mkdtempSync(join(tmpdir(), 'velvet-ox-'));
for (const [name, small] of [['velvet-ox', false], ['velvet-ox-small', true]]) {
  const source = join(work, `${name}.svg`);
  const out = join(root, `src/assets/brand/${name}.svg`);
  writeFileSync(source, svg(small));
  execFileSync(vectorcraft, ['convert', source, out, '--decimals', '1']);
  execFileSync(vectorcraft, ['convert', out, join(work, `${name}.png`), '--width', small ? '44' : '1000', '--background', '#0b0c0f']);
  console.log(join(work, `${name}.png`), readFileSync(out).length, 'bytes');
}
