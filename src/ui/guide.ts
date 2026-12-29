import './guide.css';
import type { LessonRun } from '../school/run';
import type { Key, Spot, Step } from '../school/steps';
import { holds, keyName, keyNodes, spoken, touch } from './keys';

const el = (id: string) => document.getElementById(id)!;
const BUTTONS: Record<Key, string> = { up: "[data-hold='up']", down: "[data-hold='down']", brakes: "[data-hold='brakes']", action: "[data-press='action'].big", exit: "[data-press='exit']", dump: '#water-key', side: '#side-key', flap: '#flaps' };
const SPOTS: Record<Spot, string> = { alt: '#alt', speed: '#speed', vario: '#dial', goal: '#goal', field: '#field', water: '#water', live: '#lesson-live', lanes: '#lanes', flaps: '#flaps' };
const PRAISE = ['Gut so!', 'Genau!', 'Prima!', 'Sehr schön!'];
/** So weit um das Flugzeug herum darf nichts liegen. */
const CLEAR = 55;

/** Abdunkeln liegt zwischen Landschaft und Anzeigen, die Verbindungslinie über allem. */
const shade = Object.assign(document.createElement('div'), { id: 'shade' });
el('hud').before(shade);
const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
line.id = 'guide-line';
line.setAttribute('aria-hidden', 'true');
line.innerHTML = '<path class="under"/><path class="over"/><circle r="6"/>';
el('hud').append(line);

let shown: { run: LessonRun | null; step: Step | null; mistakes: number; index: number } = { run: null, step: null, mistakes: 0, index: 0 };
/** Der Schritt davor hat etwas verlangt, also gibt es beim nächsten ein Lob. */
let earned = false;
let praiseTimer = 0;
let praised = 0;
let target: HTMLElement | null = null;
/** Der echte Knopf am Handy, der zum Schritt gehört */
let button: HTMLElement | null = null;
/** Beginnt dieser Schritt auf dem zweiten Platz? */
let elsewhere = false;
const upright = matchMedia('(pointer: coarse) and (orientation: portrait)');

/** Woran die Blase zeigt. Am Handy steht das Wasser auf seinem Knopf statt neben dem Instrument. */
function spotOf(spot: Spot): HTMLElement | null {
  const found = document.querySelector<HTMLElement>(spot === 'water' && touch ? '#water-key' : SPOTS[spot]);
  return found?.closest<HTMLElement>('#panel dl > div, #dial, #goal, #field, #water, #water-key, #lesson-live, #lanes, #flaps') ?? null;
}

function mark(step: Step | null): void {
  for (const old of document.querySelectorAll('.lit')) old.classList.remove('lit', 'hold', 'insist');
  button = null;
  if (step?.key && touch) {
    button = document.querySelector(step.key === 'flap' ? BUTTONS[step.key] : `#touch ${BUTTONS[step.key]}`) as HTMLElement | null;
    button?.classList.add('lit');
    button?.classList.toggle('hold', holds(step));
  }
  target = step?.spot ? spotOf(step.spot) : null;
  target?.classList.add('lit');
  document.body.classList.toggle('pointing', target !== null);
}

function praise(): void {
  const box = el('guide-praise');
  box.textContent = PRAISE[praised++ % PRAISE.length];
  box.hidden = false;
  // Die Bewegung beginnt jedes Mal von vorn.
  box.getAnimations().forEach((a) => ((a.currentTime = 0), a.play()));
  clearTimeout(praiseTimer);
  praiseTimer = window.setTimeout(() => {
    box.hidden = true;
    if (el('guide').dataset.mood === 'praise') el('guide').dataset.mood = 'explain';
  }, 1600);
}

function dots(index: number, count: number): void {
  el('guide-dots').replaceChildren(...Array.from({ length: count }, (_, i) => {
    const dot = document.createElement('li');
    dot.className = i < index ? 'done' : i === index ? 'now' : '';
    return dot;
  }));
}

