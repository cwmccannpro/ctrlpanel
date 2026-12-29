// The Velvet Ox bull, traced once from the owner's logo and used twice: the flat vector mark
// (build-mark.mjs, through VectorCraft) and the 3D head (bull.py, through Blender).
//
// Only the left half is written down; the right half is its mirror. A point is [x, y, z]:
// x and y in the 1024 px logo (written at three times that size from the 512 x 760 crop that
// starts at y = 130), z in logo pixels towards the viewer.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const p = (px, py, z = 0) => [+(px / 3 - 512).toFixed(2), +(130 + py / 3 - 512).toFixed(2), z];
const all = (list) => list.map((v) => p(...v));
/** Extra points along a smooth curve through these ones (Catmull-Rom). */
const smooth = (pts, steps = 4) => pts.flatMap((b, i) => {
  if (i === pts.length - 1) return [b];
  const a = pts[Math.max(0, i - 1)], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
  return Array.from({ length: steps }, (_, s) => {
    const t = s / steps;
    return b.map((_v, k) => +(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)).toFixed(2));
  });
});

/* Shared corners, so plates that meet in the logo also meet in 3D. */
const crownSide = [1105, 558, 6], crownPeak = [1345, 468, 40], notch = [1536, 520, 52], brow = [1168, 740, 48];
const fold = [1536, 700, 88], crownTip = [1536, 1052, 112], browIn = [1445, 875, 98], browTop = [1278, 785, 80];
const temple = [1195, 895, 100], corner = [1020, 978, 12], lid = [1170, 1020, 78];
const bridge = [1395, 1090, 130], bridgeIn = [1480, 1085, 122], lidIn = [1360, 1185, 100];
const cheekTop = [1028, 1022, 4], cheekOut = [1055, 1205, 34], cheekLow = [1070, 1445, 16], cheekPoint = [1235, 1678, 74];
const cheekbone = [1185, 1355, 96], socket = [1110, 1130, 50], socketLow = [1165, 1215, 72], socketIn = [1295, 1225, 84];

export const plates = [
  { id: 'crown-side', tone: 0.62, pts: all([crownSide, crownPeak, browTop, brow]) },
  { id: 'crown', tone: 0.5, pts: all([crownPeak, fold, crownTip, browIn, browTop]) },
  { id: 'crown-notch', tone: 0.36, pts: all([crownPeak, notch, fold]) },
  { id: 'temple', tone: 0.44, pts: all([brow, temple, corner]) },
  { id: 'brow-top', tone: 0.4, pts: all([brow, [1275, 790, 82], [1420, 905, 108], bridgeIn, bridge, temple]) },
  { id: 'brow-side', tone: 0.78, pts: all([temple, lid, corner]) },
  { id: 'brow-low', tone: 0.6, pts: all([temple, bridge, bridgeIn, lidIn, lid]) },
  { id: 'eye', tone: 0.66, pts: all([[1145, 1072, 52], [1285, 1177, 66], [1190, 1181, 60], [1156, 1128, 52]]) },
  { id: 'cheek-top', tone: 0.3, pts: all([cheekTop, [1100, 1055, 44], socket, cheekOut]) },
  { id: 'cheek', tone: 0.52, pts: all([cheekOut, socket, socketLow, socketIn, cheekbone]) },
  { id: 'cheek-low', tone: 0.24, pts: all([cheekOut, cheekbone, cheekPoint, cheekLow]) },
  { id: 'cheek-in', tone: 0.34, pts: all([cheekbone, [1310, 1250, 88], [1330, 1300, 92], [1290, 1495, 98]]) },
  { id: 'cheek-in-low', tone: 0.16, pts: all([cheekbone, [1290, 1495, 98], [1265, 1610, 92], [1240, 1640, 80]]) },
  { id: 'nose', tone: 0.68, pts: all([[1385, 1220, 104], [1536, 1100, 132], [1536, 1600, 206], [1350, 1548, 166], [1313, 1568, 128]]) },
  { id: 'muzzle-top', tone: 0.6, pts: all([[1350, 1585, 184], [1536, 1640, 222], [1536, 1745, 240], [1342, 1660, 208], [1270, 1655, 148]]) },
  { id: 'muzzle-side', tone: 0.42, pts: all([[1270, 1655, 148], [1342, 1660, 208], [1320, 1715, 204], [1350, 1790, 206], [1298, 1940, 162], [1228, 1865, 124]]) },
  { id: 'muzzle-front', tone: 0.52, pts: all([[1342, 1660, 208], [1536, 1745, 240], [1536, 1880, 222], [1430, 1893, 204], [1298, 1940, 162], [1350, 1790, 206], [1420, 1815, 214], [1433, 1865, 214], [1448, 1800, 218], [1430, 1760, 217], [1375, 1715, 213]]) },
  { id: 'lip', tone: 0.6, pts: all([[1335, 1965, 118], [1420, 1930, 158], [1536, 1918, 184], [1536, 1965, 192], [1380, 1992, 142]]) },
  { id: 'chin', tone: 0.22, pts: all([[1380, 1992, 142], [1536, 1965, 192], [1536, 2058, 160], [1410, 2040, 128]]) },
  { id: 'ear-top', tone: 0.34, pts: all([[530, 1022, -34], [820, 900, -12], [1030, 942, -6], [1000, 1060, -14], [820, 945, 14]]) },
  { id: 'ear-in', tone: 0.06, pts: all([[530, 1022, -34], [820, 945, 14], [1000, 1060, -14], [820, 1025, -26]]) },
  { id: 'ear-low', tone: 0.3, pts: all([[530, 1022, -34], [820, 1025, -26], [1000, 1060, -14], [1000, 1115, -16], [840, 1168, 4], [700, 1120, -8]]) },
  { id: 'neck', tone: 0.36, pts: all([[1005, 1185, -24], [1035, 1430, -4], [1180, 1945, 26], [908, 1708, -70]]) },
  { id: 'throat', tone: 0.14, pts: all([[1035, 1430, -4], [1236, 1720, 40], [1340, 2000, 70], [1410, 2090, 76], [1536, 2110, 90], [1536, 2245, 44], [1180, 1945, 26]]) },
];

