import './loading.css';
import { waterFor } from '../../config/planes';
import { curveOf, rangeFor } from '../../flight/curve';
import { polarOf } from '../../flight/polar';
import { glideTo, polarChart } from '../polar-chart';
import { LOADS, PLANE, climbRace, DAYS, dayRace, duration, glideRace, HEIGHT, positionAt, COURSE, type Day, type Leg, type Load } from '../../school/loading';
import { drawGlider } from '../../render/glider';
import { paletteAt, type Palette } from '../../render/palette';
import { lookOf, type Look } from '../../render/shape';
import { label, LAND, path } from './art';
import type { LessonView, Workshop } from './view';

/** Leicht ist grün und leer, schwer ist orange und trägt einen Rucksack. Dazu steht immer das Wort. */
const TINT: Record<Load, string> = { light: '#2f9e57', heavy: '#e8781f' };
const NAME: Record<Load, string> = { light: 'leicht', heavy: 'schwer' };

function lookFor(load: Load): Look {
  const look = lookOf(PLANE);
  const heavy = load === 'heavy';
  const colors = heavy
    ? { wing: '#ffb864', wingBack: '#f5a044', wingBelow: '#d98a35', wingBelowBack: '#c27a2c', body: '#ffb864', bodyBelow: '#c8792b', tip: '#8f3a0a', accent: '#8f3a0a' }
    : { ...look.colors, tip: TINT.light, accent: TINT.light };
  return { ...look, colors };
}

// --- Die kleinen Filme ---

type Film = 'glide' | 'climb' | Day['id'];
interface Race {
  film: Film;
  legs: Record<Load, Leg[]>;
  /** Wessen Flugzeug das eigene ist, nur beim Packen */
  mine?: Load;
}

const race = (film: Film, mine?: Load): Race => {
  const make = film === 'glide' ? glideRace : film === 'climb' ? climbRace : (load: Load) => dayRace(load, DAYS.find((d) => d.id === film)!);
  return { film, legs: { light: make('light'), heavy: make('heavy') }, mine };
};

/** Der Sieger kommt nach so vielen Sekunden Film an */
const WINNER = 5;
/** Spielsekunden je Filmsekunde und Länge des Films */
function timing({ legs }: Race) {
  const times = LOADS.map((l) => duration(legs[l]));
  const [fast, slow] = [Math.min(...times), Math.max(...times)];
  const scale = fast / WINNER;
  return { scale, length: Math.min(slow, fast * 1.3) / scale + 0.5 };
}

const BADGE_FONT = "'Segoe UI Variable Display', 'Avenir Next', 'Segoe UI', system-ui, sans-serif";

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, fill: string, color: string, size: number, edge = ''): void {
  ctx.font = `700 ${size}px ${BADGE_FONT}`;
  const w = ctx.measureText(text).width + size * 1.1;
  const left = Math.max(2, Math.min(ctx.canvas.clientWidth - w - 2, x - w / 2));
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(left, y - size * 0.8, w, size * 1.6, size * 0.8);
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + w / 2, y + 0.5);
}

/** Der Rucksack obenauf, unübersehbar */
function backpack(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.save();
  const k = s * 0.66;
  ctx.translate(x - s * 0.4, y - s * 1.35);
  ctx.rotate(-0.08);
  ctx.lineWidth = Math.max(1, k * 0.28);
  ctx.strokeStyle = '#4a2812';
  ctx.fillStyle = '#9a5b2c';
  ctx.beginPath();
  ctx.roundRect(-k * 1.7, -k * 1.7, k * 3.4, k * 3.1, k * 1.1);
  ctx.fill();
  ctx.stroke();
  // Deckel und Vordertasche
  ctx.fillStyle = '#c17c42';
  ctx.beginPath();
  ctx.roundRect(-k * 1.7, -k * 1.7, k * 3.4, k * 1.3, [k * 1.1, k * 1.1, k * 0.3, k * 0.3]);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-k * 0.95, k * 0.15, k * 1.9, k * 0.95, k * 0.3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffd36b';
  ctx.fillRect(-k * 0.2, -k * 0.75, k * 0.4, k * 0.55);
  ctx.restore();
}