function show(run: LessonRun, step: Step, mistakes: number, fresh: boolean, insists: boolean): void {
  const box = el('guide');
  const circling = run.game.state.phase === 'circling';
  const failed = mistakes > 0;
  // Wer nur antippt, hört deutlicher als beim ersten Mal, worauf es ankommt.
  const say = insists ? `Nicht tippen! Lass {${step.key}} gedrückt, bis ich Bescheid sage.` : failed ? step.wrong ?? 'Nicht ganz. Versuch es noch einmal.' : step.say;
  box.dataset.mood = failed ? 'help' : !el('guide-praise').hidden ? 'praise' : 'explain';
  el('guide-say').replaceChildren(...keyNodes(say, circling));
  const cap = el('guide-key');
  cap.hidden = !step.key;
  if (step.key) {
    cap.querySelector('kbd')!.textContent = keyName(step.key, circling);
    cap.classList.toggle('hold', holds(step));
  }
  if (fresh) {
    el('guide-options').classList.toggle('short', !!step.options?.every((o) => o.length < 4));
    el('guide-options').replaceChildren(...(step.options ?? []).map((text, i) => {
      const button = document.createElement('button');
      button.dataset.menu = `answer:${i}`;
      const number = document.createElement('i');
      number.textContent = String(i + 1);
      number.setAttribute('aria-hidden', 'true');
      button.append(number, text);
      return button;
    }));
  }
  if (failed) {
    box.classList.remove('shake');
    void box.offsetWidth;
    box.classList.add('shake');
  } else box.classList.remove('shake');
  const answers = !failed && step.options ? ` Antworten: ${step.options.map((o, i) => `${i + 1}: ${o}`).join(', ')}.` : '';
  el('guide-live').textContent = spoken(say, circling) + (!failed && holds(step) ? ' Gedrückt halten.' : '') + answers;
}

type Rect = { left: number; top: number; right: number; bottom: number };
const nearest = (r: Rect, x: number, y: number) => ({ x: Math.min(Math.max(x, r.left), r.right), y: Math.min(Math.max(y, r.top), r.bottom) });

/** Linie von der Blase zum Instrument */
function connect(): void {
  const to = target?.getBoundingClientRect();
  if (!to?.width || el('guide').hidden) return void line.classList.remove('show');
  const from = el('guide').getBoundingClientRect();
  const frame = { left: to.left - 9, top: to.top - 9, right: to.right + 9, bottom: to.bottom + 9 };
  const a = nearest(from, to.left + to.width / 2, to.top + to.height / 2);
  // Die zweite Zeile der Anzeige wird von rechts erreicht, sonst liefe die Linie durch die erste.
  const side = target!.matches('#panel dl > div + div') && from.bottom < frame.top;
  // Kommt die Linie von rechts zum runden Instrument, führt sie oben herum, nicht quer durch die Zahlen.
  const over = target!.id === 'dial' && from.left > frame.right;
  const middle = (frame.left + frame.right) / 2;
  const b = side ? { x: frame.right, y: (frame.top + frame.bottom) / 2 } : over ? { x: middle, y: frame.top } : nearest(frame, a.x, a.y);
  // Direkt daneben genügt der Rahmen.
  line.classList.toggle('show', Math.hypot(b.x - a.x, b.y - a.y) > 14);
  const bend = side ? `C${a.x} ${a.y + (b.y - a.y) * 0.5} ${b.x + 90} ${b.y - 40}`
    : over ? `C${a.x - 90} ${b.y - 70} ${b.x} ${b.y - 80}`
    : `Q${(a.x + b.x) / 2} ${Math.min(a.y, b.y) - 24}`;
  const d = `M${a.x} ${a.y} ${bend} ${b.x} ${b.y}`;
  for (const path of line.querySelectorAll('path')) path.setAttribute('d', d);
  const end = line.querySelector('circle')!;
  end.setAttribute('cx', String(b.x));
  end.setAttribute('cy', String(b.y));
}

/** Die Blase weicht dem Flugzeug aus: `other` ist ihr zweiter Platz. */
function place(plane: { x: number; y: number }, still: boolean, waiting: boolean): void {
  // In der Pause bleibt alles, wo es ist.
  if (still) return;
  const box = el('guide');
  const hits = () => {
    const r = box.getBoundingClientRect();
    return plane.x > r.left - CLEAR && plane.x < r.right + CLEAR && plane.y > r.top - CLEAR / 2 && plane.y < r.bottom + CLEAR / 2;
  };
  // Steht alles still, kehrt sie auf ihren ersten Platz zurück, sobald er frei ist.
  const back = waiting && box.classList.contains('other') !== elsewhere;
  if (!back && !hits()) return;
  box.classList.toggle('other');
  // Passt es auf beiden nicht, bleibt sie, wo sie war, und zappelt nicht hin und her.
  if (hits()) box.classList.toggle('other');
}

