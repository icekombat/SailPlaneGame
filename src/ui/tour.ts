import './tour.css';
import { WEATHER } from '../air/weather';
import { LEVELS, type Level } from '../config/levels';
import { REGIONS } from '../config/regions';
import type { Game } from '../core/game';
import { nameFields } from '../render/airfields';
import type { Badge } from '../meta/badges';
import { STRENGTHS, weatherOn, type Strength } from '../tour/forecast';
import { STAGES, START } from '../tour/stages';
import { canFly, isDone, legsLeft, legsToday, score, startsAt, type LandingReport, type Trip, type TripScore } from '../tour/trip';
import { clockText, km } from './format';
import { at, drawLand, node } from './germany';
import { showScreen } from './screens';

const el = (id: string) => document.getElementById(id)!;
const set = (id: string, text: string) => (el(id).textContent = text);
const points = (n: number) => `${n.toLocaleString('de-DE')} Punkte`;
const days = (n: number) => `${n} ${n === 1 ? 'Tag' : 'Tage'}`;
const inDays = (n: number) => `in ${n} ${n === 1 ? 'Tag' : 'Tagen'}`;
const stops = (n: number) => `${n} ${n === 1 ? 'Platz' : 'Plätze'}`;

const WEATHER_CARDS = '<div class="tour-sky"><div class="tour-day"></div><div class="tour-day"></div></div>';

el('tour').innerHTML = `
  <h2 id="tour-title"></h2>
  <div class="tour-page">
    <svg id="tour-map" role="img"></svg>
    <div>
      <p id="tour-where"></p>
      <p id="tour-text"></p>
      ${WEATHER_CARDS}
    </div>
  </div>
  <p id="tour-best" class="quiet"></p>
  <div id="tour-actions" class="actions"></div>`;

el('tour-stage').innerHTML = `
  <h2 id="stage-title"></h2>
  <p id="stage-text"></p>
  <dl id="stage-points"></dl>
  <p id="stage-next"></p>
  ${WEATHER_CARDS}
  <ul id="stage-badges" class="badges"></ul>
  <div id="stage-actions" class="actions"></div>`;

const note = document.createElement('p');
note.className = 'tour-note';
note.textContent = 'Beenden zählt wie eine Außenlandung und kostet einen Tag extra.';
el('pause').querySelector('.actions')!.before(note);

export function fillTourButton(trip: Trip | null): void {
  set('tour-info', !trip ? 'Von der Nordsee zu den Alpen' : isDone(trip) ? `Geschafft ${inDays(score(trip).days)}` : `Tag ${trip.day} · Etappe ${trip.stage + 1} von ${STAGES.length}`);
}

type Action = readonly [choice: string, text: string];

/** Die erste Wahl ist die naheliegende, auch für die Leertaste. */
function fillActions(id: string, actions: readonly Action[]): string {
  el(id).replaceChildren(...actions.map(([choice, text], i) => {
    const item = document.createElement('button');
    item.dataset.menu = choice;
    item.textContent = text;
    if (i) item.className = 'second';
    return item;
  }));
  el(id).querySelector('button')!.focus({ preventScroll: true });
  return actions[0][0];
}

const LEVEL_OF: Record<Strength, number> = { weak: 1, good: 2, strong: 3 };

function fillSky(screen: string, trip: Trip | null): void {
  const sky = el(screen).querySelector<HTMLElement>('.tour-sky')!;
  sky.hidden = !trip;
  if (!trip) return;
  sky.querySelectorAll('.tour-day').forEach((card, i) => {
    const { kind, strength } = weatherOn(trip.seed, trip.day + i);
    const when = document.createElement('span');
    when.textContent = i ? 'Morgen' : 'Heute';
    const name = document.createElement('b');
    name.textContent = WEATHER[kind].name;
    const bars = document.createElement('i');
    bars.dataset.bars = String(LEVEL_OF[strength]);
    bars.append(...[1, 2, 3].map(() => document.createElement('u')));
    const text = document.createElement('span');
    text.append(bars, `Thermik ${STRENGTHS[strength].name}`);
    card.replaceChildren(when, name, text);
  });
}

