import { describe, expect, it } from 'vitest';
import { NO_CONTROLS } from '../src/core/state';
import { KEYS, type Step } from '../src/school/steps';
import { down, holds, KEY_ACTS, overview, spoken, withKeys } from '../src/ui/keys';

describe('Tasten', () => {
  it('meldet, was gedrückt ist', () => {
    expect(down(NO_CONTROLS)).toEqual([]);
    expect(down({ ...NO_CONTROLS, stick: -1, brakes: true })).toEqual(['down', 'brakes']);
    expect(down({ ...NO_CONTROLS, action: true, exit: true })).toEqual(['action', 'exit']);
  });

  it('lässt „weiter“ dunkel, wenn es nur vom Knüppel kommt', () => {
    expect(down({ ...NO_CONTROLS, stick: 1, exit: true })).toEqual(['up']);
  });

  it('weiß, wann man gedrückt halten muss', () => {
    const until = () => true;
    expect(holds({ say: '', key: 'down', until } as Step)).toBe(true);
    expect(holds({ say: '', key: 'down' })).toBe(false);
    expect(holds({ say: '', key: 'action', until } as Step)).toBe(false);
    expect(holds({ say: '', until } as Step)).toBe(false);
  });

  it('setzt Namen ein und liest Pfeile als Wörter vor', () => {
    expect(withKeys('Halte {down}, dann {action}')).toBe('Halte ↓, dann Leertaste');
    expect(spoken('Halte {down}, dann {action}')).toBe('Halte Pfeil runter, dann Leertaste');
  });

  it('erklärt in der Übersicht jede Taste', () => {
    for (const onTouch of [false, true]) expect(overview(onTouch).length).toBeGreaterThanOrEqual(KEYS.length);
    const caps = overview(false).flatMap((row) => row.keys);
    for (const cap of ['↑', '↓', '←', '→', 'Leertaste', 'L', 'P', 'M', 'R']) expect(caps).toContain(cap);
    for (const key of KEYS) expect(KEY_ACTS[key]).toBeTruthy();
  });
});