interface Pose {
  x: number;
  y: number;
  heading: number;
  pitch: number;
  bank: number;
}

interface Frame {
  w: number;
  h: number;
  /** Größe der Flugzeuge in Pixeln je Meter */
  size: number;
  /** Ort eines Flugzeugs nach so vielen Spielsekunden */
  pose(load: Load, seconds: number): Pose;
}

/** Abstand der Bahnen vom Rand */
const marginOf = (w: number, size: number) => Math.max(size * 7, w * 0.09);

function frameOf(r: Race, w: number, h: number): Frame {
  const size = Math.max(4, Math.min(9.5, w / 80, h / 28));
  const ground = h - Math.max(14, h * 0.09);
  const lane = (load: Load) => (load === 'light' ? -1 : 1);
  const spin = (seconds: number) => (seconds / timing(r).scale) * ((Math.PI * 2) / 1.6);
  const margin = marginOf(w, size);
  const pose = (load: Load, seconds: number): Pose => {
    const p = positionAt(r.legs[load], seconds);
    if (r.film === 'glide') {
      const x = margin + (w - 2 * margin) * (p.x / r.legs[load][0].x1);
      // Zwei Bahnen übereinander, sonst verdeckt eins das andere.
      const top = load === 'light' ? h * 0.25 : h * 0.6;
      return { x, y: top + h * 0.17 * (1 - p.h / HEIGHT) * 1.4, heading: 0, pitch: -0.09, bank: 0 };
    }
    if (r.film === 'climb') {
      const a = spin(seconds) + (load === 'heavy' ? 1 : 0);
      const cx = w * (load === 'light' ? 0.28 : 0.72);
      const radius = Math.min(w * 0.11, size * 7);
      const y = ground - size * 3 - (p.h / HEIGHT) * (ground - size * 3 - h * 0.34);
      const flying = seconds > 0 && !p.done;
      return { x: cx + (flying || seconds === 0 ? Math.sin(a) * radius : 0), y: y + (flying || seconds === 0 ? Math.cos(a) * radius * 0.28 : 0), heading: flying || seconds === 0 ? a : 0, pitch: 0, bank: load === 'heavy' ? 0.6 : 0.35 };
    }
    const top = h * 0.36;
    const y = ground - size * 4 - (p.h / HEIGHT) * (ground - size * 4 - top) + lane(load) * size * 3.5;
    const x = margin + (w - 2 * margin) * (p.x / COURSE);
    if (p.leg.kind === 'climb' && !p.done) {
      const a = spin(p.spent);
      const radius = size * 3;
      return { x: x + Math.sin(a) * radius, y: y + (Math.cos(a) - 1) * radius * 0.3, heading: a, pitch: 0, bank: load === 'heavy' ? 0.6 : 0.35 };
    }
    return { x, y, heading: 0, pitch: -0.12, bank: 0 };
  };
  return { w, h, size, pose };
}

function puff(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, alpha: number): void {
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.beginPath();
  for (const [dx, dy, r] of [[-1.1, 0, 0.7], [-0.4, -0.45, 0.85], [0.55, -0.35, 0.75], [1.2, 0, 0.55], [0, 0.05, 0.9]]) {
    ctx.moveTo(x + dx * s + r * s, y + dy * s);
    ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
  }
  ctx.fill();
}

