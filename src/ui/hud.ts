import { cloudAt } from '../air/clouds';
import { cloudBase, thermalPower } from '../air/day';
import { warningAhead } from '../air/outlook';
import { rescuesBetween } from '../air/rescue';
import { streetAt } from '../air/streets';
import { crestsBetween, waveTop } from '../air/waves';
import type { Sky } from '../air/custom';
import { showersOnLeg } from '../air/weather';
import type { Aids } from '../config/levels';
import type { Region } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { TapQuality } from '../core/events';
import type { Game } from '../core/game';
import { clamp } from '../core/math';
import { landingWindow, missingHeight } from '../flight/approach';
import { arrivalHeight } from '../flight/flight';
import { maySwitch } from '../flight/lane';
import { releaseQuality } from '../flight/launch';
import { airfieldMultiplier, distanceKm } from '../scoring/scoring';
import { leeAt, ridgeAt } from '../world/ridges';
import type { Sight } from '../config/sights';
import { isFlight, type Lesson } from '../school/lessons';
import { updateWater } from './planes';
import { updateLanes } from './lanes';
import { updateWidths } from './widths';
import { updateFlaps } from './flaps';
import { showGoal, updateGoal } from './school';
import { clockText, km, signed } from './format';
import { withKeys } from './keys';

const D = TUNING.display;
const TAP_TEXT: Record<TapQuality, [string, string]> = {
  perfect: ['Perfekt!', 'good'],
  good: ['Gut', 'good'],
  bad: ['Falsche Seite', 'bad'],
  centred: ['Zentriert', 'good'],
  even: ['Hier steigt es überall gleich', 'good'],
  nolift: ['Hier steigt nichts', 'bad'],
};

/** Ohne Hänge oder Wolkenstraßen gilt bei Wind ein anderer Rat. */
const tipFor = (sky: Sky, region: Region) =>
  sky.waves && !sky.showers && !region.ridges ? 'Schwache Bärte, halte dich an die Wolkenstraßen' : sky.tip;

const inCloud = ({ air, state: { seed, time, glider: g } }: Game) => cloudAt(air, seed, g.x, g.alt, time, g.lane).fog > 0.35;

/** Zeigt den Spielzustand an, verändert ihn aber nie. */
/** Auf zehn Meter, knapp daneben ist aber nie null */
const tens = (v: number) => (Math.max(1, Math.round(v / 10)) * 10).toLocaleString('de-DE');

export class Hud {
  private readonly el = (id: string) => document.getElementById(id)!;
  private aids!: Aids;
  private sightTimer = 0;
  private lesson: Lesson | null = null;
  private demo = false;
  private needle = 0;
  private toastTimer = 0;
  private readonly touch = matchMedia('(pointer: coarse)').matches;

  constructor() {
    const ticks: string[] = [];
    for (let v = -5; v <= 5; v++) {
      const a = ((180 + v * 27) * Math.PI) / 180;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      ticks.push(`<line x1="${60 + c * 50}" y1="${60 + s * 50}" x2="${60 + c * (v % 5 ? 45 : 41)}" y2="${60 + s * (v % 5 ? 45 : 41)}"/>`);
      if (v % 5 === 0) ticks.push(`<text x="${60 + c * 33}" y="${60 + s * 33 + 3.5}">${Math.abs(v)}</text>`);
    }
    this.el('dial-ticks').innerHTML = ticks.join('');
  }

  attach(game: Game, aids: Aids, lesson: Lesson | null = null, demo = false): void {
    this.aids = aids;
    this.lesson = lesson;
    this.demo = demo;
    showGoal(lesson, demo ? `Vorführung · ${this.touch ? 'tippen' : 'Leertaste'}: selbst fliegen` : lesson?.goal);
    // Meldungen aus dem vorigen Flug gehören nicht in diesen.
    this.el('toast').className = '';
    this.el('toast').textContent = '';
    this.needle = 0;
    this.toastTimer = 0;
    this.sightTimer = 0;
    this.el('sight').classList.remove('show');
    game.events.on('released', ({ quality }) => {
      const missed = game.state.launchAngle >= TUNING.launch.autoRelease ? 'Automatisch ausgeklinkt'
        : game.state.launchAngle < Math.PI / 2 ? 'Zu früh ausgeklinkt' : 'Zu spät ausgeklinkt';
      this.toast(quality > 0.85 ? 'Perfekt ausgeklinkt!' : quality > 0.4 ? 'Ausgeklinkt' : missed, quality > 0.4 ? 'good' : 'bad');
    });
    if (aids.verdict) game.events.on('tap', ({ quality }) => this.toast(...TAP_TEXT[quality]));
    game.events.on('stall', () => this.toast('Strömungsabriss! Zu langsam', 'bad', 1.6));
    game.events.on('lane', ({ allowed }) => {
      if (!allowed) this.toast(game.state.glider.stall > 0 ? 'Kein Wechsel beim Strömungsabriss' : 'Zu tief zum Wechseln', 'bad', 1.6);
    });
    game.events.on('veil', ({ covered }) =>
      this.toast(covered ? 'Hohe Wolken: Thermik wird schwach' : 'Die Sonne kommt wieder durch', covered ? 'bad' : 'good', 2.6));
    game.events.on('cloud', ({ inside }) => {
      // Wo Hinweise an sind, sagen die schon dasselbe.
      if (!inside) this.toast('Wieder freie Sicht', 'good', 1.4);
      else if (!aids.hints) this.toast('In der Wolke: Jetzt hilft nur noch das Vario', 'bad', 2.4);
    });
    if (!lesson) game.events.on('airfieldPassed', ({ count }) =>
      this.toast(`Platz ${count} überflogen, nächster Bonus ×${airfieldMultiplier(count + 1).toLocaleString('de-DE')}`, 'good', 2.4));
  }

