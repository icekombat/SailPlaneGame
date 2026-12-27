import { TUNING } from '../config/tuning';
import type { Airfield, World } from '../world/world';
import { paintField, PLOT, type Painted } from './airfield-art';
import { lookFor, variantOf, type Variant } from './airfield-looks';
import type { Camera } from './camera';
import { drawGlow } from './decor';
import { lit, type Palette } from './palette';

/*
 * Die Flugplätze: helle Bahn mit Markierungen, dahinter Halle, Vereinsheim und alles, was dazu
 * gehört. Die Gebäude werden je Platz einmal gemalt und wiederverwendet, nur Bahn, Fahnen,
 * Menschen und Lichter kommen in jedem Bild neu.
 */

type Ctx = CanvasRenderingContext2D;

/** Die Winde steht dort, wohin beim Start das Seil läuft. */
export const WINCH = TUNING.world.startX + TUNING.launch.length * 1.35;

const names = new WeakMap<World, (index: number) => string>();
/** Eigene Namen für die Schilder, zum Beispiel die der Reise. */
export function nameFields(world: World, name: (index: number) => string): void {
  names.set(world, name);
}
export const fieldName = (world: World, index: number): string => names.get(world)?.(index) ?? (index ? `Platz ${index}` : 'Start');

const cheers = new WeakMap<World, number>();
/** Nach einer weichen Landung bei x winkt jemand. */
export function cheer(world: World, x: number): void {
  cheers.set(world, x);
}

/** Bildpunkte je Meter der Gebäude. Sie sind viel größer als im Gelände, sonst sähe man nichts. */
export const sizeOf = (cam: { scale: number; ui: number }) => 6.4 * cam.scale + 2.6 * cam.ui;

/** Mitte der Gebäude. Am Startplatz und bei den anderen etwas versetzt. */
export const centreOf = (field: Airfield, v: Variant) => field.x + v.shift * field.halfLength;

interface Sprite extends Painted {
  key: string;
  canvas: HTMLCanvasElement;
  /** Bildpunkte der Leinwand je Meter */
  px: number;
}

const sprites = new WeakMap<World, Map<number, Sprite>>();

/** Das Licht in groben Stufen, damit nicht ständig neu gemalt wird */
const lightKey = (p: Palette) => `${Math.round(p.tintAmount * 50)},${p.tint.map((c) => Math.round(c / 12))}`;

function spriteOf(world: World, field: Airfield, v: Variant, p: Palette, pixels: number): Sprite {
  let known = sprites.get(world);
  if (!known) sprites.set(world, (known = new Map()));
  // In Stufen, die Kamera zoomt stetig.
  const px = Math.ceil(pixels * 2) / 2;
  const region = world.regionAt(field.x).id;
  const key = `${px}|${lightKey(p)}|${region}`;
  let sprite = known.get(field.index);
  if (sprite?.key === key) return sprite;
  const canvas = sprite?.canvas ?? document.createElement('canvas');
  canvas.width = Math.ceil(PLOT.half * 2 * px);
  canvas.height = Math.ceil((PLOT.up + PLOT.down) * px);
  const ctx = canvas.getContext('2d')!;
  const painted = paintField(ctx, px, p, lookFor(region), v, region, field.index === 0);
  if (known.size > 6) known.clear();
  known.set(field.index, (sprite = { ...painted, key, canvas, px }));
  return sprite;
}

/** Wie dunkel es ist, 0..1 */
const duskOf = (p: Palette) => Math.min(1, Math.max(0, (p.tintAmount - 0.24) / 0.26));