/** Aufsteigende Luft: eine warme Säule mit Pfeilen, die nach oben wandern */
function thermal(ctx: CanvasRenderingContext2D, x: number, top: number, bottom: number, half: number, strength: number, time: number): void {
  const fill = ctx.createLinearGradient(x - half, 0, x + half, 0);
  const warm = `255,150,60`;
  fill.addColorStop(0, `rgba(${warm},0)`);
  fill.addColorStop(0.5, `rgba(${warm},${0.2 + strength * 0.35})`);
  fill.addColorStop(1, `rgba(${warm},0)`);
  ctx.fillStyle = fill;
  ctx.fillRect(x - half, top, half * 2, bottom - top);
  ctx.strokeStyle = `rgba(255,255,255,${0.45 + strength * 0.4})`;
  ctx.lineWidth = Math.max(1.5, half * (0.06 + strength * 0.06));
  ctx.lineCap = 'round';
  const count = strength > 0.5 ? 4 : 2;
  for (let i = 0; i < count; i++) {
    const k = (i / count + time * (0.12 + strength * 0.4)) % 1;
    const y = bottom - k * (bottom - top);
    const dx = (i % 2 ? 0.3 : -0.3) * half;
    const a = Math.min(half * 0.22, 11);
    ctx.globalAlpha = Math.sin(k * Math.PI);
    ctx.beginPath();
    ctx.moveTo(x + dx - a, y + a);
    ctx.lineTo(x + dx, y);
    ctx.lineTo(x + dx + a, y + a);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function background(ctx: CanvasRenderingContext2D, { w, h }: Frame, p: Palette): void {
  const rgb = (c: readonly number[]) => `rgb(${c.map(Math.round).join(',')})`;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, rgb(p.skyTop));
  sky.addColorStop(1, rgb(p.skyLow));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const ground = h - Math.max(14, h * 0.09);
  const hills = (color: readonly number[], base: number, amp: number, step: number, phase: number) => {
    ctx.fillStyle = rgb(color);
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, base - amp * (0.5 + 0.3 * Math.sin(x / step + phase) + 0.2 * Math.sin(x / (step * 0.37) + phase * 2)));
    ctx.lineTo(w, h);
    ctx.fill();
  };
  hills(p.hillFar, ground, h * 0.17, 70, 1);
  hills(p.hillMid, ground, h * 0.09, 46, 4);
  ctx.fillStyle = '#6f9a55';
  ctx.fillRect(0, ground, w, h - ground);
}

