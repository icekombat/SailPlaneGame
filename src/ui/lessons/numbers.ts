import './numbers.css';
import { PLANES, type Plane } from '../../config/planes';
import { curveOf, rangeFor } from '../../flight/curve';
import { polarChart } from '../polar-chart';
import { CHOICES, DAYS, explain, figures, outlook, payloadRange, polarAt, refit, START_BUILD, weigh, type Build, type Day } from '../../school/numbers';
import { lookOf, outlinePath } from '../../render/shape';
import { label } from './art';
import type { LessonView, Workshop } from './view';

const number = (v: number, digits = 0) => v.toLocaleString('de-DE', { maximumFractionDigits: digits });
const signed = (v: number) => `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;

/** Kantenlänge eines Würfels in der Zeichnung. Ein Liter Wasser wiegt ein Kilo und ist 10 cm hoch, der Quadratmeter misst also zehn mal zehn. */
const A = 10;
const BASE = { x: 5, y: 4 };

const at = (x: number, y: number, z: number) => `${((x - y) * A).toFixed(1)} ${((x + y) * A * 0.5 - z * A * 1.1).toFixed(1)}`;
const face = (kind: string, ...corners: Array<[number, number, number]>) => `<path class="${kind}" d="M${corners.map((c) => at(...c)).join('L')}Z"/>`;

/** Ein Quadratmeter Flügel in Schrägsicht, darauf für jedes Kilo ein Würfel. `kinds` nennt die Sorte jedes Würfels. */
function pile(kinds: readonly string[]): string {
  const wing = face('wing-top', [0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0])
    + face('wing-left', [0, 10, 0], [10, 10, 0], [10, 10, -0.7], [0, 10, -0.7]) + face('wing-right', [10, 0, 0], [10, 10, 0], [10, 10, -0.7], [10, 0, -0.7]);
  return wing + kinds.map((kind, i) => {
    const layer = Math.floor(i / (BASE.x * BASE.y));
    const x = 2.5 + (i % BASE.x);
    const y = 3 + (Math.floor(i / BASE.x) % BASE.y);
    const top = layer + 1;
    return `<g class="${kind}">${face('left', [x, y + 1, layer], [x + 1, y + 1, layer], [x + 1, y + 1, top], [x, y + 1, top])}${face('right', [x + 1, y, layer], [x + 1, y + 1, layer], [x + 1, y + 1, top], [x + 1, y, top])}${face('top', [x, y, top], [x + 1, y, top], [x + 1, y + 1, top], [x, y + 1, top])}</g>`;
  }).join('');
}

/** Jeder Würfel steht für ein Kilo: unten das Flugzeug, darauf der Mensch, oben das Wasser */
function kilos(build: Build): string[] {
  const { water, load } = weigh(build);
  const { area, empty } = build.plane;
  const total = Math.round(load);
  const dry = water ? Math.round(load - water / area) : total;
  return Array.from({ length: total }, (_, i) => (i < Math.round(empty / area) ? 'empty' : i < dry ? 'person' : 'water'));
}

const outline = (plane: Plane) => `<svg viewBox="-7.9 -4.2 15.8 9.6" aria-hidden="true"><path d="${outlinePath(lookOf(plane))}"/></svg>`;

/** Bart und Kreis von oben, im selben Maßstab. Nur das Flugzeug ist größer, sonst sähe man es nicht. */
const thermal = (day: Day) => `<svg class="load-air" viewBox="-160 -160 320 320" aria-hidden="true">
  <defs><radialGradient id="load-${day.id}"><stop offset="0" stop-color="#ff8a3d" stop-opacity="${day.id === 'weak' ? 0.75 : 1}"/><stop offset="1" stop-color="#ff8a3d" stop-opacity="0"/></radialGradient></defs>
  <circle r="${day.radius}" fill="url(#load-${day.id})"/><circle class="load-edge" r="${day.radius}"/><circle class="load-circle"/><path class="load-plane"/></svg>`;

/** Anzeigebereich der beiden Skalen, breit genug für jede Einstellung */
const SCALE = { weak: { from: -0.8, to: 1, unit: 'm/s', what: 'Steigen' }, strong: { from: 75, to: 137, unit: 'km/h', what: 'Schnitt' } } as const;

function dayCard(day: Day, n: number): string {
  const { from, to, unit, what } = SCALE[day.id];
  return `<section class="load-day" data-day="${day.id}">${thermal(day)}
    <h3><i>${n}</i><span>${day.name}: <b>${day.task}</b></span></h3><p class="load-value">${what} <b></b> ${unit}</p>
    <div class="load-scale" aria-hidden="true"><i style="left:${((day.goal - from) / (to - from)) * 100}%"></i><u></u></div>
    <p class="load-goal"><span>Ziel: ${number(day.goal, 1)} ${unit}</span><span><i>Von oben: </i><span class="load-size"></span></span></p><p class="load-why"></p></section>`;
}

/** Ein fester Ausschnitt für alle Einstellungen, damit man die Kurve wandern sieht */
const RANGE = rangeFor(CHOICES.flatMap((id) => [0, Infinity].map((payload) => curveOf(polarAt(refit(PLANES[id], payload || payloadRange(PLANES[id]).min))))));

const workshop: Workshop = (root, solved) => {
  let build = START_BUILD;
  const done = new Set<Day['id']>();
  // Nur feste Texte und Zahlen aus dem Spiel, nichts davon kommt von außen.
  root.innerHTML = `<div class="load">
    <div class="load-build">
      <div class="load-planes" role="radiogroup" aria-label="Flugzeug">${CHOICES.map((id) => `<label><input type="radio" name="load-plane" value="${id}">${outline(PLANES[id])}<b>${PLANES[id].name}</b><span>${number(PLANES[id].area, 1)} m² Flügel</span></label>`).join('')}</div>
      <label class="load-slider"><span></span><b></b><input type="range" step="1"></label>
      <div class="load-picture"><svg class="load-pile" viewBox="-104 -10 208 120" aria-hidden="true"></svg>
        <div><ul></ul><p class="load-sum"></p><p class="load-result"><b></b> kg/m²</p></div></div>
      <dl class="load-figures"><div><dt>Beste Fahrt</dt><dd></dd></div><div><dt>Gleitzahl</dt><dd></dd></div><div><dt>Sinkt mindestens</dt><dd></dd></div></dl>
    </div>
    <div class="load-days">${DAYS.map((day, i) => dayCard(day, i + 1)).join('')}</div>
    <div class="load-curve"></div>
    <p class="load-said" role="status"></p>
  </div>`;
  const find = <T extends Element = HTMLElement>(selector: string, inside: Element = root) => inside.querySelector<T>(selector)!;
  const slider = find<HTMLInputElement>('input[type=range]');
  const chart = polarChart(find('.load-curve'), { numbers: true });
  const picked = () => find<HTMLInputElement>(`input[value=${build.plane.id}]`);

  const showDay = (day: Day) => {
    const card = find(`[data-day=${day.id}]`);
    const { radius, value, solved: good } = outlook(day, build);
    const { from, to } = SCALE[day.id];
    find('.load-value b', card).textContent = day.id === 'weak' ? signed(value) : number(value);
    find('.load-scale u', card).style.left = `${Math.min(1, Math.max(0, (value - from) / (to - from))) * 100}%`;
    find('.load-size', card).textContent = `Kreis ${Math.round(radius / 5) * 10} m, Bart ${day.radius * 2} m`;
    find('.load-why', card).textContent = explain(day, build);
    find('.load-circle', card).setAttribute('r', radius.toFixed(1));
    const plane = find('.load-plane', card);
    plane.setAttribute('d', outlinePath(lookOf(build.plane)));
    plane.setAttribute('transform', `rotate(-40) translate(${radius.toFixed(1)} 0) scale(5)`);
    card.classList.toggle('good', good);
    if (!good || done.has(day.id)) return;
    done.add(day.id);
    card.classList.add('done');
    find('h3 i', card).textContent = '✓';
    if (done.size === DAYS.length) solved();
    find('.load-said').textContent = `${day.name} geschafft. ${done.size === DAYS.length ? 'Beide Aufgaben sind gelöst.' : 'Eine Aufgabe ist noch offen.'}`;
  };

  const show = () => {
    const { person, water, mass, load } = weigh(build);
    const { plane, payload } = build;
    const { min, max } = payloadRange(plane);
    const { bestSpeed, glide, sink } = figures(build);
    const parts = [['empty', `${plane.empty} kg Flugzeug`], ['person', `${person} kg Mensch`], ['water', plane.tank ? `${water} kg Wasser` : 'kein Wassertank']];
    Object.assign(slider, { min: String(min), max: String(max), value: String(payload) });
    slider.setAttribute('aria-valuetext', `${payload} kg Zuladung, ${Math.round(load)} kg je Quadratmeter Flügel`);
    find('.load-slider span').textContent = plane.tank ? 'Zuladung: Mensch und Wasser' : 'Zuladung: Mensch';
    find('.load-slider b').textContent = `${payload} kg`;
    find('.load-pile').innerHTML = pile(kilos(build));
    find('ul').innerHTML = parts.map(([kind, text]) => `<li class="${kind}">${text}</li>`).join('');
    find('.load-sum').textContent = `${mass} kg : ${number(plane.area, 2)} m² =`;
    find('.load-result b').textContent = number(load);
    [`${number(bestSpeed)} km/h`, number(glide, 1), `${sink.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m/s`].forEach((text, i) => (root.querySelectorAll('dd')[i].textContent = text));
    // Ohne Wasser liegt die Kurve weiter links. Sie bleibt gestrichelt stehen.
    chart.update({
      range: RANGE,
      curves: [
        { curve: curveOf(polarAt(build)), tone: 'heavy', name: water ? 'mit Wasser' : 'jetzt' },
        ...(water ? [{ curve: curveOf(polarAt({ plane, payload: person })), tone: 'main' as const, faint: true, name: 'ohne Wasser' }] : []),
      ],
      line: true,
      far: true,
      long: true,
    });
    DAYS.forEach(showDay);
  };

  picked().checked = true;
  find('.load-planes').addEventListener('change', (e) => {
    build = refit(PLANES[(e.target as HTMLInputElement).value as (typeof CHOICES)[number]], build.payload);
    show();
  });
  slider.addEventListener('input', () => {
    build = { ...build, payload: Number(slider.value) };
    show();
  });
  show();
  // Die Flugschule setzt den Fokus auf das erste Eingabefeld. Die Pfeiltasten sollen aber beim gewählten Flugzeug beginnen.
  queueMicrotask(() => picked().focus({ preventScroll: true }));
};

const LIGHT = refit(PLANES.k8, 80);
const HEAVY = refit(PLANES.asw27, payloadRange(PLANES.asw27).max);
const example = (x: number, build: Build, name: string, text: string) =>
  `<g transform="translate(${x} 56) scale(1.12)">${pile(kilos(build))}</g>${label(x, 24, name)}${label(x, 191, text)}`;

export const numbers: LessonView = {
  art: `<g class="load-pile">${example(136, LIGHT, `K 8: ${number(weigh(LIGHT).load)} kg auf 1 m² Flügel`, 'steigt gut')}${example(384, HEAVY, `ASW 27 mit Wasser: ${number(weigh(HEAVY).load)} kg`, 'fliegt schnell')}</g>`,
  workshop,
};
