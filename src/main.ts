import './style.css';
import './handy.css';
import { Sound } from './audio/audio';
import { analyse } from './analysis/analyse';
import { FlightRecorder } from './analysis/recorder';
import { isWeather, WEATHER, weatherFor, type WeatherKind } from './air/weather';
import { adjust, decodeCustom, kindOf, type Custom } from './air/custom';
import { LEVEL_IDS, LEVELS, type Level } from './config/levels';
import { CLUB, isPlaneId, PLANES } from './config/planes';
import { isRegion, REGION_IDS, regionForDay, REGIONS, type RegionId } from './config/regions';
import { TUNING } from './config/tuning';
import { Game } from './core/game';
import { NO_CONTROLS, type Controls, type RunResult } from './core/state';
import { newCode } from './net/protocol';
import { lastCode, onlinePossible } from './online/connection';
import { OnlineSession, type OnlineRoute } from './online/session';
import { fillRoom, initLobby, invited, loadName, readEntry, REFUSALS, setInvite, showConnecting, showCountdown, showEntry } from './ui/lobby';
import { heldControls, Input } from './input/input';
import { allSeen, allSeenIn, SightWatcher, sightsSeenIn } from './meta/sights';
import { BADGES, BadgeWatcher, tourDone, type BadgeId } from './meta/badges';
import { dailySeed, dayKey, dayLabel, dayStreak } from './meta/daily';
import { followFields, resume, type Checkpoint } from './meta/practice';
import { GhostRecorder, loadGhost, saveGhost, type GhostTrack } from './meta/ghost';
import { bestFlight, CLUB_AIRCRAFT, loadAircraft, planeName, planeOf, saveAircraft, type Aircraft } from './meta/hangar';
import { loadBadges, loadBest, loadDaily, loadDays, loadLessons, loadLevel, loadSights, loadTries, loadWish, oldBest, planeKey, saveBadge, saveBest, saveDaily, saveLesson, saveLevel, saveSight, saveTry, saveWish, type Wish } from './meta/storage';
import { rivalGhost } from './meta/rival';
import { realGhost, type RealFlight } from './meta/real-flights';
import { ADVANCED, CHAPTERS, EXTRAS, isFlight, LESSONS, lessonGame, type Lesson, type Outcome } from './school/lessons';
import { afterLesson, covers, EXAM, stateOf, type Learned } from './school/progress';
import { createStudent, LessonRun } from './school/run';
import { raceAgainstPilots, type Race, type Racer } from './race/race';
import { STAGES } from './tour/stages';
import type { BaseView } from './render/base/airfield';
import { NOTHING, TROPHY_POINTS, TUB_BADGES, type Memories } from './render/base/memories';
import { nameFields } from './render/airfields';
import { Takeoff } from './render/base/takeoff';
import { Renderer } from './render/renderer';
import { updateGuide } from './ui/guide';
import { pressKeys, updateKeybar } from './ui/keybar';
import { Hud } from './ui/hud';
import type { Flight } from './ui/profile';
import { closeReport, showReport } from './ui/report';
import { fillRaceTable, focusRace, showRaceTable, showWatching, updateRaceBar } from './ui/race';
import { conditions, routeName, type ShareInfo } from './ui/share-text';
import { hotPlace, placeSigns } from './ui/base';
import { initRadio } from './ui/radio';
import { shareFlight } from './ui/share';
import { showPlanes, updateHallWater } from './ui/hangar';
import { stationOpen } from './ui/table';
import { fillPlaneRow } from './ui/planes';
import { ImportPage } from './ui/import';
import { offerLesson } from './ui/offer';
import { showLesson, showLessonEnd, showSchool, showWorkshop } from './ui/school';
import { keepAwake } from './webapp/awake';
import { registerOffline } from './webapp/offline';
import { TourMode } from './ui/tour-mode';
import { fixedSeason, pickedSeason, pickSeason } from './ui/season-pick';
import { setSeason } from './render/season';
import { fillTitle, focusTitle, onMenu, showBadges, showFree, showLevelInfo, showPause, showResult, showScreen, type MenuChoice } from './ui/screens';

const input = new Input(document.body);
const renderer = new Renderer(document.getElementById('view') as HTMLCanvasElement);
const sound = new Sound();
const hud = new Hud();
const imports = new ImportPage();
// Muss vor den eigenen Zuhörern für Fokus und Sichtbarkeit entstehen.
const takeoff = new Takeoff(renderer, document.getElementById('view') as HTMLCanvasElement, document.getElementById('title')!);

interface Route {
  seed: number;
  weather: WeatherKind;
  region: RegionId;
  /** Kalendertag, wenn es eine Tagesstrecke ist */
  day: string | null;
  /** Eigenes Wetter von der Wetterstation, ohne Wertung */
  custom?: Custom | null;
  /** Ohne Angabe das Vereinsflugzeug, wie auf jeder Tagesstrecke */
  aircraft?: Aircraft;
  /** Echter Flug, der als Geist mitfliegt */
  rival?: RealFlight;
  /** Gegen Testpiloten oder Freunde, ohne Wertung */
  race?: boolean;
  /** Mit Freunden fliegen alle auf der Stufe der Lobby. */
  level?: Level;
}