/** Ein Bild des Films nach `seconds` Spielsekunden. `clock` bewegt Luft und Wolken auch im Stand. */
function draw(ctx: CanvasRenderingContext2D, r: Race, f: Frame, seconds: number, clock: number): void {
  const p = paletteAt(13);
  const { w, h, size } = f;
  background(ctx, f, p);
  const ground = h - Math.max(14, h * 0.09);
  if (r.film === 'climb') {
    for (const x of [w * 0.28, w * 0.72]) {
      thermal(ctx, x, h * 0.17, ground, Math.min(w * 0.19, size * 17), 0.55, clock);
      puff(ctx, x, h * 0.13, Math.max(14, h * 0.085), 0.95);
    }
  } else if (r.film === 'glide') {
    for (const [x, y, s] of [[0.22, 0.12, 0.05], [0.64, 0.08, 0.04], [0.9, 0.22, 0.035]]) puff(ctx, w * x + Math.sin(clock * 0.3 + x * 9) * 4, h * y, Math.max(8, h * s), 0.7);
  } else {
    const day = DAYS.find((d) => d.id === r.film)!;
    const strong = day.id === 'strong';
    const margin = marginOf(w, size);
    for (let i = 1; i <= day.thermals; i++) {
      const x = margin + (w - 2 * margin) * (i / (day.thermals + 1));
      // Die Wolken dürfen nicht zusammenwachsen, sonst sieht man nicht, dass es viele sind.
      const gap = (w - 2 * margin) / (day.thermals + 1);
      thermal(ctx, x, h * 0.17, ground, strong ? Math.min(size * 6, gap * 0.45) : size * 3.5, strong ? 0.9 : 0.15, clock + i * 0.37);
      puff(ctx, x, h * 0.12, strong ? Math.min(Math.max(9, h * 0.08), gap * 0.24) : Math.max(6, h * 0.04), strong ? 1 : 0.6);
    }
  }
  if (r.film !== 'climb') flag(ctx, w - marginOf(w, size) * 0.3, h, ground);
  const times = { light: duration(r.legs.light), heavy: duration(r.legs.heavy) };
  const winner: Load = times.light < times.heavy ? 'light' : 'heavy';
  const names = Math.max(12, Math.min(16, w / 34));
  // Die Spur zeigt auch im Standbild, wer wo entlanggeflogen ist.
  for (const load of LOADS) {
    const until = Math.min(seconds, times[load]);
    if (until <= 0) continue;
    ctx.strokeStyle = TINT[load];
    ctx.lineWidth = Math.max(2, size * 0.6);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.setLineDash([size * 0.4, size * 1.6]);
    ctx.beginPath();
    for (let i = 0; i <= 160; i++) {
      const { x, y } = f.pose(load, (until * i) / 160);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const load of LOADS) {
    const pose = f.pose(load, seconds);
    const bob = Math.sin(clock * 2.4 + (load === 'light' ? 0 : 2)) * size * 0.35;
    const y = pose.y + bob;
    drawGlider(ctx, pose.x, y, size, { heading: pose.heading, pitch: pose.pitch, bank: pose.bank, brakes: 0, flex: 0.2 }, p, lookFor(load));
    if (load === 'heavy') backpack(ctx, pose.x, y, size);
    const text = r.mine === undefined ? NAME[load] : load === r.mine ? `Du: ${NAME[load]}` : NAME[load];
    // Fliegen zwei übereinander, steht die Schrift außen, damit nichts verdeckt wird.
    const above = load === 'light' && r.film !== 'climb';
    const tag = y + (above ? -1 : 1) * Math.max(size * 2.9, names * 1.6);
    // Der Sieger trägt es gleich im Namensschild, mit goldenem Rand.
    const first = load === winner && seconds >= times[load];
    pill(ctx, pose.x, tag, first ? `${text} · Erster!` : text, TINT[load], '#fff', names, first ? '#ffd36b' : '');
  }
}

/** Die Zielfahne */
function flag(ctx: CanvasRenderingContext2D, x: number, h: number, ground: number): void {
  const top = h * 0.2;
  ctx.strokeStyle = '#14263b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, ground);
  ctx.lineTo(x, top);
  ctx.stroke();
  const a = Math.max(5, h * 0.028);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillStyle = (row + col) % 2 ? '#14263b' : '#fff';
      ctx.fillRect(x - (col + 1) * a, top + row * a, a, a);
    }
  }
}

// --- Die Seite ---

const icon = (day: Day) => {
  const strong = day.id === 'strong';
  const xs = strong ? [10, 24, 38, 52, 66] : [20, 56];
  return `<svg viewBox="0 0 76 30" aria-hidden="true">${xs.map((x) => `<path class="lw-air" style="opacity:${strong ? 1 : 0.5}" d="M${x} 29 V${strong ? 14 : 19} m-3 4 l3 -4 l3 4"/><path class="lw-puff" transform="translate(${x} ${strong ? 9 : 14}) scale(${strong ? 1 : 0.55})" d="M-9 3 q-4 -5 2 -6 q0 -7 7 -6 q8 -1 7 6 q6 1 2 6Z"/>`).join('')}</svg>`;
};

const DAY_NAME: Record<Day['id'], string> = { weak: 'wenige schwache Aufwinde', strong: 'viele starke Aufwinde' };

interface Round {
  film: Film;
  ask: string;
  choices: readonly [Load, string][];
  best: Load;
  /** Was man dem Kind nach dem Film sagt, je nach Tipp */
  said(pick: Load): string;
}

