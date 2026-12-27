/*
 * Alles Gemalte der Flugschule: Holz, Schiefer, das Fenster zum Platz, die Kreidezeichnung
 * des Lernwegs und der Distelstrauß. Alles wird hier selbst gezeichnet, ohne Bilddateien.
 */
import './school-board.css';

/** Immer dasselbe Bild: eine kleine Zufallsfolge mit festem Anfang */
function dice(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')!];
}

// --- Werkstoffe ---

/** Bretter mit Maserung, waagrecht oder senkrecht */
function wood(seed: number, base: readonly [number, number, number], upright: boolean): string {
  const [canvas, ctx] = sheet(512, 512);
  const rnd = dice(seed);
  if (upright) {
    ctx.translate(512, 0);
    ctx.rotate(Math.PI / 2);
  }
  const plank = 512 / 6;
  for (let i = 0; i < 6; i++) {
    const y = i * plank;
    const light = (rnd() - 0.5) * 22;
    ctx.fillStyle = `rgb(${base.map((c) => Math.round(c + light)).join()})`;
    ctx.fillRect(0, y, 512, plank);
    for (let n = 0; n < 26; n++) {
      const at = y + rnd() * plank;
      const [wave, phase] = [1 + rnd() * 4, rnd() * 7];
      ctx.strokeStyle = rnd() > 0.4 ? `rgba(50,22,6,${0.07 + rnd() * 0.2})` : `rgba(255,214,160,${0.05 + rnd() * 0.1})`;
      ctx.lineWidth = 0.6 + rnd() * 1.8;
      ctx.beginPath();
      // Ganze Wellen je Breite, damit die Kacheln aneinanderpassen
      for (let x = 0; x <= 512; x += 16) ctx.lineTo(x, at + Math.sin((x / 512) * Math.PI * 2 * Math.ceil(wave / 2) + phase) * wave);
      ctx.stroke();
    }
    if (rnd() > 0.45) {
      const [kx, ky] = [40 + rnd() * 430, y + plank * (0.3 + rnd() * 0.4)];
      for (let r = 9; r > 1; r -= 2) {
        ctx.strokeStyle = 'rgba(48,20,5,0.38)';
        ctx.beginPath();
        ctx.ellipse(kx, ky, r * 2.1, r * 0.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(30,12,2,0.55)';
    ctx.fillRect(0, y, 512, 2);
    ctx.fillStyle = 'rgba(255,222,180,0.18)';
    ctx.fillRect(0, y + 2, 512, 1.5);
  }
  return canvas.toDataURL('image/jpeg', 0.86);
}

/** Schiefer mit Wischspuren und Kreidestaub */
function slate(): string {
  const [canvas, ctx] = sheet(900, 640);
  const rnd = dice(7);
  ctx.fillStyle = '#234539';
  ctx.fillRect(0, 0, 900, 640);
  const cloud = (color: string, x: number, y: number, r: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let i = 0; i < 46; i++) {
    const dark = rnd() > 0.6;
    cloud(dark ? 'rgba(6,24,18,0.22)' : 'rgba(214,234,222,0.055)', rnd() * 900, rnd() * 640, 60 + rnd() * 190);
  }
  // Wischbögen vom Schwamm
  ctx.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const [x, y, r] = [rnd() * 900, rnd() * 640, 60 + rnd() * 180];
    const from = rnd() * Math.PI * 2;
    ctx.strokeStyle = `rgba(220,238,228,${0.008 + rnd() * 0.022})`;
    ctx.lineWidth = 8 + rnd() * 34;
    ctx.beginPath();
    ctx.arc(x, y, r, from, from + 0.5 + rnd());
    ctx.stroke();
  }
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = `rgba(232,244,236,${rnd() * 0.16})`;
    ctx.fillRect(rnd() * 900, rnd() * 640, 1 + rnd(), 1);
  }
  return canvas.toDataURL('image/jpeg', 0.86);
}

let painted = false;
/** Legt die gemalten Flächen einmal als CSS-Variablen ab. */
export function paintRoom(): void {
  if (painted) return;
  painted = true;
  const root = document.documentElement.style;
  root.setProperty('--tex-wall', `url(${wood(3, [92, 62, 44], true)})`);
  root.setProperty('--tex-frame', `url(${wood(11, [164, 108, 62], false)})`);
  root.setProperty('--tex-slate', `url(${slate()})`);
}

// --- Das Fenster zum Platz ---

export function paintView(canvas: HTMLCanvasElement): void {
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  if (!w || !h) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale((w * dpr) / 260, (h * dpr) / 120);
  const rnd = dice(19);
  const sky = ctx.createLinearGradient(0, 0, 0, 78);
  sky.addColorStop(0, '#4f97d6');
  sky.addColorStop(1, '#d3ebf5');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 260, 120);
  const puff = (x: number, y: number, s: number) => {
    for (let i = 0; i < 22; i++) {
      const [dx, dy] = [(rnd() - 0.5) * 46 * s, -rnd() * 13 * s];
      ctx.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(x + dx, y + dy * (1 - Math.abs(dx) / (30 * s)), (5 + rnd() * 8) * s, (4 + rnd() * 5) * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(148,178,208,0.45)';
    ctx.fillRect(x - 20 * s, y + 2 * s, 40 * s, 2);
  };
  puff(52, 34, 1);
  puff(196, 24, 0.8);
  puff(128, 52, 0.45);
  const hill = (color: string, y: number, amp: number, phase: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 120);
    for (let x = 0; x <= 260; x += 10) ctx.lineTo(x, y + Math.sin(x / 38 + phase) * amp + Math.sin(x / 13 + phase) * amp * 0.2);
    ctx.lineTo(260, 120);
    ctx.fill();
  };
  hill('#86a9ab', 70, 7, 1);
  hill('#6d9668', 79, 5, 3.4);
  hill('#85ab55', 87, 2, 0.4);
  // Felder und Wiese
  for (const [x, color] of [[0, '#d7bd5e'], [62, '#769f47'], [196, '#c8b257']] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + 14, 89);
    ctx.lineTo(x + 56, 89);
    ctx.lineTo(x + 48, 97);
    ctx.lineTo(x - 4, 97);
    ctx.fill();
  }
  ctx.fillStyle = '#7da64a';
  ctx.fillRect(0, 96, 260, 24);
  // Bahn
  ctx.fillStyle = '#c9d69a';
  ctx.beginPath();
  ctx.moveTo(86, 101);
  ctx.lineTo(232, 101);
  ctx.lineTo(260, 116);
  ctx.lineTo(44, 116);
  ctx.fill();
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(46,86,32,0.3)' : 'rgba(226,240,160,0.3)';
    ctx.fillRect(rnd() * 260, 97 + rnd() * 23, 1, 2.4);
  }
  // Halle mit Tonnendach
  ctx.fillStyle = '#d9e0e0';
  ctx.beginPath();
  ctx.moveTo(14, 100);
  ctx.lineTo(14, 88);
  ctx.quadraticCurveTo(36, 70, 58, 88);
  ctx.lineTo(58, 100);
  ctx.fill();
  ctx.fillStyle = '#4a7598';
  ctx.fillRect(22, 88, 28, 12);
  // Windsack
  ctx.strokeStyle = '#eee';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(226, 101);
  ctx.lineTo(226, 70);
  ctx.stroke();
  ['#e05a26', '#fff', '#e05a26', '#fff'].forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(227 + i * 5.5, 70 + i * 0.9);
    ctx.lineTo(232.5 + i * 5.5, 70.9 + i * 0.9);
    ctx.lineTo(232.5 + i * 5.5, 76 + i * 0.3);
    ctx.lineTo(227 + i * 5.5, 77 + i * 0.3);
    ctx.fill();
  });
  // Ein Segelflugzeug in der Luft, eines am Boden
  const glider = (x: number, y: number, s: number, turn: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.scale(s, s);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#2a4a68';
    ctx.lineWidth = 0.6 / s;
    ctx.beginPath();
    ctx.ellipse(0, 0, 3.2, 2.2, 0, 0, Math.PI * 2);
    ctx.moveTo(-2, -0.8);
    ctx.lineTo(-30, -1.4);
    ctx.lineTo(-2, 0.8);
    ctx.moveTo(2, -0.8);
    ctx.lineTo(30, -1.4);
    ctx.lineTo(2, 0.8);
    ctx.moveTo(-1, -2);
    ctx.lineTo(0, -8);
    ctx.lineTo(1, -2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  glider(150, 29, 1, -0.17);
  glider(128, 104, 0.8, 0.02);
}

// --- Kreide ---

export type StationKind = 'done' | 'next' | 'open' | 'locked';

const WHITE = '#eef4ea';
const YELLOW = '#ffd868';

interface Spot {
  x: number;
  y: number;
  r: number;
  kind: StationKind;
  extra: boolean;
  stage: number;
  /** Unterkante der ganzen Station */
  bottom: number;
}

type P = readonly [number, number];

function pencil(ctx: CanvasRenderingContext2D, rnd: () => number) {
  /** Ein Strich aus zwei leicht versetzten Zügen, so wirkt er von Hand gezogen. */
  const line = (points: readonly P[], color = WHITE, width = 2.4, alpha = 0.9, dash: number[] = []) => {
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    for (const [w, a, wobble] of [[width, alpha, 0.5], [width * 0.45, alpha * 0.6, 1.6]] as const) {
      ctx.lineWidth = w;
      ctx.globalAlpha = a;
      ctx.beginPath();
      points.forEach(([x, y]) => ctx.lineTo(x + (rnd() - 0.5) * wobble * 2, y + (rnd() - 0.5) * wobble * 2));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  };
  const ring = (x: number, y: number, r: number, color?: string, width?: number, alpha?: number, dash?: number[]) => {
    const from = rnd() * Math.PI * 2;
    line(Array.from({ length: 25 }, (_, i) => {
      const a = from + (i / 22) * Math.PI * 2;
      const grow = r * (1 + (i / 24) * 0.07 - 0.035);
      return [x + Math.cos(a) * grow, y + Math.sin(a) * grow * 0.97] as const;
    }), color, width, alpha, dash);
  };
  const curve = (a: P, b: P, c: P, d: P): P[] => Array.from({ length: 19 }, (_, i) => {
    const t = i / 18;
    const u = 1 - t;
    const at = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
    return [at(0), at(1)] as const;
  });
  return { line, ring, curve };
}

type Pencil = ReturnType<typeof pencil>;

/** Kleines Segelflugzeug aus Kreide, Nase nach rechts */
function chalkGlider({ line }: Pencil, x: number, y: number, s: number): void {
  const at = (points: readonly P[]): P[] => points.map(([px, py]) => [x + (px * Math.cos(-0.12) - py * Math.sin(-0.12)) * s, y + (px * Math.sin(-0.12) + py * Math.cos(-0.12)) * s]);
  // Rumpf mit Kanzel, Seiten- und Höhenleitwerk, lange Flügel
  line(at([[24, 0], [19, -4], [10, -5], [2, -3], [-20, -1], [-24, -11], [-20, -11], [-15, -2], [-20, 1], [2, 3], [14, 4], [24, 0]]), YELLOW, 2.2, 1);
  line(at([[-27, -11], [-18, -11]]), YELLOW, 2.2, 1);
  line(at([[5, -2], [-9, -17], [-13, -16], [-5, -1]]), YELLOW, 2.2, 1);
  line(at([[4, 3], [-2, 12], [-6, 12], [-4, 3]]), YELLOW, 1.8, 0.9);
  line(at([[11, -4], [14, 0], [21, -1]]), WHITE, 1.4, 0.8);
}

/** Zieht die Fluglinie zwischen zwei Stationen. Zwischen zwei Spalten geht es im Aufwind wieder nach oben. */
function route(p: Pencil, a: Spot, b: Spot, gutter: number, flown: boolean): void {
  const style = [flown ? YELLOW : WHITE, flown ? 3 : 2, flown ? 0.95 : 0.42, flown ? [] : [7, 8]] as const;
  if (b.y < a.y) {
    const low = a.bottom + 9;
    const top = b.y - b.r - 14;
    const g = gutter;
    p.line(p.curve([a.x, a.y + a.r + 3], [a.x, low + 22], [g - 34, low + 10], [g, low - 8]), ...style);
    // Schleifen wie beim Kreisen
    const loop = Math.max(5, Math.min(9, a.r * 0.45));
    const turns = Math.max(2, Math.round((low - 8 - top) / (loop * 3.4)));
    p.line(Array.from({ length: turns * 14 + 1 }, (_, i) => {
      const t = i / (turns * 14);
      const w = t * turns * Math.PI * 2;
      return [g + Math.sin(w) * loop, low - 8 - (low - 8 - top) * t + (Math.cos(w) - 1) * loop * 0.45] as const;
    }), ...style);
    p.line(p.curve([g, top], [g + 3, top - 14], [b.x - 8, top - 14], [b.x - 2, b.y - b.r - 3]), ...style);
    return;
  }
  const [y0, y1] = [a.y + a.r + 3, b.y - b.r - 3];
  if (y1 - y0 < 4) return;
  const bend = (b.x >= a.x ? -1 : 1) * a.r * 0.5;
  p.line(p.curve([a.x, y0], [a.x + bend, y0 + (y1 - y0) * 0.45], [b.x + bend, y0 + (y1 - y0) * 0.55], [b.x, y1]), ...style);
}

/** Kleine Bilder in den freien Ecken der Tafel */
function doodle(p: Pencil, which: number, x: number, y: number, s: number): void {
  const at = (points: readonly P[]): P[] => points.map(([px, py]) => [x + px * s, y + py * s]);
  const draw = (points: readonly P[], color = WHITE, alpha = 0.5) => p.line(at(points), color, 2, alpha);
  if (which === 0) {
    // Sonne und Wolke mit warmer Luft darunter
    p.ring(x - 30 * s, y - 18 * s, 11 * s, YELLOW, 2, 0.6);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      draw([[-30 + Math.cos(a) * 15, -18 + Math.sin(a) * 15], [-30 + Math.cos(a) * 21, -18 + Math.sin(a) * 21]], YELLOW, 0.6);
    }
    draw([[-2, 4], [-6, -4], [2, -10], [10, -9], [14, -18], [28, -17], [31, -8], [42, -9], [45, 0], [38, 5], [-2, 4]]);
    for (const dx of [6, 20, 34]) {
      draw([[dx, 34], [dx, 13]], YELLOW, 0.55);
      draw([[dx - 4, 19], [dx, 12], [dx + 4, 19]], YELLOW, 0.55);
    }
  } else if (which === 1) {
    // Windsack am Platz
    draw([[-55, 26], [55, 26]]);
    draw([[-18, 26], [-18, -26]]);
    draw([[-18, -26], [30, -17], [30, -9], [-18, -8]]);
    for (const dx of [-4, 12]) draw([[dx, -23 + (dx + 18) * 0.05], [dx, -9]]);
    for (const dx of [-44, -30, 12, 34, 46]) draw([[dx - 4, 20], [dx, 26], [dx + 4, 19]]);
  } else if (which === 2) {
    // Hang mit Wind, der hinauf muss
    draw([[-55, 30], [-6, 24], [20, -14], [32, -4], [55, 30]]);
    for (const dy of [0, 14]) {
      draw([[-52, dy], [-28, dy - 2], [-8, dy - 12], [8, dy - 30]]);
      draw([[-1, dy - 27], [9, dy - 31], [9, dy - 21]]);
    }
  } else {
    // Ein Vogel und noch einer
    for (const [bx, by] of [[-24, -10], [14, 6], [34, -20]] as const) draw([[bx - 13, by - 4], [bx - 6, by - 8], [bx, by], [bx + 6, by - 8], [bx + 13, by - 4]]);
  }
}

/** Zeichnet den Lernweg hinter die Knöpfe. Die Lage kommt von den Stationen selbst. */
export function drawRoute(map: HTMLElement, canvas: HTMLCanvasElement): void {
  const box = map.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(box.width * dpr);
  canvas.height = Math.round(box.height * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const rnd = dice(5);
  const p = pencil(ctx, rnd);

  const stages = [...map.querySelectorAll<HTMLElement>('.stage')];
  const columns = stages.length > 1 && stages[1].getBoundingClientRect().left > stages[0].getBoundingClientRect().left + 40;
  // Die Lektionen für Fortgeschrittene bekommen Kreise, aber keinen Weg.
  const rows = [...stages, ...map.querySelectorAll<HTMLElement>('.advanced')];
  const spots: Spot[] = rows.flatMap((stage, index) => [...stage.querySelectorAll<HTMLElement>('button')].map((button) => {
    const c = button.querySelector('i')!.getBoundingClientRect();
    return {
      x: c.left - box.left + c.width / 2,
      y: c.top - box.top + c.height / 2,
      r: c.width / 2,
      kind: button.dataset.kind as StationKind,
      extra: button.classList.contains('extra'),
      stage: index,
      bottom: button.getBoundingClientRect().bottom - box.top,
    };
  }));
  const gap = parseFloat(getComputedStyle(map).columnGap) || 20;

  // Überschriften unterstreichen, Spalten trennen
  stages.forEach((stage) => {
    const title = stage.querySelector('h3 span')!.getBoundingClientRect();
    const [x0, x1, y] = [title.left - box.left - 3, title.right - box.left + 5, title.bottom - box.top + 2];
    p.line([[x0, y], [(x0 + x1) / 2, y + 2], [x1, y - 1]], YELLOW, 2.2, 0.7);
  });

  const path = spots.filter((s) => !s.extra);
  path.slice(1).forEach((b, i) => {
    const a = path[i];
    const gutter = columns ? stages[b.stage].getBoundingClientRect().left - box.left - gap / 2 : 0;
    route(p, a, b, gutter, a.kind === 'done' && (b.kind === 'done' || b.kind === 'next'));
  });

  for (const { x, y, r, kind, extra } of spots) {
    ctx.fillStyle = kind === 'done' ? 'rgba(255,216,104,0.2)' : kind === 'next' ? 'rgba(255,216,104,0.3)' : 'rgba(20,50,40,0.75)';
    ctx.beginPath();
    ctx.arc(x, y, r - 1, 0, Math.PI * 2);
    ctx.fill();
    if (kind === 'done') {
      p.ring(x, y, r, YELLOW, 2.6, 0.95);
      p.line([[x - r * 0.5, y], [x - r * 0.1, y + r * 0.45], [x + r * 0.85, y - r * 0.75]], WHITE, Math.max(3, r * 0.22), 1);
    } else if (kind === 'next') {
      p.ring(x, y, r, YELLOW, 3.4, 1);
      p.ring(x, y, r + 5, YELLOW, 2, 0.85);
      chalkGlider(p, x + r * 0.25, y - r - Math.max(9, r * 0.55), Math.max(0.6, r / 24));
    } else {
      p.ring(x, y, r, WHITE, 2.2, kind === 'locked' ? 0.34 : 0.9, extra || kind === 'open' ? [6, 5] : []);
    }
    if (kind === 'locked') {
      const k = r / 24;
      const [lx, ly] = [x + r * 0.92, y + r * 0.66];
      ctx.fillStyle = '#234539';
      ctx.fillRect(lx - 7 * k, ly - 3 * k, 14 * k, 11 * k);
      p.line([[lx - 7 * k, ly - 2 * k], [lx + 7 * k, ly - 2 * k], [lx + 7 * k, ly + 8 * k], [lx - 7 * k, ly + 8 * k], [lx - 7 * k, ly - 2 * k]], WHITE, 1.8, 0.72);
      p.line([[lx - 4 * k, ly - 3 * k], [lx - 4 * k, ly - 7 * k], [lx - 1.5 * k, ly - 10 * k], [lx + 1.5 * k, ly - 10 * k], [lx + 4 * k, ly - 7 * k], [lx + 4 * k, ly - 3 * k]], WHITE, 1.8, 0.72);
      p.line([[lx, ly + 1 * k], [lx, ly + 4 * k]], WHITE, 1.8, 0.72);
    }
  }

  if (columns) {
    let which = 0;
    stages.forEach((stage) => {
      const rect = stage.getBoundingClientRect();
      const last = stage.querySelector('button:last-of-type')!.getBoundingClientRect();
      const floor = map.querySelector('.advanced')?.getBoundingClientRect().top ?? box.bottom;
      const free = floor - last.bottom - 14;
      const s = Math.min(1.35, free / 80, rect.width / 150);
      if (s > 0.6) doodle(p, which++, rect.left - box.left + rect.width / 2, last.bottom - box.top + 14 + free / 2, s);
    });
  }

  // Körnung: kleine Löcher lassen den Schiefer durchscheinen.
  ctx.globalCompositeOperation = 'destination-out';
  const holes = Math.min(30000, (box.width * box.height) / 26);
  for (let i = 0; i < holes; i++) {
    ctx.globalAlpha = 0.25 + rnd() * 0.6;
    ctx.fillStyle = '#000';
    ctx.fillRect(rnd() * box.width, rnd() * box.height, 1.3, 1);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

// --- Disteln ---

/** Ein Strauß Disteln, wie es ihn nach dem ersten Alleinflug gibt */
export function thistles(): string {
  const rnd = dice(23);
  const f = (n: number) => n.toFixed(1);
  const stems = [[46, 62, -24], [82, 30, -8], [122, 44, 10], [156, 74, 26], [104, 78, 2]] as const;
  const leaf = (x: number, y: number, turn: number, s: number) => {
    const edge = (side: number) => Array.from({ length: 5 }, (_, i) => `L${f(8 + i * 8)} ${f(side * (10 - i * 1.6))} L${f(12 + i * 8)} ${f(side * (3.5 - i * 0.5))}`);
    return `<g transform="translate(${f(x)} ${f(y)}) rotate(${turn}) scale(${s})"><path d="M0 0 ${edge(-1).join(' ')} L52 0 ${edge(1).reverse().join(' ')} Z" fill="#6f9a63" stroke="#47703f" stroke-width="1"/><path d="M0 0 L44 0" stroke="#b7d0a0" stroke-width="1.2" fill="none"/></g>`;
  };
  const head = (x: number, y: number, turn: number) => {
    const tuft = Array.from({ length: 34 }, (_, i) => {
      const a = -Math.PI / 2 + ((i / 33) - 0.5) * 2.1;
      const l = 20 + rnd() * 12;
      return `<path d="M${f(Math.cos(a) * 5)} -10 Q${f(Math.cos(a) * l * 0.4)} ${f(-14 - l * 0.4)} ${f(Math.cos(a) * l)} ${f(-8 + Math.sin(a) * l)}" stroke="${['#8d3fa8', '#a95bc4', '#c987da', '#6f2f8c'][i % 4]}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    }).join('');
    const spikes = Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * Math.PI;
      const [cx, cy] = [Math.cos(a) * 12, Math.sin(a) * 13 - 2];
      return `<path d="M${f(cx * 0.8)} ${f(cy * 0.8)} L${f(cx * 1.55)} ${f(cy * 1.35 - 3)}" stroke="#56793f" stroke-width="2" stroke-linecap="round"/>`;
    }).join('');
    const scales = [0, 1, 2].map((r) => Array.from({ length: 4 - (r === 2 ? 2 : 0) }, (_, i) => {
      const cx = -9 + i * 6 + (r % 2) * 3 + (r === 2 ? 6 : 0);
      return `<path d="M${cx - 3} ${-4 + r * 5} l3 5 l3 -5" fill="none" stroke="#a6c280" stroke-width="1.2"/>`;
    }).join('')).join('');
    return `<g transform="translate(${x} ${y}) rotate(${turn})">${tuft}${spikes}<path d="M-12 -10 Q-14 10 0 13 Q14 10 12 -10 Q0 -6 -12 -10Z" fill="#6c8f4b" stroke="#47652f" stroke-width="1.4"/>${scales}</g>`;
  };
  const bunch = stems.map(([x, y, turn]) => {
    const bend = (x + 100) / 2 + (x - 100) * 0.1;
    return `<path d="M100 186 Q${f(bend)} 130 ${x} ${y + 10}" stroke="#55803f" stroke-width="4" fill="none" stroke-linecap="round"/>${leaf(bend, 128, x < 100 ? 195 + turn : -15 + turn, 0.8 + rnd() * 0.3)}`;
  }).join('');
  const bow = '<path d="M84 164 Q100 172 116 164 L114 177 Q100 184 86 177Z" fill="#d9502c"/><path d="M100 172 Q70 156 68 174 Q72 186 100 173 Q130 156 132 174 Q128 186 100 173" fill="#e86a3c" stroke="#a83a1c" stroke-width="1.5"/><path d="M97 174 L82 204 L91 201 L96 208 L102 176 M103 174 L120 202 L111 201 L108 209 L99 176" fill="#d9502c" stroke="#a83a1c" stroke-width="1"/><circle cx="100" cy="173" r="5" fill="#c4421f"/>';
  const tails = [-16, -6, 5, 15].map((dx) => `<path d="M100 172 L${100 + dx} 214" stroke="#4c7438" stroke-width="3.5" stroke-linecap="round"/>`).join('');
  return `${tails}${bunch}${leaf(98, 162, 205, 1)}${leaf(102, 160, -28, 1)}${stems.map(([x, y, turn]) => head(x, y, turn)).join('')}${bow}`;
}
