import { ALL_SIGHTS, type SightId } from '../../config/sights';
import { paintSight } from '../sights';
import type { StageId } from '../../tour/stages';
import { rnd, Stage, type V2 } from './stage';

/** Was man erlebt hat und dem Platz ansieht */
export interface Memories {
  /** Entdeckte Wahrzeichen, als Fotos auf der Schautafel */
  sights: readonly string[];
  /** Geschaffte Etappen des Deutschlandflugs, als Aufkleber auf dem Anhänger */
  stages: readonly StageId[];
  /** Erste Abzeichen: Blumenkübel auf der Terrasse */
  tubs: boolean;
  /** Ein großer Flug: Pokal im Fenster */
  trophy: boolean;
  /** Alleinflug: Disteln an der Tür */
  thistles: boolean;
}

export const NOTHING: Memories = { sights: [], stages: [], tubs: false, trophy: false, thistles: false };

/** Ab so vielen Abzeichen blüht die Terrasse, ab so vielen Punkten steht der Pokal. */
export const TUB_BADGES = 3;
export const TROPHY_POINTS = 1000;

/** Fläche der Schautafel für die Fotos, in Metern */
export const WALL = { width: 5.6, height: 2.2 };
/** Unterkante der Tafel */
const LOW = 0.55;
/** So viele Rahmen hängen mindestens da, leere sind blass. */
const FRAMES = 8;
/** Breite zu Höhe eines Fotos */
const ASPECT = 1.25;

export interface Slot {
  /** Mitte, gemessen von links oben */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Schief aufgehängt */
  tilt: number;
}

/** Ordnet die Fotos in Reihen an, so groß wie möglich. */
export function arrange(count: number, width = WALL.width, height = WALL.height): Slot[] {
  const n = Math.max(count, FRAMES);
  let best = { cols: 1, rows: n, cell: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cell = Math.min(width / cols / ASPECT, height / rows);
    if (cell > best.cell) best = { cols, rows, cell };
  }
  const { cols, rows } = best;
  // Zellen höchstens etwas breiter als ein Foto, sonst hängen sie verloren.
  const cw = Math.min(width / cols, best.cell * ASPECT * 1.2);
  const ch = height / rows;
  const h = best.cell * 0.84;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    return {
      x: width / 2 + (i - row * cols - (inRow - 1) / 2) * cw,
      y: (row + 0.5) * ch,
      w: h * ASPECT,
      h,
      tilt: (rnd(i, 200) - 0.5) * 0.11,
    };
  });
}

const boardSize = () => ({ half: WALL.width / 2 + 0.2, high: LOW + WALL.height + 0.24 });

/** Die Tafel steht vor den Leinen des Mastes und kommt deshalb als eigenes Bild darüber. */
export class PhotoBoard {
  private canvas: HTMLCanvasElement | null = null;
  private left = 0;
  private top = 0;
  private ratio = 1;

  paint(s: Stage, x: number, z: number, seen: readonly string[], ratio: number): void {
    const { half, high } = boardSize();
    // Platz auch für Dach und Schlagschatten, auf ganze Bildpunkte gerundet
    const [x0, y0] = s.at(x - half - 2.6, high + 0.5, z);
    const [x1] = s.at(x + half + 0.6, 0, z);
    const [, y1] = s.at(x, 0, z - 1.8);
    this.ratio = ratio;
    this.left = Math.floor(x0 * ratio) / ratio;
    this.top = Math.floor(y0 * ratio) / ratio;
    this.canvas ??= document.createElement('canvas');
    this.canvas.width = Math.ceil((x1 - this.left) * ratio);
    this.canvas.height = Math.ceil((y1 - this.top) * ratio);
    const c = this.canvas.getContext('2d')!;
    c.setTransform(ratio, 0, 0, ratio, -this.left * ratio, -this.top * ratio);
    drawPhotoBoard(new Stage(c, s.eye, s.p), x, z, seen);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.canvas) ctx.drawImage(this.canvas, this.left, this.top, this.canvas.width / this.ratio, this.canvas.height / this.ratio);
  }
}

