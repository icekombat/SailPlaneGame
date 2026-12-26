import { smoothstep } from '../core/math';
import { hash, noise } from '../core/random';
import type { Camera } from './camera';
import { css, lit, mix, type Palette, type RGB } from './palette';
import type { Backdrop } from './scenery';
import { drawTables, type TableRange } from './tables';

type Ctx = CanvasRenderingContext2D;

/** Ferne Ketten zoomen kaum mit, das hält sie optisch weit weg. */
const zoomOf = (cam: Camera) => cam.ui * (0.75 + 0.6 * cam.scale);
const shiftOf = (cam: Camera, parallax: number) => cam.centre * 0.4 * parallax;

/** Kante einer Kette auf dem Bildschirm */
interface Line {
  xs: Float32Array;
  ys: Float32Array;
  count: number;
}

const pool: Line[] = [];
/** Holt die Kante Nummer `slot` aus dem Vorrat, damit nicht jedes Bild neuen Speicher braucht. */
function lineOf(slot: number, count: number): Line {
  let line = pool[slot];
  if (!line || line.xs.length < count) pool[slot] = line = { xs: new Float32Array(count + 64), ys: new Float32Array(count + 64), count };
  line.count = count;
  return line;
}

function path(ctx: Ctx, { xs, ys, count }: Line) {
  ctx.beginPath();
  ctx.moveTo(xs[0], ys[0]);
  for (let i = 1; i < count; i++) ctx.lineTo(xs[i], ys[i]);
}

/** Spalten, für die gemerkt wird, ab welcher Höhe alles verdeckt ist */
const COLUMNS = 24;