/** Bringt Sprechblase, leuchtende Tasten und Zeiger auf den Stand des Übungsflugs. */
export function updateGuide(run: LessonRun | null, plane: { x: number; y: number }, paused = false): void {
  const guide = run?.guide ?? null;
  const step = guide?.step ?? null;
  // Im Stillstand läuft keine Spielzeit, das Halten misst deshalb die Uhr des Browsers.
  if (guide) guide.clock ??= () => performance.now() / 1000;
  const mistakes = guide?.mistakes ?? 0;
  const index = guide?.position.index ?? 0;
  const waiting = !!guide?.frozen && !!step;
  const box = el('guide');
  document.body.classList.toggle('guided', step !== null);
  document.body.classList.toggle('waiting', waiting);
  document.body.classList.toggle('closeup', !!(step?.key || step?.spot));

  if (run !== shown.run) el('guide-praise').hidden = true;
  else if (index > shown.index && earned) praise();

  const fresh = run !== shown.run || step !== shown.step;
  if (fresh || mistakes !== shown.mistakes) {
    if (fresh) earned = step !== null && (step.wait === 'key' || step.wait === 'answer' || !!step.until);
    shown = { run, step, mistakes, index };
    mark(step);
    box.hidden = !step;
    // Im Hochformat steht die Blase gleich nahe bei den Instrumenten unten.
    if (fresh) {
      elsewhere = upright.matches && !!target?.closest('#panel');
      box.classList.toggle('other', elsewhere);
    }
    if (step) {
      dots(index, guide!.position.count);
      show(run!, step, mistakes, fresh, guide!.insists);
    } else el('guide-live').textContent = '';
  }
  if (step) place(plane, paused && !waiting, waiting);
  // Das Lob steht gleich über der Blase, unter ihr, wenn oben kein Platz ist.
  if (!el('guide-praise').hidden && step) {
    const r = box.getBoundingClientRect();
    el('guide-praise').style.top = `${r.top > 120 ? r.top - 54 : r.bottom + 12}px`;
  }
  if (!step) return void line.classList.remove('show');

  el('guide-ok').hidden = !(step.wait === 'ok' && waiting);
  el('guide-options').hidden = !waiting;
  if (step.key) {
    // Unter dem Tastenbild steht, was damit zu tun ist.
    const held = !waiting && holds(step);
    el('guide-key').classList.toggle('down', held);
    const insists = guide!.insists;
    const text = insists ? 'halten, nicht tippen' : holds(step) ? (held ? 'weiter halten' : 'gedrückt halten') : touch ? 'antippen' : 'drücken';
    const label = el('guide-key').querySelector('span')!;
    const full = touch ? `„${keyName(step.key, run!.game.state.phase === 'circling')}“ ${text}` : text;
    if (label.textContent !== full) label.textContent = full;
    // Beim Halten füllt sich die Taste, beim Loslassen leert sie sich.
    for (const e of [el('guide-key'), button]) {
      e?.classList.toggle('insist', insists);
      e?.style.setProperty('--charge', String(guide!.charge));
    }
  }
  shade.style.setProperty('--x', `${plane.x}px`);
  shade.style.setProperty('--y', `${plane.y}px`);
  connect();
}

// Antworten gehen auch mit den Ziffern.
addEventListener('keydown', (e) => {
  const n = /^(?:Digit|Numpad)([1-3])$/.exec(e.code)?.[1];
  if (n) document.querySelector<HTMLElement>(`#guide:not([hidden]) [data-menu='answer:${Number(n) - 1}']`)?.click();
});
// Eine falsche Antwort bleibt als solche zu sehen. Die richtige beendet den Schritt ohnehin.
el('guide-options').addEventListener('click', (e) => (e.target as Element).closest('button')?.classList.add('picked'));
