import { PLANES, type Plane, type PlaneShape } from '../config/planes';

/** Punkt der Flächenkante: Anteil der Halbspannweite, Vorder- und Hinterkante in Metern */
type Rib = readonly [at: number, front: number, back: number];

/** Alles, was die Zeichnung über ein Flugzeug wissen muss. Maße in Metern. */
export interface Look {
  half: number;
  ribs: readonly Rib[];
  /** Streckung von Rumpf und Leitwerk in Längsrichtung gegenüber dem Vereinsflugzeug */
  stretch: number;
  /** Verschiebung der Flächenspitzen nach vorn */
  forward: number;
  tail: PlaneShape['tail'];
  /** Rundes Seitenleitwerk der Holzflugzeuge */
  round: boolean;
  cockpit: 'single' | 'double' | 'open';
  winglets: boolean;
  colors: { wing: string; wingBack: string; wingBelow: string; wingBelowBack: string; body: string; bodyBelow: string; accent: string; tip: string };
}

const TAPERED: readonly Rib[] = [[0, 0.85, -0.25], [0.5, 0.72, -0.15], [8 / 9, 0.42, -0.02], [1, 0.2, -0.02]];
const STRAIGHT: readonly Rib[] = [[0, 0.85, -0.25], [0.55, 0.85, -0.25], [0.88, 0.7, -0.14], [0.97, 0.52, 0.02], [1, 0.36, 0.14]];
/** Rumpflänge der Zeichnung des Vereinsflugzeugs */
const LENGTH = 7.3;

const PAINT: Record<PlaneShape['build'], Omit<Look['colors'], 'accent' | 'tip'>> = {
  plastic: { wing: '#ffffff', wingBack: '#e3e9ee', wingBelow: '#c3ced8', wingBelowBack: '#aab7c4', body: '#ffffff', bodyBelow: '#c3ced8' },
  // Lackiertes Holz am Rumpf und an der Flügelnase, dahinter cremefarbenes Tuch
  wood: { wing: '#dba663', wingBack: '#f6e8c6', wingBelow: '#bb8a4e', wingBelowBack: '#d6c49c', body: '#d89c55', bodyBelow: '#a8713a' },
  // Bespannung in Cremeweiß, der Rumpf in der Farbe des Vereins
  fabric: { wing: '#fbf1d8', wingBack: '#efe0ba', wingBelow: '#d8cba9', wingBelowBack: '#c4b58f', body: '', bodyBelow: '' },
};

/** So sah das Flugzeug im Spiel schon immer aus. */
export const CLUB_LOOK: Look = {
  half: 9, ribs: TAPERED, stretch: 1, forward: 0, tail: 'T', round: false, cockpit: 'single', winglets: false,
  colors: { ...PAINT.plastic, accent: '#e2412f', tip: '#e2412f' },
};

/** Mittlere Tiefe einer Fläche aus diesen Rippen */
function meanChord(ribs: readonly Rib[]): number {
  let sum = 0;
  for (let i = 1; i < ribs.length; i++) {
    const [a, b] = [ribs[i - 1], ribs[i]];
    sum += ((b[0] - a[0]) * (a[1] - a[2] + b[1] - b[2])) / 2;
  }
  return sum;
}

const shaded = (hex: string, by: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * by).toString(16).padStart(2, '0')).join('')}`;

function build(plane: Plane): Look {
  const { shape } = plane;
  const base = shape.wing === 'straight' ? STRAIGHT : TAPERED;
  // Spannweite und Flügelfläche stimmen, daraus folgt die sichtbare Streckung.
  const k = plane.area / plane.span / meanChord(base);
  const paint = PAINT[shape.build];
  const fabric = shape.build === 'fabric';
  return {
    half: plane.span / 2,
    ribs: base.map(([at, front, back]) => [at, front * k, back * k]),
    stretch: plane.length / LENGTH,
    forward: Math.tan(((shape.forward ?? 0) * Math.PI) / 180) * (plane.span / 2),
    tail: shape.tail,
    round: shape.build !== 'plastic',
    cockpit: shape.open ? 'open' : plane.seats === 2 ? 'double' : 'single',
    winglets: shape.winglets ?? false,
    colors: {
      ...paint,
      ...(fabric ? { body: shape.accent, bodyBelow: shaded(shape.accent, 0.72) } : {}),
      accent: fabric ? '#fbf1d8' : shape.accent,
      tip: shape.accent,
    },
  };
}

const looks = new Map<string, Look>();

/** null = Vereinsflugzeug */
export function lookOf(plane: Plane | null): Look {
  if (!plane) return CLUB_LOOK;
  let look = looks.get(plane.id);
  if (!look) looks.set(plane.id, (look = build(PLANES[plane.id])));
  return look;
}

/** Umriss von oben als SVG-Pfad in Metern, Nase nach oben, Mitte der Fläche im Ursprung. */
export function outlinePath(look: Look): string {
  const { half, ribs, stretch, forward, tail, cockpit } = look;
  const wide = cockpit === 'double' ? 0.42 : 0.36;
  const at = (x: number, y: number) => `${x.toFixed(2)} ${(-y).toFixed(2)}`;
  const area = (points: string[]) => `M${points.join('L')}Z`;
  const edge = (side: number, k: 1 | 2) => ribs.map((r) => at(side * r[0] * half, r[k] + forward * r[0]));
  const wings = [-1, 1].map((side) => area([...edge(side, 1), ...edge(side, 2).reverse()]));
  const body = `M${at(0, 3.1 * stretch)}C${at(wide, 2.9 * stretch)} ${at(wide, 1.4 * stretch)} ${at(wide * 0.9, 0.4 * stretch)}C${at(0.16, -0.8 * stretch)} ${at(0.12, -2 * stretch)} ${at(0.1, -4.2 * stretch)}L${at(-0.1, -4.2 * stretch)}C${at(-0.12, -2 * stretch)} ${at(-0.16, -0.8 * stretch)} ${at(-wide * 0.9, 0.4 * stretch)}C${at(-wide, 1.4 * stretch)} ${at(-wide, 2.9 * stretch)} ${at(0, 3.1 * stretch)}Z`;
  const [reach, front, back] = tail === 'T' ? [1.3, -3.6, -4.1] : [1.5, -3.35, -4.1];
  const elevator = area([at(-reach, front * stretch - 0.1), at(0, front * stretch), at(reach, front * stretch - 0.1), at(reach, back * stretch + 0.05), at(0, back * stretch), at(-reach, back * stretch + 0.05)]);
  return [...wings, body, elevator].join('');
}
