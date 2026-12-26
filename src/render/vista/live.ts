import { hash } from '../../core/random';
import type { Camera } from '../camera';
import { css, mix, type Palette, type RGB } from '../palette';
import { liftOf, shiftOf, zoomOf } from './panorama';

type Ctx = CanvasRenderingContext2D;

/** Was sich in der Ferne bewegt, wird in jedem Bild neu gezeichnet. */
export interface Scene {
  ctx: Ctx;
  cam: Camera;
  p: Palette;
  seed: number;
  hour: number;
  clock: number;
}
export type Live = (s: Scene) => void;

/** Alles im Abstand `gap`, das auf dieser Reihe gerade zu sehen ist. `drift` verschiebt die ganze Reihe. */
function each({ cam }: Scene, parallax: number, gap: number, reach: number, draw: (n: number, x: number) => void, drift = 0) {
  const zoom = zoomOf(cam);
  const offset = shiftOf(cam, parallax) + drift;
  for (let n = Math.floor((offset - reach) / gap); n <= Math.floor((offset + cam.width / zoom + reach) / gap); n++) draw(n, (n * gap - offset) * zoom);
}

function turbine(ctx: Ctx, x: number, y: number, h: number, angle: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - h * 0.022, y);
  ctx.lineTo(x - h * 0.01, y - h);
  ctx.lineTo(x + h * 0.01, y - h);
  ctx.lineTo(x + h * 0.022, y);
  for (let b = 0; b < 3; b++) {
    const a = angle + (b * Math.PI * 2) / 3;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + c * h * 0.16 - s * h * 0.024, y - h + s * h * 0.16 + c * h * 0.024);
    ctx.lineTo(x + c * h * 0.52, y - h + s * h * 0.52);
  }
  ctx.fill();
}

/** Windparks auf einer Reihe */
export const turbines = (o: { id: number; parallax: number; base: number; every: number; chance: number; count: number; tall: number; haze: number }): Live => (s) => {
  const { ctx, cam, p, seed, clock } = s;
  const y = cam.groundLine - liftOf(cam, o.base) + 1;
  const color = css(mix(mix([250, 251, 250], p.tint, p.tintAmount * 0.8), p.skyLow, o.haze));
  each(s, o.parallax, o.every, 220, (n, x) => {
    if (hash(seed, n, 450 + o.id) > o.chance) return;
    for (let k = 0; k < o.count; k++) {
      const r = (c: number) => hash(seed, n * 8 + k, c + o.id * 4);
      const h = o.tall * cam.ui * (0.85 + 0.3 * r(1452));
      turbine(ctx, x + (k * o.tall * 0.78 + 26 * r(1453)) * zoomOf(cam), y, h, clock * (1.3 - o.tall / 200) + r(1454) * 6, color);
    }
  });
};

/** Offene See vom Horizont bis zu einer Reihe weiter vorn, mit Lichtbahn unter der Sonne */
export const sea = (base: number, until: number): Live => ({ ctx, cam, p, seed, hour, clock }) => {
  const top = cam.groundLine - liftOf(cam, base);
  const bottom = cam.groundLine - liftOf(cam, until) + 3;
  const water = ctx.createLinearGradient(0, top, 0, bottom);
  const blue: RGB = mix([64, 138, 170], p.tint, p.tintAmount);
  water.addColorStop(0, css(mix(blue, p.skyLow, 0.45)));
  water.addColorStop(1, css(mix(blue, mix(p.skyMid, p.skyLow, 0.4), 0.2 + 0.7 * p.tintAmount)));
  ctx.fillStyle = water;
  ctx.fillRect(0, top, cam.width, bottom - top);
  const sun = cam.width * (0.66 + 0.14 * Math.min(1, Math.max(0, (hour - 11) / 9.3)));
  ctx.fillStyle = css(mix(p.sun, [255, 255, 255], 0.4), 0.8);
  ctx.beginPath();
  for (let n = 0; n < 110; n++) {
    const v = hash(seed, n, 900) ** 1.3;
    const near = n < 70;
    const spread = near ? (30 + 110 * v) * cam.ui : cam.width;
    const x = (near ? sun : cam.width / 2) + (hash(seed, n, 901) - 0.5) * 2 * spread;
    const blink = Math.sin(clock * (1 + 1.4 * hash(seed, n, 902)) + n * 2.1);
    if (blink < (near ? -0.4 : 0.35)) continue;
    const w = (2 + 8 * v) * cam.ui * (0.5 + 0.5 * blink);
    ctx.rect(x - w / 2, top + 2 + v * (bottom - top - 4), w, (0.6 + 0.8 * v) * cam.ui);
  }
  ctx.fill();
};