  toast(text: string, tone: string, seconds = 1.1): void {
    const el = this.el('toast');
    el.textContent = text;
    el.className = `${tone} show`;
    this.toastTimer = seconds;
  }

  /** Name und ein Satz zu dem Wahrzeichen, das gerade ins Bild kommt */
  sight(sight: Sight, fresh: boolean): void {
    this.el('sight-new').hidden = !fresh;
    this.el('sight-name').textContent = sight.name;
    this.el('sight-text').textContent = sight.text;
    this.el('sight').classList.add('show');
    this.sightTimer = 5;
  }

  update(game: Game, dt: number, muted: boolean): void {
    const s = game.state;
    const g = s.glider;
    if (this.sightTimer > 0 && (this.sightTimer -= dt) <= 0) this.el('sight').classList.remove('show');
    if (this.toastTimer > 0 && (this.toastTimer -= dt) <= 0) this.el('toast').classList.remove('show');

    this.el('km').textContent = km(distanceKm(g.x));
    this.el('clock').textContent = clockText(s.hour);
    const { thermals, streets, ridges } = game.world.regionAt(game.state.glider.x);
    this.el('weather').textContent = thermals || streets || ridges ? game.air.sky.name : 'Ruhige Luft';
    const { startHour } = TUNING.day;
    this.el('sun').style.left = `${clamp((s.hour - startHour) / (20 - startHour), 0, 1) * 100}%`;

    const agl = Math.max(0, g.alt - game.world.heightAt(g.x));
    this.el('alt').textContent = `${Math.round(agl / 10) * 10}`;
    this.el('alt').classList.toggle('warn', agl < 220 && s.phase === 'flying');
    this.el('speed').textContent = `${Math.round(g.speed * D.speedToKmh)}`;

    updateWater(game);
    updateLanes(game, dt);
    updateWidths(game);
    updateFlaps(game);
    // Der Knopf zeigt sich nur, wenn er etwas bewirkt.
    const around = game.rules.turns && s.phase === 'circling';
    this.el('side-key').hidden = !(around || (game.rules.lanes && s.phase === 'flying' && maySwitch(g, agl)));
    this.el('side-key').textContent = around ? 'Umdrehen' : 'Andere Reihe';

    // Ohne Ton bleibt die Nadel, sonst wäre das Vario ganz weg.
    this.el('panel').classList.toggle('blind', !this.aids.needle && !muted);
    const climb = g.reading * D.climbToMs;
    this.needle += (clamp(climb, -5.4, 5.4) - this.needle) * Math.min(1, dt * 12);
    this.el('needle').setAttribute('transform', `rotate(${this.needle * 27} 60 60)`);
    this.el('climb').textContent = signed(climb, 1);
    this.el('climb').style.color = climb > 0.1 ? '#ffb27a' : '#a9cdf5';

    if (this.lesson) updateGoal(this.lesson, game);
    if (!this.lesson || (isFlight(this.lesson) && this.lesson.field)) this.updateAirfield(game);

    const launching = s.phase === 'launch';
    this.el('launch').hidden = !launching;
    if (launching) {
      this.el('launch-mark').style.left = `${(s.launchAngle / TUNING.launch.autoRelease) * 100}%`;
      this.el('launch').classList.toggle('now', releaseQuality(s.launchAngle) > 0.75);
    }
    document.body.dataset.phase = s.phase;
    this.el('hud').setAttribute('aria-hidden', String(s.phase === 'ready' || s.phase === 'finished'));
    // Weiße Schrift braucht vor der weißen Wolke einen dunklen Grund.
    document.body.classList.toggle('fog', inCloud(game));
    this.el('action-label').textContent = this.demo ? 'Selbst fliegen' : launching ? 'Ausklinken' : s.phase === 'circling' ? 'Zentrieren' : 'Kreisen';
    this.el('hint').textContent = this.lesson ? this.coach(this.lesson, game) : this.aids.hints ? this.hint(game, agl, muted) : '';
  }

