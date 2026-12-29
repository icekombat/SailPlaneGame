import type { RunResult } from './state';

/** `even`: Es steigt, aber ohne Kern, etwa vor einem Schauer oder am Hang. */
export type TapQuality = 'perfect' | 'good' | 'bad' | 'centred' | 'even' | 'nolift';

export interface GameEvents {
  launchStart: {};
  released: { quality: number };
  circleStart: {};
  circleEnd: {};
  tap: { quality: TapQuality };
  stall: {};
  /** Wechsel zur anderen Wolkenreihe, oder der Versuch dazu */
  lane: { allowed: boolean };
  width: { width: -1 | 0 | 1 };
  turn: { side: 1 | -1 };
  flap: { flap: -1 | 0 | 1 };
  /** Hohe Wolken ziehen auf oder ab */
  veil: { covered: boolean };
  /** Das Flugzeug taucht in eine Wolke ein oder kommt wieder heraus */
  cloud: { inside: boolean };
  airfieldPassed: { count: number };
  touchdown: { result: RunResult };
  finished: { result: RunResult };
}

export class EventBus {
  private handlers = new Map<string, Array<(payload: any) => void>>();

  on<K extends keyof GameEvents>(type: K, handler: (payload: GameEvents[K]) => void): void {
    const list = this.handlers.get(type) ?? [];
    list.push(handler);
    this.handlers.set(type, list);
  }

  /** Vergisst alle Zuhörer, ehe ein anderer Bildschirm dasselbe Spiel übernimmt. */
  clear(): void {
    this.handlers.clear();
  }

  emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
    this.handlers.get(type)?.forEach((h) => h(payload));
  }
}