/** Frachter am Horizont, Kutter und Segler davor */
export const ships = (base: number): Live => (s) => {
  const { ctx, cam, p, seed, clock } = s;
  const u = cam.ui;
  const y = cam.groundLine - liftOf(cam, base);
  const soft = (c: RGB, haze: number) => css(mix(mix(c, p.tint, p.tintAmount), p.skyLow, haze));
  each(s, 0.03, 280, 60, (n, x0) => {
    const r = (c: number) => hash(seed, n, 470 + c);
    if (r(0) > 0.6) return;
    const x = x0 + 120 * r(1) * u;
    const w = (26 + 16 * r(2)) * u;
    ctx.fillStyle = soft([64, 82, 104], 0.35);
    ctx.fillRect(x, y - 1.5 * u, w, 3.6 * u);
    ctx.fillRect(x + w * 0.8, y - 7 * u, w * 0.1, 6 * u);
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = soft(k % 2 ? [186, 92, 72] : [92, 128, 158], 0.35);
      ctx.fillRect(x + w * (0.06 + k * 0.14), y - (3.4 + 1.6 * r(3 + k)) * u, w * 0.13, 3 * u);
    }
  }, -clock * 0.5);
  each(s, 0.045, 150, 30, (n, x0) => {
    const r = (c: number) => hash(seed, n, 480 + c);
    if (r(0) > 0.62) return;
    const x = x0 + 70 * r(1) * u;
    const h = (9 + 5 * r(2)) * u;
    const at = y + (6 + 9 * r(3)) * u * cam.spread * 0.8 + Math.sin(clock * 0.9 + n) * 0.5 * u;
    ctx.fillStyle = soft([252, 252, 248], 0.12);
    ctx.beginPath();
    ctx.moveTo(x, at - h);
    ctx.lineTo(x + h * 0.52, at - h * 0.14);
    ctx.lineTo(x, at - h * 0.14);
    ctx.moveTo(x - h * 0.06, at - h * 0.84);
    ctx.lineTo(x - h * 0.36, at - h * 0.14);
    ctx.lineTo(x - h * 0.06, at - h * 0.14);
    ctx.fill();
    ctx.fillStyle = soft([92, 62, 50], 0.12);
    ctx.fillRect(x - h * 0.36, at - h * 0.12, h * 0.8, h * 0.12);
  }, clock * 0.9);
};