/** Mit ?seed=123 lässt sich dieselbe Strecke immer wieder fliegen. */
const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const fixedSeed = seedParam !== null && /^\d+$/.test(seedParam) ? Number(seedParam) : null;
/** ?weather=blue, windy, showers oder cumulus erzwingt eine Wetterlage. */
const weatherParam = params.get('weather');
const fixedWeather = isWeather(weatherParam) ? weatherParam : null;
/** ?custom=211101 stellt eigenes Wetter ein, siehe air/custom.ts. */
const fixedCustom = decodeCustom(params.get('custom'));
/** ?region=heide, rhoen oder alpen */
const regionParam = params.get('region');
const fixedRegion = isRegion(regionParam) ? regionParam : null;
/** Was das startbereite Flugzeug fliegt. Wer eine Strecke in der Adresse nennt, will auch genau die fliegen. */
let next: 'daily' | 'free' = fixedSeed !== null || fixedWeather || fixedRegion || fixedCustom || fixedSeason ? 'free' : 'daily';

const saved = loadWish();
let wish: Wish = {
  region: fixedRegion ?? saved.region,
  weather: fixedWeather ?? (fixedSeed === null ? saved.weather : null),
  custom: fixedCustom ?? (fixedSeed === null && !fixedWeather ? saved.custom : null),
};
let aircraft = loadAircraft();
/** Nach „Überrasch mich“ bringt auch „Neue Strecke“ wieder eine Überraschung. */
let surprised = false;
/** Die Flugzeugwahl wurde in der Halle geöffnet, nicht beim freien Flug. */
let inHangar = false;
/** Anteil der verdienten Abzeichen, so viele Wimpel hängen am Mast. */
let pennants = 0;
let memories: Memories = NOTHING;

const randomSeed = () => Math.floor(Math.random() * 1e9);
const freeRoute = (seed: number): Route => ({ seed, weather: wish.custom ? kindOf(wish.custom) : wish.weather ?? weatherFor(seed), custom: wish.custom, region: wish.region, day: null, aircraft });
const surpriseRoute = (): Route => {
  const seed = randomSeed();
  return { seed, weather: weatherFor(seed), region: REGION_IDS[Math.floor(Math.random() * REGION_IDS.length)], day: null, aircraft };
};
const dailyRoute = (date: Date): Route => ({ seed: dailySeed(date), weather: weatherFor(dailySeed(date)), region: regionForDay(date), day: dayKey(date) });
const flownWith = (r: Route) => r.aircraft ?? CLUB_AIRCRAFT;
/** Jede Stufe und jedes Flugzeug hat eigene Geister. */
const routeKey = (r: Route) => `${r.seed}:${r.weather}${level === 'easy' ? '' : `:${level}`}${r.region === 'rhoen' ? '' : `:${r.region}`}${planeKey(flownWith(r).plane)}`;

/** Wird nur im Titel gewechselt, nie während eines Flugs. */
let level: Level = loadLevel();
let game!: Game;
let route!: Route;
/** Die freie Strecke, die der Titel gerade anbietet */
let offered!: Route;
let recorder: GhostRecorder | null = null;
/** Zuletzt überflogener Platz, von dort darf man nach einer missglückten Landung weiterüben */
let checkpoint: Checkpoint | null = null;
/** Ein Übungsflug ab einem Platz: ohne Bestwerte, Abzeichen und Geister */
let practising = false;
/** Schreibt für die Auswertung mit */
let flightRecorder: FlightRecorder | null = null;
/** Der zuletzt beendete Flug, solange sein Ergebnis zu sehen ist */
let flown: { flight: Flight; info: ShareInfo } | null = null;
/** Letzter Flug der Reise. Er hat keine eigene Wertung und wird deshalb nicht geteilt. */
let staged: { flight: Flight; info: string } | null = null;
let stagedLevel: Level = level;
let ghost: GhostTrack | null = null;
let badges: BadgeWatcher | null = null;
let sights: SightWatcher | null = null;
let newBadges: BadgeId[] = [];
/** Vom Titel aus geöffnete Seite */
let page: 'badges' | 'info' | 'free' | 'planes' | 'school' | 'lesson' | 'workshop' | 'lesson-end' | 'tour' | 'tour-stage' | 'import' | 'report' | 'stage-report' | 'race' | 'lobby' | 'offer' | null = null;
/** Der Start, der auf die Antwort zum Angebot einer Lektion wartet */
let offeredStart: (() => void) | null = null;
/** Laufende oder gerade erklärte Lektion */
let lesson: Lesson | null = null;
/** Der Übungsflug dazu, vom Schüler oder vom Lehrer geflogen */
let run: LessonRun | null = null;
/** Läuft, solange jemand aus dem Rennen im Bild ist */
let race: Race | null = null;
/** Wem man nach der eigenen Landung zuschaut */
let watched: Racer | null = null;
/** Lobby mit Freunden, solange man darin ist */
let online: OnlineSession | null = null;
let paused = false;
/** Online hält das Menü nichts an, es nimmt nur die Hände vom Knüppel. */
let menuOpen = false;
let rest = 0;

/** Stufe des laufenden Flugs, sie kann online eine andere sein als die eigene. */
const levelOf = (r: Route): Level => r.level ?? level;

function createGame({ seed, weather, region, custom, aircraft, ...rest }: Route): Game {
  const { plane, wet } = aircraft ?? CLUB_AIRCRAFT;
  return new Game(seed, weather, LEVELS[rest.level ?? level].rules, REGIONS[region], planeOf(plane), wet, custom);
}

function prepare(next: Route): void {
  route = next;
  lesson = null;
  run = null;
  attach(createGame(route), levelOf(route));
  // Die Jahreszeit gibt es nur im freien Flug, attach stellt sonst den Sommer ein.
  if (!route.day && !route.rival) setSeason(pickedSeason());
  game.events.on('finished', ({ result }) => finish(result));
}

