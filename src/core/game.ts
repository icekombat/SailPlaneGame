import { Air } from '../air/air';
import { cloudAt } from '../air/clouds';
import { hourAt } from '../air/day';
import { weatherFor, type WeatherKind } from '../air/weather';
import { regionUnder, type Custom } from '../air/custom';
import { enterCircle, exitCircle, reverseCircle, setWidth, stepCircle, tapCentre } from '../circling/circling';
import type { Plane } from '../config/planes';
import { REGIONS, type Region } from '../config/regions';
import { CALM, type Rules } from '../config/rules';
import { TUNING } from '../config/tuning';
import { equip, stepBallast } from '../flight/ballast';
import { readVario, stepFlight } from '../flight/flight';
import { maySwitch, startSwitch, stepSwitch, switching } from '../flight/lane';
import { release, stepLaunch } from '../flight/launch';
import { performanceOf } from '../flight/polar';
import { stepWithStall } from '../flight/stall';
import { flapDrag, nextFlap } from '../flight/flaps';
import { judgeLanding } from '../scoring/scoring';
import { World } from '../world/world';
import type { Route } from '../world/route';
import { EventBus } from './events';
import { approach } from './math';
import type { Controls, GameState, Phase } from './state';

/** Verbindet die Module zu einer Runde. Kennt weder Grafik noch Ton noch Browser. */
export class Game {
  readonly events = new EventBus();
  readonly air: Air;
  readonly world: World;
  readonly state: GameState;
  private covered = false;
  private inCloud = false;

  /** Ohne `plane` fliegt das Vereinsflugzeug. `wet`: mit vollen Wassertanks. `custom`: eigenes Wetter */
  constructor(
    seed: number, weather: WeatherKind = weatherFor(seed), readonly rules: Rules = CALM, region: Region | Route = REGIONS.rhoen,
    readonly plane: Plane | null = null, wet = false, custom: Custom | null = null,
  ) {
    this.world = new World(seed, Array.isArray(region)
      ? (region as Route).map((part) => ({ ...part, region: regionUnder(part.region, custom) }))
      : regionUnder(region as Region, custom));
    this.air = new Air(seed, this.world, weather, rules, custom);
    const x = TUNING.world.startX;
    this.state = {
      seed,
      weather,
      phase: 'ready',
      time: 0,
      hour: TUNING.day.startHour,
      phaseTime: 0,
      glider: {
        x, alt: this.world.heightAt(x), speed: 0, pitch: 0, heading: 0, bank: 0, brakes: 0, lift: 0, vario: 0, reading: 0, slow: 0, stall: 0,
      },
      launchAngle: 0,
      circle: null,
      airfieldsPassed: 0,
      maxAlt: 0,
      result: null,
    };
    if (plane) equip(this.state.glider, plane, wet);
  }

  private enter(phase: Phase): void {
    this.state.phase = phase;
    this.state.phaseTime = 0;
  }

  /** `time`: Sekunden seit Tagesbeginn, für einen späteren Start am selben Tag. */
  start(time = 0): void {
    if (this.state.phase !== 'ready') return;
    Object.assign(this.state, { time, hour: hourAt(time) });
    this.air.startAt(time);
    this.enter('launch');
    this.events.emit('launchStart', {});
  }

  /** Beginnt ohne Windenstart mitten im Flug, für Übungen. */
  startInAir(x: number, alt: number, time: number): void {
    if (this.state.phase !== 'ready') return;
    Object.assign(this.state, { time, hour: hourAt(time) });
    Object.assign(this.state.glider, { x, alt, speed: performanceOf(this.state.glider).bestSpeed });
    this.enter('flying');
  }

  /** Beendet eine Übung, ohne dass jemand landen muss. */
  halt(): void {
    this.enter('finished');
  }

  step(controls: Controls, dt: number = TUNING.step): void {
    const s = this.state;
    if (s.phase === 'ready' || s.phase === 'finished') return;
    s.time += dt;
    s.phaseTime += dt;
    s.hour = hourAt(s.time);
    this.watchSky();
    if (this.plane && s.phase !== 'rollout') stepBallast(s.glider, this.plane, controls, dt);

    switch (s.phase) {
      case 'launch':
        stepLaunch(s, this.world.heightAt(TUNING.world.startX), dt);
        readVario(s.glider, false, dt);
        if ((controls.action && s.launchAngle > 0.35) || s.launchAngle >= TUNING.launch.autoRelease) {
          const quality = release(s);
          this.enter('flying');
          this.events.emit('released', { quality });
        }
        break;
      case 'flying':
        this.stepFlaps(controls, false);
        this.stepFlying(controls, dt);
        break;
      case 'circling':
        this.stepFlaps(controls, true);
        this.stepCircling(controls, dt);
        break;
      case 'rollout':
        this.stepRollout(dt);
        break;
    }
    s.maxAlt = Math.max(s.maxAlt, s.glider.alt);
    this.watchCloud();
  }

