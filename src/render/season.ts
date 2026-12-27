import type { RegionId } from '../config/regions';
import type { Crop } from './landscape';

/**
 * Die Jahreszeit ändert nur das Bild, nie die Luft. Alles steht hier in Tabellen und fließt
 * beim Vormalen ein. Der Sommer lässt jede Farbe, wie sie ist.
 */
export const SEASONS = ['spring', 'summer', 'late', 'autumn'] as const;
export type Season = (typeof SEASONS)[number];

export const SEASON_NAMES: Record<Season, string> = { spring: 'Frühling', summer: 'Sommer', late: 'Spätsommer', autumn: 'Herbst' };

export const isSeason = (name: unknown): name is Season => (SEASONS as readonly unknown[]).includes(name);

export interface SeasonLook {
  /** Wiesengrün: Drehung des Farbtons in Grad, Faktor der Sättigung, Zugabe zur Helligkeit */
  grass: readonly [hue: number, saturation: number, light: number] | null;
  /** Einzelne Farben, die ausdrücklich ersetzt werden: Laub, Äcker, Heide */
  swap: Readonly<Record<string, string>>;
  /** Was anstelle einer Frucht auf dem Acker steht. Ohne Eintrag bleibt sie. */
  crops: Partial<Record<Crop, readonly Crop[]>>;
  /** Wie kräftig die Heide blüht, 1 = wie im Sommer */
  bloom: number;
  /** Obstbäume: Blüten oder Früchte */
  fruit: 'blossom' | 'fruit' | null;
  /** Strohballen auf einem Stoppelfeld */
  bales: number;
  /** Wärmeres Licht und tiefere Sonne */
  warm: number;
  /** Dunst am Morgen, 0..1 */
  mist: number;
}

/** Ersetzt eine Reihe von Farben durch eine andere, Stelle für Stelle. */
const recolour = (from: string, to: string): Record<string, string> => {
  const next = to.split(' ');
  return Object.fromEntries(from.split(' ').map((hex, i) => [hex, next[i]]));
};

/* Die Farben, mit denen Laubbäume nah (decor) und fern (vista/brush) gemalt werden. */
const LEAF0 = '#35653c #4b8147 #6a9c55';
const LEAF1 = '#44703a #618d46 #83ab57';
const LEAF2 = '#2f5c3d #427548 #5a8d52';
const OAK0 = '#31593a #4a7a42 #72a052';
const OAK1 = '#3d6236 #5d8540 #8bae55';
const BIRCH = '#6f9a48 #a3c766';
const CLUMP = '#64904a #7fa954 #b1cd72';
const POPLAR = '#335e3a #4a7944 #6f9b52';
const FAR_LEAF = '#3f6b3c #54834a #83ad5c';
const FAR_BIRCH = '#66904a #7ba656 #a9cc72';
/** Buschwerk am Feldrand */
const BUSH = '#3d6b3b #5f9049 #4c7a3e #78a552';
/* Wälder und Waldboden unter den Bäumen */
const WOOD_FLOOR = '#2f5539 #3f6440 #36593b #2d4f36';
/** Heide: Grundfarbe, drei Zonen, zwei Büschelpaare und die ferne Fläche */
const HEATH = '#9a86a0 #a87fae #93709c #7f6a80 #8d5c92 #c08ac0 #7c5587 #ab76b2 #b793bd #8f6795 #cfa0ca #7a4d82';
/** Ferne Felder, siehe FIELDS in vista/brush */
const FAR_FIELDS = '#a6c568 #dcc678 #8eb35a #c9b45e #b3cd74 #9c8260 #e0d060 #97ba60 #a2c667 #93bb5d #b2d077 #89b257 #c3d47c #9cc566 #8bb95e #aad072 #7fb05a #e2d85e #93c063 #d9c582 #a9bf6c #c4a972 #8fae5e #a68b66 #e0cf8c';

