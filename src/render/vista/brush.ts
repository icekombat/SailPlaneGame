import type { Crest, Pane } from './pane';

/** Laub steht in runden, Nadelholz in spitzen Kronen. */
export type Tree = 'leaf' | 'fir' | 'pine' | 'birch' | 'dead';
const POINTED: ReadonlySet<Tree> = new Set(['fir', 'dead']);

const GREENS: Record<Tree, readonly [dark: string, mid: string, light: string]> = {
  leaf: ['#3f6b3c', '#54834a', '#83ad5c'],
  fir: ['#234838', '#2e5842', '#4d7a55'],
  pine: ['#345a42', '#446f4d', '#6b9560'],
  birch: ['#66904a', '#7ba656', '#a9cc72'],
  dead: ['#776f68', '#8d857b', '#aca398'],
};

/** Eine Reihe Kronen in einem Zug */
function crowns(t: Pane, kind: Tree, fill: string, list: readonly number[], size: number, scale: number, dx: number, dy: number): void {
  const { ctx } = t;
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < list.length; i += 3) {
    const r = list[i + 2] * scale;
    const x = list[i] + dx * list[i + 2];
    const y = list[i + 1] + dy * list[i + 2];
    if (POINTED.has(kind)) {
      ctx.moveTo(x - r * 0.62, y + size * 0.5);
      ctx.lineTo(x, y - r * 1.75);
      ctx.lineTo(x + r * 0.62, y + size * 0.5);
    } else {
      ctx.moveTo(x + r, y);
      ctx.ellipse(x, y, r, r * (kind === 'pine' ? 0.72 : 0.95), 0, 0, Math.PI * 2);
    }
  }
  ctx.fill();
}

export interface Wood {
  kind: Tree;
  /** Größe einer Krone */
  size: number;
  /** Steht an dieser Stelle Wald? `d` ist die Tiefe unter dem Kamm. */
  at(x: number, d: number): boolean;
  /** Mischwald: Anteil der zweiten Baumart */
  second?: Tree;
  share?: number;
  deepest?: number;
}

/** Wald, der den Hang bedeckt. Von oben nach unten gemalt, so steht jede Reihe vor der vorigen. */
export function wood(t: Pane, crest: Crest, w: Wood): void {
  const { size } = w;
  // In weiter Ferne genügen weniger und dafür einfachere Kronen.
  const far = t.haze > 0.36;
  const step = size * (far ? 1.3 : 1.15);
  const rise = size * (far ? 1.15 : 0.95);
  for (let row = 0, d = 0; d < (w.deepest ?? 400); row++, d += rise) {
    const groups: Record<string, number[]> = {};
    let any = false;
    for (let n = Math.floor(t.from / step) - 2; n <= Math.ceil(t.to / step) + 2; n++) {
      const id = n * 131 + row;
      const x = (n + 0.5 * (row % 2) + (t.rand(id, 0) - 0.5) * 0.7) * step;
      const h = crest(x);
      if (d > h + Math.min(t.down, SEEN) || !w.at(x, d)) continue;
      any = true;
      const shade = Math.min(2, Math.floor(t.rand(id, 1) * 1.6 + t.noise(x / 34 + row * 0.23, 2) * 1.5));
      const other = w.second && t.noise(x / 60 + row * 0.12, 3) * 0.7 + t.rand(id, 4) * 0.3 < (w.share ?? 0.4);
      (groups[`${other ? w.second : w.kind}:${shade}`] ??= []).push(x, -h + d - size * 0.2, size * (0.55 + 0.35 * t.rand(id, 5)));
    }
    if (!any && d > 200) break;
    for (const [key, list] of Object.entries(groups)) {
      const [kind, shade] = key.split(':') as [Tree, string];
      const greens = GREENS[kind];
      const n = Number(shade);
      if (!far) crowns(t, kind, t.tone(greens[0], 1, -0.02), list, size, 1, 0, 0.16);
      crowns(t, kind, t.tone(greens[n === 2 ? 1 : n], 1), list, size, far ? 1.08 : 0.86, 0.06, 0);
      if (POINTED.has(kind)) crowns(t, kind, t.tone(greens[n ? 2 : 1], 0.55), list, size, 0.55, 0.2, -0.1);
      else crowns(t, kind, t.tone(greens[n ? 2 : 1], 0.8), list, size, 0.45, 0.28, -0.3);
    }
  }
}

/** Tiefer unter der Grundlinie verdeckt auch aus größter Höhe die nächste Reihe alles. */
export const SEEN = 36;