  private watchCloud(): void {
    const { seed, time, glider } = this.state;
    const { fog } = cloudAt(this.air, seed, glider.x, glider.alt, time, glider.lane);
    // Am Rand flackert es sonst zwischen drinnen und draußen.
    const inside = fog > (this.inCloud ? 0.1 : 0.45);
    if (inside === this.inCloud) return;
    this.inCloud = inside;
    this.events.emit('cloud', { inside });
  }

  private stepFlaps(controls: Controls, circling: boolean): void {
    const g = this.state.glider;
    if (!this.rules.flaps || !g.plane?.flaps) return;
    if (controls.flap) this.events.emit('flap', { flap: nextFlap(g) });
    g.flapDrag = flapDrag(g, circling);
  }

  private watchSky(): void {
    const covered = this.air.cover(this.state.time) > 0.25;
    if (covered === this.covered) return;
    this.covered = covered;
    this.events.emit('veil', { covered });
  }

  private stepFlying(controls: Controls, dt: number): void {
    const s = this.state;
    const g = s.glider;
    if (controls.side && this.rules.lanes) {
      const allowed = maySwitch(g, g.alt - this.world.heightAt(g.x));
      if (allowed) startSwitch(g);
      this.events.emit('lane', { allowed });
    }
    // Im Strömungsabriss und mitten im Wechsel lässt sich nicht einkreisen.
    if (controls.action && g.stall <= 0 && !switching(g)) {
      g.slow = 0;
      enterCircle(s);
      this.enter('circling');
      this.events.emit('circleStart', {});
      return;
    }
    const before = g.alt;
    const from = g.x;
    const lift = this.air.liftAt(g.x, g.alt, s.time, undefined, g.lane);
    if (!this.rules.stall) stepFlight(g, controls, lift, dt);
    else if (stepWithStall(g, controls, lift, before - this.world.heightAt(g.x), dt)) this.events.emit('stall', {});
    stepSwitch(g, from, dt);
    readVario(g, this.rules.lag, dt);
    this.countAirfields();
    this.checkGround((before - g.alt) / dt);
  }

  private stepCircling(controls: Controls, dt: number): void {
    const s = this.state;
    // Wo sich der Kreis verstellen lässt, führen ▲ und ▼ nicht mehr hinaus.
    const nudge = this.rules.widths ? controls.nudge : undefined;
    if (nudge && setWidth(s, nudge)) this.events.emit('width', { width: s.circle!.width! });
    if (controls.exit && !nudge) {
      exitCircle(s, s.glider.alt - this.world.heightAt(s.glider.x));
      this.enter('flying');
      this.events.emit('circleEnd', {});
      return;
    }
    if (controls.action) {
      const quality = tapCentre(s, this.air);
      if (quality) this.events.emit('tap', { quality });
    }
    if (controls.side && this.rules.turns) {
      reverseCircle(s);
      this.events.emit('turn', { side: s.circle!.side! });
    }
    // Beim Eindrehen tauscht das Flugzeug Höhe und Fahrt. Fürs Aufsetzen
    // zählt das tatsächliche Sinken, nicht der energiekompensierte Variowert.
    const before = s.glider.alt;
    stepCircle(s, this.air, controls, dt);
    this.checkGround((before - s.glider.alt) / dt);
  }

  private countAirfields(): void {
    const s = this.state;
    const passed = this.world.nextAirfield(s.glider.x).index - 1;
    if (passed > s.airfieldsPassed) {
      s.airfieldsPassed = passed;
      this.events.emit('airfieldPassed', { count: passed });
    }
  }

  private checkGround(sink: number): void {
    const s = this.state;
    const g = s.glider;
    if (g.alt > this.world.heightAt(g.x)) return;
    const surface = this.world.surfaceAt(g.x);
    s.result = judgeLanding(s, surface, this.world.nearestAirfield(g.x).index, sink);
    s.circle = null;
    this.enter('rollout');
    this.events.emit('touchdown', { result: s.result });
  }

  /** Nach dem Aufsetzen zählt die Strecke nicht mehr, das Ergebnis steht schon fest. */
  private stepRollout(dt: number): void {
    const s = this.state;
    const g = s.glider;
    const crash = s.result!.kind === 'crash';
    g.speed *= Math.exp(-(crash ? 6 : 2.4) * dt);
    g.x += g.speed * dt;
    g.alt = this.world.heightAt(g.x);
    g.vario = g.reading = 0;
    g.lift = 0;
    g.pitch += ((crash ? -0.35 : 0) - g.pitch) * approach(10, dt);
    g.bank += ((crash ? 0.5 : 0) - g.bank) * approach(6, dt);
    g.heading += ((g.heading > Math.PI ? 2 * Math.PI : 0) - g.heading) * approach(9, dt);
    if (s.phaseTime >= (crash ? TUNING.landing.crashTime : TUNING.landing.rolloutTime)) {
      this.enter('finished');
      this.events.emit('finished', { result: s.result! });
    }
  }
}
