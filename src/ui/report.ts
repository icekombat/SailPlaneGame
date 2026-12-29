import './report.css';
import { adviceFor, AIR_NAMES } from '../analysis/advice';
import type { FlightAnalysis } from '../analysis/analyse';
import { km, signed } from './format';
import { describePoint, drawProfile, pointAt, SEGMENT_COLORS, SEGMENT_NAMES, SIGHT_COLOR, type Box, type Flight } from './profile';
import { showScreen } from './screens';

const el = (id: string) => document.getElementById(id)!;
const set = (id: string, text: string) => (el(id).textContent = text);
const ten = (v: number) => Math.round(v / 10) * 10;
const percent = (v: number) => `${Math.round(v * 100)} %`;

const profile = el('report-profile') as HTMLCanvasElement;
let shown: Flight | null = null;
let cursor: number | null = null;

/** Zeigt die Auswertung eines beliebigen Flugs. `route` steht als Unterzeile darüber. */
export function showReport(flight: Flight, route: string, shareable = true): void {
  shown = flight;
  cursor = null;
  const { log, analysis } = flight;
  const enough = log.points.length > 1 && analysis.seconds >= 2 * log.scale.circle;
  const advice = adviceFor(analysis, log.lag);
  set('report-route', route);
  set('report-good', enough ? advice.good ?? '' : 'Für eine Auswertung war der Flug zu kurz.');
  set('report-next', enough ? advice.next ?? '' : '');
  profile.parentElement!.hidden = log.points.length < 2;
  profile.setAttribute('aria-label', `Höhenprofil über ${km(analysis.km)} km`);
  el('report-legend').replaceChildren(...legend(flight));
  el('report-stats').replaceChildren(...(enough ? stats(analysis).map((s) => tile(...s)) : []));
  const gains = analysis.gains.map(({ air, gain, metres }) =>
    tile(air ? AIR_NAMES[air] : metres ? 'Tragende Linie' : 'Kein Aufwind erkannt', `${signed(ten(gain))} m`, metres >= 500 ? `${km(metres / 1000)} km geradeaus` : metres ? '' : 'Bilanz im Kreis'));
  el('report-gains').replaceChildren(...(enough ? gains : []));
  document.querySelector<HTMLElement>("#report [data-menu='share']")!.hidden = !shareable;
  showScreen('report');
  el('report-body').scrollTop = 0;
  document.querySelector<HTMLElement>("#report [data-menu='back']")!.focus({ preventScroll: true });
  redraw();
}

/** Zurück zur vorigen Seite, der Tastaturfokus bleibt dort am Knopf „Auswertung“. */
export function closeReport(to: 'result' | 'tour-stage' | 'race' = 'result'): void {
  shown = null;
  showScreen(to);
  document.querySelector<HTMLElement>(`#${to} [data-menu='report']`)!.focus({ preventScroll: true });
}

function legend({ log, analysis }: Flight): HTMLElement[] {
  const item = (color: string, name: string, shape = '') => {
    const li = document.createElement('li');
    const key = document.createElement('i');
    key.style.background = color;
    key.className = shape;
    li.append(key, name);
    return li;
  };
  const kinds = (['circle', 'line', 'glide'] as const).filter((kind) => analysis.segments.some((s) => s.kind === kind));
  const items = kinds.map((kind) => item(SEGMENT_COLORS[kind], SEGMENT_NAMES[kind]));
  if (log.marks?.some((m) => m.kind === 'sight')) items.push(item(SIGHT_COLOR, 'Wahrzeichen', 'sight'));
  return items;
}

type Stat = [label: string, value: string, note: string];

function tile(label: string, value: string, note: string): HTMLDivElement {
  const div = document.createElement('div');
  const parts = [['dt', label], ['dd', value], ['dd', note]] as const;
  div.append(...parts.filter(([, text]) => text).map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text })));
  return div;
}

const CAUSES = { sink: 'in sinkender Luft', fast: 'sehr schnell geflogen' } as const;

function stats(a: FlightAnalysis): Stat[] {
  const out: Stat[] = [];
  if (a.best) out.push([a.best.air === 'thermal' ? 'Bester Bart' : 'Bester Aufwind', `${signed(a.best.rate, 1)} m/s`, `${ten(a.best.gain)} m gewonnen bei km ${km(a.best.km)}`]);
  if (a.meanClimb !== null) out.push([a.meanClimb < 0 ? 'Mittleres Sinken' : 'Mittleres Steigen', `${signed(a.meanClimb, 1)} m/s`, 'im Schnitt über alle Kreise']);
  out.push(['Zeit im Kreis', percent(a.circling), a.circling ? `${percent(1 - a.circling)} ging es voran` : 'nur geradeaus geflogen']);
  if (a.centring) out.push(['Zentriert', percent(a.centring.share), a.centring.basis === 'possible' ? 'des möglichen Steigens' : 'deines besten Kreises im Schnitt']);
  if (a.glide) {
    const { ratio } = a.glide;
    out.push(['Gleitzahl', ratio === null || ratio > 99 ? 'über 1:99' : `1:${Math.round(ratio)}`, ratio === null ? 'geradeaus keine Höhe verloren' : 'geradeaus, mit allem Steigen und Sinken']);
  }
  if (a.loss) out.push(['Größter Verlust geradeaus', `${signed(-ten(a.loss.height))} m`, `km ${km(a.loss.fromKm)} bis ${km(a.loss.toKm)}${a.loss.cause ? `, ${CAUSES[a.loss.cause]}` : ''}`]);
  return out;
}

const fontFor = (box: Box) => (box.w < 480 ? 11 : 13);
const area = (): Box => ({ x: 0, y: 0, w: profile.clientWidth, h: profile.clientHeight });

function redraw(): void {
  const box = area();
  if (!shown || !box.w) return;
  const scale = Math.min(3, devicePixelRatio || 1);
  profile.width = Math.round(box.w * scale);
  profile.height = Math.round(box.h * scale);
  const ctx = profile.getContext('2d')!;
  ctx.scale(scale, scale);
  drawProfile(ctx, box, shown, fontFor(box), cursor);
  set('report-readout', cursor === null ? 'Zum Ablesen ins Bild tippen' : describePoint(shown, cursor));
}

function point(index: number | null): void {
  cursor = index;
  redraw();
}

for (const type of ['pointermove', 'pointerdown'] as const)
  profile.addEventListener(type, (e) => {
    const box = area();
    if (shown) point(pointAt(shown, box, fontFor(box), e.offsetX));
  });
profile.addEventListener('pointerleave', () => point(null));
profile.addEventListener('blur', () => point(null));
profile.addEventListener('keydown', (e) => {
  const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!way || !shown) return;
  // Die Pfeile gehören hier dem Bild, nicht der Flugsteuerung.
  e.preventDefault();
  e.stopPropagation();
  const last = shown.log.points.length - 1;
  point(Math.min(last, Math.max(0, (cursor ?? 0) + way * Math.ceil(last / 100))));
});
new ResizeObserver(redraw).observe(profile);
