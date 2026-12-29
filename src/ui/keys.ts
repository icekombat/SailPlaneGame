import type { Controls, GameState } from '../core/state';
import type { Rules } from '../config/rules';
import { KEYS, pressed, type Key, type Step } from '../school/steps';

/** Ohne Browser, etwa im Test, gilt der Rechner. */
export const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** So heißen die Tasten am Rechner und am Handy. */
const NAMES: Record<Key, readonly [string, string]> = {
  up: ['↑', '▲'],
  down: ['↓', '▼'],
  action: ['Leertaste', 'Kreisen'],
  exit: ['→', 'Weiter'],
  brakes: ['←', 'Klappen'],
  dump: ['L', 'Wasser'],
  side: ['Q', 'Andere Reihe'],
  flap: ['F', 'Wölbklappe'],
};
export const KEY_ACTS: Record<Key, string> = {
  up: 'langsamer', down: 'schneller', action: 'kreisen', exit: 'weiterfliegen', brakes: 'Klappen', dump: 'Wasser ablassen', side: 'Reihe wechseln', flap: 'Wölbklappe',
};

/** Was die Taste in diesem Flug tut. In den Übungen zu Kreis und Drehrichtung wirken manche beim Kreisen anders. */
export function actOf(key: Key, rules: Rules | undefined, circling: boolean): string {
  if (key === 'side' && rules?.turns && (circling || !rules.lanes)) return 'andersherum';
  if (rules?.widths && circling && (key === 'up' || key === 'down')) return key === 'up' ? 'enger' : 'weiter';
  return KEY_ACTS[key];
}

/** Die Leiste zeigt nur, was ein Druck in dieser Flugphase bewirkt. */
export function flightKeyAct(key: Key, rules: Rules, { phase, glider }: GameState): string {
  if (phase === 'launch') return key === 'action' ? 'ausklinken' : '';
  if (phase !== 'flying' && phase !== 'circling') return '';
  const circling = phase === 'circling';
  if (key === 'action' && circling) return 'zentrieren';
  if (key === 'exit' && !circling) return '';
  if (key === 'side' && !(circling ? rules.turns : rules.lanes)) return '';
  if (key === 'dump') return glider.water ? glider.dumping ? 'Ventile schließen' : 'Wasser ablassen' : '';
  if (circling && !rules.widths && (key === 'up' || key === 'down')) return '';
  return actOf(key, rules, circling);
}

/** Während man kreist, heißen dieselben Knöpfe am Handy anders. */
export const keyName = (key: Key, circling = false): string =>
  touch && circling && key === 'action' ? 'Zentrieren' : touch && circling && key === 'side' ? 'Umdrehen' : NAMES[key][touch ? 1 : 0];

const SLOT = /\{(up|down|action|exit|brakes|dump|side|flap)\}/g;

/** Setzt für `{down}` und so weiter den Namen der Taste ein. */
export const withKeys = (text: string, circling = false): string => text.replace(SLOT, (_, key: Key) => (touch && !'▲▼'.includes(keyName(key)) ? `„${keyName(key, circling)}“` : keyName(key, circling)));

/** Zum Vorlesen: Pfeile werden nicht überall gesprochen. */
const SPOKEN: Partial<Record<Key, string>> = { up: 'Pfeil hoch', down: 'Pfeil runter', exit: 'Pfeil rechts', brakes: 'Pfeil links' };
export const spoken = (text: string, circling = false): string =>
  text.replace(SLOT, (_, key: Key) => (touch ? `„${key === 'up' ? 'Nase hoch' : key === 'down' ? 'Nase runter' : keyName(key, circling)}“` : SPOKEN[key] ?? keyName(key)));

/** Dasselbe als Bausteine, die Tasten sehen darin wie Tasten aus. */
export function keyNodes(text: string, circling = false): Node[] {
  return text.split(/(\{\w+\})/).filter(Boolean).map((part) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1] as Key | undefined;
    if (!key) return document.createTextNode(part);
    const cap = document.createElement('kbd');
    cap.textContent = keyName(key, circling);
    return cap;
  });
}

/** Muss man die Taste dieses Schritts gedrückt halten? */
export const holds = (step: Step): boolean => !!step.until && (step.key === 'up' || step.key === 'down' || step.key === 'brakes');

/** Welche Tasten gerade gedrückt sind. Am Handy meldet ▲ oder ▼ nebenbei „weiter“, das soll nicht leuchten. */
export const down = (c: Controls): Key[] => KEYS.filter((key) => pressed(c, key) && !(key === 'exit' && c.stick !== 0));

export interface KeyHelp {
  keys: readonly string[];
  text: string;
}

/** Alle Tasten für die Übersicht auf der Pause und am Flugplatz */
export const overview = (onTouch = touch): readonly KeyHelp[] =>
  onTouch
    ? [
        { keys: ['▲'], text: 'Nase hoch: langsamer' },
        { keys: ['▼'], text: 'Nase runter: schneller' },
        { keys: ['Kreisen'], text: 'kreisen, im Kreis zentrieren, an der Winde ausklinken' },
        { keys: ['Weiter'], text: 'aus dem Kreis weiterfliegen' },
        { keys: ['▲', '▼'], text: 'Pilot und Nach Gehör: beim Kreisen enger oder weiter' },
        { keys: ['Umdrehen'], text: 'Nach Gehör: beim Kreisen die Drehrichtung wechseln' },
        { keys: ['Wölbklappe'], text: 'Nach Gehör, manche Flugzeuge: Flügelform zum Tempo passend stellen' },
        { keys: ['Klappen'], text: 'halten: steiler sinken, zum Landen' },
        { keys: ['Wasser'], text: 'Wasser ablassen, wenn du welches dabeihast' },
        { keys: ['Andere Reihe'], text: 'Pilot und Nach Gehör: zur anderen Wolkenreihe wechseln' },
        { keys: ['❚❚'], text: 'Pause' },
      ]
    : [
        { keys: ['↑', 'W'], text: 'Nase hoch: langsamer' },
        { keys: ['↓', 'S'], text: 'Nase runter: schneller' },
        { keys: ['Leertaste'], text: 'kreisen, im Kreis zentrieren, an der Winde ausklinken' },
        { keys: ['→', 'D'], text: 'aus dem Kreis weiterfliegen' },
        { keys: ['↑', '↓'], text: 'Pilot und Nach Gehör: beim Kreisen enger oder weiter' },
        { keys: ['Q', 'E'], text: 'Nach Gehör: beim Kreisen die Drehrichtung wechseln' },
        { keys: ['F'], text: 'Nach Gehör, manche Flugzeuge: Wölbklappe passend zum Tempo stellen' },
        { keys: ['←', 'A'], text: 'halten: Bremsklappen, zum Landen' },
        { keys: ['L'], text: 'Wasser ablassen, wenn du welches dabeihast' },
        { keys: ['Q', 'E'], text: 'Pilot und Nach Gehör: zur anderen Wolkenreihe wechseln' },
        { keys: ['P', 'Esc'], text: 'Pause' },
        { keys: ['M'], text: 'Ton an und aus' },
        { keys: ['R'], text: 'Neustart' },
      ];
