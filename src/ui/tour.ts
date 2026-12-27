import './tour.css';
import { WEATHER } from '../air/weather';
import { LEVELS, type Level } from '../config/levels';
import { REGIONS } from '../config/regions';
import type { Game } from '../core/game';
import { nameFields } from '../render/airfields';
import type { Badge } from '../meta/badges';
import { STRENGTHS, weatherOn, type Strength } from '../tour/forecast';
import { FORKS, legsBefore, routeOf, stageAt, STAGES, START } from '../tour/stages';
import { canFly, isDone, legsLeft, legsToday, openForks, position, score, stageOf, startsAt, type Arrival, type LandingReport, type Trip, type TripScore } from '../tour/trip';
import { clockText, km } from './format';
import { at, drawLand, node } from './germany';
import { showScreen } from './screens';
import { MiniMap } from './tour-minimap';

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
      <div class="tour-forks"></div>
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
  <div class="tour-forks"></div>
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
  const route = routeOf(trip?.way);
  const spots = [START, ...route].map((s) => at(s.lon, s.lat));
  const stage = trip?.stage ?? 0;
  const line = (list: ReadonlyArray<readonly [number, number]>, kind: string) =>
    list.length > 1 && node('polyline', { points: list.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' '), class: kind }, svg);
  const dot = ([x, y]: readonly [number, number], kind: string, r: string) => node('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r, class: kind }, svg);
  // Die Wege, die man nicht nimmt, stehen blass daneben, solange man noch wählen kann.
  for (const fork of FORKS) {
    if (fork.slot < stage) continue;
    const other = route[fork.slot].id === fork.other.id ? STAGES[fork.slot] : fork.other;
    const spot = at(other.lon, other.lat);
    line([spots[fork.slot], spot, ...(fork.slot + 2 < spots.length ? [spots[fork.slot + 2]] : [])], 'other');
    dot(spot, 'stop unused', '4');
  }
  line(spots.slice(stage), 'ahead');
  const flown = spots.slice(0, stage + 1);
  const next = spots[stage + 1];
  let here = spots[stage];
  if (trip && next && trip.field) {
    const part = trip.field / route[stage].legs;
    here = [here[0] + (next[0] - here[0]) * part, here[1] + (next[1] - here[1]) * part];
    flown.push(here);
  }
  line(flown, 'flown');
  spots.forEach((spot, i) => dot(spot, i <= stage ? 'stop done' : i === stage + 1 ? 'stop goal' : 'stop', i === stage + 1 ? '7' : '4.5'));
  if (trip && !isDone(trip)) node('path', { d: 'M-9 0 L9 0 M2 -9 L2 9 M-8 -3 L-8 3', class: 'me', transform: `translate(${here[0].toFixed(1)} ${here[1].toFixed(1)})` }, svg);
  svg.setAttribute('aria-label', trip ? `Karte der Reise, ${stage} von ${STAGES.length} Etappen geschafft` : `Karte der Route durch ${STAGES.length} Regionen mit ${FORKS.length} Abzweigungen`);
}

/** An den nächsten Abzweigungen: je Weg ein Knopf mit einem Satz */
function fillForks(screen: string, trip: Trip | null): void {
  const box = el(screen).querySelector<HTMLElement>('.tour-forks')!;
  const forks = trip && !isDone(trip) ? openForks(trip) : [];
  box.hidden = !forks.length;
  box.replaceChildren(...forks.map((fork) => {
    const group = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = fork.slot === trip!.stage ? 'Wähle deinen Weg ab hier' : `Dein Weg hinter ${stageAt(trip!.way, fork.slot - 1).name}`;
    const chosen = stageAt(trip!.way, fork.slot).id;
    group.append(legend, ...[STAGES[fork.slot], fork.other].map((stage, i) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.dataset.menu = `tour:way:${stage.id}`;
      item.setAttribute('aria-pressed', String(stage.id === chosen));
      const name = document.createElement('b');
      name.textContent = REGIONS[stage.region].name;
      const note = document.createElement('span');
      note.textContent = fork.notes[i];
      item.append(name, note);
      return item;
    }));
    return group;
  }));
}

/** Wie weit es bis zum nächsten Ziel ist */
function way(trip: Trip, where: boolean): string {
  const { name } = stageOf(trip);
  const left = legsLeft(trip);
  return trip.field ? `${where ? `Du stehst auf Platz ${trip.field}. ` : ''}Bis ${name} ${left === 1 ? 'ist es noch 1 Platz' : `sind es noch ${stops(left)}`}` : `Ziel ist ${name}, ${stops(left)} weit`;
}