function runway(ctx: Ctx, cam: Camera, p: Palette, field: Airfield, y: number, B: number): void {
  const x0 = cam.sx(field.x - field.halfLength);
  const x1 = cam.sx(field.x + field.halfLength);
  const depth = Math.max(9, B * 3.6);
  const lean = depth * 0.6;
  /** Fläche zwischen zwei Stellen, t0 und t1 von der hinteren zur vorderen Kante */
  const patch = (a: number, b: number, t0 = 0, t1 = 1) => {
    ctx.moveTo(a - lean * t0, y - 1 + (depth + 1) * t0);
    ctx.lineTo(b - lean * t0, y - 1 + (depth + 1) * t0);
    ctx.lineTo(b - lean * t1, y - 1 + (depth + 1) * t1);
    ctx.lineTo(a - lean * t1, y - 1 + (depth + 1) * t1);
    ctx.closePath();
  };
  const fill = (color: string, draw: () => void) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    draw();
    ctx.fill();
  };
  // Dunkler Saum, damit sich die Bahn von Feld und Wiese abhebt
  fill(lit('#4f7a37', p), () => patch(x0 - 3, x1 + 3, -0.02, 1.16));
  fill(lit('#b9e57e', p), () => patch(x0, x1));
  fill(lit('#d6f29c', p, 0.75), () => {
    const stripes = 16;
    for (let i = 0; i < stripes; i += 2) patch(x0 + ((x1 - x0) * i) / stripes, x0 + ((x1 - x0) * (i + 1)) / stripes);
  });
  const white = lit('#ffffff', p);
  fill(white, () => {
    // Randmarken und die Schwellen an beiden Enden
    const marks = 14;
    const long = Math.max(3, B * 3.2);
    for (let i = 0; i <= marks; i++) {
      const mx = x0 + ((x1 - x0 - long) * i) / marks;
      patch(mx, mx + long, 0, 0.14);
      patch(mx, mx + long, 0.86, 1);
    }
    for (const [at, k] of [[x0, 1], [x1, -1]] as const) {
      for (let i = 0; i < 3; i++) patch(at + k * B * 1.2, at + k * B * 9, 0.2 + i * 0.24, 0.32 + i * 0.24);
    }
    // Landezeichen: ein T, quer am Aufsetzpunkt
    const t = x0 + (x1 - x0) * 0.14;
    patch(t, t + B * 1.6, 0.22, 0.78);
    patch(t + B * 1.6, t + B * 7, 0.42, 0.58);
  });
}

function lights(ctx: Ctx, cam: Camera, p: Palette, field: Airfield, y: number, B: number): void {
  const dusk = duskOf(p);
  if (dusk <= 0) return;
  const depth = Math.max(9, B * 3.6);
  const count = 12;
  for (let i = 0; i <= count; i++) {
    const x = cam.sx(field.x - field.halfLength + (field.halfLength * 2 * i) / count) - depth * 0.55;
    const colour = i === 0 ? '#8dffa0' : i === count ? '#ff8a70' : '#fff1bd';
    drawGlow(ctx, x, y + depth * 0.92, B * 3, 0.85 * dusk);
    ctx.fillStyle = colour;
    ctx.fillRect(x - B * 0.35, y + depth * 0.92 - B * 0.3, B * 0.7, B * 0.6);
  }
}

/** Fahne am hohen Mast: daran findet man den Platz schon von Weitem. */
function mast(ctx: Ctx, p: Palette, x: number, y: number, B: number, clock: number): void {
  const high = 19 * B;
  ctx.fillStyle = lit('#f4f6f7', p);
  ctx.fillRect(x - Math.max(0.8, B * 0.18), y - high, Math.max(1.6, B * 0.36), high);
  const wave = (t: number) => Math.sin(clock * 4 - t * 5) * 0.6 * t * B;
  const colours = ['#f7f4e8', '#e8662d', '#24506f'];
  colours.forEach((colour, row) => {
    ctx.fillStyle = lit(colour, p, 1);
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) ctx.lineTo(x + (i / 6) * 7.5 * B, y - high + row * 1.45 * B + wave(i / 6));
    for (let i = 6; i >= 0; i--) ctx.lineTo(x + (i / 6) * 7.5 * B, y - high + (row + 1) * 1.45 * B + wave(i / 6));
    ctx.fill();
  });
  ctx.fillStyle = lit('#ffd36b', p);
  ctx.beginPath();
  ctx.arc(x, y - high, B * 0.6, 0, Math.PI * 2);
  ctx.fill();
}