/** Lichtung oder Wald, als weiche Flecken über den ganzen Hang */
export const patches = (t: Pane, share: number, wide: number, channel = 6) => (x: number, d: number) =>
  t.noise(x / wide + d / (wide * 0.55), channel) * 0.75 + t.noise(x / (wide * 0.31) - d / (wide * 0.2), channel + 1) * 0.25 < share;

export const FIELDS = {
  mixed: ['#a6c568', '#dcc678', '#8eb35a', '#c9b45e', '#b3cd74', '#9c8260', '#e0d060', '#97ba60'],
  meadow: ['#a2c667', '#93bb5d', '#b2d077', '#89b257', '#c3d47c'],
  marsh: ['#9cc566', '#8bb95e', '#aad072', '#7fb05a', '#e2d85e', '#93c063'],
  sandy: ['#d9c582', '#a9bf6c', '#c4a972', '#8fae5e', '#a68b66', '#e0cf8c'],
} as const;
export type Fields = keyof typeof FIELDS;

/**
 * Wie weit die Grenze Nummer `row` an der Stelle x aus der Reihe tanzt. Alle Grenzen
 * schwingen anders, so überlappen sich die Fluren statt als Bänder übereinanderzuliegen.
 */
export const swing = (t: Pane, row: number, x: number, deep: number) =>
  row ? (t.noise(x / 75 + row * 31.7, 30) - 0.5) * deep * 1.5 + (t.noise(x / 27 + row * 13.1, 31) - 0.5) * deep * 0.45 : 0;

/** Felder, die dem Hang folgen, mit geschwungenen Rainen dazwischen */
export function fields(t: Pane, crest: Crest, kind: Fields, wide: number, deep: number, from = 0, to = 200): void {
  const { ctx } = t;
  const list = FIELDS[kind];
  for (let row = 0, d = from; d < to; row++) {
    const thick = deep * (1 + row * 0.35);
    const next = d + thick;
    t.each(wide, wide * 2, (n) => {
      const id = n * 61 + row;
      const cut = (m: number) => m * wide + (t.rand(m * 61 + row, 10) - 0.5) * wide * 0.75;
      // Beide Nachbarn kennen die Schräge ihrer gemeinsamen Grenze.
      const lean = (m: number) => (t.rand(m * 61 + row, 13) - 0.5) * wide * 0.3;
      const [a, b] = [cut(n), cut(n + 1)];
      if (Math.min(crest(a), crest(b)) < -t.down) return;
      const steps = 7;
      const edge = (i: number, at: number, border: number, shift: number) => {
        const x = a + ((b - a) * i) / steps - at * 0.3 + shift;
        ctx.lineTo(x, -crest(x) + at + swing(t, border, x, deep));
      };
      const slide = (i: number) => lean(n) + ((lean(n + 1) - lean(n)) * i) / steps;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) edge(i, d, row, 0);
      for (let i = steps; i >= 0; i--) edge(i, next, row + 1, slide(i));
      const color = list[Math.floor(t.rand(id, 11) * list.length)];
      // Kein Feld gleicht dem anderen ganz.
      ctx.fillStyle = t.tone(color, 1, (t.rand(id, 14) - 0.6) * 0.09);
      ctx.fill();
      ctx.strokeStyle = t.tone('#63874a', 0.42);
      ctx.lineWidth = 0.6;
      ctx.stroke();
      // Bearbeitungsspuren
      if (t.rand(id, 12) > 0.4 || t.haze > 0.4) return;
      ctx.beginPath();
      for (let k = a + 3; k < b - 2; k += 3.5) {
        const x = k - d * 0.3;
        ctx.moveTo(x, -crest(x) + d + swing(t, row, x, deep));
        const low = k - next * 0.3 + lean(n);
        ctx.lineTo(low, -crest(low) + next + swing(t, row + 1, low, deep));
      }
      ctx.strokeStyle = t.tone('#7d8a48', 0.22);
      ctx.stroke();
    });
    d = next;
  }
}

/** Hecken und Baumzeilen auf den Feldgrenzen */
export function hedges(t: Pane, crest: Crest, d: number, size: number, share: number, kind: Tree = 'leaf'): void {
  wood(t, (x) => crest(x) - d, { kind, size, deepest: size * 0.6, at: (x) => t.noise(x / 46, 14 + Math.floor(d) % 5) < share });
}