export const LOOKS: Record<Season, SeasonLook> = {
  spring: {
    grass: [-5, 1.14, 0.025],
    swap: {
      ...recolour(LEAF0, '#4f8a3e #72ab48 #a6d162'),
      ...recolour(LEAF1, '#5a9040 #86b850 #bcdc70'),
      ...recolour(LEAF2, '#3c7440 #589350 #84b95c'),
      ...recolour(OAK0, '#5e8a3a #86ab45 #b9d262'),
      ...recolour(OAK1, '#4d8040 #72a34a #a5c95c'),
      ...recolour(BIRCH, '#8fc04a #c4e270'),
      ...recolour(CLUMP, '#82b048 #a2cc58 #d0e87e'),
      ...recolour(FAR_LEAF, '#4f8240 #75a84c #b4d468'),
      ...recolour(FAR_BIRCH, '#80ae4c #9cc85a #cbe47e'),
      // Schlehen und Weißdorn blühen
      ...recolour(BUSH, '#4f8040 #78a84e #aebfa0 #eef2e2'),
      ...recolour(HEATH, '#93985f #a3a468 #8d9158 #7a8150 #6f7a45 #a4ab66 #66703f #959c5a #a3a86c #7d8652 #b4b97a #6a7048'),
      // Junge Reben
      ...recolour('#4f7a34 #8fb04c', '#7f8a4c #b4cc68'),
      // Junge Saat, und der Raps leuchtet
      ...recolour(FAR_FIELDS, '#9fd058 #9ccb5a #84bd48 #f3d514 #b6dc6a #9c8260 #f8e11c #90c455 #a6d25c #95c552 #bbdc70 #86bb4e #f4d818 #a0d258 #8cc450 #b0da6a #7cb84e #f6dc16 #94c85a #cbbd8c #a6c662 #b8a478 #8cb854 #a68b66 #f2d92a'),
      // Nah: Raps, junges Getreide
      ...recolour('#e6d75c #c9cf62', '#f6d90f #efd21c'),
      ...recolour('#86b254 #79a650', '#8ac24c #7cb545'),
    },
    crops: { grain: ['rows', 'rows', 'bloom'], stubble: ['bloom'], mown: ['mown', 'bloom'] },
    bloom: 0,
    fruit: 'blossom',
    bales: 0,
    warm: 0,
    mist: 0,
  },
  summer: { grass: null, swap: {}, crops: {}, bloom: 1, fruit: null, bales: 5, warm: 0, mist: 0 },
  late: {
    grass: [-13, 0.86, 0.035],
    swap: {
      ...recolour(LEAF0, '#3a5f36 #557a3e #7f9a46'),
      ...recolour(LEAF1, '#55692f #7a8a38 #a8a844'),
      ...recolour(FAR_LEAF, '#456338 #5d7c42 #93a44c'),
      ...recolour(FAR_FIELDS, '#c4c06a #e3c978 #a3ae58 #d4b05a #c6c270 #9a7a56 #dcc070 #adb060 #bcc062 #a9b457 #c9c872 #9cab50 #d6ca74 #b4bf60 #a2b256 #c3c86a #94a855 #dcc468 #aab85c #dcc27a #b4b462 #c9a466 #9aa856 #a4825c #e2c884'),
      ...recolour(HEATH, '#a080a4 #b272b4 #9a5e9e #835882 #934a92 #cf7cc8 #80407e #b866b4 #bf82c0 #94588e #dc8cd4 #7d3a7c'),
    },
    crops: { grain: ['stubble', 'stubble', 'stubble', 'grain'], bloom: ['stubble', 'rows'], mown: ['mown', 'stubble'] },
    bloom: 1.3,
    fruit: 'fruit',
    bales: 8,
    warm: 0.3,
    mist: 0,
  },
  autumn: {
    grass: [-19, 0.76, -0.005],
    swap: {
      ...recolour(LEAF0, '#9a4f22 #cc7a26 #eeb03a'),
      ...recolour(LEAF1, '#7a2f22 #a8432a #d4702c'),
      ...recolour(LEAF2, '#56622c #7a8430 #b0a638'),
      ...recolour(OAK0, '#6e3c24 #955428 #c4802e'),
      ...recolour(OAK1, '#8a6420 #bd8c24 #e8bc36'),
      ...recolour(BIRCH, '#d8a624 #f4d448'),
      ...recolour(CLUMP, '#b98c22 #dcb02c #f6d850'),
      ...recolour(POPLAR, '#a8841e #cfa826 #ecd040'),
      ...recolour(FAR_LEAF, '#7a4a28 #bb6c2c #e0ac3a'),
      ...recolour(FAR_BIRCH, '#b08a2c #d4a830 #f0d054'),
      ...recolour(BUSH, '#6e5a2a #9a7a2e #7c4a28 #b0622c'),
      ...recolour(WOOD_FLOOR, '#3d4a2e #55532f #4e4a2c #423c28'),
      ...recolour(HEATH, '#9d8066 #a37f62 #8f7258 #7a6450 #7a5044 #a8745c #6c4c3c #977058 #a8876c #86685a #b89474 #6e5040'),
      // Das Weinlaub wird gelb.
      ...recolour('#4f7a34 #8fb04c', '#b87e22 #e6c23a'),
      // Gepflügt, Wintersaat und Stoppeln
      ...recolour(FAR_FIELDS, '#96a356 #8c6a4a #8a9848 #a5825a #7fae52 #77583e #b49a5c #9a9050 #a59c50 #93944a #b8a85a #878c44 #c0a456 #9ca04c #8a9446 #aaa452 #80884a #7e5e42 #96984c #9c7852 #969050 #84623e #86884a #6f523a #b0945e'),
      ...recolour('#a98a62 #9c7f5e', '#85603f #765436'),
      ...recolour('#dcc681 #d3ba78', '#b39c66 #a8905c'),
    },
    crops: { grain: ['plough', 'plough', 'rows'], bloom: ['rows', 'plough'], mown: ['mown', 'stubble'] },
    bloom: 0.3,
    fruit: null,
    bales: 0,
    warm: 1,
    mist: 0.6,
  },
};

