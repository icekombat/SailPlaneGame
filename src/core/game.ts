import { Air } from '../air/air';
import { hourAt } from '../air/day';
import { weatherFor, type WeatherKind } from '../air/weather';
import { enterCircle, exitCircle, stepCircle, tapCentre } from '../circling/circling';
import { TUNING } from '../config/tuning';
import { stepFlight } from '../flight/flight';
import { release, stepLaunch } from '../flight/launch';
import { judgeLanding } from '../scoring/scoring';
import { World } from '../world/world';
import { EventBus } from './events';
import { approach } from './math';
import type { Controls, GameState, Phase } from './state';

/** Verbindet die Module zu einer Runde. Kennt weder Grafik noch Ton noch Browser. */
export class Game {
  readonly events = new EventBus();
  readonly air: Air;
  readonly world: World;
  readonly state: GameState;

  constructor(seed: number, weather: WeatherKind = weatherFor(seed)) {
    this.world = new World(seed);
    this.air = new Air(seed, this.world, weather);
    const x = TUNING.world.startX;
    this.state = {
      seed,
      weather,
      phase: 'ready',
      time: 0,
      hour: TUNING.day.startHour,
      phaseTime: 0,
      glider: {
        x, alt: this.world.heightAt(x), speed: 0, pitch: 0, heading: 0, bank: 0, brakes: 0, lift: 0, vario: 0,
      },
      launchAngle: 0,
      circle: null,
      airfieldsPassed: 0,
      maxAlt: 0,
      result: null,
    };
  }

  private enter(phase: Phase): void {
    this.state.phase = phase;
    this.state.phaseTime = 0;
  }

  start(): void {
    if (this.state.phase !== 'ready') return;
    this.enter('launch');
    this.events.emit('launchStart', {});
  }

  step(controls: Controls, dt: number = TUNING.step): void {
    const s = this.state;
    if (s.phase === 'ready' || s.phase === 'finished') return;
    s.time += dt;
    s.phaseTime += dt;
    s.hour = hourAt(s.time);

    switch (s.phase) {
      case 'launch':
        stepLaunch(s, this.world.heightAt(TUNING.world.startX), dt);
        if ((controls.action && s.launchAngle > 0.35) || s.launchAngle >= TUNING.launch.autoRelease) {
          const quality = release(s);
          this.enter('flying');
          this.events.emit('released', { quality });
        }
        break;
      case 'flying':
        this.stepFlying(controls, dt);
        break;
      case 'circling':
        this.stepCircling(controls, dt);
        break;
      case 'rollout':
        this.stepRollout(dt);
        break;
    }
    s.maxAlt = Math.max(s.maxAlt, s.glider.alt);
  }

  private stepFlying(controls: Controls, dt: number): void {
    const s = this.state;
    const g = s.glider;
    if (controls.action) {
      enterCircle(s);
      this.enter('circling');
      this.events.emit('circleStart', {});
      return;
    }
    const before = g.alt;
    stepFlight(g, controls, this.air.liftAt(g.x, g.alt, s.time), dt);
    this.countAirfields();
    this.checkGround((before - g.alt) / dt);
  }

  private stepCircling(controls: Controls, dt: number): void {
    const s = this.state;
    if (controls.exit) {
      exitCircle(s);
      this.enter('flying');
      this.events.emit('circleEnd', {});
      return;
    }
    if (controls.action) {
      const quality = tapCentre(s, this.air);
      if (quality) this.events.emit('tap', { quality });
    }
    stepCircle(s, this.air, controls, dt);
    this.checkGround(Math.max(0, -s.glider.vario));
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
    g.vario = 0;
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