const GUESS: Round['choices'] = [['light', 'Der Leichte'], ['heavy', 'Der Schwere']];
const PACK: Round['choices'] = [['light', 'Leicht packen'], ['heavy', 'Schwer packen']];
const guess = (pick: Load, best: Load) => (pick === best ? 'Richtig geraten!' : 'Falsch geraten, das macht gar nichts.');

const ROUNDS: readonly Round[] = [
  {
    film: 'glide', best: 'heavy', choices: GUESS,
    ask: 'Rennen 1: Beide gleiten los. Wer ist zuerst da?',
    said: (pick) => `${guess(pick, 'heavy')} Der Schwere war zuerst da. Schwer ist schneller.`,
  },
  {
    film: 'climb', best: 'light', choices: GUESS,
    ask: 'Rennen 2: Beide kreisen im Aufwind. Wer ist zuerst oben?',
    said: (pick) => `${guess(pick, 'light')} Der Leichte war zuerst oben. Leicht steigt besser.`,
  },
  {
    film: 'weak', best: 'light', choices: PACK,
    ask: 'Jetzt packst du! Heute: wenige, schwache Aufwinde.',
    said: (pick) => (pick === 'light' ? 'Gut gepackt! Leicht steigst du hier viel besser.' : 'Zu schwer! In schwachen Aufwinden kommst du kaum hoch.'),
  },
  {
    film: 'strong', best: 'heavy', choices: PACK,
    ask: 'Neuer Tag: viele, starke Aufwinde. Wie packst du?',
    said: (pick) => (pick === 'heavy' ? 'Gut gepackt! Hoch kommst du fix, und schwer bist du schneller.' : 'Zu leicht! Starke Aufwinde heben auch den Schweren schnell.'),
  },
];

// --- Zum Schluss: dieselben zwei Flugzeuge als Kurve ---

const curveAt = (share: number) => curveOf(polarOf(PLANE, waterFor(PLANE) * share));
const EMPTY = curveAt(0);

/** Zeigt die Kurve des leichten Flugzeugs. Liefert eine Funktion, die Gewicht ein- und wieder auslädt. */
function weightCurve(box: HTMLElement): (heavy: boolean) => void {
  box.replaceChildren();
  const chart = polarChart(box, { toggle: true });
  const range = rangeFor([EMPTY, curveAt(1)]);
  let share = 0;
  let stop = () => {};
  const paint = () => chart.update({
    range,
    curves: [
      { curve: curveAt(share), tone: share > 0.5 ? 'heavy' : 'light', name: share > 0.5 ? 'schwer' : 'leicht' },
      // Die alte Kurve bleibt blass stehen, damit man sieht, wohin die neue gerutscht ist.
      ...(share > 0 ? [{ curve: EMPTY, tone: 'light' as const, faint: true, name: 'vorher: leicht' }] : []),
    ],
    line: true,
    far: true,
    long: true,
  });
  paint();
  return (heavy) => {
    stop();
    stop = glideTo(share, heavy ? 1 : 0, (value) => {
      share = value;
      paint();
    });
  };
}

