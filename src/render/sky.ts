import { clamp, smoothstep } from '../core/math';
import { hash, noise } from '../core/random';
import type { Camera } from './camera';
import type { Scenery } from './scenery';
import { css, mix, type Palette, type RGB } from './palette';

/** 0 am Vormittag, 1 bei Sonnenuntergang */
const sunPath = (hour: number) => clamp((hour - 11) / 9.3, 0, 1);

export function sunPosition(cam: Camera, hour: number): { x: number; y: number } {
  const t = sunPath(hour);
  return { x: cam.width * (0.66 + 0.14 * t), y: cam.height * (0.17 + 0.62 * t * t) };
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
let cirrus: HTMLCanvasElement | null = null;
let cirrusKey = '';

/** Hohe Schleierwolken: einmal gemalt, danach nur noch als Bild verschoben. */
function drawCirrus(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, seed: number, hour: number) {
  const key = `${seed}:${Math.round(hour * 6)}`;
  if (key !== cirrusKey) {
    cirrusKey = key;
    cirrus ??= document.createElement('canvas');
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
  ctx.globalAlpha = 0.6 - 0.25 * smoothstep(19.6, 20.4, hour);
  for (let x = -shift; x < cam.width; x += w) ctx.drawImage(cirrus!, x, cam.height * 0.04, w, h);
  ctx.globalAlpha = 1;
}

export function drawSky(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, hour: number, cirrus: boolean, cover: number): void {
  const { width: w, height: h } = cam;
  // Eine hohe Wolkenschicht nimmt dem Himmel das Blau und der Sonne die Kraft.
  const grey = (c: RGB): RGB => mix(c, mix(p.cloudShade, p.skyLow, 0.35), 0.72 * cover);
  const shine = 1 - 0.75 * cover;
  const sky = ctx.createLinearGradient(0, 0, 0, cam.groundLine);
  sky.addColorStop(0, css(grey(p.skyTop)));
  sky.addColorStop(0.55, css(grey(p.skyMid)));
  sky.addColorStop(1, css(grey(p.skyLow)));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  stars(ctx, cam, hour);

  const t = sunPath(hour);
  const { x, y } = sunPosition(cam, hour);
  const r = Math.min(w, h) * (0.035 + 0.03 * t);
  // Abends leuchtet der ganze Horizont um die Sonne.
  halo(ctx, x, y, Math.max(w, h) * 0.75, 1 - 0.6 * smoothstep(17, 19.5, hour), p.sun, (0.34 + 0.2 * t) * shine);
  if (cirrus) drawCirrus(ctx, cam, p, 5, hour);
  halo(ctx, x, y, r * 7, 1, p.sun, 0.85 * shine);
  const disc = ctx.createRadialGradient(x, y, r * 0.5, x, y, r);
  disc.addColorStop(0, css(mix(p.sun, [255, 255, 255], 0.35)));
  disc.addColorStop(0.9, css(p.sun));
  disc.addColorStop(1, css(p.sun, 0));
  ctx.globalAlpha = 1 - 0.6 * cover;
  ctx.fillStyle = disc;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

function ridge(ctx: CanvasRenderingContext2D, cam: Camera, seed: number, layer: number, parallax: number, size: number, base: number, color: RGB, haze: RGB, rim: RGB, snow: RGB | null = null) {
  const { width: w } = cam;
  // Ferne Ketten zoomen kaum mit, das hält sie optisch weit weg.
  const zoom = cam.ui * (0.75 + 0.6 * cam.scale);
  const offset = cam.centre * 0.4 * parallax;
  const bottom = cam.groundLine - base * cam.ui;
  // Stützstellen hängen an der Landschaft, sonst wabert die Kante beim Vorbeiziehen.
  const step = 7;
  const first = Math.floor(offset / step);
  const count = Math.ceil(w / zoom / step) + 2;
  const xs: number[] = [];
  const ys: number[] = [];
  /** Wie weit der Schnee unter den Grat reicht */
  const caps: number[] = [];
  for (let i = first; i <= first + count; i++) {
    const u = (i * step) / size;
    const relief = noise(seed, u, 300 + layer) * 0.62 + noise(seed, u * 2.3, 310 + layer) * 0.28 + noise(seed, u * 6.1, 320 + layer) * 0.1;
    // Im Hochgebirge laufen die Gipfel spitz zu.
    const sharp = snow ? (1 - Math.abs(2 * noise(seed, u * 1.4, 340 + layer) - 1)) * 0.55 + (1 - Math.abs(2 * noise(seed, u * 3.7, 350 + layer) - 1)) * 0.2 + relief * 0.3 : relief;
    // Die nächste Kette ist bewaldet.
    const wood = layer === 3 ? hash(seed, i, 330) * 0.026 : 0;
    xs.push((i * step - offset) * zoom);
    ys.push(bottom - (sharp + wood) * size * 0.62 * zoom);
    caps.push(Math.max(0, sharp - (layer === 1 ? 0.52 : 0.66) - 0.1 * hash(seed, i, 360 + layer)) * size * 0.62 * zoom);
  }
  const outline = () => {
    ctx.beginPath();
    xs.forEach((x, i) => (i ? ctx.lineTo(x, ys[i]) : ctx.moveTo(x, ys[i])));
  };
  const fill = ctx.createLinearGradient(0, bottom - size * 0.5 * zoom, 0, bottom + 40);
  fill.addColorStop(0, css(color));
  fill.addColorStop(1, css(mix(color, haze, 0.5)));
  ctx.fillStyle = fill;
  outline();
  ctx.lineTo(xs[xs.length - 1], cam.height);
  ctx.lineTo(xs[0], cam.height);
  ctx.fill();
  if (snow) {
    ctx.fillStyle = css(snow, 0.85);
    outline();
    for (let i = xs.length - 1; i >= 0; i--) ctx.lineTo(xs[i], ys[i] + caps[i] * 0.8);
    ctx.fill();
  }
  ctx.strokeStyle = css(rim, 0.2);
  ctx.lineWidth = cam.ui;
  outline();
  ctx.stroke();
}

export function drawRidges(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, seed: number, hour: number, look: Scenery): void {
  const haze = p.skyLow;
  const [far, middle, near] = look.backdrop;
  const snow = look.alpine ? mix(p.cloudLight, p.skyLow, 0.3) : null;
  ridge(ctx, cam, seed, 1, 0.05, far, 40, p.hillFar, haze, p.sun, snow);
  ridge(ctx, cam, seed, 2, 0.13, middle, 18, p.hillMid, haze, p.sun, snow);
  ridge(ctx, cam, seed, 3, 0.28, near, 2, p.hillNear, haze, p.sun);
  const veil = ctx.createLinearGradient(0, cam.groundLine - cam.height * 0.3, 0, cam.groundLine);
  veil.addColorStop(0, css(haze, 0));
  veil.addColorStop(1, css(haze, 0.32 + 0.12 * smoothstep(17, 19.5, hour)));
  ctx.fillStyle = veil;
  ctx.fillRect(0, cam.groundLine - cam.height * 0.3, cam.width, cam.height * 0.3);
}