/** Schließt Bild, Ton und Anzeigen an ein neues Spiel an. */
function attach(next: Game, assistance: Level): void {
  game = next;
  if (!race?.racers.some((r) => r.game === next)) race = null;
  if (watched?.game !== next) unwatch();
  recorder = null;
  flightRecorder = null;
  badges = null;
  sights = null;
  const { aids } = LEVELS[assistance];
  renderer.attach(game, aids);
  setSeason('summer');
  // Neulinge lesen „Platz 1“ sonst wie eine Rangliste.
  if (lesson) nameFields(game.world, () => 'Flugplatz');
  renderer.setGhost(null);
  sound.attach(game);
  hud.attach(game, aids, lesson, run?.demo);
  rest = 0;
  if (import.meta.env.DEV) Object.assign(window, { game, renderer });
}

// --- Rennen gegen Testpiloten ---

const ownFlightOver = () => race?.racers[0].game.state.phase === 'finished';

function unwatch(): void {
  watched = null;
  showWatching(null);
}

/** Bild, Ton und Anzeigen folgen einem, der noch fliegt. Ist niemand mehr oben, kommt die Tafel. */
function watchRacer(who: Racer | undefined): void {
  // Erst nach der eigenen Landung, vorher flöge das eigene Flugzeug allein weiter.
  if (!race || !ownFlightOver()) return;
  if (!who) return openRaceTable();
  showScreen(null);
  page = null;
  if (watched !== who) {
    watched = who;
    // Wer schon einmal im Bild war, meldete sich sonst doppelt.
    who.game.events.clear();
    attach(who.game, levelOf(route));
    if (!route.day) setSeason(pickedSeason());
    renderer.setCompanions(race.racers.filter((r) => r !== who));
    renderer.camera.snap();
  }
  showWatching(who, race.airborne.length > 1);
  setPaused(false);
  input.clear();
}

function openRaceTable(): void {
  if (!race) return;
  page = 'race';
  showWatching(null);
  showRaceTable(race, nextHost());
  input.clear();
}

function nextRacer(): void {
  const flying = race?.airborne ?? [];
  watchRacer(flying[(flying.indexOf(watched!) + 1) % Math.max(1, flying.length)]);
}

// --- Mit Freunden ---

/** Wer online die nächste Runde startet: ein Name, leer für einen selbst, null ohne Lobby */
function nextHost(): string | null {
  if (!race?.online || !online?.lobby || online.stranded) return null;
  return online.connection.isHost ? '' : online.lobby.players.find((p) => p.id === online!.lobby!.host)?.name ?? null;
}

function openLobby(code: string | null = null, note = '', keep = false): void {
  if (!onlinePossible) return openTitle();
  if (online?.stranded) {
    online = null;
    setInvite(null);
    note = REFUSALS.lost;
  }
  prepare(freeRoute(randomSeed()));
  page = 'lobby';
  if (online?.lobby) fillRoom(online);
  else showEntry(code, note, keep);
  input.clear();
}

function enterLobby(code: string, name: string, create: boolean): void {
  showConnecting();
  const session = new OnlineSession(code, name, create, {
    changed: () => {
      if (session !== online) return;
      setInvite(code);
      if (page === 'lobby') fillRoom(session);
      // Die Tafel zeigt sonst bis zu eine halbe Sekunde den alten Stand.
      tableAt = 0;
    },
    begin: (next) => startOnline(session, next),
    dropped: () => {
      hud.toast('Diese Runde zählt für dich nicht mehr', 'bad', 3);
      if (session.race === race) openRaceTable();
    },
    ended: (why) => {
      if (session !== online) return;
      // Fällt der Server mitten im Rennen aus, fliegt man erst zu Ende. Die Nachricht kommt in der Lobby.
      if (why === 'lost' && race?.online) {
        session.strand();
        return hud.toast('Der Spielserver ist weg. Du kannst zu Ende fliegen.', 'bad', 4);
      }
      online = null;
      showCountdown(null);
      setInvite(null);
      openLobby(null, REFUSALS[why], why === 'unknown' || why === 'full');
    },
    toast: (text, good) => hud.toast(text, good ? 'good' : 'bad', 2.2),
  });
  online = session;
  if (import.meta.env.DEV) Object.assign(window, { online: session });
}

function startOnline(session: OnlineSession, { seed, region, weather, level: by, plane }: OnlineRoute): void {
  takeoff.cancel();
  showScreen(null);
  page = null;
  setPaused(false);
  prepare({ seed, region, weather, day: null, race: true, level: by, aircraft: { plane, wet: false } });
  practising = false;
  checkpoint = null;
  watch(by, false);
  flightRecorder = new FlightRecorder(game);
  flown = null;
  ghost = null;
  race = session.seat(game, () => createGame(route));
  renderer.setCompanions(race.racers.slice(1));
  if (import.meta.env.DEV) Object.assign(window, { race });
  input.clear();
}

/** Zurück aus der Lobby auf den Platz */
function leaveLobby(): void {
  online?.leave();
  online = null;
  setInvite(null);
  openTitle();
  focusTitle('takeoff');
}

function chooseLobby(what: string): void {
  if (what === 'open') return openLobby();
  if (what === 'leave') return leaveLobby();
  if (what === 'room') {
    online?.quit();
    return openLobby();
  }
  if (what === 'start') return online?.connection.start();
  if (what.startsWith('kick-')) return online?.connection.kick(Number(what.slice(5)));
  const entry = readEntry(what === 'join');
  if (!entry || online) return;
  enterLobby(what === 'join' ? entry.code! : newCode(Math.random), entry.name, what === 'create');
}

