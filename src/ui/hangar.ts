import './hangar.css';
import { CLUB, waterFor, type PlaneChoice } from '../config/planes';
import { planeName, planeOf, type Aircraft } from '../meta/hangar';
import { Hall, isNarrow, seenSpan, type HallView, type Room, type Row } from '../render/base/hangar-inside';
import { lookOf } from '../render/shape';
import { hallCurvePanel } from './hall-curve';
import { afterSwipe, clampIndex, nearest, reachKm, ROW, stalls } from './hangar-row';
import { clubFacts, facts, make, type Facts } from './planes';
import { showScreen, type MenuChoice } from './screens';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const screen = el('planes');
const canvas = el<HTMLCanvasElement>('hall-view');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const hall = new Hall();
const curve = hallCurvePanel(screen);
screen.querySelector('.hall-power')!.append(curve.button);

let view: HallView;
let aircraft: Aircraft;
/** Stellplatz, zu dem gerade gegangen wird */
let index = 0;
/** Kameraort in Metern */
let pos = 0;
let row: Row = { planes: [], centres: [0] };
let room: Room = { left: 0, top: 0, width: 0, height: 0 };
let running = 0;
let last = 0;
/** Finger oder Maus zieht gerade am Bild. */
let drag: { x: number; pos: number; moved: number; id: number } | null = null;

/** Öffnet die Halle vor dem gewählten Flugzeug. */
export function showPlanes(chosen: Aircraft, outside: HallView): void {
  aircraft = chosen;
  view = outside;
  index = Math.max(0, ROW.indexOf(chosen.plane));
  curve.hide();
  showScreen('planes');
  // Erst beschriften, dann messen: Wie hoch das Schild ist, hängt vom Text ab.
  sign();
  measure();
  pos = row.centres[index];
  el('hall-pick').focus({ preventScroll: true });
  wake();
}

/** Nach dem Einfüllen oder Ablassen */
export function updateHallWater(chosen: Aircraft): void {
  aircraft = chosen;
  curve.set({ plane: ROW[index], wet: aircraft.wet });
  for (const button of el('hall-water').querySelectorAll<HTMLElement>('[data-menu]')) {
    button.setAttribute('aria-pressed', String((button.dataset.menu === 'ballast:full') === chosen.wet));
  }
}

/** Stellplätze und freie Fläche passen zur Bildschirmform. */
function measure(): void {
  const card = el('hangar').getBoundingClientRect();
  const head = el('hall-head').getBoundingClientRect();
  // Im flachen Querformat steht das Schild rechts, sonst unten.
  const side = card.left > innerWidth * 0.3;
  const top = side ? 0 : head.bottom;
  room = { left: 0, top, width: side ? card.left : innerWidth, height: (side ? innerHeight : card.top) - top };
  const halves = ROW.map((choice) => lookOf(planeOf(choice)).half);
  row = { planes: ROW.map(planeOf), centres: stalls(halves, seenSpan(isNarrow(room))) };
  const stage = el('hall-stage').style;
  Object.assign(stage, { left: '0px', top: `${head.bottom}px`, width: `${room.width}px`, height: `${Math.max(60, (side ? innerHeight : card.top) - head.bottom)}px` });
}

function paint(clock: number): void {
  const ratio = Math.min(2, devicePixelRatio || 1);
  const [w, h] = [Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)];
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  const ctx = canvas.getContext('2d', { alpha: false })!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  hall.draw(ctx, innerWidth, innerHeight, view, row, room, pos, clock);
}

/** Zeichnet, solange die Halle zu sehen ist. Ohne Bewegung reicht ein Bild je Änderung. */
function wake(): void {
  if (running) return;
  last = performance.now();
  running = requestAnimationFrame(tick);
}

function tick(now: number): void {
  running = 0;
  if (screen.hidden) return;
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  const goal = row.centres[index];
  if (!drag) {
    pos = calm.matches ? goal : pos + (goal - pos) * (1 - Math.exp(-7 * dt));
    if (Math.abs(goal - pos) < 0.01) pos = goal;
  }
  paint(calm.matches ? 0 : now / 1000);
  if (!calm.matches || drag || pos !== goal) running = requestAnimationFrame(tick);
}

function go(to: number): void {
  const next = clampIndex(to);
  const changed = next !== index;
  // Über viele Plätze hinweg geht man nicht, man steht gleich kurz davor.
  if (Math.abs(next - index) > 3 && !drag) pos = row.centres[next - Math.sign(next - index) * 2];
  index = next;
  if (changed) sign();
  wake();
}

const meaning = (values: Facts) => {
  const [glide, sink] = [values.glide, values.sink].map((v) => Number(v.replace(',', '.')));
  return { km: reachKm(glide), cm: Math.round(sink * 100) };
};