/** Sonnenseite hell, Schattenseite bläulich. Dazu ziehen Wolkenschatten über das Land. */
export function relief(t: Pane, crest: Crest, strength: number, clouds = 0.5): void {
  const { ctx, p } = t;
  const wide = t.to - t.from;
  const step = 14;
  const flat = Math.min(1, p.tintAmount * 1.4);
  for (const side of [-1, 1]) {
    const g = ctx.createLinearGradient(t.from, 0, t.to, 0);
    for (let x = t.from; x <= t.to; x += step) {
      const slope = (crest(x + 24) - crest(x - 24)) / 48;
      const a = Math.min(1, Math.max(0, slope * side * 1.5)) * strength;
      // Steigt es nach rechts an, liegt der Hang von der Sonne abgewandt.
      g.addColorStop(Math.min(1, (x - t.from) / wide), side > 0 ? `rgba(24,40,78,${a * 0.55})` : `rgba(${p.sun[0] | 0},${p.sun[1] | 0},${p.sun[2] | 0},${a * (0.2 + flat * 0.4)})`);
    }
    ctx.fillStyle = g;
    t.under(crest);
    ctx.fill();
  }
  if (!clouds) return;
  ctx.save();
  t.under(crest);
  ctx.clip();
  t.each(170, 120, (n, x) => {
    if (t.rand(n, 16) > clouds) return;
    const cx = x + 90 * t.rand(n, 17);
    const r = 45 + 50 * t.rand(n, 18);
    const cy = -crest(cx) + 14 + 40 * t.rand(n, 19);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(r, r * 0.3);
    const g = ctx.createRadialGradient(0, 0, 0.2, 0, 0, 1);
    g.addColorStop(0, `rgba(20,42,66,${0.26 * (1 - flat)})`);
    g.addColorStop(1, 'rgba(20,42,66,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  });
  ctx.restore();
}

/** Luft, die sich am Fuß der Reihe sammelt */
export function mist(t: Pane, height: number, amount: number): void {
  const { ctx, p } = t;
  const [r, g, b] = p.skyLow;
  const fade = ctx.createLinearGradient(0, -height, 0, 0);
  fade.addColorStop(0, `rgba(${r | 0},${g | 0},${b | 0},0)`);
  fade.addColorStop(1, `rgba(${r | 0},${g | 0},${b | 0},${Math.min(0.85, amount * (1 + 1.6 * p.mist) + 0.2 * p.mist)})`);
  ctx.save();
  // Nur wo schon etwas steht, der Himmel dahinter bleibt frei.
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = fade;
  ctx.fillRect(t.from, -height, t.to - t.from, height + t.down);
  ctx.restore();
}

export function rim(t: Pane, crest: Crest, alpha: number): void {
  const { ctx, p } = t;
  ctx.strokeStyle = `rgba(${p.sun[0] | 0},${p.sun[1] | 0},${p.sun[2] | 0},${alpha})`;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (let x = t.from - 3; x <= t.to + 3; x += 3) ctx.lineTo(x, -crest(x));
  ctx.stroke();
}

/** Wasserfläche mit Himmelslicht, Ufer und Glitzern */
export function lake(t: Pane, x: number, y: number, half: number, deep: number, id: number): void {
  const { ctx, p } = t;
  const edge = (grow: number) => {
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const r = 0.86 + 0.2 * t.rand(id * 32 + (i % 28), 20) + grow;
      ctx.lineTo(x + Math.cos(a) * half * r - Math.sin(a) * deep * 0.6, y + Math.sin(a) * deep * r);
    }
    ctx.fill();
  };
  ctx.fillStyle = t.tone('#58824c');
  edge(0.09);
  const g = ctx.createLinearGradient(0, y - deep, 0, y + deep);
  g.addColorStop(0, t.tone('#b9d8e2', 1, -0.05));
  g.addColorStop(1, t.tone('#5f9cba', 1, -0.05));
  ctx.fillStyle = g;
  edge(0);
  ctx.strokeStyle = `rgba(${p.sun[0] | 0},${p.sun[1] | 0},${p.sun[2] | 0},0.75)`;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let i = 0; i < half / 3; i++) {
    const v = t.rand(id * 32 + i, 21) * 1.5 - 0.75;
    const u = (t.rand(id * 32 + i, 22) * 1.6 - 0.8) * Math.sqrt(1 - v * v);
    ctx.moveTo(x + u * half, y + v * deep);
    ctx.lineTo(x + u * half + 3 + 5 * t.rand(id * 32 + i, 23), y + v * deep);
  }
  ctx.stroke();
}

export function sail(t: Pane, x: number, y: number, h: number): void {
  t.poly(t.tone('#fdfdfa', 1, -0.1), [[x, y - h], [x + h * 0.5, y - h * 0.16], [x, y - h * 0.16]]);
  t.poly(t.tone('#dfe6ea', 1, -0.1), [[x - h * 0.06, y - h * 0.86], [x - h * 0.34, y - h * 0.16], [x - h * 0.06, y - h * 0.16]]);
  t.box(t.tone('#6b4a38'), x - h * 0.36, y - h * 0.12, h * 0.8, h * 0.12);
}
