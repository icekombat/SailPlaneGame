import { clamp, lerp } from '../core/math';

export type RGB = readonly [number, number, number];

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
export const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const css = (c: RGB, alpha = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;

export interface Palette {
  skyTop: RGB;
  skyMid: RGB;
  skyLow: RGB;
  sun: RGB;
  hillFar: RGB;
  hillMid: RGB;
  hillNear: RGB;
  cloudLight: RGB;
  cloudShade: RGB;
  /** Lichtfarbe, die sich über alles am Boden legt */
  tint: RGB;
  tintAmount: number;
}

type Key = { hour: number; tintAmount: number } & Record<Exclude<keyof Palette, 'tintAmount'>, RGB>;

const key = (hour: number, tintAmount: number, colors: string): Key => {
  const [skyTop, skyMid, skyLow, sun, hillFar, hillMid, hillNear, cloudLight, cloudShade, tint] = colors.split(' ').map(hex);
  return { hour, tintAmount, skyTop, skyMid, skyLow, sun, hillFar, hillMid, hillNear, cloudLight, cloudShade, tint };
};

//        Stunde Tönung  oben    mitte   horizont sonne  fern    mittel  nah     wolke   schatten licht
const KEYS: Key[] = [
  key(11.0, 0.06, '#3a86cf #86bce6 #dcecf2 #fffbe6 #a9c4d4 #86aeb0 #6f9f83 #ffffff #b9cbdb #fff6dc'),
  key(15.0, 0.08, '#2f7cc7 #7db6e2 #e3ecea #fff6d2 #a5c0cf #82aaa8 #6c9a78 #ffffff #b3c5d6 #fff0c4'),
  key(17.5, 0.2, '#3f78b4 #a5bfd0 #f7dfb4 #ffe9a8 #b3b3bb #93a093 #7d9168 #fff6e4 #b9b0b8 #ffcf80'),
  key(19.0, 0.36, '#3d5590 #c78f97 #ffb978 #ffd07a #a27f92 #80707f #665f62 #ffd9b8 #94748c #f08a55'),
  key(20.0, 0.55, '#262e60 #7d5480 #ee7f62 #ff9a5e #674f76 #4c4163 #383650 #d99a98 #5d4a72 #643f6b'),
  key(20.5, 0.68, '#171d45 #4a3c6c #b8606b #ff8258 #443c63 #332f52 #262743 #937693 #41385f #2f2a56'),
];

let current: Palette | null = null;
let currentHour = NaN;

/**
 * Licht zur Stunde. Es ändert sich in so feinen Stufen, dass man sie nicht sieht. Dazwischen
 * kommt dasselbe Objekt zurück, daran erkennen andere Bilder, dass sie noch stimmen.
 */
export function paletteAt(hour: number): Palette {
  const step = Math.round(hour * 200);
  if (!current || step !== currentHour) {
    currentHour = step;
    current = mixPalette(step / 200);
  }
  return current;
}

function mixPalette(hour: number): Palette {
  const h = clamp(hour, KEYS[0].hour, KEYS[KEYS.length - 1].hour);
  let i = 1;
  while (i < KEYS.length - 1 && KEYS[i].hour < h) i++;
  const a = KEYS[i - 1];
  const b = KEYS[i];
  const t = (h - a.hour) / (b.hour - a.hour);
  const m = (k: Exclude<keyof Palette, 'tintAmount'>) => mix(a[k], b[k], t);
  return {
    skyTop: m('skyTop'), skyMid: m('skyMid'), skyLow: m('skyLow'), sun: m('sun'),
    hillFar: m('hillFar'), hillMid: m('hillMid'), hillNear: m('hillNear'),
    cloudLight: m('cloudLight'), cloudShade: m('cloudShade'), tint: m('tint'),
    tintAmount: lerp(a.tintAmount, b.tintAmount, t),
  };
}

const parsed = new Map<string, RGB>();
const mixed = new WeakMap<Palette, Map<string, string>>();
/** Grundfarbe eines Objekts im Licht der aktuellen Tageszeit. */
export function lit(color: string, p: Palette, alpha = 1): string {
  let known = mixed.get(p);
  if (!known) mixed.set(p, (known = new Map()));
  // Viele Dinge im Bild haben dieselbe Farbe, durchsichtige Töne sind seltener.
  const key = alpha === 1 ? color : `${color}${alpha}`;
  let out = known.get(key);
  if (!out) {
    let c = parsed.get(color);
    if (!c) parsed.set(color, (c = hex(color)));
    // Stufenlos wechselnde Deckkraft soll den Speicher nicht füllen.
    if (known.size > 400) known.clear();
    known.set(key, (out = css(mix(c, p.tint, p.tintAmount), alpha)));
  }
  return out;
}