/** Schautafel am Vereinsheim mit Fotos der Wahrzeichen, die man gesehen hat */
function drawPhotoBoard(s: Stage, x: number, z: number, seen: readonly string[]): void {
  const { ctx } = s;
  const { half, high } = boardSize();
  const low = LOW;
  s.cast([[x - half, low, z], [x + half, low, z], [x - half, high, z], [x + half, high, z], [x - half + 0.2, 0, z], [x + half - 0.2, 0, z]], 0.24);
  for (const k of [-1, 1]) {
    s.contact(x + k * (half - 0.25), z, 0.3, 0.1, 0.4);
    s.line(s.c('#7d5633'), 0.16, [x + k * (half - 0.25), 0, z], [x + k * (half - 0.25), high, z]);
  }
  s.wall(s.c('#8f6238'), x - half, x + half, low, high, z - 0.02);
  s.wall(s.shade([x, high, z], [x, low, z], s.c('#d2a976'), s.c('#b98d5c')), x - half + 0.12, x + half - 0.12, low + 0.1, high - 0.1, z - 0.03);
  // Schmales Dach wie bei der Aufgabentafel
  s.fill(s.c('#a44a30'), [x - half - 0.2, high - 0.02, z - 0.12], [x + half + 0.2, high - 0.02, z - 0.12], [x + half + 0.05, high + 0.28, z + 0.1], [x - half - 0.05, high + 0.28, z + 0.1]);
  s.line(s.rim(0.7), 0.04, [x - half, high + 0.29, z + 0.1], [x + half, high + 0.29, z + 0.1]);

  const k = s.scale(z);
  const [left, top] = s.at(x - WALL.width / 2, high - 0.12, z);
  const photos = ALL_SIGHTS.filter((sight) => seen.includes(sight.id));
  arrange(photos.length).forEach((slot, i) => {
    ctx.save();
    ctx.translate(left + slot.x * k, top + slot.y * k);
    ctx.rotate(slot.tilt);
    photo(s, slot.w * k, slot.h * k, photos[i]?.id);
    ctx.restore();
  });
}

/** Ein gerahmtes Foto um den Ursprung, ohne Wahrzeichen nur ein blasser Rahmen am Nagel */
function photo(s: Stage, w: number, h: number, id?: SightId): void {
  const { ctx } = s;
  const edge = Math.max(1, h * 0.09);
  if (id) {
    ctx.fillStyle = 'rgba(40,22,8,0.3)';
    ctx.fillRect(-w / 2 - edge * 0.5, -h / 2 + edge * 0.7, w, h);
    ctx.fillStyle = s.c('#fffaf0');
    ctx.fillRect(-w / 2, -h / 2, w, h);
    const [pw, ph] = [w - 2 * edge, h - 2 * edge];
    ctx.save();
    ctx.beginPath();
    ctx.rect(-pw / 2, -ph / 2, pw, ph);
    ctx.clip();
    ctx.fillStyle = s.c('#a9d3ee');
    ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
    ctx.fillStyle = s.c('#86ad58');
    ctx.fillRect(-pw / 2, ph * 0.32, pw, ph * 0.18);
    ctx.translate(0, ph * 0.36);
    const unit = Math.min(ph * 0.84, pw / 1.7);
    ctx.scale(unit, unit);
    paintSight(ctx, id, s.c);
    ctx.restore();
  } else {
    ctx.fillStyle = s.c('#fff6e0', 0.28);
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = s.c('#fffaf0', 0.65);
    ctx.lineWidth = Math.max(0.7, edge * 0.7);
    ctx.strokeRect(-w / 2, -h / 2, w, h);
  }
  ctx.fillStyle = s.c(id ? '#d9402c' : '#6d4a2b');
  ctx.beginPath();
  ctx.arc(0, -h / 2 + edge * 0.4, Math.max(0.8, edge * 0.65), 0, Math.PI * 2);
  ctx.fill();
}

