export const GLASS_BACKGROUNDS = [
  { id: 'aurora', name: 'Aurora' },
  { id: 'tide', name: 'Tide' },
  { id: 'ember', name: 'Ember' },
  { id: 'dunes', name: 'Dunes' },
  { id: 'onyx', name: 'Onyx' },
  { id: 'horizon', name: 'Horizon' },
  { id: 'alpine', name: 'Alpine' },
  { id: 'canopy', name: 'Canopy' },
  { id: 'orchid', name: 'Orchid' },
  { id: 'silk', name: 'Silk' },
  { id: 'mist', name: 'Mist' },
  { id: 'blossom', name: 'Blossom' },
  { id: 'paper', name: 'Paper' },
  { id: 'linen', name: 'Linen' },
  { id: 'pearl', name: 'Pearl' },
  { id: 'seaglass', name: 'Sea Glass' },
  { id: 'daylight', name: 'Daylight' },
  { id: 'indigo', name: 'Midnight Indigo' },
  { id: 'smoke', name: 'Smoky Espresso' },
  { id: 'slate', name: 'Matte Graphite' },
  { id: 'wine', name: 'Mulled Wine' },
  { id: 'ambient', name: 'Ambient' },
  { id: 'plain', name: 'Plain' },
];

export function glassBackground(appearance) {
  return GLASS_BACKGROUNDS.find(({ id }) => id === appearance?.background)?.id ?? 'aurora';
}

/** How see-through the glass is, 0 (nearly solid) to 100 (clearest). 50 is the original finish. */
export function glassClarity(appearance) {
  const value = appearance?.translucency;
  return typeof value === 'number' && value >= 0 && value <= 100 ? value : 50;
}
export const applyClarity = (value) => document.documentElement.style.setProperty('--clear', value);

// Encode a rounded lens as the red/green offsets used by feDisplacementMap.
// Sampling inward pulls a narrow strip of the scene around each curved edge.
// Neutral pixels in the middle leave the backdrop undistorted.
export function lensMap(width, height, radius) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  const r = Math.min(radius, width / 2, height / 2);
  const rim = Math.min(18, r);
  for (let y = 0; y < height; y++) {
    const dy = Math.max(0, r - Math.min(y + .5, height - y - .5));
    for (let x = 0; x < width; x++) {
      const dx = Math.max(0, r - Math.min(x + .5, width - x - .5));
      const distance = Math.sqrt(dx * dx + dy * dy);
      const slope = distance > r - rim ? Math.min(1, (distance - r + rim) / rim) : 0;
      const bend = distance ? 127 * slope * slope / distance : 0;
      const i = (y * width + x) * 4;
      pixels[i] = 128 + (x < width / 2 ? dx : -dx) * bend;
      pixels[i + 1] = 128 + (y < height / 2 ? dy : -dy) * bend;
      pixels[i + 3] = 255;
    }
  }
  return pixels;
}