function windsock(ctx: Ctx, p: Palette, x: number, y: number, B: number, clock: number): void {
  const high = 9 * B;
  ctx.fillStyle = lit('#eef1f2', p);
  ctx.fillRect(x - Math.max(0.7, B * 0.14), y - high, Math.max(1.4, B * 0.28), high);
  const at = (t: number) => ({ x: x + t * 5.6 * B, y: y - high + t * t * B * 1.4 + Math.sin(clock * 5 - t * 4) * 0.25 * t * B, half: (1 - t * 0.55) * B });
  for (let i = 0; i < 5; i++) {
    const a = at(i / 5);
    const b = at((i + 1) / 5);
    ctx.fillStyle = lit(i % 2 ? '#ffffff' : '#ef6a35', p);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y - a.half);
    ctx.lineTo(b.x, b.y - b.half);
    ctx.lineTo(b.x, b.y + b.half);
    ctx.lineTo(a.x, a.y + a.half);
    ctx.fill();
  }
}

/** Die Seilwinde auf ihrem Lastwagen, die Trommel zur Bahn gerichtet */
function winch(ctx: Ctx, p: Palette, x: number, y: number, B: number): void {
  const rect = (colour: string, a: number, b: number, w: number, h: number) => {
    ctx.fillStyle = lit(colour, p);
    ctx.fillRect(x + a * B, y - (b + h) * B, w * B, h * B);
  };
  rect('#e0a02f', -0.6, 0.6, 6.4, 1.5);
  rect('#e0a02f', 3.6, 2.1, 2.2, 1.7);
  rect('#bfe0f0', 4.2, 2.6, 1.6, 0.8);
  rect('#4b5860', -0.2, 2.1, 0.35, 2);
  ctx.fillStyle = lit('#56646d', p);
  ctx.beginPath();
  ctx.arc(x + 1.6 * B, y - 2.6 * B, 1.3 * B, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = lit('#c5ced3', p);
  ctx.beginPath();
  ctx.arc(x + 1.6 * B, y - 2.6 * B, 0.45 * B, 0, Math.PI * 2);
  ctx.fill();
  for (const a of [0.6, 4.6]) {
    ctx.fillStyle = lit('#20262b', p);
    ctx.beginPath();
    ctx.arc(x + a * B, y - 0.7 * B, 0.75 * B, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Hemd und Hose der Leute am Platz */
const DRESSES = [['#e8662d', '#33475a'], ['#f4f1e6', '#5d6f5a'], ['#3f7fae', '#3b4149'], ['#ffd36b', '#41566b']] as const;

/** Ein Mensch mit den Füßen bei (x, y). Etwas größer als die Häuser, sonst wäre er ein Punkt. */
function person(ctx: Ctx, p: Palette, x: number, y: number, B: number, n: number, wave: number | undefined): void {
  const [shirt, trousers] = DRESSES[n % DRESSES.length];
  const k = B * 1.6;
  const face = n % 2 ? -1 : 1;
  const line = (colour: string, wide: number, ax: number, ay: number, bx: number, by: number) => {
    ctx.strokeStyle = lit(colour, p);
    ctx.lineWidth = wide * k;
    ctx.beginPath();
    ctx.moveTo(x + ax * k * face, y - ay * k);
    ctx.lineTo(x + bx * k * face, y - by * k);
    ctx.stroke();
  };
  line(trousers, 0.17, -0.12, 0, -0.04, 0.85);
  line(trousers, 0.17, 0.13, 0, 0.05, 0.85);
  line(shirt, 0.4, 0, 0.8, 0, 1.4);
  // Der vordere Arm hängt oder winkt.
  if (wave === undefined) line(shirt, 0.13, 0.18, 1.33, 0.26, 0.9);
  else {
    line(shirt, 0.13, 0.16, 1.32, 0.45, 1.5);
    line('#e2ae84', 0.11, 0.45, 1.5, 0.45 + 0.18 * wave, 1.95);
  }
  ctx.fillStyle = lit(n % 3 ? '#e2ae84' : '#f2e6c4', p);
  ctx.beginPath();
  ctx.arc(x, y - 1.66 * k, 0.19 * k, 0, Math.PI * 2);
  ctx.fill();
}

/** Schild mit dem Namen des Platzes */
function sign(ctx: Ctx, p: Palette, text: string, x: number, y: number, B: number, ui: number): void {
  const size = Math.max(10 * Math.max(0.85, ui), B * 1.9);
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + size * 0.8;
  const top = y - size * 0.68;
  ctx.fillStyle = lit('#24506f', p);
  ctx.fillRect(x - w / 2 - 1.5, top - 1.5, w + 3, size * 1.35 + 3);
  ctx.fillStyle = lit('#fdfaf0', p, 1);
  ctx.fillRect(x - w / 2, top, w, size * 1.35);
  ctx.fillStyle = '#1d2f3d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, top + size * 0.72);
}

function airfield(ctx: Ctx, cam: Camera, world: World, p: Palette, field: Airfield, clock: number): void {
  const y = cam.sy(world.heightAt(field.x));
  const B = sizeOf(cam);
  const v = variantOf(world.seed, field.index);
  const ratio = ctx.canvas.width / cam.width;
  const sprite = spriteOf(world, field, v, p, B * ratio);
  const centre = cam.sx(centreOf(field, v));
  const at = (metres: number) => centre + metres * B;

  runway(ctx, cam, p, field, y, B);
  ctx.drawImage(sprite.canvas, centre - PLOT.half * B, y - PLOT.up * B, (sprite.canvas.width / sprite.px) * B, (sprite.canvas.height / sprite.px) * B);

  const dusk = duskOf(p);
  if (dusk > 0) for (const [x, up] of sprite.lamps) drawGlow(ctx, at(x), y - up * B, B * 2.6, 0.55 * dusk);

  mast(ctx, p, at(sprite.mast), y, B, clock);
  windsock(ctx, p, cam.sx(field.x - field.halfLength * 0.9), y, B, clock);
  winch(ctx, p, field.index === 0 ? cam.sx(WINCH) : cam.sx(field.x + field.halfLength * 0.82), y, B);

  const landed = cheers.get(world);
  const here = landed !== undefined && Math.abs(landed - field.x) <= field.halfLength;
  sprite.people.forEach((x, i) => person(ctx, p, at(x), y, B, i, here ? Math.sin(clock * 9 + i * 2) : i === 2 ? Math.sin(clock * 3) * 0.4 : undefined));
  // Einer läuft bis an den Bahnrand, dorthin, wo man ausrollt.
  if (here) person(ctx, p, cam.sx(Math.min(field.x + field.halfLength, landed + 230)), y, B * 1.25, 3, Math.sin(clock * 10));

  // Am gemalten Startplatz hängt nur ein Schild, wenn der Ort einen Namen hat.
  if (field.index || names.has(world)) sign(ctx, p, fieldName(world, field.index), at(sprite.sign), y - 6 * B, B, cam.ui);
  lights(ctx, cam, p, field, y, B);
}

/** Alle Plätze im Bild, vor der Landschaft und hinter den Bäumen am Rand */
export function drawAirfields(ctx: Ctx, cam: Camera, world: World, p: Palette, clock: number): void {
  const spacing = TUNING.world.airfieldSpacing;
  for (let n = Math.max(0, Math.floor(cam.left / spacing) - 1); n <= Math.ceil(cam.right / spacing) + 1; n++) {
    const field = world.airfield(n);
    // Die Gebäude ragen am Handy etwas über die Bahn hinaus.
    if (field.x + field.halfLength > cam.left - 500 && field.x - field.halfLength < cam.right + 500) airfield(ctx, cam, world, p, field, clock);
  }
}