/** Rückstand des Rennens auf die gemeinsame Uhr. Vor dem Start zählt es nur herunter. */
function onlineDue(): number {
  if (!online || online.race !== race) return 0;
  const left = online.countdown;
  showCountdown(left > 0 ? left : null);
  const was = game.state.phase;
  const due = online.due();
  if (was === 'ready' && game.state.phase !== 'ready') {
    renderer.remember();
    renderer.camera.snap();
    input.clear();
  }
  return due;
}

let tableAt = 0;
let wasOver = false;
/** Hält Balken und Tafel aktuell, während die anderen weiterfliegen. */
function updateRace(now: number): void {
  updateRaceBar(race, game, LEVELS[levelOf(route)].aids.ring, now);
  document.body.classList.toggle('race-table', page === 'race');
  if (!race) return;
  if (watched && !page && game.state.phase === 'finished') nextRacer();
  if (page !== 'race') return void (wasOver = race.over);
  if (now < tableAt && wasOver === race.over) return;
  tableAt = now + 500;
  fillRaceTable(race, nextHost());
  // „Zuschauen“ verschwindet, wenn der Letzte landet. Der Fokus zieht mit um.
  if (race.over && !wasOver) focusRace();
  wasOver = race.over;
}

/** Achtet während eines Flugs auf Abzeichen und Wahrzeichen. Ohne `records` nur auf Wahrzeichen. */
function watch(by: Level, records = true): void {
  newBadges = [];
  badges = records ? new BadgeWatcher(game, by, (id) => {
    if (saveBadge(id)) newBadges.push(id);
    if (tourDone(loadBadges()) && saveBadge('tour')) newBadges.push('tour');
  }) : null;
  sights = new SightWatcher(game, (sight) => {
    const fresh = saveSight(sight.id);
    hud.sight(sight, fresh);
    if (!fresh) return;
    const seen = loadSights();
    if (allSeenIn(game.world.regionAt(game.state.glider.x).id, seen) && saveBadge('sights')) newBadges.push('sights');
    if (allSeen(seen) && saveBadge('atlas')) newBadges.push('atlas');
  });
}

/** Reiseflüge laufen an Bestwerten, Geistern und Tageswertung vorbei. */
const tour = new TourMode({
  level: () => level,
  toast: (text, tone, seconds) => hud.toast(text, tone, seconds),
  badges: () => BADGES.filter((b) => newBadges.includes(b.id)),
  award: (id) => {
    if (saveBadge(id)) newBadges.push(id);
  },
  page: (next, view, by = level) => {
    page = next;
    if (next === 'tour-stage' && flightRecorder) {
      const log = flightRecorder.finish();
      staged = { flight: { log, analysis: analyse(log) }, info: ['Deutschlandflug', game.world.regionAt(game.state.glider.x).name, WEATHER[game.state.weather].name, LEVELS[stagedLevel].name].join(' · ') };
    }
    setPaused(false);
    lesson = null;
    run = null;
    if (view) {
      attach(view, by);
      renderer.camera.snap();
    }
    if (!next) {
      watch(by);
      flightRecorder = new FlightRecorder(game);
      stagedLevel = by;
    }
    input.clear();
  },
});

function openSchool(): void {
  page = 'school';
  showSchool(learned());
}

const learned = (): Learned => ({ done: loadLessons(), tries: loadTries() });

/** Erklärseite, dahinter schon die Landschaft der Übung. Geübt wird immer mit allen Hilfen. */
function openLesson(next: Lesson): void {
  page = 'lesson';
  lesson = next;
  run = null;
  attach(lessonGame(lesson), 'easy');
  renderer.camera.snap();
  showLesson(lesson);
}

function flyLesson(next: Lesson, demo: boolean): void {
  if (!isFlight(next)) {
    page = 'workshop';
    showWorkshop(next);
    return input.clear();
  }
  flyRun(new LessonRun(next, demo));
}

/** Von vorn oder ab einer Stelle, an die zurückgespult wurde */
function flyRun(started: LessonRun): void {
  showScreen(null);
  page = null;
  setPaused(false);
  run = started;
  lesson = run.lesson;
  attach(run.game, 'easy');
  renderer.marks = run.lesson.marks ?? null;
  if (run.lesson.rival) renderer.setGhost(rivalGhost(run.lesson), PLANES[run.lesson.rival.id]);
  renderer.remember();
  renderer.camera.snap();
  input.clear();
}

function endLesson(done: Lesson, outcome: Outcome): void {
  const demo = run?.demo ?? false;
  if (isFlight(done)) game.halt();
  const earned: BadgeId[] = [];
  if (!demo && outcome === 'done') {
    saveLesson(...covers(done.id));
    const known = loadLessons();
    for (const { lessons, badge } of CHAPTERS) if (lessons.every((l) => known.has(l.id)) && saveBadge(badge)) earned.push(badge);
  } else if (!demo) saveTry(done.id);
  const now = learned();
  page = 'lesson-end';
  showLessonEnd(done, {
    outcome, demo, game,
    next: afterLesson(done.id, now, outcome === 'done'),
    retry: run?.canRewind ?? false,
    badges: BADGES.filter((b) => earned.includes(b.id)).map((b) => b.name),
  });
  input.clear();
}