/** Das Schild zum Flugzeug in der Mitte */
function sign(): void {
  const choice: PlaneChoice = ROW[index];
  const plane = planeOf(choice);
  const values = plane ? facts(plane) : clubFacts();
  const { km, cm } = meaning(values);

  el('hall-name').textContent = planeName(choice);
  curve.set({ plane: choice, wet: aircraft.wet });
  el('hall-about').textContent = plane ? `${plane.klass} · Erstflug ${plane.year} · ${plane.seats === 2 ? 'zwei Sitze' : 'ein Sitz'}` : 'Erfunden · für Tagesstrecke und Flugschule';
  el('hall-text').textContent = plane?.text ?? 'Darauf ist das Spiel abgestimmt. Fast jedes echte Muster gleitet besser.';
  el('hall-km').textContent = `${km} km`;
  el('hall-sink').textContent = `${cm} cm`;
  const exact = [`Gleitzahl ${values.glide} bei ${values.glideAt}`, `Sinken ${values.sink} m/s bei ${values.sinkAt}`];
  if (plane) exact.push(`Spannweite ${values.span}`, `Flächenbelastung ${values.load}`, `höchstens ${values.fastest}`);
  el('hall-exact').replaceChildren(...exact.map((text) => make('li', '', text)));

  const water = plane ? waterFor(plane) : 0;
  const tanks = el('hall-water');
  if (water > 0) {
    const group = make('span', 'tanks');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Wasserballast');
    for (const full of [false, true]) {
      const button = make('button', '', full ? `${water} l Wasser` : 'Ohne');
      button.dataset.menu = `ballast:${full ? 'full' : 'empty'}` satisfies MenuChoice;
      button.setAttribute('aria-pressed', String(aircraft.wet === full));
      group.append(button);
    }
    tanks.replaceChildren(group, make('small', '', 'Wasser macht schwer: schneller gleiten, träger steigen.'));
  } else tanks.replaceChildren(make('small', '', 'Ohne Wassertanks'));

  const pick = el('hall-pick');
  pick.dataset.menu = `plane:${choice}` satisfies MenuChoice;
  pick.setAttribute('aria-label', `Damit fliegen: ${planeName(choice)}`);
  const chosen = choice === aircraft.plane;
  el('hall-chosen').hidden = !chosen;

  el('hall-prev').toggleAttribute('disabled', index === 0);
  el('hall-next').toggleAttribute('disabled', index === ROW.length - 1);
  el('hall-prev').setAttribute('aria-label', index ? `Zurück zu ${planeName(ROW[index - 1])}` : 'Kein Flugzeug davor');
  el('hall-next').setAttribute('aria-label', index < ROW.length - 1 ? `Weiter zu ${planeName(ROW[index + 1])}` : 'Kein Flugzeug dahinter');
  [...el('hall-row').children].forEach((dot, i) => {
    if (i === index) dot.setAttribute('aria-current', 'true');
    else dot.removeAttribute('aria-current');
    dot.classList.toggle('chosen', ROW[i] === aircraft.plane);
  });
  el('hall-count').textContent = `Platz ${index + 1} von ${ROW.length}`;
  // Kurz aufblenden, damit man den Wechsel bemerkt.
  const card = el('hangar');
  card.classList.remove('fresh');
  void card.offsetWidth;
  card.classList.add('fresh');
}

// Die kleine Reihe zum Springen
el('hall-row').replaceChildren(...ROW.map((choice, i) => {
  const dot = make('button', choice === CLUB ? 'club' : '');
  dot.type = 'button';
  dot.tabIndex = -1;
  dot.title = planeName(choice);
  dot.setAttribute('aria-label', planeName(choice));
  dot.addEventListener('click', () => go(i));
  return dot;
}));
el('hall-prev').addEventListener('click', () => go(index - 1));
el('hall-next').addEventListener('click', () => go(index + 1));

addEventListener('resize', () => {
  if (screen.hidden) return;
  measure();
  pos = row.centres[index];
  wake();
});
calm.addEventListener('change', () => !screen.hidden && wake());

document.addEventListener('keydown', (e) => {
  if (screen.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
  // Ist die Kurve offen, gehören die Tasten ihr: Die Halle und das Spiel sehen nichts davon.
  if (curve.open) {
    if (e.code === 'Escape') curve.close();
    if (!(e.target as Element).closest('[data-menu]')) e.stopPropagation();
    return;
  }
  const step: Record<string, number> = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: ROW.length - 1 };
  if (e.code in step) {
    e.preventDefault();
    e.stopPropagation();
    return go(step[e.code]);
  }
  if (e.code !== 'Enter' && e.code !== 'Space') return;
  const target = e.target as Element;
  // Menüknöpfe erledigt onMenu. Die übrigen klickt der Browser selbst, die Spielsteuerung darf nichts davon sehen.
  if (target.closest('[data-menu]')) return;
  e.stopPropagation();
  if (target.closest('button')) return;
  e.preventDefault();
  if (!e.repeat) el('hall-pick').click();
});

let wheel = 0;
let wheeled = 0;
screen.addEventListener('wheel', (e) => {
  if (curve.open) return;
  e.preventDefault();
  const now = performance.now();
  // Ein Schwung am Rad soll nicht gleich durch die ganze Halle tragen.
  if (now - wheeled < 220) return;
  wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (Math.abs(wheel) < 30) return;
  go(index + Math.sign(wheel));
  wheel = 0;
  wheeled = now;
}, { passive: false });

const stage = el('hall-stage');
stage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  drag = { x: e.clientX, pos, moved: 0, id: e.pointerId };
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  drag.moved = e.clientX - drag.x;
  const end = row.centres[row.centres.length - 1];
  pos = Math.min(end + 3, Math.max(-3, drag.pos - drag.moved / hall.ppm));
  const near = nearest(row.centres, pos);
  if (near !== index) go(near);
  wake();
});
for (const type of ['pointerup', 'pointercancel'] as const) {
  stage.addEventListener(type, (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { moved, pos: from } = drag;
    drag = null;
    if (type === 'pointerup' && Math.abs(moved) < 8) {
      // Ein Tipp auf ein Nachbarflugzeug holt es in die Mitte.
      const at = pos + (e.clientX - room.width / 2) / hall.ppm;
      return go(nearest(row.centres, at));
    }
    go(afterSwipe(row.centres, nearest(row.centres, from), pos, moved));
  });
}
