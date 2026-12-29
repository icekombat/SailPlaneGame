import { cloudAt } from '../air/clouds';
import { clamp, lerp } from '../core/math';
import type { GhostPose } from '../meta/ghost';
import type { Racer } from '../race/race';
import type { Camera } from './camera';
import { GhostPlane, type GhostView, type Label, type LivePlane } from './ghost';
import type { Palette } from './palette';
import { lookOf, type Look } from './shape';

const TURN = 2 * Math.PI;

/** Ein Mitflieger im selben Rennen: gleiche Lage wie im Spiel des anderen, in dessen Farbe. */
export class Companion implements LivePlane {
  readonly name: string;
  readonly color: [number, number, number];
  readonly look: Look;
  private readonly plane: GhostPlane;
  private before: GhostPose;

  constructor(private readonly racer: Racer, ringX: number) {
    this.name = racer.name;
    this.color = [...racer.color];
    this.look = lookOf(racer.game.plane);
    this.plane = new GhostPlane(ringX);
    this.before = { ...racer.game.state.glider };
  }

  remember(): void {
    const { x, alt, heading, pitch, bank } = this.racer.game.state.glider;
    Object.assign(this.before, { x, alt, heading, pitch, bank });
  }

  pose(alpha: number): GhostPose {
    const [a, b] = [this.before, this.racer.game.state.glider];
    const mid = (k: 'x' | 'alt' | 'pitch' | 'bank') => lerp(a[k], b[k], alpha);
    const turn = b.heading - a.heading;
    return { x: mid('x'), alt: mid('alt'), pitch: mid('pitch'), bank: mid('bank'), heading: a.heading + (turn - TURN * Math.round(turn / TURN)) * alpha };
  }

  /** In der Wolke verschwindet er wie das eigene Flugzeug auch. */
  clear(): number {
    const { air, state: { seed, time, glider: g } } = this.racer.game;
    return clamp(1 - cloudAt(air, seed, g.x, g.alt, time, g.lane).fog * 1.2, 0, 1) * (this.racer.presence?.() ?? 1);
  }

  /** `lane`: Wolkenreihe des Flugzeugs in der Mitte. Wer in der anderen fliegt, ist blasser. */
  draw(ctx: CanvasRenderingContext2D, cam: Camera, p: Palette, view: GhostView, alpha: number, labels: Label[], lane: number): void {
    const apart = Math.abs((this.racer.game.state.glider.lane ?? 0) - lane);
    const live: LivePlane = { name: this.name, color: this.color, look: this.look, pose: (at) => this.pose(at), clear: () => this.clear() * (1 - 0.45 * clamp(apart, 0, 1)) };
    this.plane.drawLive(ctx, cam, p, this.racer.game.world, { ...view, look: this.look }, live, alpha, labels);
  }
}