/** Wie weit es noch ist und was der Tag noch hergibt */
function outlook(trip: Trip, where = true): string {
  const { region } = stageOf(trip);
  const left = legsLeft(trip);
  const ahead = way(trip, where);
  if (!canFly(trip)) return `${ahead}. Für heute ist es zu spät.`;
  if (legsToday(trip) < left) return `${ahead}, heute reicht es wohl nur bis Platz ${trip.field + legsToday(trip)}.`;
  const { strength } = weatherOn(trip.seed, trip.day);
  return `${ahead}. ${trip.time ? 'Das ist heute noch zu schaffen.' : trip.field ? STRENGTHS[strength].text : `${STRENGTHS[strength].text} ${REGIONS[region].text}`}`;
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
  fillForks('tour', asking ? null : trip);
  fillSky('tour', running ? trip : null);
  let actions: Action[];
  if (!trip) {
    set('tour-title', 'Deutschlandflug');
    set('tour-where', 'Ein Flug durch neun Regionen, von der Nordsee zu den Alpen');
    set('tour-text', `Schaff es in möglichst wenigen Tagen. Am Etappenziel fliegst du einfach weiter, an guten Tagen schaffst du zwei Regionen. Landest du auf einem Platz, ist Feierabend, und du startest morgen dort. Eine Außenlandung kostet einen Tag extra, ein Bruch zwei. Unterwegs wählst du dreimal deinen Weg.`);
    set('tour-best', `Stufe ${LEVELS[level].name}, gilt für die ganze Reise${record && ` · ${record}`}`);
    actions = [['tour:new', 'Reise beginnen'], ['back', 'Zurück']];
  } else if (!running) {
    const total = score(trip);
    const quickest = Math.min(...trip.log.map((s) => s.days));
    set('tour-title', 'Reise geschafft!');
    set('tour-where', `${days(total.days)} · ${points(total.points)}`);
    const fast = trip.log.filter((s) => s.days === quickest).length;
    set('tour-text', `Von ${START.name} bis ${STAGES[STAGES.length - 1].name}. ${fast} von ${STAGES.length} Etappen ${quickest === 0 ? 'noch am selben Tag wie die vorige' : quickest === 1 ? 'an einem einzigen Tag' : inDays(quickest)}.`);
    set('tour-best', `Stufe ${LEVELS[trip.level].name}${record && ` · ${record}`}`);
    actions = [['tour:new', 'Neue Reise'], ['back', 'Zurück']];
  } else {
    const total = score(trip);
    set('tour-title', REGIONS[stageOf(trip).region].name);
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

const spentText = (name: string, spent: number) => `${name} ${spent === 0 ? 'am selben Tag' : spent === 1 ? 'an einem Tag' : inDays(spent)}`;

/** Zwischenstand nach einem Flug. `trip` ist schon weitergerechnet, `arrivals` alle Ziele dieses Fluges. */
export function showStage(trip: Trip, report: LandingReport, arrivals: readonly Arrival[], badges: readonly Badge[]): string {
  const { kind, field } = report;
  const done = isDone(trip);
  const reached = arrivals.map((a) => a.stage.name).join(' und ');
  set('stage-title', done ? 'Reise geschafft!' : reached ? `${reached} erreicht` : { airfield: field ? `Auf Platz ${field} gelandet` : 'Wieder am Startplatz', outlanding: 'Außenlandung', crash: 'Bruchlandung', aborted: 'Flug abgebrochen' }[kind]);
  const before = trip.stage ? stageAt(trip.way, trip.stage - 1).name : START.name;
  const place = field ? `auf Platz ${field}` : `in ${before}`;
  set('stage-text', kind === 'airfield'
    ? `Gelandet um ${clockText(report.hour)} Uhr. ${done ? 'Hinter dir liegt ganz Deutschland.' : trip.time ? '' : 'Feierabend, morgen früh startest du hier.'}`
    : done ? 'Hinter dir liegt ganz Deutschland.' : `${HAULED[kind]} Dein Flugzeug steht danach ${place}.`);

  const list = el('stage-points');
  list.hidden = !arrivals.length;
  if (arrivals.length) {
    list.replaceChildren(
      ...arrivals.flatMap(({ stage, days: spent, points: { stage: base, early, soft } }) => [
        row(spentText(stage.name, spent), String(base)),
        ...(early ? [row('Früh am Ziel', `+${early}`)] : []),
        ...(soft ? [row('Weich aufgesetzt', `+${soft}`)] : []),
      ]),
      row(done ? 'Ganze Reise' : 'Reise bisher', points(score(trip).points)),
    );
  }
  set('stage-next', done ? `Von der Nordsee zu den Alpen ${inDays(score(trip).days)}` : trip.time ? `Es ist ${clockText(startsAt(trip))} Uhr. ${outlook(trip, false)}` : `Tag ${trip.day}: ${way(trip, false)}.`);
  fillForks('tour-stage', trip);
  fillSky('tour-stage', done ? null : trip);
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
  const end: Action[] = [['report', 'Auswertung'], ['title', 'Menü']];
  if (done) return fillActions('stage-actions', [['tour:map', 'Zur Karte'], ...end]);
  const [first, ...rest] = choices(trip);
  const start: Action = first[0] !== 'tour:fly' ? first : ['tour:fly', trip.time ? `Weiterfliegen um ${clockText(startsAt(trip))}` : 'Am Morgen losfliegen'];
  return fillActions('stage-actions', [start, ...rest, ['tour:map', 'Zur Karte'], ...end]);
}

/** Etappenziel und Rest der Strecke im Flug. Ersetzt die Angaben, die nur für freie Flüge gelten. */
export class StageHud {
  /** So viele Plätze lagen beim Start hinter einem. */
  private readonly start: number;
  private readonly map: MiniMap;

  constructor(private readonly game: Game, private trip: Trip) {
    this.start = position(trip);
    this.map = new MiniMap(trip.way);
    document.body.classList.add('tour');
    // Die Schilder am Boden sagen dasselbe wie die Anzeige.
    nameFields(game.world, (i) => (i ? this.placeName(i) : 'Start'));
    this.label();
  }

  /** Nummer in diesem Flug, auf der das nächste Etappenziel liegt, am Ende das letzte */
  private get target(): number {
    return legsBefore(Math.min(this.trip.stage + 1, STAGES.length)) - this.start;
  }

  private get goal(): string {
    return stageOf(this.trip).name;
  }

  private label(): void {
    el('distance').dataset.goal = isDone(this.trip) ? 'Ziel erreicht' : `bis ${this.goal}`;
  }

  private get remaining(): number {
    const { x, halfLength } = this.game.world.airfield(Math.max(0, this.target));
    return Math.max(0, x - halfLength - this.game.state.glider.x) / 1000;
  }

  /** Etappenziele heißen wie ihr Flugplatz, die Plätze dazwischen zählen je Etappe. */
  private placeName(index: number): string {
    const passed = this.start + index;
    let slot = 0;
    while (slot < STAGES.length && legsBefore(slot + 1) < passed) slot++;
    if (slot >= STAGES.length) return 'Platz hinter dem Ziel';
    return legsBefore(slot + 1) === passed ? stageAt(this.trip.way, slot).name : `Platz ${passed - legsBefore(slot)}`;
  }

  private fieldName(index: number): string {
    return index === this.target && !isDone(this.trip) ? `Ziel ${this.placeName(index)}` : this.placeName(index);
  }

  welcome(): string {
    return `Ziel: ${this.goal}, ${Math.round(this.remaining)} km`;
  }

  /** `trip` ist schon weitergerechnet. */
  passed(count: number, trip: Trip, arrivals: readonly Arrival[]): string {
    this.trip = trip;
    this.label();
    if (arrivals.length) {
      const reached = `${arrivals[arrivals.length - 1].stage.name} erreicht.`;
      return isDone(trip) ? `${reached} Deine Reise ist geschafft!` : `${reached} Weiter geht es Richtung ${REGIONS[stageOf(trip).region].name}`;
    }
    return isDone(trip) ? 'Noch ein Platz vorbei: Lande heil' : `${this.placeName(count)} überflogen, noch ${stops(this.target - count)} bis ${this.goal}`;
  }

  update(): void {
    const { world, state } = this.game;
    set('km', km(this.remaining));
    const field = world.airfield(Math.max(1, world.nextAirfield(state.glider.x).index));
    const before = (field.x - field.halfLength - state.glider.x) / 1000;
    set('field-name', before > 0 ? `${this.fieldName(field.index)} in ${km(before)} km` : this.fieldName(field.index));
    this.map.update(MiniMap.legsAt(this.start, state.glider.x), Math.min(this.trip.stage, STAGES.length - 1));
  }

  remove(): void {
    this.map.remove();
    document.body.classList.remove('tour');
  }
}