/** Füllt von der Kante bis dorthin, wo ohnehin die nächste Kette oder der Boden alles verdeckt. */
function fillDown(ctx: Ctx, cam: Camera, line: Line, floor: Float32Array, fill: string | CanvasGradient) {
  path(ctx, line);
  const wide = cam.width / COLUMNS;
  for (let c = COLUMNS - 1; c >= 0; c--) {
    ctx.lineTo(c === COLUMNS - 1 ? line.xs[line.count - 1] : (c + 1) * wide, floor[c] + 2);
    ctx.lineTo(c ? c * wide : line.xs[0], floor[c] + 2);
  }
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Eine Kette, deren Kante schon feststeht. Gemalt wird sie erst, wenn klar ist, was davor steht. */
interface Chain {
  line: Line;
  paint(floor: Float32Array): void;
}

/** Bis zum Boden, abzüglich dessen, was die Kette davor verdeckt */
function floorBehind(cam: Camera, ahead: Float32Array | null, { xs, ys, count }: Line): Float32Array {
  const floor = new Float32Array(COLUMNS).fill(-Infinity);
  const column = (x: number) => Math.min(COLUMNS - 1, Math.max(0, Math.floor((x / cam.width) * COLUMNS)));
  for (let i = 1; i < count; i++) {
    const y = Math.max(ys[i - 1], ys[i]);
    const a = column(xs[i - 1]);
    const b = column(xs[i]);
    floor[a] = Math.max(floor[a], y);
    floor[b] = Math.max(floor[b], y);
  }
  for (let c = 0; c < COLUMNS; c++) floor[c] = Math.min(floor[c], ahead ? ahead[c] : cam.groundLine);
  return floor;
}

/** Malt von hinten nach vorn. Jede Kette reicht nur so weit hinab, wie man sie sieht. */
function paintChains(cam: Camera, chains: readonly Chain[]) {
  const floors: Float32Array[] = [];
  floors[chains.length - 1] = new Float32Array(COLUMNS).fill(cam.groundLine);
  for (let i = chains.length - 2; i >= 0; i--) floors[i] = floorBehind(cam, floors[i + 1], chains[i + 1].line);
  chains.forEach((chain, i) => chain.paint(floors[i]));
}

/** Höhe und Schneetiefe an einer Stützstelle */
type Sample = readonly [height: number, snow: number];
const STEP = 4;
const samples = new Map<string, Map<number, Sample>>();

/** Berglinien ändern sich nie, also wird jede Stützstelle nur einmal berechnet. */
function remembered(key: string, compute: (i: number) => Sample): (i: number) => Sample {
  let known = samples.get(key);
  if (!known || known.size > 6000) {
    if (samples.size > 12) samples.clear();
    samples.set(key, (known = new Map()));
  }
  const memory = known;
  return (i) => {
    let s = memory.get(i);
    if (!s) memory.set(i, (s = compute(i)));
    return s;
  };
}

/** Sanfte Mittelgebirgskette. Die nächste ist bewaldet. */
function hillRange(ctx: Ctx, cam: Camera, seed: number, layer: number, parallax: number, size: number, base: number, color: RGB, p: Palette): Chain {
  const zoom = zoomOf(cam);
  const offset = shiftOf(cam, parallax);
  const bottom = cam.groundLine - base * cam.ui;
  // Stützstellen hängen an der Landschaft, sonst wabert die Kante beim Vorbeiziehen.
  const step = 7;
  const first = Math.floor(offset / step);
  const count = Math.ceil(cam.width / zoom / step) + 3;
  const line = lineOf(layer, count);
  const sample = remembered(`h${seed}:${layer}:${size}`, (i) => {
    const u = (i * step) / size;
    const relief = noise(seed, u, 300 + layer) * 0.62 + noise(seed, u * 2.3, 310 + layer) * 0.28 + noise(seed, u * 6.1, 320 + layer) * 0.1;
    const wood = layer === 3 ? hash(seed, i, 330) * 0.026 : 0;
    return [(relief + wood) * size * 0.62, 0];
  });
  for (let n = 0; n < count; n++) {
    line.xs[n] = ((first + n) * step - offset) * zoom;
    line.ys[n] = bottom - sample(first + n)[0] * zoom;
  }
  return {
    line,
    paint(floor) {
      const fill = ctx.createLinearGradient(0, bottom - size * 0.5 * zoom, 0, bottom + 40);
      fill.addColorStop(0, css(color));
      fill.addColorStop(1, css(mix(color, p.skyLow, 0.5)));
      fillDown(ctx, cam, line, floor, fill);
      ctx.strokeStyle = css(p.sun, 0.2);
      ctx.lineWidth = cam.ui;
      path(ctx, line);
      ctx.stroke();
    },
  };
}

interface Range {
  layer: number;
  parallax: number;
  /** Abstand und Höhe der Gipfel */
  gap: number;
  tall: number;
  base: number;
  /** Ab diesem Anteil der größten Höhe liegt Schnee */
  snow: number;
  color: RGB;
}

/** Schroffe Kette aus einzelnen Gipfeln, rechts im Licht, links im Schatten. */
function peakRange(ctx: Ctx, cam: Camera, seed: number, p: Palette, r: Range): Chain {
  const zoom = zoomOf(cam);
  const offset = shiftOf(cam, r.parallax);
  const bottom = cam.groundLine - r.base * cam.ui;
  const peak = (n: number) => ({
    x: (n + 0.5 + 0.55 * (hash(seed, n, 340 + r.layer) - 0.5)) * r.gap,
    tall: r.tall * (0.42 + 0.58 * hash(seed, n, 350 + r.layer)),
    left: r.gap * (0.75 + 0.5 * hash(seed, n, 360 + r.layer)),
    right: r.gap * (0.7 + 0.5 * hash(seed, n, 370 + r.layer)),
  });
  const compute = (i: number): Sample => {
    const x = i * STEP;
    const at = Math.floor(x / r.gap);
    let top = 0;
    for (let n = at - 2; n <= at + 2; n++) {
      const k = peak(n);
      const t = Math.abs(x - k.x) / (x < k.x ? k.left : k.right);
      if (t < 1) top = Math.max(top, k.tall * (1 - t) ** 1.1);
    }
    // Zacken im Grat, am Gipfel am stärksten
    const crag = (1 - Math.abs(2 * noise(seed, x / 26, 380 + r.layer) - 1)) * 0.055 + (noise(seed, x / 9, 390 + r.layer) - 0.5) * 0.035;
    // Schultern und Vorgipfel brechen die geraden Flanken.
    const shoulder = (noise(seed, x / (r.gap * 0.22), 385 + r.layer) - 0.4) * 0.26 * Math.sqrt(top / r.tall);
    const h = top + shoulder * r.tall + crag * r.tall * (0.3 + top / r.tall);
    // Der Schnee reicht in Rinnen verschieden tief hinab.
    const line = r.tall * (r.snow + 0.16 * (noise(seed, x / 15, 400 + r.layer) - 0.5) + 0.05 * hash(seed, i, 410));
    return [h, Math.max(0, h - line) * 0.8];
  };
  const sample = remembered(`${seed}:${r.layer}`, compute);
  const heightAt = (x: number) => sample(Math.round(x / STEP))[0];
  const step = STEP;
  const first = Math.floor(offset / step) - 1;
  const count = Math.ceil(cam.width / zoom / step) + 4;
  const sx = (x: number) => (x - offset) * zoom;
  const line = lineOf(3 + r.layer, count);
  for (let n = 0; n < count; n++) {
    line.xs[n] = sx((first + n) * step);
    line.ys[n] = bottom - sample(first + n)[0] * zoom;
  }
  const paint = (floor: Float32Array) => {
    const rock = ctx.createLinearGradient(0, bottom - r.tall * zoom, 0, bottom + 30);
    rock.addColorStop(0, css(r.color));
    rock.addColorStop(1, css(mix(r.color, p.skyLow, 0.6)));
    fillDown(ctx, cam, line, floor, rock);

    // Schnee liegt nur auf den hohen Gipfeln, also genügt je Gipfel ein kleiner Fleck.
    ctx.fillStyle = css(mix(p.cloudLight, p.skyLow, 0.15), 0.94);
    ctx.beginPath();
    for (let n = 0; n < count; n++) {
      if (!sample(first + n)[1]) continue;
      const from = Math.max(0, n - 1);
      while (n < count && sample(first + n)[1]) n++;
      const to = Math.min(count - 1, n);
      ctx.moveTo(line.xs[from], line.ys[from]);
      for (let k = from + 1; k <= to; k++) ctx.lineTo(line.xs[k], line.ys[k]);
      for (let k = to; k >= from; k--) ctx.lineTo(line.xs[k], line.ys[k] + sample(first + k)[1] * zoom);
    }
    ctx.fill();

    const shade = mix(r.color, [38, 52, 84], 0.55);
    for (let n = Math.floor(offset / r.gap) - 2; n <= Math.floor((offset + cam.width / zoom) / r.gap) + 2; n++) {
      const k = peak(n);
      // Nur Gipfel, die nicht in der Flanke eines größeren stecken
      if (heightAt(k.x) > k.tall + 0.24 * r.tall || sx(k.x + r.gap * 0.1) < 0 || sx(k.x - k.left) > cam.width) continue;
      const y = (x: number) => bottom - heightAt(x) * zoom;
      const reach = k.left * 0.85;
      ctx.beginPath();
      ctx.moveTo(sx(k.x), y(k.x));
      for (let d = step; d <= reach; d += step) ctx.lineTo(sx(k.x - d), y(k.x - d));
      // Zurück entlang der gezackten Kante zwischen Licht und Schatten
      const foot = bottom - k.tall * 0.16 * zoom;
      const top = y(k.x);
      for (let j = 1; j <= 9; j++) {
        const t = j / 10;
        const jag = (j % 2 ? 0.09 : -0.05) * r.gap * (0.5 + hash(seed, n * 16 + j, 420 + r.layer));
        ctx.lineTo(sx(k.x - reach * 0.5 * (1 - t) + jag * (1 - t)), foot + (top - foot) * t);
      }
      ctx.closePath();
      const dark = ctx.createLinearGradient(0, top, 0, foot);
      dark.addColorStop(0, css(shade, 0.62));
      dark.addColorStop(1, css(shade, 0.06));
      ctx.fillStyle = dark;
      ctx.fill();
    }
    ctx.strokeStyle = css(p.sun, 0.35);
    ctx.lineWidth = cam.ui * 0.9;
    path(ctx, line);
    ctx.stroke();
  };
  return { line, paint };
}

function turbine(ctx: Ctx, x: number, y: number, h: number, angle: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - h * 0.022, y);
  ctx.lineTo(x - h * 0.01, y - h);
  ctx.lineTo(x + h * 0.01, y - h);
  ctx.lineTo(x + h * 0.022, y);
  ctx.fill();
  for (let b = 0; b < 3; b++) {
    const a = angle + (b * Math.PI * 2) / 3;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + c * h * 0.16 - s * h * 0.024, y - h + s * h * 0.16 + c * h * 0.024);
    ctx.lineTo(x + c * h * 0.52, y - h + s * h * 0.52);
    ctx.fill();
  }
}