/** Je Etappe eine Farbe und ein Zeichen, in der Reihenfolge der Reise */
const STICKERS: Readonly<Record<StageId, readonly [color: string, ...motif: V2[][]]>> = {
  // Wellen, See, Heide, Hermann, Felsen, Möwe, Burg, Tanne, Berge; dazu Kiefer, Hexenhut und Vulkan
  nordholz: ['#2f86b8', [[-0.7, 0], [-0.35, -0.3], [0, 0], [0.35, -0.3], [0.7, 0], [0.35, 0.05], [0, 0.35], [-0.35, 0.05]]],
  waren: ['#1f9e94', [[0, -0.65], [0.45, 0.1], [0.28, 0.5], [-0.28, 0.5], [-0.45, 0.1]]],
  uelzen: ['#9a5aa8', [[0, -0.65], [0.2, -0.2], [0.65, 0], [0.2, 0.2], [0, 0.65], [-0.2, 0.2], [-0.65, 0], [-0.2, -0.2]]],
  oerlinghausen: ['#4f8a3c', [[-0.12, 0.6], [-0.12, 0], [-0.4, -0.55], [-0.1, -0.2], [0, -0.65], [0.3, -0.2], [0.12, 0], [0.12, 0.6]]],
  pirna: ['#c98a3a', [[-0.55, 0.55], [-0.4, -0.45], [-0.12, -0.35], [-0.08, 0.55]], [[0.08, 0.55], [0.18, -0.65], [0.46, -0.55], [0.55, 0.55]]],
  wasserkuppe: ['#e8662d', [[-0.75, 0.05], [-0.3, -0.35], [0, 0], [0.3, -0.35], [0.75, 0.05], [0.3, -0.1], [0, 0.35], [-0.3, -0.1]]],
  hahnweide: ['#d9402c', [[-0.55, 0.5], [-0.55, -0.55], [-0.25, -0.55], [-0.25, -0.2], [0.25, -0.2], [0.25, -0.55], [0.55, -0.55], [0.55, 0.5]]],
  winzeln: ['#2c6650', [[0, -0.7], [0.5, 0.1], [0.2, 0.1], [0.6, 0.55], [-0.6, 0.55], [-0.2, 0.1], [-0.5, 0.1]]],
  unterwoessen: ['#3d5a9c', [[-0.75, 0.45], [-0.25, -0.45], [0, 0], [0.25, -0.6], [0.75, 0.45]]],
  luesse: ['#b5792c', [[-0.6, -0.2], [-0.35, -0.55], [0.3, -0.6], [0.65, -0.3], [0.35, -0.1], [0.08, -0.15], [0.14, 0.65], [-0.1, 0.65], [-0.06, -0.12], [-0.3, -0.08]]],
  ballenstedt: ['#4b4668', [[-0.7, 0.5], [-0.28, 0.25], [0.05, -0.65], [0.5, -0.4], [0.18, -0.3], [0.32, 0.25], [0.7, 0.5]]],
  daun: ['#a6452f', [[-0.75, 0.5], [-0.28, -0.3], [-0.1, -0.05], [0.1, -0.05], [0.28, -0.3], [0.75, 0.5]], [[-0.07, -0.25], [-0.2, -0.6], [0.02, -0.5], [0.18, -0.72], [0.1, -0.25]]],
};

/** Aufkleber auf dem Anhänger an derselben Stelle wie `drawTrailer` */
export function drawStickers(s: Stage, x: number, z: number, stages: readonly StageId[]): void {
  const { ctx } = s;
  const k = s.scale(z);
  const [px, py] = s.at(x, 0, z);
  stages.forEach((id, i) => {
    const [color, ...motif] = STICKERS[id];
    // Wer viele Wege geflogen ist, klebt enger und in zwei Reihen.
    const full = stages.length > 9;
    const along = 0.95 + i * (full ? 6.1 / (stages.length - 1) : 0.76);
    // Dem Rücken des Anhängers folgend, abwechselnd etwas höher
    const high = (full ? 0.92 : 0.99) + 0.3 * Math.min(1, along / 6) + (i % 2 ? 1 : -1) * (full ? 0.19 : 0.045);
    const r = k * (full ? 0.27 : 0.33);
    ctx.save();
    ctx.translate(px + along * k, py - high * k);
    ctx.rotate((rnd(i, 201) - 0.5) * 0.45);
    ctx.beginPath();
    if (i % 3 === 0) ctx.arc(0, 0, r, 0, Math.PI * 2);
    else if (i % 3 === 1) ctx.roundRect(-r * 0.95, -r * 0.9, r * 1.9, r * 1.8, r * 0.35);
    else ctx.ellipse(0, 0, r * 1.12, r * 0.86, 0, 0, Math.PI * 2);
    ctx.fillStyle = s.c(color);
    ctx.fill();
    ctx.strokeStyle = s.c('#ffffff');
    ctx.lineWidth = Math.max(0.7, r * 0.17);
    ctx.stroke();
    ctx.fillStyle = s.c('#fffdf2');
    for (const points of motif) {
      s.path(points.map(([a, b]) => [a * r, b * r] as const));
      ctx.fill();
    }
    ctx.restore();
  });
}

/** Kleine Meilensteine am Vereinsheim, Maße wie in `drawClubhouse` */
export function drawKeepsakes(s: Stage, x: number, z: number, got: Memories): void {
  if (got.trophy) trophy(s, x + 2.35, 1.14, z - 0.1);
  if (got.thistles) thistles(s, x + 8.75, 1.25, z - 0.1);
  if (got.tubs) for (const [dx, dz] of [[10.5, -1.2], [11.2, -3.9]] as const) tub(s, x + dx, z + dz);
}

