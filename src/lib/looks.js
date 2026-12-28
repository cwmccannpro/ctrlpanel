// One-tap looks: a theme, a glass background and an accent chosen to sit together.
// Each part is still its own setting, so any of them can be changed afterwards.
export const LOOKS = [
  { id: 'signature', name: 'Signature', theme: 'obsidian', background: 'aurora', accent: '#f52229' },
  { id: 'blacktie', name: 'Black Tie', theme: 'amoled', background: 'onyx', accent: '#f59e0b' },
  { id: 'nightfall', name: 'Nightfall', theme: 'dusk', background: 'horizon', accent: '#8b5cf6' },
  { id: 'summit', name: 'Summit', theme: 'nordic', background: 'alpine', accent: '#3b82f6' },
  { id: 'rainforest', name: 'Rainforest', theme: 'forest', background: 'canopy', accent: '#10b981' },
  { id: 'reef', name: 'Reef', theme: 'lagoon', background: 'tide', accent: '#14b8a6' },
  { id: 'velvet', name: 'Velvet', theme: 'plum', background: 'orchid', accent: '#ec4899' },
  { id: 'atelier', name: 'Atelier', theme: 'espresso', background: 'silk', accent: '#f97316' },
  { id: 'indigo', name: 'Midnight Indigo', theme: 'midnight', background: 'indigo', accent: '#3b82f6' },
  { id: 'smoke', name: 'Smoky Espresso', theme: 'espresso', background: 'smoke', accent: '#f97316' },
  { id: 'slate', name: 'Matte Graphite', theme: 'graphite', background: 'slate', accent: '#14b8a6' },
  { id: 'wine', name: 'Mulled Wine', theme: 'crimson', background: 'wine', accent: '#f52229' },
  { id: 'daybreak', name: 'Daybreak', theme: 'porcelain', background: 'mist', accent: '#3b82f6' },
  { id: 'conservatory', name: 'Conservatory', theme: 'sage', background: 'canopy', accent: '#10b981' },
  { id: 'petal', name: 'Petal', theme: 'blush', background: 'blossom', accent: '#ec4899' },
  { id: 'desert', name: 'Desert', theme: 'light', background: 'dunes', accent: '#f97316' },
  { id: 'paper', name: 'Paper', theme: 'light', background: 'paper', accent: '#f52229' },
  { id: 'linen', name: 'Linen', theme: 'light', background: 'linen', accent: '#f97316' },
  { id: 'pearl', name: 'Pearl', theme: 'porcelain', background: 'pearl', accent: '#8b5cf6' },
  { id: 'seaglass', name: 'Sea Glass', theme: 'sage', background: 'seaglass', accent: '#14b8a6' },
  { id: 'daylight', name: 'Daylight', theme: 'light', background: 'daylight', accent: '#f59e0b' },
];

/** The look matching the current settings, if they add up to one. Looks always use the Glass finish. */
export const currentLook = ({ theme, background, accent, glass }) =>
  glass ? LOOKS.find((l) => l.theme === theme && l.background === background && l.accent === accent)?.id : undefined;