/** Ein kleines Dorf am Horizont, erkennbar am Kirchturm */
function hamlet(ctx: Ctx, seed: number, n: number, x: number, y: number, u: number, p: Palette, haze: number) {
  const tone = (hex: string) => {
    ctx.fillStyle = lit(hex, p);
    ctx.globalAlpha = 1 - haze;
  };
  for (let k = 0; k < 7; k++) {
    const hx = x + (k - 3 + hash(seed, n * 8 + k, 430) * 0.5) * u * 1.5;
    const w = u * (0.9 + 0.5 * hash(seed, n * 8 + k, 431));
    tone('#b06a52');
    ctx.fillRect(hx - w / 2, y - u * 0.6, w, u * 0.6);
    tone('#7d3f33');
    ctx.beginPath();
    ctx.moveTo(hx - w * 0.62, y - u * 0.58);
    ctx.lineTo(hx, y - u * 1.1);
    ctx.lineTo(hx + w * 0.62, y - u * 0.58);
    ctx.fill();
  }
  tone('#a9563f');
  ctx.fillRect(x - u * 0.3, y - u * 2.2, u * 0.6, u * 2.2);
  tone('#56707a');
  ctx.beginPath();
  ctx.moveTo(x - u * 0.36, y - u * 2.2);
  ctx.lineTo(x, y - u * 4.2);
  ctx.lineTo(x + u * 0.36, y - u * 2.2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

const FAR_FIELDS = ['#9dbb6a', '#d8c67e', '#86aa5c', '#c9b86f', '#a9c777', '#93b266'];

/** Weites, plattes Land bis zum Horizont: Felder, Baumreihen, Kirchtürme und Windräder. */
function plain(ctx: Ctx, cam: Camera, p: Palette, seed: number, clock: number, look: Extract<Backdrop, { kind: 'plain' }>) {
  const zoom = zoomOf(cam);
  const u = cam.ui;
  const horizon = cam.groundLine - 40 * u;
  const haze = p.skyLow;
  const land = ctx.createLinearGradient(0, horizon, 0, cam.groundLine + 10);
  land.addColorStop(0, css(mix(p.hillFar, haze, 0.35)));
  land.addColorStop(1, css(mix(p.hillNear, haze, 0.1)));
  ctx.fillStyle = land;
  ctx.fillRect(0, horizon, cam.width, cam.groundLine + 2 - horizon);

  const wet = css(mix(p.skyLow, [96, 150, 176], 0.4));
  const sea = look.water === 'sea';
  if (sea) {
    // Die See reicht bis zum Horizont, davor liegt das Land hinter dem Deich.
    const water = ctx.createLinearGradient(0, horizon, 0, horizon + 18 * u);
    water.addColorStop(0, css(mix(p.skyLow, [70, 128, 160], 0.45)));
    water.addColorStop(1, css(mix(p.skyLow, [96, 158, 178], 0.6)));
    ctx.fillStyle = water;
    ctx.fillRect(0, horizon, cam.width, 18 * u);
    const drift = shiftOf(cam, 0.03) - clock * 0.4;
    for (let n = Math.floor(drift / 260) - 1; n <= Math.floor((drift + cam.width / zoom) / 260) + 1; n++) {
      if (hash(seed, n, 470) > 0.55) continue;
      // Containerschiffe am Horizont
      const x = (n * 260 + 120 * hash(seed, n, 471) - drift) * zoom;
      const w = (22 + 16 * hash(seed, n, 472)) * u;
      ctx.fillStyle = css(mix([64, 82, 104], p.skyLow, 0.35));
      ctx.fillRect(x, horizon - 1.5 * u, w, 3.6 * u);
      ctx.fillRect(x + w * 0.8, horizon - 7 * u, w * 0.1, 6 * u);
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = css(mix(k % 2 ? [186, 92, 72] : [92, 128, 158], p.skyLow, 0.35));
        ctx.fillRect(x + w * (0.06 + k * 0.14), horizon - (3.4 + 1.6 * hash(seed, n * 8 + k, 473)) * u, w * 0.13, 3 * u);
      }
    }
  }

  // Von hinten nach vorn: Jede Reihe liegt tiefer im Bild, ist größer und zieht schneller vorbei.
  const depths = [
    { y: 40, parallax: 0.03, size: 2.6, haze: 0.62 },
    { y: 33, parallax: 0.06, size: 4, haze: 0.45 },
    { y: 23, parallax: 0.12, size: 6, haze: 0.28 },
    { y: 9, parallax: 0.24, size: 9, haze: 0.12 },
  ] as const;
  depths.forEach((d, row) => {
    const offset = shiftOf(cam, d.parallax);
    const y = cam.groundLine - d.y * u;
    const next = cam.groundLine - (depths[row + 1]?.y ?? -4) * u;
    const sx = (x: number) => (x - offset) * zoom;
    const each = (gap: number, reach: number, draw: (n: number, x: number) => void) => {
      for (let n = Math.floor(offset / gap) - reach; n <= Math.floor((offset + cam.width / zoom) / gap) + reach; n++) draw(n, sx(n * gap));
    };
    if (sea && row < 2) {
      if (row === 0) each(420, 1, (n, x) => {
        if (hash(seed, n, 450) > look.turbines) return;
        for (let k = 0; k < 6; k++) turbine(ctx, x + k * 26 * zoom, horizon + 1, 34 * u, clock * 1.2 + k * 1.7, css(mix(mix([250, 251, 250], p.tint, p.tintAmount * 0.8), haze, 0.4)));
      });
      return;
    }
    // Flache Feldstreifen
    each(60 + row * 55, 1, (n, x) => {
      const w = (60 + row * 55) * zoom;
      const color = FAR_FIELDS[Math.floor(hash(seed, n, 440 + row) * FAR_FIELDS.length)];
      const lake = look.water === 'lakes' && hash(seed, n, 475 + row) < 0.36;
      ctx.globalAlpha = lake ? 1 : (1 - d.haze) * 0.8;
      ctx.fillStyle = lake ? wet : lit(color, p);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w + 1, y);
      ctx.lineTo(x + w + 1 - (next - y) * 1.6, next);
      ctx.lineTo(x - (next - y) * 1.6, next);
      ctx.fill();
      ctx.globalAlpha = 1;
    });
    if (row < 3) each(row ? 640 : 420, 1, (n, x) => {
      const r = hash(seed, n, 450 + row);
      if (r < look.turbines) {
        // Windpark, vorn einzelne große Räder
        const count = row ? 3 : 5;
        for (let k = 0; k < count; k++) {
          const h = (row === 2 ? 118 : row ? 82 : 52) * u * (0.85 + 0.3 * hash(seed, n * 8 + k, 452));
          const wx = x + (k * (row ? 74 : 40) + 30 * hash(seed, n * 8 + k, 453)) * zoom;
          turbine(ctx, wx, y, h, clock * (1.1 - row * 0.15) + hash(seed, n * 8 + k, 454) * 6, css(mix(mix([250, 251, 250], p.tint, p.tintAmount * 0.8), haze, d.haze * 0.7)));
        }
      } else if (r > 0.62) hamlet(ctx, seed, n, x + 120 * zoom, y, d.size * 1.5 * u, p, d.haze * 0.8);
    });
    // Baumreihen und Wäldchen
    const tree = d.size * 1.9;
    ctx.fillStyle = css(mix(mix([52, 88, 62], p.tint, p.tintAmount), haze, d.haze));
    ctx.beginPath();
    // Jedes Wäldchen ist eine Silhouette aus Kronen, das ist viel billiger als einzelne Bäume.
    const half = (tree * zoom) / 2;
    let open = false;
    each(tree, 2, (n, x) => {
      const wood = noise(seed, (n * tree) / (90 + row * 40), 460 + row);
      if (wood < 0.5) {
        if (open) ctx.lineTo(x - half, y);
        open = false;
        return;
      }
      if (!open) ctx.moveTo(x - half, y);
      open = true;
      const size = d.size * u * (0.65 + 0.5 * hash(seed, n, 465 + row)) * (0.75 + (wood - 0.5));
      ctx.lineTo(x - half * 0.95, y - size * 0.9);
      ctx.quadraticCurveTo(x, y - size * 2.4, x + half * 0.95, y - size * 0.9);
      ctx.lineTo(x + half, y);
    });
    ctx.fill();
  });
}