  private coach(lesson: Lesson, game: Game): string {
    if (!isFlight(lesson)) return '';
    const circling = game.state.phase === 'circling';
    // Beim Vormachen erklärt derselbe Text, was der Fluglehrer gerade tut.
    return withKeys(lesson.coach(game, this.demo ? (circling ? 'zentrieren' : 'Jetzt') : '{action}'), circling);
  }

  private updateAirfield(game: Game): void {
    const { world, state: s } = game;
    const g = s.glider;
    let field = world.nextAirfield(g.x);
    if (field.index === 0) field = world.airfield(1);
    const start = field.x - field.halfLength;
    this.el('field-arrival').hidden = !this.aids.arrival || s.phase === 'rollout';
    const over = g.x >= start;
    const landing = landingWindow(g, game.world);
    const tooHigh = landing === 'late';
    // Im Gebirge nützt der beste Gleitwinkel nichts, wenn ein Gipfel im Weg steht.
    const blocked = world.regionAt(start).ridge.peaks && !over ? missingHeight(g, world, start - g.x, 30) : 0;
    const arrival = arrivalHeight(g, Math.max(0, start - g.x), world.heightAt(field.x));
    // Neulinge lesen „Platz 1“ sonst wie eine Rangliste.
    const name = this.lesson ? 'Flugplatz' : `Platz ${field.index}`;
    this.el('field-name').textContent = over ? name : `${name} in ${km(Math.max(0, start - g.x) / 1000)} km`;
    this.el('field-arrival').textContent = landing === 'now' ? 'Jetzt landen?' : tooHigh ? 'Zu hoch zum Landen' : over ? 'Über der Bahn' : blocked > 0 ? `Berg im Weg, ${signed(-Math.ceil(blocked / 10) * 10)} m` : arrival >= 0 ? `Reicht, ${tens(arrival)} m übrig` : `Es fehlen ${tens(-arrival)} m`;
    const state = !this.aids.arrival ? '' : tooHigh ? 'tight' : over || (arrival > 120 && blocked <= 0) ? 'ok' : arrival > -50 && blocked < 80 ? 'tight' : 'short';
    // Einzeln umschalten: Der Fluglehrer hängt hier seine eigene Klasse an.
    for (const name of ['ok', 'tight', 'short']) this.el('field').classList.toggle(name, name === state);
    this.el('field-bonus').textContent = `×${airfieldMultiplier(field.index).toLocaleString('de-DE')}`;
  }