function start(next: Route, from: Checkpoint | null = null): void {
  offeredStart = () => {
    page = null;
    start(next, from);
  };
  if (!from && offerLesson(level, !!planeOf(flownWith(next).plane)?.flaps, loadLessons(), openLesson, offeredStart)) {
    page = 'offer';
    return input.clear();
  }
  // Nur vom Platz aus rollt das Flugzeug erst an.
  const fromBase = !page && atBase();
  takeoff.cancel();
  showScreen(null);
  page = null;
  setPaused(false);
  prepare(next);
  practising = from !== null;
  checkpoint = from;
  followFields(game, (at) => (checkpoint = at));
  if (practising) newBadges = [];
  else {
    watch(level, !route.custom && !route.race);
    recorder = route.custom || route.race ? null : new GhostRecorder(game);
  }
  if (route.race) {
    race = raceAgainstPilots(game, () => createGame(route));
    renderer.setCompanions(race.racers.slice(1));
    if (import.meta.env.DEV) Object.assign(window, { race });
  }
  flightRecorder = new FlightRecorder(game);
  flown = null;
  ghost = practising || route.custom || route.race ? null : route.rival ? realGhost(route.rival, route.seed, route.weather, REGIONS[route.region], LEVELS[level].rules) : loadGhost(routeKey(route));
  renderer.setGhost(ghost);
  const launch = () => {
    if (from) resume(game, from);
    else if (race) race.start();
    else game.start();
    input.clear();
  };
  if (fromBase) takeoff.begin(game, baseView(), launch);
  else launch();
  input.clear();
}

function finish(result: RunResult): void {
  const { points } = result;
  const { day, rival, region, weather, seed, custom } = route;
  const { plane } = flownWith(route);
  const by = levelOf(route);
  const flownPlane = plane === CLUB ? '' : planeName(plane);
  if (flightRecorder) {
    const log = flightRecorder.finish();
    flown = { flight: { log, analysis: analyse(log) }, info: { region, weather, custom, seed, day, level: by, result, plane: flownPlane } };
  }
  if (race?.online) online?.finish(result);
  if (race) return openRaceTable();
  const common = { level, region, plane: flownPlane, best: loadBest(level, region, plane), badges: BADGES.filter((b) => newBadges.includes(b.id)) };
  const again = result.kind !== 'airfield' && checkpoint !== null && !day && !rival;
  if (practising) {
    showResult(result, { ...common, newBest: false, newRouteBest: false, routeBest: 0, practice: true, resume: again });
    return input.clear();
  }
  if (rival) {
    // Gegen einen echten Flug geht es außer Konkurrenz: Bestwerte und Geister bleiben, wie sie sind.
    showResult(result, { ...common, newBest: false, newRouteBest: false, routeBest: 0, rivalKm: (ghost?.points ?? 0) / TUNING.scoring.pointsPerKm });
    return input.clear();
  }
  if (custom) {
    // Selbst gestelltes Wetter steht in keiner Wertung.
    showResult(result, { ...common, newBest: false, newRouteBest: false, routeBest: 0, custom: true, resume: again });
    return input.clear();
  }
  // Geister alter Strecken werden irgendwann gelöscht, die Tageswertung bleibt.
  const before = Math.max(ghost?.points ?? 0, (day && loadDaily(level)[day]) || 0);
  if (recorder) saveGhost(routeKey(route), recorder.finish(points));
  if (day) saveDaily(day, points, level);
  const newBest = saveBest(points, level, region, plane);
  showResult(result, { ...common, newBest, best: loadBest(level, region, plane), newRouteBest: points > before, routeBest: before, resume: again });
  input.clear();
}

function openTitle(): void {
  const today = new Date();
  const daily = dailyRoute(today);
  offered = freeRoute(fixedSeed ?? randomSeed());
  prepare(next === 'daily' ? daily : offered);
  showTitle(today, daily);
}

function showTitle(today: Date, daily: Route): void {
  const best = bestFlight(level);
  const earned = BADGES.filter((b) => loadBadges().has(b.id)).length;
  pennants = earned / BADGES.length;
  memories = {
    sights: [...loadSights()],
    stages: loadBadges().has('journey') ? STAGES.map((stage) => stage.id) : tour.earnedStages,
    tubs: earned >= TUB_BADGES,
    trophy: LEVEL_IDS.some((id) => Math.max(bestFlight(id).points, oldBest(id)) >= TROPHY_POINTS),
    thistles: loadLessons().has('solo'),
  };
  fillTitle({
    next: `${next === 'daily' ? 'Tagesstrecke' : 'Freier Flug'} · ${REGIONS[route.region].name}${route.custom ? ' · Eigenes Wetter' : ''}`,
    plane: planeName(aircraft.plane),
    dailyDate: dayLabel(today),
    dailyWeather: daily.weather,
    dailyRegion: daily.region,
    dailyBest: loadDaily(level)[daily.day!] ?? null,
    // Für die Serie zählt jeder Tag, egal in welcher Stufe.
    streak: dayStreak(Object.assign({}, ...LEVEL_IDS.map(loadDays)), today),
    fixedSeed,
    best: best.points,
    bestPlane: best.plane === CLUB ? '' : planeName(best.plane),
    badges: earned,
    lessons: LESSONS.filter((l) => loadLessons().has(l.id)).length,
    level,
  });
  tour.fillButton();
  page = null;
  showScreen('title');
  placeSigns();
}

/** Solange niemand fliegt, sieht man den Flugplatz. */
const atBase = () => game.state.phase === 'ready' && !lesson && !tour.flying;

