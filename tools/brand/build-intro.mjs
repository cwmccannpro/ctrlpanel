// Builds the landing page's load animation: Blender renders the bull (bull.py), EffectCraft adds bloom and dust,
// ffmpeg packs it. Output: public/brand/velvet-ox-intro.mp4 (no sound), and its last frame as the link preview, share.jpg.
//   node tools/brand/build-intro.mjs <work folder>
// Frames already in the work folder are reused, so a change to the bloom or dust doesn't render the bull again.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const blender = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const effectcraft = process.env.EFFECTCRAFT_CLI || 'C:/Program Files/ArtCraft/EffectCraft/effectcraft-cli.exe';
if (!process.argv[2]) throw new Error('Usage: node tools/brand/build-intro.mjs <work folder>');
const work = resolve(process.argv[2]).replaceAll('\\', '/');
const frames = `${work}/frames`, graded = `${work}/graded`, project = `${work}/intro.ecproj`, steps = `${work}/intro.json`;
const COUNT = 73, FPS = 30, SIZE = 960;
const run = (file, args) => execFileSync(file, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });

mkdirSync(work, { recursive: true });
if (!existsSync(frames) || readdirSync(frames).length < COUNT) {
  run(process.execPath, ['tools/brand/bull.mjs', `${work}/bull.json`]);
  run(blender, ['-b', '--factory-startup', '-P', 'tools/brand/bull.py', '--', `${work}/bull.json`, frames]);
}

const at = (frame) => frame / FPS;
const key = (path, list) => list.map(([frame, value]) => ({ command: 'prop.addKey', params: { path, time: at(frame), value } }));
const set = (path, value) => ({ command: 'prop.set', params: { path, value } });
writeFileSync(steps, JSON.stringify([
  { command: 'file.import', params: { paths: [`${frames}/bull_000.png`], sequence: true } },
  { command: 'file.interpretFootage', params: { frameRate: FPS, alpha: 'straight' } },
  { command: 'comp.new', params: { name: 'intro', width: SIZE, height: SIZE, frameRate: FPS, duration: COUNT / FPS, background: '#0b0c0f' } },
  { command: 'layer.newSolid', params: { name: 'ground', color: '#0b0c0f', width: SIZE, height: SIZE } },
  { command: 'layer.addItem', params: { item: 'bull_[000-072].png', time: 0 } },
  { command: 'effect.apply', params: { effect: 'ec.stylize.glow' } },
  set('effects/#1/threshold', 62), set('effects/#1/radius', 34),
  // Just a sheen: more than this clips the forehead to white and turns the bronze neon.
  ...key('effects/#1/intensity', [[0, 0.1], [22, 0.28], [40, 0.2], [66, 0]]),
  ...key('transform/opacity', [[0, 0], [12, 100]]),
  { command: 'layer.newSolid', params: { name: 'dust', color: '#000000', width: SIZE, height: SIZE } },
  { command: 'effect.apply', params: { effect: 'ec.sim.ccsnowfall' } },
  { command: 'layer.setBlendMode', params: { mode: 'Add' } },
  set('effects/#1/flakes', 260), set('effects/#1/size', 3.4), set('effects/#1/speed', 16), set('effects/#1/wind', 30),
  set('effects/#1/color', [0.93, 0.68, 0.42, 1]), set('effects/#1/wiggle/wiggleAmount', 14),
  ...key('transform/opacity', [[0, 0], [14, 80], [40, 55], [60, 0]]),
  { command: 'file.saveAs', params: { path: project } },
]));
console.log(run(effectcraft, ['run', '--commands', steps, '--json']).match(/"error[^}]*/g) || 'composited');

rmSync(graded, { recursive: true, force: true });
mkdirSync(graded);
run(effectcraft, ['render', '--project', project, '--comp', 'intro', '--out', `${graded}/f_[####].png`, '--format', 'png']);
const first = readdirSync(graded).filter((name) => name.endsWith('.png')).sort()[0];
mkdirSync(join(root, 'public/brand'), { recursive: true });
const out = join(root, 'public/brand/velvet-ox-intro.mp4');
run('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-start_number', first.match(/(\d+)\.png$/)[1], '-i', `${graded}/${first.replace(/\d+\.png$/, '%04d.png')}`,
  '-vf', 'scale=840:-2:flags=lanczos:out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '24', '-pix_fmt', 'yuv420p',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', out]);
console.log(out, Math.round(statSync(out).size / 1024) + ' KB');

const last = readdirSync(graded).filter((name) => name.endsWith('.png')).sort().at(-1);
run('ffmpeg', ['-v', 'error', '-y', '-i', `${graded}/${last}`, '-vf', 'scale=720:-2:flags=lanczos,crop=720:630,pad=1200:630:(ow-iw)/2:0:0x0b0c0f',
  '-frames:v', '1', '-q:v', '3', join(root, 'public/brand/share.jpg')]);
