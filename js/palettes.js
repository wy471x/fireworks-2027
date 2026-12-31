/**
 * Curated New Year's Eve 2026 -> 2027 palettes & 5 shell specs aligned with DESIGN.md.
 * Pure local data, zero external dependencies.
 */

export const PALETTES = [
  {
    id: 'champagne-gold',
    name: '香槟流金',
    core: '#FFF6D6',
    primary: '#FFD166',
    ember: '#E09F3E',
  },
  {
    id: 'crimson-rose',
    name: '绯红樱焰',
    core: '#FFE3E8',
    primary: '#FF5E7E',
    ember: '#C9184A',
  },
  {
    id: 'electric-cyan',
    name: '冰蓝星云',
    core: '#E0FBFC',
    primary: '#48CAE4',
    ember: '#0077B6',
  },
  {
    id: 'royal-violet',
    name: '紫罗兰星尘',
    core: '#F3E8FF',
    primary: '#C77DFF',
    ember: '#7B2CBF',
  },
  {
    id: 'mint-jade',
    name: '翡翠琉璃',
    core: '#E9FFF9',
    primary: '#2EC4B6',
    ember: '#0F766E',
  },
];

export const SHELL_TYPES = [
  {
    id: 'peony',
    name: '菊花牡丹',
    shortLabel: '菊花',
    key: '1',
    scoreBase: 100,
    description: '经典双层球形放射，带撞色内蕊与扩散冲击波',
  },
  {
    id: 'willow',
    name: '金色垂柳',
    shortLabel: '垂柳',
    key: '2',
    scoreBase: 120,
    description: '极长香槟金丝拖尾，尾段细密微闪星雨',
  },
  {
    id: 'saturn',
    name: '星环双生',
    shortLabel: '星环',
    key: '3',
    scoreBase: 140,
    description: '3D 倾斜土星环 + 延迟二次微型裂变',
  },
  {
    id: 'heart',
    name: '绯红心焰',
    shortLabel: '心焰',
    key: '4',
    scoreBase: 150,
    description: '浪漫参数心形，低重力空中清晰悬停',
  },
  {
    id: 'text2027',
    name: '2027 字弹',
    shortLabel: '2027',
    key: '5',
    scoreBase: 300,
    description: '专属 2027 高清点阵字弹，三段悬停化金雨',
  },
];

export function getPaletteById(id) {
  return PALETTES.find((p) => p.id === id) || PALETTES[0];
}

export function pickRandomPalette(excludeId = null) {
  const pool = excludeId ? PALETTES.filter((p) => p.id !== excludeId) : PALETTES;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function pickRandomShellType() {
  const weights = [0.27, 0.22, 0.21, 0.17, 0.13];
  let r = Math.random();
  for (let i = 0; i < SHELL_TYPES.length; i++) {
    r -= weights[i];
    if (r <= 0) return SHELL_TYPES[i].id;
  }
  return 'peony';
}

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function lerpColor(a, b, t) {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    r: Math.round(a.r + (b.r - a.r) * clamped),
    g: Math.round(a.g + (b.g - a.g) * clamped),
    b: Math.round(a.b + (b.b - a.b) * clamped),
  };
}
