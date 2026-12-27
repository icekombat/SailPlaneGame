import { clamp, smoothstep } from '../core/math';
import { hash } from '../core/random';
import type { Camera } from './camera';
import type { Veil } from './atmosphere';
import { seasonLook } from './season';
import { css, mix, type Palette, type RGB } from './palette';

/** 0 am Vormittag, 1 bei Sonnenuntergang */
const sunPath = (hour: number) => clamp((hour - 11) / 9.3, 0, 1);

export function sunPosition(cam: Camera, hour: number): { x: number; y: number } {
  const t = sunPath(hour);
  return { x: cam.width * (0.66 + 0.14 * t), y: cam.height * (0.17 + 0.09 * seasonLook().warm * (1 - t) + 0.62 * t * t) };
}

/** Lichtschein, der ohne sichtbaren Rand ausläuft */
function halo(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, squash: number, color: RGB, alpha: number) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  for (let i = 0; i <= 8; i++) {
    const d = i / 8;
    g.addColorStop(d, css(color, alpha * (Math.exp(-4.2 * d) - Math.exp(-4.2) * d)));
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, squash);
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

/** Himmel und Sonnenschein sind reine Verläufe. Klein gemalt und groß gezeigt sehen sie gleich aus. */
const SHRINK = 4;
let glow: HTMLCanvasElement | null = null;
let glowKey = '';
let glowLight: Palette | null = null;

function drawGlow(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, hour: number, cover: number) {
  const { width: w, height: h } = cam;
  // So oft neu, dass weder Farbe noch Sonnenstand sichtbar springen
  const key = `${w}:${h}:${cam.groundLine}:${Math.round(cover * 200)}`;
  if (key !== glowKey || p !== glowLight || !glow) {
    glowKey = key;
    glowLight = p;
    glow ??= document.createElement('canvas');
    const width = Math.ceil(w / SHRINK);
    const height = Math.ceil(h / SHRINK);
    if (glow.width !== width || glow.height !== height) Object.assign(glow, { width, height });
    const c = glow.getContext('2d', { alpha: false })!;
    c.setTransform(width / w, 0, 0, height / h, 0, 0);
    // Eine hohe Wolkenschicht nimmt dem Himmel das Blau und der Sonne die Kraft.
    const grey = (from: RGB): RGB => mix(from, mix(p.cloudShade, p.skyLow, 0.35), 0.72 * cover);
    const sky = c.createLinearGradient(0, 0, 0, cam.groundLine);
    sky.addColorStop(0, css(grey(p.skyTop)));
    sky.addColorStop(0.55, css(grey(p.skyMid)));
    sky.addColorStop(1, css(grey(p.skyLow)));
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    // Abends leuchtet der ganze Horizont um die Sonne.
    const { x, y } = sunPosition(cam, hour);
    halo(c, x, y, Math.max(w, h) * 0.75, 1 - 0.6 * smoothstep(17, 19.5, hour), p.sun, (0.34 + 0.2 * sunPath(hour)) * shine(cover));
  }
  // Unter der Bodenlinie ist nie Himmel zu sehen.
  const share = Math.min(1, (cam.groundLine + 8) / h);
  ctx.drawImage(glow, 0, 0, glow.width, glow.height * share, 0, 0, w, h * share);
}

let corona: HTMLCanvasElement | null = null;
let coronaKey = '';
/** Heller Schein dicht um die Sonne, ebenfalls klein gemalt */
function drawCorona(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, p: Palette, hour: number, cover: number) {
  const key = `${Math.round(hour * 100)}:${Math.round(cover * 100)}`;
  if (key !== coronaKey || !corona) {
    coronaKey = key;
    corona ??= document.createElement('canvas');
    // Neu setzen der Größe leert das Bild.
    corona.width = corona.height = 128;
    halo(corona.getContext('2d')!, 64, 64, 64, 1, p.sun, 0.85 * shine(cover));
  }
  ctx.drawImage(corona, x - r, y - r, r * 2, r * 2);
}

const shine = (cover: number) => 1 - 0.75 * cover;