let current: Season = 'summer';
export const season = () => current;
export const seasonLook = () => LOOKS[current];

export function setSeason(next: Season): void {
  current = next;
}

/** Am gemalten Land nichts, was es in einer Gegend nicht gibt: wo im Frühling kaum Raps steht */
export const NO_RAPE: ReadonlySet<RegionId> = new Set<RegionId>(['schwarzwald', 'bayerwald', 'alpen']);

/** Verschiebt Wiesengrün, alles andere bleibt. */
export function seasonRGB(r: number, g: number, b: number, grass = seasonLook().grass): [number, number, number] {
  if (!grass) return [r, g, b];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const span = max - min;
  const light = (max + min) / 510;
  // Nur Gelbgrün: Nadelwald ist blaugrüner und dunkler, Dächer sind rot.
  if (!span || max !== g) return [r, g, b];
  const hue = 60 * ((b - r) / span + 2);
  const sat = span / 255 / (1 - Math.abs(2 * light - 1));
  if (hue < 62 || hue > 112 || light < 0.3 || light > 0.82 || sat < 0.18) return [r, g, b];
  const [dh, fs, dl] = grass;
  const h = (hue + dh) / 60;
  const l = Math.min(0.92, Math.max(0, light + dl));
  const chroma = (1 - Math.abs(2 * l - 1)) * Math.min(1, sat * fs);
  const x = chroma * (1 - Math.abs((h % 2) - 1));
  const low = l - chroma / 2;
  const rgb = h < 1 ? [chroma, x, 0] : h < 2 ? [x, chroma, 0] : [0, chroma, x];
  return [Math.round((rgb[0] + low) * 255), Math.round((rgb[1] + low) * 255), Math.round((rgb[2] + low) * 255)];
}

const known: Record<Season, Map<string, string>> = { spring: new Map(), summer: new Map(), late: new Map(), autumn: new Map() };

/** Eine gemalte Farbe `#rrggbb` in der laufenden Jahreszeit */
export function seasonHex(hex: string): string {
  if (current === 'summer') return hex;
  const map = known[current];
  let out = map.get(hex);
  if (!out) {
    const look = LOOKS[current];
    out = look.swap[hex];
    if (!out) {
      const n = parseInt(hex.slice(1), 16);
      const [r, g, b] = seasonRGB(n >> 16, (n >> 8) & 255, n & 255, look.grass);
      out = `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
    }
    map.set(hex, out);
  }
  return out;
}