  private hint(game: Game, agl: number, muted: boolean): string {
    const s = game.state;
    const g = s.glider;
    const act = this.touch ? '„Kreisen“' : 'Leertaste';
    if (s.phase === 'launch') return this.touch ? '„Ausklinken“ im grünen Bereich' : 'Leertaste im grünen Bereich: ausklinken';
    if (s.phase === 'circling') {
      const c = s.circle!;
      if (c.time < TUNING.circle.period) return muted ? 'Schau auf die Nadel. Wo steigt sie am höchsten?' : 'Achte auf den höchsten Piepton im Kreis.';
      const base = cloudBase(s.hour, game.world.regionAt(s.glider.x));
      const wave = game.air.sky.waves && crestsBetween(game.world, g.x - 700, g.x + 700).length > 0;
      if (wave && g.lift > 40) return 'Leewelle! Sie trägt dich bis über die Wolken';
      const known = c.samples.filter((v) => v !== null);
      const on = this.touch ? '„Weiter“ fliegen' : '→ weiterfliegen';
      const top = `Höher geht es nicht. ${on}`;
      const cloudy = game.air.sky.clouds && Math.max(...known) > 12;
      if (g.alt > (wave ? waveTop(base) : base) - 90 && (wave || !cloudy)) return top;
      if (g.alt > base - 90) return inCloud(game) ? `Hier drin steigt es weiter, aber du siehst nichts mehr. ${on}` : `Gleich zieht es dich in die Wolke. ${on} oder drinbleiben`;
      if (Math.max(...known) < 0) return this.touch ? 'Hier steigt nichts. „Weiter“ fliegen' : 'Hier steigt nichts. → weiterfliegen';
      if (g.lift < 20 && c.time > 4 && Math.max(...known) < 30) return this.touch ? 'Kaum noch Steigen. „Weiter“ fliegen' : 'Kaum noch Steigen. → weiterfliegen';
      const ahead = c.time > 5 && warningAhead(game.air, g.x, s.time);
      if (ahead) return ahead;
      const peak = muted ? 'beim höchsten Ausschlag der Nadel' : 'beim höchsten Ton';
      return this.touch ? `„Zentrieren“ ${peak} · „Weiter“ zum Weiterfliegen` : `Leertaste ${peak} zum Zentrieren · → weiterfliegen`;
    }
    if (s.phase !== 'flying') return '';
    if (inCloud(game)) return this.touch ? 'In der Wolke: Geradeaus oder ▼, bis du wieder etwas siehst' : 'In der Wolke: Geradeaus oder ↓, bis du wieder etwas siehst';
    const field = game.world.nextAirfield(g.x);
    const before = field.x - field.halfLength - g.x;
    const landing = landingWindow(g, game.world);
    if (landing === 'now' || (g.brakes > 0.5 && landing === 'soon'))
      return this.touch ? 'Landen? Jetzt „Klappen“ halten, kurz vor dem Boden ▲' : 'Landen? Jetzt ← halten, kurz vor dem Boden ↑';
    if (landing === 'soon' && before < 1400 && agl < 700) return 'Platz voraus: Gleich kannst du landen';
    if (game.air.sky.waves && agl > 450) {
      if (g.lift > 35 && crestsBetween(game.world, g.x - 600, g.x + 600).length) return `Leewelle! ${act}: einkreisen und bis über die Wolken steigen`;
      if (s.hour < 19.8 && crestsBetween(game.world, g.x + 300, g.x + 2200).length) return 'Linsenwolke voraus: Darunter trägt die Leewelle';
    }
    const ridge = ridgeAt(game.world, g.x) ?? ridgeAt(game.world, g.x + 1800);
    if (game.world.regionAt(s.glider.x).ridge.peaks && ridge) {
      const short = missingHeight(g, game.world, 2400) > 0;
      if (short && g.lift > 30) return `Hangaufwind! ${act}: einkreisen und über den Gipfel steigen`;
      if (short) return 'Zu tief für den Berg! Such Steigen an seiner Vorderseite';
      if (leeAt(game.world, g.x + 200) > 0.4 && agl < 700) return 'Hinter dem Gipfel sinkt es: Schnell hindurch';
      return agl < 500 && g.lift > 30 ? 'Hangaufwind! Nimm die Höhe mit zum nächsten Gipfel' : '';
    }
    if (ridge && g.x < ridge.to - 1200)
      return g.x < ridge.from + 600 ? 'Höhenrücken voraus: Dicht am Hang trägt der Wind' : agl < 330 ? 'Hangaufwind! Folge dem Gelände, bleib knapp darüber' : 'Tiefer am Hang trägt der Wind besser';
    const street = streetAt(game.world, g.x) ?? streetAt(game.world, g.x + 1500);
    for (const shower of showersOnLeg(s.seed, Math.floor(g.x / TUNING.world.airfieldSpacing), s.time, game.air.sky.showers)) {
      const d = shower.x - g.x;
      if (shower.strength > 0.3 && d > -850 && d < 2600)
        return d < 850 ? 'Regen! Ruhig geradeaus hindurch' : 'Schauer voraus: Davor steigt es. Abwarten oder mit genug Höhe hindurch?';
    }
    if (game.air.sky.clouds && street && g.x < street.to - 900 && thermalPower(s.hour) > 0.3)
      return g.alt > cloudBase(s.hour, game.world.regionAt(s.glider.x)) * 0.62 ? 'Wolkenstraße! Einfach geradeaus, das ganze Band trägt' : 'Wolkenstraße: Weiter oben trägt sie';
    if (g.lift > 35) return `Steigen! ${act}: einkreisen`;
    if (agl < 450 && thermalPower(s.hour) > 0.4 && rescuesBetween(game.world, g.x, g.x + 1500).length) return 'Staubwirbel voraus: Dort steigt es schwach. Einkreisen rettet dich';
    if (agl < 220) return 'Tief! Such dir einen Acker, meide Wald und Häuser';
    if (s.time < 22) return `${tipFor(game.air.sky, game.world.regionAt(s.glider.x))}. ${this.touch ? '▼ schneller, ▲ langsamer' : '↓ schneller, ↑ langsamer'}`;
    return warningAhead(game.air, g.x, s.time) ?? '';
  }
}