function stars(ctx: CanvasRenderingContext2D, cam: Camera, hour: number) {
  const dark = smoothstep(19.6, 20.4, hour);
  if (dark <= 0) return;
  ctx.fillStyle = '#fff6e6';
  for (let i = 0; i < 54; i++) {
    const high = hash(3, i, 802) ** 1.5;
    ctx.globalAlpha = dark * (0.25 + 0.65 * hash(3, i, 803)) * (1 - high * 0.75);
    ctx.beginPath();
    ctx.arc(hash(3, i, 801) * cam.width, high * cam.height * 0.55, (0.5 + 0.9 * hash(3, i, 804) ** 3) * Math.max(0.8, cam.ui), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

const VEIL_W = 1024;
const VEIL_H = 200;
/** Je Muster ein Bild, beim Übergang zwischen zwei Gegenden sind zwei zu sehen. */
const cirri = new Map<number, { canvas: HTMLCanvasElement; key: number }>();

/** Hohe Schleierwolken: einmal gemalt, danach nur noch als Bild verschoben. */
function drawCirrus(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, { seed, alpha, y }: Veil, hour: number) {
  const key = Math.round(hour * 6);
  let known = cirri.get(seed);
  if (!known) {
    if (cirri.size >= 3) cirri.delete(cirri.keys().next().value!);
    cirri.set(seed, (known = { canvas: document.createElement('canvas'), key: -1 }));
  }
  const cirrus = known.canvas;
  if (key !== known.key) {
    known.key = key;
    // Klein gemalt und groß gezeigt wirken die Striche weich.
    cirrus.width = VEIL_W / 2;
    cirrus.height = VEIL_H / 2;
    const c = cirrus.getContext('2d')!;
    c.scale(0.5, 0.5);
    c.lineCap = 'round';
    c.strokeStyle = css(mix(p.cloudLight, p.sun, 0.25), 0.045);
    for (let b = 0; b < 5; b++) {
      const bx = hash(seed, b, 810) * VEIL_W;
      const by = 45 + hash(seed, b, 811) * 100;
      for (let i = 0; i < 46; i++) {
        const r = (n: number) => hash(seed, b * 64 + i, 812 + n);
        const x = bx + (r(0) - 0.5) * 300;
        const y = by + (r(1) - 0.5) * 34 - (x - bx) * 0.05;
        const len = 50 + 150 * r(2);
        c.lineWidth = 2.5 + 9 * r(3) ** 2;
        for (const wrap of [-VEIL_W, 0, VEIL_W]) {
          c.beginPath();
          c.moveTo(x + wrap - len / 2, y + 7);
          // Die Enden sind wie Federn hochgezogen.
          c.quadraticCurveTo(x + wrap + len * 0.2, y + 5, x + wrap + len / 2, y - 6 - 14 * r(4));
          c.stroke();
        }
      }
    }
  }
  const w = VEIL_W * 1.5 * cam.ui;
  const h = VEIL_H * 1.35 * cam.ui;
  const shift = (((cam.centre * 0.012 * cam.ui) % w) + w) % w;
  ctx.globalAlpha = alpha * (1 - 0.4 * smoothstep(19.6, 20.4, hour));
  for (let x = -shift; x < cam.width; x += w) ctx.drawImage(cirrus, x, cam.height * y, w, h);
  ctx.globalAlpha = 1;
}

export function drawSky(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, hour: number, veil: Veil | readonly Veil[] | null, cover: number): void {
  drawGlow(ctx, cam, p, hour, cover);
  stars(ctx, cam, hour);
  if (veil) for (const one of 'seed' in veil ? [veil] : veil) drawCirrus(ctx, cam, p, one, hour);
  const { x, y } = sunPosition(cam, hour);
  const r = Math.min(cam.width, cam.height) * (0.035 + 0.03 * sunPath(hour));
  drawCorona(ctx, x, y, r * 7, p, hour, cover);
  const disc = ctx.createRadialGradient(x, y, r * 0.5, x, y, r);
  disc.addColorStop(0, css(mix(p.sun, [255, 255, 255], 0.35)));
  disc.addColorStop(0.9, css(p.sun));
  disc.addColorStop(1, css(p.sun, 0));
  ctx.globalAlpha = 1 - 0.6 * cover;
  ctx.fillStyle = disc;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