const PARKED = [PLANES.k8, PLANES.ask21, PLANES.asg29];

/** Am Platz ist es so spät wie draußen vor dem Fenster. Nachts bleibt es bei der Dämmerung. */
function baseHour(now: Date): number {
  const hour = now.getHours() + Math.floor(now.getMinutes() / 15) / 4;
  return hour < 5 ? 20.25 : Math.min(20.25, Math.max(11, hour));
}

function baseView(): BaseView {
  const { region, weather, seed } = route;
  return {
    region, weather, seed, level,
    gusty: route.custom?.wind === 2,
    hour: baseHour(new Date()),
    plane: planeOf(flownWith(route).plane),
    parked: PARKED,
    badges: pennants,
    memories,
    hot: page ? null : hotPlace(),
  };
}

function chooseLevel(picked: Level): void {
  level = picked;
  saveLevel(level);
  const today = new Date();
  // Dieselben Strecken bleiben im Angebot, nur die Hilfen dahinter wechseln.
  prepare(route);
  showTitle(today, dailyRoute(today));
  // Die Leertaste soll danach gleich losfliegen.
  focusTitle('takeoff');
}

/** Zeigt die Auswahl, dahinter schon die gewählte Landschaft. */
function openFree(picked?: MenuChoice): void {
  page = 'free';
  next = 'free';
  offered = freeRoute(offered.seed);
  prepare(offered);
  fillPlaneRow(aircraft);
  showFree(wish, loadBest(level, wish.region, aircraft.plane), sightsSeenIn(wish.region, loadSights()), picked);
}

function pick(choice: MenuChoice): void {
  const [kind, name] = choice.split(':');
  if (kind === 'region' && isRegion(name)) wish = { ...wish, region: name };
  if (kind === 'weather') wish = { ...wish, weather: isWeather(name) ? name : null, custom: null };
  if (kind === 'custom') wish = { ...wish, ...adjust({ weather: wish.weather, custom: wish.custom ?? null }, choice.slice(7), Math.random) };
  if (kind === 'season') pickSeason(name);
  saveWish(wish);
  openFree(choice);
}

/** Aus der Halle zurück auf den Platz, dort steht jetzt das gewählte Flugzeug. */
function leaveHangar(focus: 'hangar' | 'takeoff'): void {
  inHangar = false;
  openTitle();
  focusTitle(focus);
}

/** Hinter den offenen Toren der Halle liegt die Landschaft der gewählten Strecke. */
function openHall(): void {
  page = 'planes';
  const { region, weather, seed } = route;
  showPlanes(aircraft, { region, weather, seed, hour: baseHour(new Date()) });
}

function pickPlane(choice: MenuChoice): void {
  const [kind, name] = choice.split(':');
  if (choice === 'plane:list') return openHall();
  if (kind === 'plane') aircraft = { ...aircraft, plane: isPlaneId(name) ? name : CLUB };
  else aircraft = { ...aircraft, wet: name === 'full' };
  saveAircraft(aircraft);
  // In der Halle füllt man Wasser ein und schaut sich weiter um.
  if (page === 'planes' && kind === 'ballast') return updateHallWater(aircraft);
  if (inHangar) {
    // Auf der Tagesstrecke fliegen alle dasselbe Flugzeug.
    next = 'free';
    return leaveHangar('takeoff');
  }
  openFree(kind === 'plane' ? 'plane:list' : choice);
}

function closePage(): void {
  const from = page;
  // Zuerst klappt nur die Wetterstation zu.
  if (from === 'free' && stationOpen()) return openFree('custom:close');
  if (from === 'stage-report') {
    page = 'tour-stage';
    return closeReport('tour-stage');
  }
  if (from === 'report') {
    page = race ? 'race' : null;
    return closeReport(race ? 'race' : 'result');
  }
  // Aus Versehen soll niemand die Lobby verlassen.
  if (from === 'lobby' && online) return;
  if (from === 'race' && race?.online) return race.over ? openLobby() : undefined;
  if (from === 'planes') return inHangar ? leaveHangar('hangar') : openFree('plane:list');
  if (from === 'import') return openFree('import');
  if (from === 'workshop') return openLesson(lesson!);
  if (from === 'lesson' || from === 'lesson-end') return openSchool();
  // Hinter der Flugschule kann noch die Landschaft einer Übung liegen.
  openTitle();
  focusTitle(from === 'tour-stage' ? 'tour' : from === null || from === 'offer' || from === 'race' || from === 'lobby' ? 'takeoff' : from);
}

