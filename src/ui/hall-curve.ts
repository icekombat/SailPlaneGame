import './hall-curve.css';
import { waterFor, type PlaneChoice } from '../config/planes';
import { curveOf, rangeFor, type Curve } from '../flight/curve';
import { CLUB_PERFORMANCE, polarOf } from '../flight/polar';
import { planeName, planeOf, type Aircraft } from '../meta/hangar';
import { ROW } from './hangar-row';
import { make } from './planes';
import { glideTo, polarChart } from './polar-chart';
import type { MenuChoice } from './screens';

/** Die Kurve am Schild: ein Knopf in der Halle öffnet sie, auf Wunsch liegt ein zweites Muster darüber. */

/** Kurve eines Musters, `share` ist der Anteil des Wassers in den Tanks. */
export function hallCurve(choice: PlaneChoice, share: number): Curve {
  const plane = planeOf(choice);
  return curveOf(plane ? polarOf(plane, waterFor(plane) * share) : CLUB_PERFORMANCE);
}

const tank = (choice: PlaneChoice) => {
  const plane = planeOf(choice);
  return plane ? waterFor(plane) : 0;
};

export function hallCurvePanel(screen: HTMLElement) {
  const open = make('button', 'curve-open', 'Kurve ansehen');
  open.type = 'button';
  open.setAttribute('aria-haspopup', 'dialog');

  const panel = make('div', 'curve-panel');
  panel.hidden = true;
  const card = make('div', 'curve-card');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'curve-title');
  const title = make('h3');
  title.id = 'curve-title';
  const close = make('button', 'curve-close', 'Schließen');
  close.type = 'button';
  const head = make('div', 'curve-head');
  head.append(title, close);
  const holder = make('div', 'curve-holder');
  const chart = polarChart(holder, { toggle: true });

  const compare = make('label', 'curve-compare', 'Darüberlegen: ');
  const select = make('select');
  compare.append(select);
  const water = make('span', 'tanks');
  water.setAttribute('role', 'group');
  water.setAttribute('aria-label', 'Wasserballast');
  const tools = make('div', 'curve-tools');
  tools.append(compare, water);
  const note = make('p', 'curve-note', 'Je tiefer die Kurve, desto mehr sinkst du. Segelflieger nennen sie Polare.');
  card.append(head, holder, tools, note);
  panel.append(card);
  screen.append(panel);

  let choice: PlaneChoice = ROW[0];
  let other: PlaneChoice | null = null;
  let wet = false;
  let share = 0;
  let stop = () => {};

  const paint = () => {
    const full = share > 0.5;
    chart.update({
      // Mit und ohne Wasser im selben Ausschnitt, damit man die Kurve wandern sieht
      range: rangeFor([hallCurve(choice, 0), hallCurve(choice, 1), ...(other ? [hallCurve(other, 0)] : [])]),
      curves: [
        { curve: hallCurve(choice, share), tone: full ? 'wet' : 'main', name: `${planeName(choice)}${full ? ' mit Wasser' : ''}` },
        ...(share > 0 ? [{ curve: hallCurve(choice, 0), tone: 'main' as const, faint: true, name: 'ohne Wasser' }] : []),
        ...(other ? [{ curve: hallCurve(other, 0), tone: 'other' as const, name: planeName(other) }] : []),
      ],
      line: true,
      far: true,
      long: true,
    });
  };

  const fill = () => {
    title.textContent = `Tempo und Sinken: ${planeName(choice)}`;
    if (other === choice) other = null;
    select.replaceChildren(new Option('nichts', ''), ...ROW.filter((c) => c !== choice).map((c) => new Option(planeName(c), c)));
    select.value = other ?? '';
    const litres = tank(choice);
    water.hidden = !litres;
    water.replaceChildren(...(litres ? [false, true] : []).map((full) => {
      const button = make('button', '', full ? `${litres} l Wasser` : 'Ohne');
      button.type = 'button';
      button.dataset.menu = `ballast:${full ? 'full' : 'empty'}` satisfies MenuChoice;
      button.setAttribute('aria-pressed', String(wet === full));
      return button;
    }));
  };

  const outside = () => [...screen.children].filter((c) => c !== panel) as HTMLElement[];
  const show = (visible: boolean) => {
    panel.hidden = !visible;
    // Die Halle dahinter ist solange nicht zu bedienen.
    for (const element of outside()) element.inert = visible;
  };
  open.addEventListener('click', () => {
    share = wet && tank(choice) ? 1 : 0;
    fill();
    paint();
    show(true);
    close.focus({ preventScroll: true });
  });
  const shut = () => {
    stop();
    show(false);
    open.focus({ preventScroll: true });
  };
  close.addEventListener('click', shut);
  panel.addEventListener('click', (e) => e.target === panel && shut());
  select.addEventListener('change', () => {
    other = (select.value || null) as PlaneChoice | null;
    paint();
  });

  return {
    /** Kommt auf das Schild */
    button: open,
    get open() {
      return !panel.hidden;
    },
    close: shut,
    hide: () => show(false),
    /** Welches Flugzeug das Schild zeigt und ob die Tanks voll sind */
    set({ plane, wet: full }: Aircraft) {
      const changed = plane !== choice;
      choice = plane;
      const filled = full !== wet;
      wet = full;
      if (panel.hidden) return;
      if (changed) fill();
      for (const button of water.querySelectorAll<HTMLElement>('[data-menu]')) button.setAttribute('aria-pressed', String((button.dataset.menu === 'ballast:full') === wet));
      if (!filled) return;
      stop();
      // Die Kurve rutscht sichtbar an ihren neuen Platz.
      stop = glideTo(share, wet && tank(choice) ? 1 : 0, (value) => {
        share = value;
        paint();
      });
    },
  };
}