const workshop: Workshop = (root, solved) => {
  root.innerHTML = `<div class="lw">
    <ol class="lw-steps"></ol>
    <div class="lw-stage"><canvas role="img"></canvas></div>
    <div class="lw-curve"></div>
    <div class="lw-side">
      <p class="lw-ask"></p>
      <div class="lw-choices"></div>
      <p class="lw-said" role="status"></p>
      <div class="lw-next" hidden><button type="button" class="lw-forward"></button><button type="button" class="lw-again">Nochmal ansehen</button></div>
    </div>
  </div>`;
  const find = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const page = find('.lw');
  const canvas = find<HTMLCanvasElement>('canvas');
  const ctx = canvas.getContext('2d')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  let index = 0;
  let pick: Load | null = null;
  let playing = false;
  let t = 0;
  let current = race(ROUNDS[0].film);
  let done = false;
  /** Die Rennen sind vorbei, jetzt kommt die Kurve dazu. */
  let curving = false;

  const round = () => ROUNDS[index];
  const ended = () => pick !== null && !playing;

  const steps = () => {
    const packing = index >= 2 && !curving;
    const list = find('.lw-steps');
    list.classList.toggle('lw-days', packing);
    list.innerHTML = packing
      ? DAYS.map((day, i) => `<li class="${index - 2 === i ? 'lw-now' : ''} ${done || index - 2 > i ? 'lw-done' : ''}">${icon(day)}<span>Tag ${i + 1}: ${DAY_NAME[day.id]}</span></li>`).join('')
      : ['Gleiten', 'Steigen', 'Packen', 'Die Kurve'].map((name, i) => {
        const now = curving ? 3 : index;
        return `<li class="${i === now ? 'lw-now' : ''} ${i < now ? 'lw-done' : ''}">${name}</li>`;
      }).join('');
  };

  // --- Zeichnen ---
  let last = 0;
  let clock = 0;
  let request = 0;
  const paint = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const { scale } = timing(current);
    draw(ctx, current, frameOf(current, w, h), t * scale, clock);
  };
  const tick = (now: number) => {
    request = 0;
    // Die Seite ist weg oder verdeckt: Dann ruht alles.
    if (!canvas.isConnected || !canvas.getClientRects().length) return;
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (!still.matches) clock += dt;
    if (playing) {
      t += dt;
      if (t >= timing(current).length) finish();
    }
    paint();
    if (!still.matches) request = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (request) return;
    last = performance.now();
    request = requestAnimationFrame(tick);
  };
  new ResizeObserver(() => {
    paint();
    wake();
  }).observe(canvas);

  // --- Ablauf ---
  const show = () => {
    const { ask, choices } = round();
    current = race(round().film, index >= 2 ? pick ?? 'light' : undefined);
    steps();
    find('.lw-ask').textContent = ask;
    canvas.setAttribute('aria-label', `Zwei Flugzeuge, eines leicht, eines schwer. ${ask}`);
    find('.lw-choices').replaceChildren(...choices.map(([load, text]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `lw-choice lw-${load}`;
      button.textContent = text;
      button.addEventListener('click', (e) => {
        if (e.detail < 2) choose(load);
      });
      return button;
    }));
    // Vor dem Tipp trägt beim Packen noch keiner „Du“.
    if (pick === null) current.mine = undefined;
    page.dataset.state = 'ask';
    find('.lw-said').textContent = '';
    find('.lw-next').hidden = true;
    paint();
    wake();
  };

  const play = () => {
    t = 0;
    playing = true;
    page.dataset.state = 'film';
    find('.lw-said').textContent = '';
    find('.lw-next').hidden = true;
    if (still.matches) {
      t = timing(current).length;
      finish();
      paint();
    } else wake();
  };

  function choose(load: Load): void {
    if (pick !== null) return;
    pick = load;
    if (index >= 2) current.mine = load;
    play();
  }

  function finish(): void {
    playing = false;
    t = timing(current).length;
    const { said, best } = round();
    // Beim Raten geht es immer weiter, beim Packen erst mit dem passenden Gepäck.
    const retry = index >= 2 && pick !== best;
    const final = index === ROUNDS.length - 1 && !retry;
    page.dataset.state = 'said';
    if (final) find('.lw-ask').textContent = 'Schwer ist schneller, leicht steigt besser.';
    find('.lw-said').textContent = said(pick!);
    const forward = find<HTMLButtonElement>('.lw-forward');
    forward.textContent = retry ? 'Anders packen' : final ? 'Und warum?' : index === 0 ? 'Weiter zu Rennen 2' : index === 1 ? 'Jetzt packst du' : 'Zum zweiten Tag';
    find('.lw-next').hidden = false;
    forward.focus({ preventScroll: true });
  }

  /** Erst nach den Rennen: dieselbe Sache als Kurve. Fertig ist, wer einmal Gewicht eingeladen hat. */
  const curve = () => {
    curving = true;
    page.dataset.state = 'curve';
    steps();
    find('.lw-ask').textContent = 'Das ist die Kurve vom leichten Flugzeug. Lade Gewicht ein!';
    find('.lw-said').textContent = '';
    find('.lw-next').hidden = true;
    const load = weightCurve(find('.lw-curve'));
    let heavy = false;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lw-choice lw-heavy';
    button.textContent = 'Gewicht einladen';
    button.addEventListener('click', (e) => {
      if (e.detail > 1) return;
      heavy = !heavy;
      load(heavy);
      button.textContent = heavy ? 'Gewicht ausladen' : 'Gewicht einladen';
      button.className = `lw-choice lw-${heavy ? 'light' : 'heavy'}`;
      find('.lw-ask').textContent = 'Schwer ist schneller, nicht schlechter im Gleiten.';
      find('.lw-said').textContent = heavy
        ? 'Die Kurve rutscht nach rechts, also zu mehr Tempo. Der gelbe Strich streift beide.'
        : 'Leicht sinkt weniger: Der höchste Punkt der Kurve liegt höher.';
      if (done) return;
      done = true;
      solved();
      document.getElementById('workshop-done')!.scrollIntoView({ block: 'nearest' });
    });
    find('.lw-choices').replaceChildren(button);
    button.focus({ preventScroll: true });
  };

  find('.lw-forward').addEventListener('click', (e) => {
    if ((e as MouseEvent).detail >= 2) return;
    if (index === ROUNDS.length - 1 && pick === round().best) return curve();
    if (!(index >= 2 && pick !== round().best)) index++;
    pick = null;
    t = 0;
    show();
    find<HTMLButtonElement>('.lw-choice').focus({ preventScroll: true });
  });
  find('.lw-again').addEventListener('click', () => ended() && play());
  // Leertaste und Eingabe drücken hier den Knopf, die Flugsteuerung soll sie nicht schlucken.
  root.querySelector('.lw')!.addEventListener('keydown', (e) => {
    const { key } = e as KeyboardEvent;
    if ((key === 'Enter' || key === ' ') && (e.target as Element).closest('button')) e.stopPropagation();
  });
  show();
};