function drawRoute(svg: Element, trip: Trip | null): void {
  drawLand(svg);
  const spots = [START, ...STAGES].map((s) => at(s.lon, s.lat));
  const stage = trip?.stage ?? 0;
  const line = (list: ReadonlyArray<readonly [number, number]>, kind: string) =>
    list.length > 1 && node('polyline', { points: list.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' '), class: kind }, svg);
  line(spots.slice(stage), 'ahead');
  const flown = spots.slice(0, stage + 1);
  const next = spots[stage + 1];
  let here = spots[stage];
  if (trip && next && trip.field) {
    const part = trip.field / STAGES[stage].legs;
    here = [here[0] + (next[0] - here[0]) * part, here[1] + (next[1] - here[1]) * part];
    flown.push(here);
  }
  line(flown, 'flown');
  spots.forEach(([x, y], i) => node('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: i === stage + 1 ? '7' : '4.5', class: i <= stage ? 'stop done' : i === stage + 1 ? 'stop goal' : 'stop' }, svg));
  if (trip && !isDone(trip)) node('path', { d: 'M-9 0 L9 0 M2 -9 L2 9 M-8 -3 L-8 3', class: 'me', transform: `translate(${here[0].toFixed(1)} ${here[1].toFixed(1)})` }, svg);
  svg.setAttribute('aria-label', trip ? `Karte der Reise, ${stage} von ${STAGES.length} Etappen geschafft` : 'Karte der Route durch neun Regionen');
}

/** Wie weit es noch ist und was der Tag noch hergibt */
function outlook(trip: Trip, where = true): string {
  const { region, name } = STAGES[trip.stage];
  const left = legsLeft(trip);
  const way = trip.field ? `${where ? `Du stehst auf Platz ${trip.field}. ` : ''}Bis ${name} ${left === 1 ? 'ist es noch 1 Platz' : `sind es noch ${stops(left)}`}` : `Ziel ist ${name}, ${stops(left)} weit`;
  if (!canFly(trip)) return `${way}. Für heute ist es zu spät.`;
  if (legsToday(trip) < left) return `${way}, heute reicht es wohl nur bis Platz ${trip.field + legsToday(trip)}.`;
  const { strength } = weatherOn(trip.seed, trip.day);
  return `${way}. ${trip.time ? 'Das ist heute noch zu schaffen.' : trip.field ? STRENGTHS[strength].text : `${STRENGTHS[strength].text} ${REGIONS[region].text}`}`;
}

export interface TourView {
  trip: Trip | null;
  level: Level;
  best: TripScore | null;
  /** Rückfrage, ob die laufende Reise enden soll */
  asking: boolean;
  /** Der letzte Flug wurde nicht zu Ende geflogen. */
  interrupted: boolean;
}

/** Übersicht der Reise. Liefert, was die Leertaste auslösen soll. */
export function showTour({ trip, level, best, asking, interrupted }: TourView): string {
  const running = trip && !isDone(trip);
  const record = best ? `Beste Reise: ${days(best.days)}, ${points(best.points)}` : '';
  drawRoute(el('tour-map'), trip);
  fillSky('tour', running ? trip : null);
  let actions: Action[];
  if (!trip) {
    set('tour-title', 'Deutschlandflug');
    set('tour-where', 'In neun Etappen von der Nordsee zu den Alpen');
    set('tour-text', `Schaff es in möglichst wenigen Tagen: höchstens eine Etappe am Tag, je früher am Ziel, desto mehr Punkte. Auf Plätzen unterwegs darfst du landen und weiterfliegen oder übernachten. Eine Außenlandung kostet einen Tag extra, ein Bruch zwei.`);
    set('tour-best', `Stufe ${LEVELS[level].name}, gilt für die ganze Reise${record && ` · ${record}`}`);
    actions = [['tour:new', 'Reise beginnen'], ['back', 'Zurück']];
  } else if (!running) {
    const total = score(trip);
    const quickest = Math.min(...trip.log.map((s) => s.days));
    set('tour-title', 'Reise geschafft!');
    set('tour-where', `${days(total.days)} · ${points(total.points)}`);
    set('tour-text', `Von ${START.name} bis ${STAGES[STAGES.length - 1].name}. ${trip.log.filter((s) => s.days === quickest).length} von ${STAGES.length} Etappen ${quickest === 1 ? 'an einem einzigen Tag' : inDays(quickest)}.`);
    set('tour-best', `Stufe ${LEVELS[trip.level].name}${record && ` · ${record}`}`);
    actions = [['tour:new', 'Neue Reise'], ['back', 'Zurück']];
  } else {
    const total = score(trip);
    set('tour-title', REGIONS[STAGES[trip.stage].region].name);
    set('tour-where', `Tag ${trip.day}, ${clockText(startsAt(trip))} Uhr · Etappe ${trip.stage + 1} von ${STAGES.length}`);
    set('tour-text', `${interrupted ? 'Dein letzter Flug wurde abgebrochen und zählt wie eine Außenlandung. ' : ''}${outlook(trip)}`);
    set('tour-best', asking ? 'Die laufende Reise geht dabei verloren.' : `Stufe ${LEVELS[trip.level].name} · ${points(total.points)}`);
    actions = asking
      ? [['tour:map', 'Weiterreisen'], ['tour:replace', 'Reise aufgeben und neu beginnen']]
      : [...choices(trip), ['tour:new', 'Neue Reise'], ['back', 'Zurück']];
  }
  showScreen('tour');
  el('tour').scrollTop = 0;
  return fillActions('tour-actions', actions);
}

/** Fliegen oder warten */
function choices(trip: Trip): Action[] {
  const wait: Action = ['tour:wait', trip.time ? 'Übernachten' : 'Einen Tag warten'];
  return canFly(trip) ? [['tour:fly', trip.time ? 'Weiterfliegen' : 'Losfliegen'], wait] : [wait];
}

const row = (name: string, value: string) => {
  const item = document.createElement('div');
  const dt = document.createElement('dt');
  dt.textContent = name;
  const dd = document.createElement('dd');
  dd.textContent = value;
  item.append(dt, dd);
  return item;
};

const HAULED = {
  outlanding: 'Heil auf dem Acker. Der Anhänger holt dich, das kostet einen Tag extra.',
  crash: 'Die Werkstatt braucht zwei Tage extra.',
  aborted: 'Ein abgebrochener Flug zählt wie eine Außenlandung und kostet einen Tag extra.',
} as const;

/** Zwischenstand nach einem Flug. `trip` ist schon weitergerechnet. */
export function showStage(trip: Trip, report: LandingReport, badges: readonly Badge[]): string {
  const { kind, stage, reached, field } = report;
  const done = isDone(trip);
  set('stage-title', done ? 'Reise geschafft!' : reached ? `${stage.name} erreicht` : { airfield: field ? `Auf Platz ${field} gelandet` : 'Wieder am Startplatz', outlanding: 'Außenlandung', crash: 'Bruchlandung', aborted: 'Flug abgebrochen' }[kind]);
  const place = reached ? `in ${stage.name}` : field ? `auf Platz ${field}` : 'am Anfang der Etappe';
  // Unterwegs fällt die Entscheidung gleich hier, sonst auf der Karte.
  const midway = !reached && kind === 'airfield';
  el('stage-text').hidden = midway;
  set('stage-text', kind === 'airfield'
    ? `Gelandet um ${clockText(report.hour)} Uhr. ${done ? 'Hinter dir liegt ganz Deutschland.' : 'Feierabend, morgen geht es weiter.'}`
    : `${HAULED[kind]} Dein Flugzeug steht danach ${place}.`);

  const list = el('stage-points');
  list.hidden = !report.points;
  if (report.points) {
    const { stage: base, early, soft } = report.points;
    const spent = trip.log[trip.log.length - 1].days;
    list.replaceChildren(
      row(spent === 1 ? 'Etappe an einem Tag' : `Etappe ${inDays(spent)}`, String(base)),
      ...(early ? [row('Früh am Ziel', `+${early}`)] : []),
      ...(soft ? [row('Weich aufgesetzt', `+${soft}`)] : []),
      row(done ? 'Ganze Reise' : 'Reise bisher', points(score(trip).points)),
    );
  }
  set('stage-next', done ? `Von der Nordsee zu den Alpen ${inDays(score(trip).days)}` : midway ? `Es ist ${clockText(report.hour)} Uhr. ${outlook(trip, false)}` : `Weiter an Tag ${trip.day}${reached ? `: ${REGIONS[STAGES[trip.stage].region].name}` : ''}`);
  fillSky('tour-stage', midway ? trip : null);
  el('stage-badges').hidden = !badges.length;
  el('stage-badges').replaceChildren(...badges.map(({ name, text }) => {
    const item = document.createElement('li');
    item.className = 'earned';
    const title = document.createElement('b');
    title.textContent = name;
    const more = document.createElement('span');
    more.textContent = text;
    item.append(title, more);
    return item;
  }));
  showScreen('tour-stage');
  el('tour-stage').scrollTop = 0;
  const [first, ...rest] = choices(trip.stage < STAGES.length ? trip : { ...trip, stage: 0 });
  return fillActions('stage-actions', midway
    ? [first[0] === 'tour:fly' ? ['tour:fly', `Weiterfliegen um ${clockText(startsAt(trip))}`] : first, ...rest, ['report', 'Auswertung'], ['title', 'Menü']]
    : [['tour:map', done ? 'Zur Karte' : 'Weiter'], ['report', 'Auswertung'], ['title', 'Menü']]);
}

/** Etappenziel und Rest der Strecke im Flug. Ersetzt die Angaben, die nur für freie Flüge gelten. */
export class StageHud {
  private readonly name: string;
  private readonly target: number;

  constructor(private readonly game: Game, private readonly trip: Trip) {
    this.name = STAGES[trip.stage].name;
    this.target = legsLeft(trip);
    document.body.classList.add('tour');
    // Die Schilder am Boden sagen dasselbe wie die Anzeige.
    nameFields(game.world, (i) => (i === this.target ? this.name : i ? this.fieldName(i) : 'Start'));
    el('distance').dataset.goal = `bis ${this.name}`;
  }

  private get remaining(): number {
    const { x, halfLength } = this.game.world.airfield(this.target);
    return Math.max(0, x - halfLength - this.game.state.glider.x) / 1000;
  }

  private fieldName(index: number): string {
    return index === this.target ? `Ziel ${this.name}` : index > this.target ? 'Platz hinter dem Ziel' : `Platz ${this.trip.field + index}`;
  }

  welcome(): string {
    return `Ziel: ${this.name}, ${Math.round(this.remaining)} km`;
  }

  passed(count: number): string {
    if (count > this.target) return 'Noch ein Platz vorbei: Lande heil';
    return count === this.target ? 'Ziel überflogen! Lande auf dem nächsten Platz' : `${this.fieldName(count)} überflogen, noch ${stops(this.target - count)}`;
  }

  update(): void {
    const { world, state } = this.game;
    set('km', km(this.remaining));
    const field = world.airfield(Math.max(1, world.nextAirfield(state.glider.x).index));
    const before = (field.x - field.halfLength - state.glider.x) / 1000;
    set('field-name', before > 0 ? `${this.fieldName(field.index)} in ${km(before)} km` : this.fieldName(field.index));
  }

  remove(): void {
    document.body.classList.remove('tour');
  }
}