function trophy(s: Stage, x: number, y: number, z: number): void {
  const { ctx } = s;
  const k = s.scale(z);
  const [px, py] = s.at(x, y, z);
  const at = (a: number, b: number): V2 => [px + a * k, py - b * k];
  const part = (color: string, ...points: V2[]) => {
    s.path(points.map(([a, b]) => at(a, b)));
    ctx.fillStyle = s.c(color);
    ctx.fill();
  };
  part('#6d4a2b', [-0.24, 0], [0.24, 0], [0.2, 0.14], [-0.2, 0.14]);
  part('#e2a92c', [-0.14, 0.14], [0.14, 0.14], [0.05, 0.24], [0.05, 0.36], [-0.05, 0.36], [-0.05, 0.24]);
  part('#ffc93c', [-0.27, 0.85], [0.27, 0.85], [0.2, 0.52], [0.07, 0.35], [-0.07, 0.35], [-0.2, 0.52]);
  part('#ffe58a', [0.07, 0.8], [0.19, 0.8], [0.13, 0.54], [0.05, 0.47]);
  ctx.strokeStyle = s.c('#ffc93c');
  ctx.lineWidth = Math.max(0.8, k * 0.055);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(...at(side * 0.25, 0.79));
    ctx.bezierCurveTo(...at(side * 0.5, 0.8), ...at(side * 0.43, 0.52), ...at(side * 0.16, 0.5));
    ctx.stroke();
  }
}

/** Disteln gehören nach dem ersten Alleinflug dazu, hier als Strauß an der Tür. */
function thistles(s: Stage, x: number, y: number, z: number): void {
  const { ctx } = s;
  const k = s.scale(z);
  const [px, py] = s.at(x, y, z);
  const at = (a: number, b: number): V2 => [px + a * k, py - b * k];
  const heads: V2[] = [[-0.4, 0.78], [-0.14, 1.04], [0.18, 0.94], [0.42, 0.68], [0.04, 0.7]];
  ctx.strokeStyle = s.c('#4f7a3a');
  ctx.lineWidth = Math.max(0.8, k * 0.07);
  for (const [a, b] of heads) {
    ctx.beginPath();
    ctx.moveTo(...at(-a * 0.35, -0.12));
    ctx.quadraticCurveTo(...at(0, 0.3), ...at(a, b));
    ctx.stroke();
  }
  for (const [a, b] of heads) {
    ctx.fillStyle = s.c('#5f9440');
    s.path([at(a - 0.14, b - 0.02), at(a + 0.14, b - 0.02), at(a, b - 0.22)]);
    ctx.fill();
    ctx.fillStyle = s.c('#b04fb8');
    s.path([at(a - 0.15, b + 0.2), at(a - 0.07, b + 0.14), at(a, b + 0.25), at(a + 0.07, b + 0.14), at(a + 0.15, b + 0.2), at(a + 0.1, b - 0.02), at(a - 0.1, b - 0.02)]);
    ctx.fill();
  }
  // Rotes Band
  ctx.fillStyle = s.c('#d9402c');
  s.path([at(-0.14, 0.24), at(0.14, 0.24), at(0.12, 0.1), at(0.24, -0.2), at(0.08, -0.14), at(0, 0.08), at(-0.08, -0.14), at(-0.24, -0.2), at(-0.12, 0.1)]);
  ctx.fill();
}

function tub(s: Stage, x: number, z: number): void {
  const { ctx } = s;
  const k = s.scale(z);
  s.contact(x, z, 0.65, 0.2, 0.4);
  const [px, py] = s.at(x, 0.14, z);
  const at = (a: number, b: number): V2 => [px + a * k, py - b * k];
  s.path([at(-0.38, 0), at(0.38, 0), at(0.48, 0.55), at(-0.48, 0.55)]);
  ctx.fillStyle = s.c('#9a6a3e');
  ctx.fill();
  ctx.fillStyle = s.c('#5b6a74');
  ctx.fillRect(px - k * 0.45, py - k * 0.38, k * 0.9, k * 0.08);
  for (let i = 0; i < 16; i++) {
    const [a, b] = [(rnd(i, 202) - 0.5) * 0.95, 0.56 + rnd(i, 203) * 0.45 * (i < 8 ? 0.5 : 1)];
    ctx.fillStyle = s.c(i < 7 ? '#4f8a3c' : ['#ffd36b', '#d8402c', '#ffffff'][i % 3]);
    ctx.beginPath();
    ctx.arc(...at(a, b), k * (i < 7 ? 0.2 : 0.12), 0, Math.PI * 2);
    ctx.fill();
  }
}