function choose(choice: MenuChoice): void {
  switch (choice) {
    case 'takeoff': return choose(next === 'daily' ? 'daily' : 'go');
    case 'hangar':
      inHangar = true;
      return openHall();
    case 'daily':
      next = 'daily';
      surprised = false;
      return start(dailyRoute(new Date()));
    case 'free': return openFree();
    case 'go':
      surprised = false;
      return start(offered);
    case 'surprise':
      surprised = true;
      return start(surpriseRoute());
    case 'again': return start(route);
    case 'resume': return start(route, checkpoint);
    case 'new': return start(route.race ? { ...freeRoute(randomSeed()), race: true } : route.rival ? { ...route, seed: randomSeed() } : surprised ? surpriseRoute() : freeRoute(randomSeed()));
    case 'title':
      openTitle();
      return focusTitle('takeoff');
    case 'badges':
      page = 'badges';
      return showBadges(loadBadges());
    case 'info':
      page = 'info';
      return showLevelInfo(level);
    case 'back': return closePage();
    case 'school': return openSchool();
    // --- Deutschlandflug ---
    case 'tour': return tour.open();
    // --- Echter Flug ---
    case 'import':
      page = 'import';
      return imports.open(wish.region);
    // --- Auswertung und Teilen ---
    case 'report':
      if (page === 'tour-stage' && staged) {
        page = 'stage-report';
        return showReport(staged.flight, staged.info, false);
      }
      if (!flown) return;
      page = 'report';
      return showReport(flown.flight, `${routeName(flown.info)} · ${conditions(flown.info)}`);
    case 'share': return void (flown && shareFlight(flown.flight, flown.info));
    // --- Rennen gegen Testpiloten ---
    case 'race:start':
      surprised = false;
      return start({ ...offered, race: true });
    case 'race:watch': return watchRacer(watched && race?.airborne.includes(watched) ? watched : race?.airborne[0]);
    case 'race:next': return nextRacer();
    case 'race:table': return ownFlightOver() ? openRaceTable() : undefined;
    case 'race:skip':
      if (ownFlightOver()) race!.finish();
      return;
    // --- Ende ---
    case 'fly': return flyLesson(lesson!, false);
    case 'demo': return flyLesson(lesson!, true);
    case 'retry': return flyRun(run!.rewind());
    case 'exam': return openLesson(LESSONS.find((l) => l.id === EXAM)!);
    case 'workshop-done': return endLesson(lesson!, 'done');
    case 'leave':
      setPaused(false);
      if (tour.flying) return tour.abort();
      if (race?.online) {
        online?.quit();
        return openLobby();
      }
      if (lesson) return openSchool();
      openTitle();
      return focusTitle('takeoff');
    case 'easy':
    case 'pilot':
    case 'pro': return chooseLevel(choice);
    default: {
      if (choice.startsWith('lobby:')) return chooseLobby(choice.slice(6));
      if (choice.startsWith('tour:')) return tour.choose(choice);
      if (choice.startsWith('import:')) {
        const real = imports.choose(choice.slice(7));
        return real ? start({ ...real, seed: fixedSeed ?? randomSeed(), day: null, aircraft }) : undefined;
      }
      if (choice.startsWith('answer:')) return void run?.guide?.answer(Number(choice.slice(7)));
      const chosen = [...LESSONS, ...ADVANCED, ...EXTRAS.map((e) => e.lesson)].find((l) => choice === `lesson:${l.id}`);
      if (chosen) return stateOf(chosen.id, learned()) === 'locked' ? undefined : openLesson(chosen);
      return /^(plane|ballast):/.test(choice) ? pickPlane(choice) : pick(choice);
    }
  }
}

function setPaused(on: boolean): void {
  if (race?.online) {
    // Ohne laufenden Flug gibt es nichts zu unterbrechen.
    const open = on && !page && !['ready', 'finished'].includes(game.state.phase);
    if (menuOpen !== open) input.clear();
    menuOpen = open;
    paused = false;
    return showPause(open, true);
  }
  menuOpen = false;
  if (paused !== on) input.clear();
  // Hinter der Tafel fliegen die anderen weiter.
  paused = on && page !== 'race' && game.state.phase !== 'ready' && game.state.phase !== 'finished';
  showPause(paused);
}

/** Tasten, die nicht zum Fliegen gehören. */
function handleMenuKeys(): void {
  if (input.take('mute')) hud.toast(sound.toggleMute() ? 'Ton aus' : 'Ton an', 'good');
  if (watched && !page && !paused && !menuOpen) {
    if (input.take('action')) return openRaceTable();
    if (input.take('exit')) return nextRacer();
  }
  const { phase } = game.state;
  if (tour.flying && input.take('restart')) hud.toast('Auf der Reise gibt es keinen Neustart', 'bad', 2);
  if (race?.online && input.take('restart')) hud.toast('Mit Freunden gibt es keinen Neustart', 'bad', 2);
  if (input.take('restart') && phase !== 'ready' && !page) return lesson ? flyLesson(lesson, false) : start(route);
  // Wer während der Vorführung eingreift, übernimmt selbst.
  if (run?.demo && lesson && !page && !paused && input.take('action')) return flyLesson(lesson, false);
  if (input.take('pause')) page ? closePage() : setPaused(!paused && !menuOpen);
  if (menuOpen && input.take('action')) return setPaused(false);
  // Im Countdown steht das Flugzeug schon am Start, die Leertaste darf dort nichts öffnen.
  if (race?.online && !page && phase === 'ready') return input.clear();
  if ((paused || page === 'race' || phase === 'ready' || phase === 'finished') && input.take('action')) {
    if (paused) setPaused(false);
    else if (page === 'race') choose(!race?.over ? 'race:watch' : !race.online ? 'again' : 'lobby:start');
    else if (page === 'lobby') return;
    else if (page === 'free') choose('go');
    else if (page === 'tour' || page === 'tour-stage') tour.go();
    else if (page === 'lesson-end' && run?.canRewind && run.outcome !== 'done') choose('retry');
    else if (page === 'lesson' || page === 'lesson-end') choose('fly');
    else if (page === 'workshop') return;
    else if (page === 'import') choose('import:fly');
    else if (page === 'offer') offeredStart!();
    else if (page) closePage();
    else choose(phase === 'finished' ? 'again' : 'takeoff');
  }
}

let last = performance.now();
/** Nur beim Entwickeln, siehe ganz unten: Der Musterschüler fliegt, auf Wunsch im Zeitraffer. */
let autopilot: ((run: LessonRun) => Controls) | null = null;
let hurry = 1;