// --- Erklärseite: der Rucksack am Berg ---

const rider = (x: number, y: number, turn: number, pack: boolean) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(0.78)">
  ${pack ? '<rect x="-27" y="-58" width="23" height="31" rx="9" fill="#9a5b2c" stroke="#14263b" stroke-width="2.5"/><path d="M-24 -46 h17" stroke="#ffd36b" stroke-width="4"/>' : ''}
  <path d="M-12 -12 L-4 -26 L-7 -45 M-4 -26 L12 -12 M-6 -38 L10 -28" fill="none" stroke="${pack ? '#e8781f' : '#2f9e57'}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="-4" cy="-55" r="9" fill="#ffd9b0" stroke="#14263b" stroke-width="2"/>
  <path d="M-16 -8 H16" stroke="#14263b" stroke-width="4" stroke-linecap="round"/>
  <circle cx="-14" cy="-7" r="8" fill="#fff" stroke="#14263b" stroke-width="3"/><circle cx="14" cy="-7" r="8" fill="#fff" stroke="#14263b" stroke-width="3"/></g>`;

const ART = [
  LAND,
  '<path class="crop" d="M0 72 L250 172 H270 L520 72 V176 H0Z"/>',
  path('M20 68 L236 154'), path('M286 154 L500 68'),
  rider(206, 142, 22, true), rider(92, 97, 22, false),
  rider(392, 112, -22, false), rider(310, 145, -22, true),
  label(134, 30, 'bergab: schwer vorn'), label(392, 30, 'bergauf: leicht vorn'),
  label(134, 191, 'mit Rucksack schneller'), label(392, 191, 'ohne Rucksack leichter hoch'),
];

export const loading: LessonView = { art: ART.join(''), workshop };
