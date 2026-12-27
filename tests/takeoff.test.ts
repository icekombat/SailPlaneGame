import { afterEach, describe, expect, it, vi } from 'vitest';
import { CALM, DURATION, planAt, Takeoff } from '../src/render/base/takeoff';

describe('Start ohne Schnitt: Zeitplan', () => {
  it('beginnt mit dem Platz und endet in der Flugansicht', () => {
    expect(planAt(0)).toMatchObject({ done: false, signs: 1, still: 1, camera: 0, roll: 0, field: 1, grass: 1, air: 0, taut: 0 });
    expect(planAt(DURATION)).toMatchObject({ done: true, signs: 0, still: 0, camera: 1, roll: 1, field: 0, grass: 0, air: 1, taut: 1 });
    expect(DURATION).toBeLessThanOrEqual(1.6);
  });

  it('läuft ohne Sprünge und nie rückwärts', () => {
    let last = planAt(0);
    for (let t = 1 / 60; t <= DURATION + 0.05; t += 1 / 60) {
      const now = planAt(t);
      for (const key of ['signs', 'still', 'cable', 'taut', 'camera', 'roll', 'field', 'grass', 'air'] as const) {
        expect(Math.abs(now[key] - last[key]), `${key} bei ${t}`).toBeLessThan(0.15);
      }
      expect(now.camera).toBeGreaterThanOrEqual(last.camera);
      expect(now.roll).toBeGreaterThanOrEqual(last.roll);
      last = now;
    }
  });

  it('blendet bei ruhiger Darstellung nur kurz über', () => {
    expect(planAt(0, true)).toMatchObject({ camera: 1, still: 1, done: false });
    expect(planAt(CALM, true)).toMatchObject({ still: 0, done: true });
    expect(CALM).toBeLessThan(0.4);
  });
});

describe('Start ohne Schnitt: Überspringen', () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup() {
    const heard = new Map<string, (e: unknown) => void>();
    const listen = (type: string, handler: (e: unknown) => void) => heard.set(type, handler);
    const canvas = { width: 8, height: 8, getContext: () => ({ drawImage: () => {} }) };
    vi.stubGlobal('addEventListener', listen);
    vi.stubGlobal('document', { addEventListener: listen, createElement: () => ({ ...canvas }), activeElement: null, hidden: true });
    vi.stubGlobal('window', {});
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const title = { hidden: false, style: { opacity: '' }, classList: { add: () => {}, remove: () => {} } };
    const renderer = { camera: { snap: vi.fn() } };
    const takeoff = new Takeoff(renderer as never, canvas as never, title as never);
    const go = vi.fn();
    takeoff.begin({} as never, {} as never, go);
    const press = (type: string, code = '') => {
      const e = { code, repeat: false, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };
      heard.get(type)!(e);
      return e;
    };
    return { takeoff, go, press, title, renderer };
  }

  it.each([['keydown', 'Space'], ['keydown', 'Enter'], ['pointerdown', '']])('startet bei %s %s sofort und behält den Druck für sich', (type, code) => {
    const { takeoff, go, press, title, renderer } = setup();
    expect(go).not.toHaveBeenCalled();
    const e = press(type, code);
    expect(go).toHaveBeenCalledTimes(1);
    expect(e.stopImmediatePropagation).toHaveBeenCalled();
    expect(takeoff.running).toBe(false);
    expect(title.hidden).toBe(true);
    expect(renderer.camera.snap).toHaveBeenCalled();
    // Der nächste Druck gehört wieder dem Spiel.
    expect(press(type, code).stopImmediatePropagation).not.toHaveBeenCalled();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('lässt Escape durch, damit danach pausiert wird', () => {
    const { go, press } = setup();
    expect(press('keydown', 'Escape').stopImmediatePropagation).not.toHaveBeenCalled();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it.each(['blur', 'visibilitychange'])('startet bei %s, damit die Pause greifen kann', (type) => {
    const { go, press } = setup();
    press(type);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('startet nach dem Abbrechen nicht', () => {
    const { takeoff, go, press } = setup();
    takeoff.cancel();
    press('keydown', 'Space');
    expect(go).not.toHaveBeenCalled();
    expect(takeoff.tick(1)).toBe(false);
  });
});