function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  // Zuerst einplanen: ein Fehler in einem Bild darf das Spiel nicht anhalten.
  requestAnimationFrame(frame);
  if (takeoff.tick(dt)) return;
  handleMenuKeys();
  // Neulinge fliegen in den ersten Lektionen etwas langsamer. Wartet der Lehrer auf eine Taste, steht die Zeit ganz still.
  const pace = run && !page ? run.lesson.pace ?? 1 : 1;
  if (!paused) {
    // Online gibt die gemeinsame Uhr vor, wie weit der Flug sein muss.
    rest = race?.online ? onlineDue() : rest + dt * pace * hurry;
    if (rest >= TUNING.step) {
      let controls = autopilot && run ? autopilot(run) : menuOpen ? NO_CONTROLS : input.controls();
      while (rest >= TUNING.step) {
        renderer.remember();
        if (run && !page) {
          const flew = run.tick(controls);
          // Beim Vormachen leuchten die Tasten des Lehrers.
          pressKeys(run.demo ? run.last : controls);
          if (!flew) {
            rest = 0;
            break;
          }
          if (run.outcome) {
            endLesson(run.lesson, run.outcome);
            break;
          }
        } else {
          if (race) race.step(controls);
          else game.step(controls);
          pressKeys(controls);
        }
        recorder?.record();
        flightRecorder?.record();
        badges?.step();
        sights?.step();
        if (autopilot && run && !run.outcome) controls = autopilot(run);
        else controls = heldControls(controls);
        rest -= TUNING.step;
      }
    }
  }
  // Die Halle deckt alles zu und zeichnet sich selbst.
  if (page !== 'planes') {
    if (atBase()) renderer.drawBase(baseView(), dt);
    else renderer.draw(paused || run?.guide?.frozen ? 0 : dt * pace, rest / TUNING.step);
  }
  const onField = !page && atBase();
  // In Menüseiten vor der Landschaft klingt der Platz leiser weiter.
  const behind = page && (lesson || game.state.phase === 'ready');
  sound.base(onField ? 'front' : behind ? 'behind' : 'away', baseHour(new Date()), onField ? hotPlace() : null);
  sound.update(game, dt, !paused);
  hud.update(game, dt, sound.muted);
  updateGuide(page ? null : run, renderer.planeAt, paused);
  updateKeybar({ game, level: levelOf(route), run: page ? null : run, flight: !page && !lesson && !watched });
  keepAwake(!paused && !page && game.state.phase !== 'ready' && game.state.phase !== 'finished');
  tour.updateHud();
  updateRace(now);
}

// Safari gibt den Ton nur direkt in der Eingabe selbst frei.
// In der Capture-Phase, weil Menüknöpfe die Taste nicht weiterreichen.
for (const type of ['pointerup', 'keydown'] as const) addEventListener(type, () => sound.unlock(), true);

// Online fliegt das Flugzeug auch hinter anderen Fenstern weiter, dort hilft kein Menü.
addEventListener('blur', () => race?.online || setPaused(true));
// In versteckten Tabs gibt es keine Bilder. So bleibt man trotzdem im Rennen.
setInterval(() => document.hidden && race?.online && onlineDue(), 500);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (!race?.online) setPaused(true);
    sound.update(game, 0, false);
  } else if (game.state.phase === 'ready' && !lesson && page !== 'tour' && route.day && route.day !== dayKey(new Date())) {
    // Der Titel lag über Mitternacht offen.
    openTitle();
  }
});

document.getElementById('boot')?.remove();
registerOffline();
onMenu(choose);
initLobby((settings) => online?.connection.set(settings));
document.querySelector<HTMLElement>("[data-menu='lobby:open']")!.hidden = !onlinePossible;
initRadio(sound);
openTitle();
/** Einladungslink, oder nach dem Neuladen zurück in dieselbe Lobby */
function followInvite(): void {
  const code = invited();
  if (!code || !onlinePossible || online?.connection.code === code) return;
  if (online) leaveLobby();
  openLobby(code);
  if (lastCode() === code && loadName()) enterLobby(code, loadName(), false);
}
followInvite();
addEventListener('hashchange', followInvite);
if (import.meta.env.DEV) {
  // ?auto=3 lässt den Musterschüler jede Lektion in dreifachem Tempo durch die echte Oberfläche fliegen.
  if (params.has('auto')) {
    hurry = Number(params.get('auto')) || 1;
    const students = new WeakMap<LessonRun, () => Controls>();
    autopilot = (flight) => {
      if (!students.has(flight)) students.set(flight, createStudent(flight));
      return students.get(flight)!();
    };
  }
  // Zum Ausprobieren: ?lesson=steer öffnet eine Lektion, &at=8 lässt den Musterschüler 8 Sekunden vorfliegen, &hold hält dort an.
  const wanted = [...LESSONS, ...ADVANCED, ...EXTRAS.map((e) => e.lesson)].find((l) => l.id === params.get('lesson'));
  if (wanted) openLesson(wanted);
  if (wanted && params.has('at')) {
    flyLesson(wanted, params.has('demo'));
    const flight = run as LessonRun | null;
    if (flight) {
      const student = createStudent(flight);
      for (const until = game.state.time + Number(params.get('at')); game.state.time < until && !flight.outcome;) flight.tick(student());
      renderer.remember();
      renderer.camera.snap();
    }
    if (params.has('hold')) paused = true;
  }
}
requestAnimationFrame(frame);
