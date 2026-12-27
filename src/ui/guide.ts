import './guide.css';
import type { LessonRun } from '../school/run';
import type { Key, Spot, Step } from '../school/steps';
import { keyNodes } from './keys';

const el = (id: string) => document.getElementById(id)!;
const TOUCH: Record<Key, string> = { up: "[data-hold='up']", down: "[data-hold='down']", brakes: "[data-hold='brakes']", action: "[data-press='action'].big", exit: "[data-press='exit']", dump: '#water-key' };
const SPOTS: Record<Spot, string> = { alt: '#alt', speed: '#speed', vario: '#dial', goal: '#goal', field: '#field', water: '#water', live: '#lesson-live' };

let shown: { step: Step | null; mistakes: number } = { step: null, mistakes: 0 };

function mark(step: Step | null): void {
  for (const old of document.querySelectorAll('.lit')) old.classList.remove('lit');
  if (step?.key) document.querySelector(`#touch ${TOUCH[step.key]}`)?.classList.add('lit');
  if (step?.spot) document.querySelector(SPOTS[step.spot])?.closest('#panel dl > div, #dial, #goal, #field, #water, #lesson-live')?.classList.add('lit');
}

/** Bringt Sprechblase, leuchtende Tasten und Zeiger auf den Stand des Übungsflugs. */
export function updateGuide(run: LessonRun | null): void {
  const guide = run?.guide ?? null;
  const step = guide?.step ?? null;
  const mistakes = guide?.mistakes ?? 0;
  // Tasten, die hier noch nichts tun, verschwinden am Handy.
  document.body.classList.toggle('guided', step !== null);
  if (step === shown.step && mistakes === shown.mistakes) {
    el('guide-ok').hidden = !(step?.wait === 'ok' && guide!.frozen);
    return;
  }
  shown = { step, mistakes };
  mark(step);
  el('guide').hidden = !step;
  if (!step) return;
  const circling = run!.game.state.phase === 'circling';
  el('guide-say').replaceChildren(...keyNodes(mistakes > 0 && step.wrong ? step.wrong : step.say, circling));
  el('guide-ok').hidden = step.wait !== 'ok';
  el('guide-options').replaceChildren(...(step.options ?? []).map((text, i) => {
    const button = document.createElement('button');
    button.dataset.menu = `answer:${i}`;
    button.textContent = text;
    return button;
  }));
}

// Antworten gehen auch mit den Ziffern.
addEventListener('keydown', (e) => {
  const n = /^(?:Digit|Numpad)([1-3])$/.exec(e.code)?.[1];
  if (n) document.querySelector<HTMLElement>(`#guide:not([hidden]) [data-menu='answer:${Number(n) - 1}']`)?.click();
});