/** Weißer Raddampfer auf dem Fluss */
export const steamer = (parallax: number, base: number): Live => (s) => {
  const { ctx, cam, p, seed, clock } = s;
  const u = cam.ui;
  const y = cam.groundLine - liftOf(cam, base) + 7 * u;
  const soft = (c: RGB) => css(mix(mix(c, p.tint, p.tintAmount), p.skyLow, 0.12));
  each(s, parallax, 700, 80, (n, x0) => {
    const x = x0 + 300 * hash(seed, n, 490) * u;
    ctx.fillStyle = soft([250, 248, 240]);
    ctx.fillRect(x, y - 4 * u, 34 * u, 4 * u);
    ctx.fillRect(x + 5 * u, y - 7.5 * u, 22 * u, 3 * u);
    ctx.fillStyle = soft([60, 108, 84]);
    ctx.fillRect(x - u, y - 1.2 * u, 36.5 * u, 1.6 * u);
    ctx.fillRect(x + 4 * u, y - 8.2 * u, 24 * u, 0.9 * u);
    ctx.beginPath();
    ctx.arc(x + 18 * u, y - 2.4 * u, 3.6 * u, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = soft([44, 44, 48]);
    ctx.fillRect(x + 12 * u, y - 14 * u, 2 * u, 7 * u);
    for (let k = 0; k < 6; k++) {
      const life = (clock * 0.22 + k / 6) % 1;
      ctx.fillStyle = css(mix([238, 238, 238], p.skyLow, 0.3), 0.5 * (1 - life));
      ctx.beginPath();
      ctx.arc(x + (13 + life * 24) * u, y - (14 + life * 11) * u, (1.2 + 3.4 * life) * u, 0, Math.PI * 2);
      ctx.fill();
    }
  }, -clock * 1.6);
};

/** Dampfzug der Schmalspurbahn, der über das Vorland schnauft */
export const train = (parallax: number, base: number): Live => (s) => {
  const { ctx, cam, p, seed, clock } = s;
  const u = cam.ui * 0.9;
  const y = cam.groundLine - liftOf(cam, base) + 5 * u;
  const soft = (c: RGB) => css(mix(mix(c, p.tint, p.tintAmount), p.skyLow, 0.12));
  ctx.fillStyle = soft([128, 116, 100]);
  ctx.fillRect(0, y, cam.width, 1.1 * u);
  each(s, parallax, 900, 160, (n, x0) => {
    const x = x0 + 500 * hash(seed, n, 1491) * u;
    // Der Rauch bleibt hinter der Lok zurück.
    for (let k = 0; k < 9; k++) {
      const life = (clock * 0.3 + k / 9) % 1;
      ctx.fillStyle = css(mix([244, 244, 242], p.skyLow, 0.2 + 0.3 * p.tintAmount), 0.7 * (1 - life));
      ctx.beginPath();
      ctx.arc(x - (2 + life * 46) * u, y - (9 + life * 12) * u, (1.4 + 4 * life) * u, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = soft([164, 54, 46]);
      ctx.fillRect(x - (17 + k * 11) * u, y - 5 * u, 10 * u, 4.4 * u);
      ctx.fillStyle = soft([246, 226, 178]);
      ctx.fillRect(x - (16 + k * 11) * u, y - 4 * u, 8 * u, 1.4 * u);
    }
    ctx.fillStyle = soft([40, 40, 44]);
    ctx.fillRect(x - 6 * u, y - 4.6 * u, 11 * u, 3.6 * u);
    ctx.fillRect(x - 6 * u, y - 7 * u, 4 * u, 5 * u);
    ctx.fillRect(x + 2.6 * u, y - 7.4 * u, 1.4 * u, 3 * u);
    ctx.fillStyle = soft([196, 52, 42]);
    ctx.fillRect(x - 6 * u, y - 1.3 * u, 11.5 * u, 1.3 * u);
  }, -clock * 7);
};

const BALLOONS: ReadonlyArray<readonly [RGB, RGB]> = [[[222, 74, 56], [250, 216, 96]], [[52, 112, 178], [244, 244, 238]], [[240, 150, 48], [190, 52, 70]], [[70, 150, 96], [248, 232, 150]]];

/** Heißluftballons in der ruhigen Luft am frühen Abend */
export const balloons: Live = (s) => {
  const { ctx, cam, p, seed, hour, clock } = s;
  const show = Math.min(1, Math.max(0, (hour - 16.6) / 0.5));
  if (show <= 0) return;
  each(s, 0.035, 330, 60, (n, x0) => {
    const r = (c: number) => hash(seed, n, 1495 + c);
    if (r(0) > 0.62) return;
    const u = cam.ui * (0.8 + 0.9 * r(1));
    const x = x0 + 260 * r(2) * cam.ui;
    const y = cam.groundLine - (130 + 120 * r(3) + 6 * Math.sin(clock * 0.2 + n)) * cam.ui - (1 - show) * -90 * cam.ui;
    const colors = BALLOONS[Math.floor(r(4) * BALLOONS.length)];
    const haze = 0.3 - 0.2 * r(1);
    ctx.globalAlpha = show;
    // Bahnen des Ballons von außen nach innen
    [1, 0.72, 0.4].forEach((w, k) => {
      ctx.fillStyle = css(mix(mix(colors[k % 2], p.tint, p.tintAmount * 0.6), p.skyLow, haze));
      ctx.beginPath();
      ctx.moveTo(x - 2 * u * w, y + 12 * u);
      ctx.bezierCurveTo(x - 6 * u * w, y + 7 * u, x - 9.5 * u * w, y + 3 * u, x - 9 * u * w, y - 2 * u);
      ctx.bezierCurveTo(x - 8 * u * w, y - 12 * u, x + 8 * u * w, y - 12 * u, x + 9 * u * w, y - 2 * u);
      ctx.bezierCurveTo(x + 9.5 * u * w, y + 3 * u, x + 6 * u * w, y + 7 * u, x + 2 * u * w, y + 12 * u);
      ctx.fill();
    });
    ctx.fillStyle = css(mix([96, 66, 44], p.skyLow, haze));
    ctx.fillRect(x - 1.5 * u, y + 14 * u, 3 * u, 2.6 * u);
    ctx.globalAlpha = 1;
  }, clock * 0.25);
};