export function drawBackdrop(ctx: Ctx, cam: Camera, p: Palette, seed: number, hour: number, clock: number, look: Backdrop): void {
  const haze = p.skyLow;
  let deep = 0.3;
  const hills = (layer: number, parallax: number, size: number, base: number, color: RGB) => hillRange(ctx, cam, seed, layer, parallax, size, base, color, p);
  if (look.kind === 'hills') {
    const [far, middle, near] = look.sizes;
    const fir = mix([34, 66, 64], p.tint, p.tintAmount);
    paintChains(cam, [
      hills(1, 0.05, far, 40, mix(p.hillFar, fir, look.dark * 0.5)),
      hills(2, 0.13, middle, 18, mix(p.hillMid, fir, look.dark * 0.8)),
      hills(3, 0.28, near, 2, mix(p.hillNear, fir, look.dark)),
    ]);
  } else if (look.kind === 'tables') {
    const tables = (range: TableRange, parallax: number, base: number) =>
      drawTables(ctx, seed, p, range, shiftOf(cam, parallax), zoomOf(cam), cam.width, cam.groundLine - base * cam.ui, 0.7 * cam.ui);
    const near = hills(3, 0.28, 110, 0, p.hillNear);
    paintChains(cam, [hills(1, 0.04, 200, 30, p.hillFar), {
      line: near.line,
      paint(floor) {
        tables({ layer: 1, gap: 330, tall: 170, haze: 0.5 }, 0.07, 18);
        tables({ layer: 2, gap: 420, tall: 190, haze: 0.24 }, 0.14, 4);
        near.paint(floor);
      },
    }]);
  } else if (look.kind === 'peaks') {
    const stone: RGB = [104, 116, 142];
    const peaks = (r: Range) => peakRange(ctx, cam, seed, p, r);
    paintChains(cam, [
      peaks({ layer: 1, parallax: 0.04, gap: 400, tall: 400, base: 20, snow: 0.52, color: mix(p.hillFar, stone, 0.25) }),
      peaks({ layer: 2, parallax: 0.1, gap: 290, tall: 290, base: 10, snow: 0.66, color: mix(p.hillFar, stone, 0.55) }),
      peaks({ layer: 3, parallax: 0.19, gap: 250, tall: 180, base: 0, snow: 2, color: mix(p.hillMid, stone, 0.3) }),
      hills(3, 0.3, 150, -8, p.hillNear),
    ]);
  } else {
    plain(ctx, cam, p, seed, clock, look);
    deep = 0.09;
  }
  const veil = ctx.createLinearGradient(0, cam.groundLine - cam.height * deep, 0, cam.groundLine);
  veil.addColorStop(0, css(haze, 0));
  veil.addColorStop(1, css(haze, (0.32 + 0.12 * smoothstep(17, 19.5, hour)) * (look.kind === 'plain' ? 0.4 : 1)));
  ctx.fillStyle = veil;
  ctx.fillRect(0, cam.groundLine - cam.height * deep, cam.width, cam.height * deep);
}