/* The horn is a real three-sided solid in 3D: outer edge, front ridge, inner edge, back ridge. */
export const horn = {
  outer: smooth(all([[1025, 883, -14], [900, 860, -14], [750, 825, -10], [640, 785, -2], [560, 730, 6], [492, 650, 18], [456, 560, 30], [450, 480, 42], [480, 372, 58], [540, 275, 76], [640, 165, 100], [765, 55, 130]])),
  ridge: smooth(all([[1117, 740, 40], [985, 728, 44], [850, 706, 50], [740, 676, 56], [648, 622, 64], [586, 545, 74], [556, 462, 86], [560, 395, 94], [590, 305, 106], [640, 215, 116], [705, 122, 126], [765, 55, 130]])),
  inner: smooth(all([[1065, 572, -10], [950, 570, -8], [850, 560, -2], [770, 538, 8], [700, 495, 20], [658, 430, 34], [642, 370, 46], [650, 310, 58], [668, 250, 72], [694, 185, 90], [728, 115, 110], [765, 55, 130]])),
  outerTone: 0.3,
  innerTone: 0.56,
};

/* Bronze trim. `w` is the widest point; `ends` 0 tapers to a point like the logo's highlights.
   `key` lines are the only ones the small mark keeps. */
export const trims = [
  { pts: horn.outer, w: 4.4, ends: 0.55, key: true },
  { pts: horn.ridge, w: 3.6, ends: 0.1 },
  { pts: horn.inner, w: 4, ends: 0.55, key: true },
  { pts: all([crownPeak, fold].map(([x, y, z]) => [x + 6, y + 14, z + 2])), w: 3.4, ends: 0 },
  { pts: all([browTop, [1420, 905, 108], bridgeIn]), w: 3.2, ends: 0.1 },
  { pts: all([temple, bridge]), w: 3.6, ends: 0 },
  { pts: all([corner, lid, lidIn]), w: 4, ends: 0.15, key: true },
  { pts: all([cheekTop, cheekOut, cheekLow, cheekPoint]), w: 3.6, ends: 0.15 },
  { pts: all([cheekOut, cheekbone, cheekPoint]), w: 3.8, ends: 0 },
  { pts: all([[1385, 1220, 104], [1313, 1568, 128]]), w: 3.6, ends: 0.2 },
  { pts: all([[1536, 1642, 222], [1350, 1587, 184], [1270, 1657, 148], [1228, 1865, 124], [1298, 1940, 162], [1430, 1893, 204]]), w: 4.6, ends: 0.3, key: true },
  { pts: all([[1345, 1662, 209], [1536, 1746, 241]]), w: 3.8, ends: 0.2 },
  { pts: all([[1320, 1715, 205], [1350, 1790, 207], [1420, 1815, 215]]), w: 3, ends: 0 },
  { pts: all([[1335, 1965, 118], [1410, 2040, 128], [1536, 2058, 160]]), w: 2.6, ends: 0.4 },
  { pts: all([[530, 1022, -34], [820, 945, 14], [1000, 1060, -14]]), w: 3.6, ends: 0.05 },
];
/* On the centre line, so it is not mirrored. */
export const spine = { pts: all([[1536, 1130, 138], [1536, 1360, 172], [1536, 1590, 206]]), w: 5, ends: 0, key: true };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) throw new Error('Usage: node tools/brand/bull.mjs <output.json>');
  writeFileSync(out, JSON.stringify({ plates, horn, trims, spine }));
}
