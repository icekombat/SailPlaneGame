import type { Controls } from '../core/state';

type Hold = 'up' | 'down' | 'brakes';
type Press = 'action' | 'exit' | 'pause' | 'mute' | 'restart' | 'dump' | 'side' | 'tighter' | 'wider' | 'flap';

/** Mehrere Physikschritte pro Bild dürfen einen Tastendruck nicht wiederholen. */
export function heldControls({ stick, brakes }: Controls): Controls {
  return { stick, brakes, action: false, exit: false };
}

const HOLD_KEYS: Record<string, Hold> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'brakes', KeyA: 'brakes', KeyB: 'brakes',
};
const PRESS_KEYS: Record<string, Press> = {
  Space: 'action', Enter: 'action', ArrowRight: 'exit', KeyD: 'exit', Escape: 'pause', KeyP: 'pause', KeyM: 'mute', KeyR: 'restart', KeyL: 'dump',
  KeyQ: 'side', KeyE: 'side', ShiftLeft: 'side', ShiftRight: 'side', KeyF: 'flap',
};

/** Sammelt Tastatur und Bildschirmtasten zu einer gemeinsamen Eingabe. */
export class Input {
  private held = new Set<string>();
  private pressed = new Set<Press>();

  constructor(root: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Regler in der Werkstatt brauchen die Pfeiltasten selbst.
      if (e.target instanceof HTMLInputElement && e.code !== 'Escape') return;
      const hold = HOLD_KEYS[e.code];
      const press = PRESS_KEYS[e.code];
      if (!hold && !press) return;
      e.preventDefault();
      if (e.repeat) return;
      if (hold) this.hold(hold, e.code, true);
      if (press) this.pressed.add(press);
    });
    addEventListener('keyup', (e) => {
      const hold = HOLD_KEYS[e.code];
      if (hold) this.hold(hold, e.code, false);
    });
    addEventListener('blur', () => this.clear());

    root.querySelectorAll<HTMLElement>('[data-hold]').forEach((el) => {
      const hold = el.dataset.hold as Hold;
      const set = (on: boolean) => (e: PointerEvent) => {
        e.preventDefault();
        this.hold(hold, 'touch', on);
        el.classList.toggle('down', on);
      };
      el.addEventListener('pointerdown', set(true));
      for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) el.addEventListener(type, set(false));
    });
    root.querySelectorAll<HTMLElement>('[data-press]').forEach((el) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.pressed.add(el.dataset.press as Press);
      });
    });
  }

  private hold(hold: Hold, source: string, on: boolean): void {
    const id = `${hold}:${source}`;
    if (on) {
      this.held.add(id);
      // Drücken oder Ziehen heißt beim Kreisen: weiterfliegen.
      if (hold !== 'brakes') this.pressed.add('exit');
      // Wo sich der Kreis verstellen lässt, gilt stattdessen dies.
      if (hold !== 'brakes') this.pressed.add(hold === 'up' ? 'tighter' : 'wider');
    } else this.held.delete(id);
  }

  private isHeld(hold: Hold): boolean {
    for (const id of this.held) if (id.startsWith(`${hold}:`)) return true;
    return false;
  }

  /** Liefert true, wenn die Taste seit der letzten Abfrage gedrückt wurde. */
  take(press: Press): boolean {
    return this.pressed.delete(press);
  }

  /** Einmalige Tastendrücke gelten nur für den ersten Schritt danach. */
  controls(): Controls {
    const tighter = this.take('tighter');
    const wider = this.take('wider');
    return {
      ...(tighter === wider ? {} : { nudge: tighter ? -1 : 1 }),
      stick: Number(this.isHeld('up')) - Number(this.isHeld('down')),
      brakes: this.isHeld('brakes'),
      action: this.take('action'),
      exit: this.take('exit'),
      dump: this.take('dump'),
      side: this.take('side'),
      flap: this.take('flap'),
    };
  }

  clear(): void {
    this.pressed.clear();
    this.held.clear();
  }
}
