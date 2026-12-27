import type { Key } from '../school/steps';

export const touch = matchMedia('(pointer: coarse)').matches;

/** So heißen die Tasten am Rechner und am Handy. */
const NAMES: Record<Key, readonly [string, string]> = {
  up: ['↑', '▲'],
  down: ['↓', '▼'],
  action: ['Leertaste', 'Kreisen'],
  exit: ['→', 'Weiter'],
  brakes: ['←', 'Klappen'],
  dump: ['L', 'Wasser'],
};
export const KEY_ACTS: Record<Key, string> = {
  up: 'langsamer', down: 'schneller', action: 'kreisen', exit: 'weiterfliegen', brakes: 'Klappen', dump: 'Wasser ablassen',
};

/** Während man kreist, heißt derselbe Knopf am Handy „Zentrieren“. */
export const keyName = (key: Key, circling = false): string => (touch && key === 'action' && circling ? 'Zentrieren' : NAMES[key][touch ? 1 : 0]);

const SLOT = /\{(up|down|action|exit|brakes|dump)\}/g;

/** Setzt für `{down}` und so weiter den Namen der Taste ein. */
export const withKeys = (text: string, circling = false): string => text.replace(SLOT, (_, key: Key) => (touch && !'▲▼'.includes(keyName(key)) ? `„${keyName(key, circling)}“` : keyName(key, circling)));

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
