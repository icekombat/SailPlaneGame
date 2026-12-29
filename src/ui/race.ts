import './race.css';
import { cloudBase } from '../air/day';
import { clamp } from '../core/math';
import type { Game } from '../core/game';
import { kmOf, landed, type Race, type Racer } from '../race/race';
import { km } from './format';
import { showScreen } from './screens';

const el = (id: string) => document.getElementById(id)!;
const rgb = (r: Racer) => `rgb(${r.color.join(',')})`;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
};

/** Maße des Streckenbalkens in seinen eigenen Einheiten */
const BAR = { width: 300, top: 14, ground: 62, edge: 16 };
/** So viel Strecke zeigt der Balken mindestens, sonst sprängen alle bei kleinem Abstand hin und her. */
const SPAN = 6000;
const PER_SECOND = 5;
let nextBar = 0;

const LANDINGS = { airfield: 'am Platz gelandet', outlanding: 'auf dem Feld gelandet', crash: 'Bruchlandung' } as const;

function doing(r: Racer): string {
  const { phase, result, glider: g } = r.game.state;
  if (result) return LANDINGS[result.kind];
  if (phase === 'finished') return 'ohne Wertung';
  if (phase === 'circling') return 'kreist';
  if (phase === 'launch' || phase === 'ready') return 'startet';
  if (phase === 'rollout' || g.brakes > 0.5) return 'landet';
  return 'fliegt';
}

/**
 * Seitenansicht der Strecke mit allen Flugzeugen: links hinten, rechts vorn, oben hoch.
 * `seen`: das Flugzeug im Bild. `circles`: ob man sieht, wer gerade kreist.
 */
export function updateRaceBar(race: Race | null, seen: Game, circles: boolean, now: number): void {
  const bar = el('race-bar');
  bar.hidden = !race;
  if (!race || now < nextBar) return;
  nextBar = now + 1000 / PER_SECOND;
  const xs = race.racers.map((r) => r.game.state.glider.x);
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  const half = Math.max(SPAN, Math.max(...xs) - Math.min(...xs)) / 2;
  const { width, top, ground, edge } = BAR;
  const sx = (x: number) => width / 2 + ((x - middle) / half) * (width / 2 - edge);
  const { world, state } = seen;
  const ceiling = Math.max(cloudBase(state.hour, world.regionAt(state.glider.x)), ...race.racers.map((r) => r.game.state.glider.alt));
  const sy = (alt: number) => ground - clamp(alt / ceiling, 0, 1) * (ground - top) - 5;
  const parts = [`<path class="ground" d="M0 ${ground}H${width}"/>`];
  for (let i = Math.max(0, world.nextAirfield(middle - half * 1.1).index); ; i++) {
    const x = sx(world.airfield(i).x);
    if (x > width) break;
    if (x >= 0) parts.push(`<path class="field" d="M${x - 6} ${ground}h12"/>`);
  }
  // Das Flugzeug im Bild zuletzt, damit es obenauf liegt.
  for (const r of [...race.racers].sort((a, b) => Number(a.game === seen) - Number(b.game === seen))) {
    const { glider: g, phase } = r.game.state;
    const [x, y] = [sx(g.x), sy(g.alt)];
    if (circles && phase === 'circling') parts.push(`<circle class="turning" cx="${x}" cy="${y}" r="11"/>`);
    parts.push(`<g class="${landed(r) ? 'down' : ''}${r.game === seen ? ' seen' : ''}"><circle cx="${x}" cy="${y}" r="7.5" fill="${rgb(r)}"/><text x="${x}" y="${y + 3.6}">${r.name[0]}</text></g>`);
  }
  el('race-line').innerHTML = parts.join('');
  const me = seen.state.glider.x;
  const away = (r: Racer) => Math.abs(r.game.state.glider.x - me);
  // Für mehr als drei reicht die Zeile nicht. Dann zählen die Nächsten, die noch fliegen.
  const near = [...race.racers].filter((r) => r.game !== seen).sort((a, b) => Number(landed(a)) - Number(landed(b)) || away(a) - away(b)).slice(0, 3);
  el('race-gaps').replaceChildren(...race.racers.filter((r) => near.includes(r)).map((r) => {
    const li = make('li', '', landed(r) ? 'down' : '');
    const name = make('b', r.name);
    name.style.color = rgb(r);
    const gap = (r.game.state.glider.x - me) / 1000;
    li.append(name, landed(r) ? ' unten' : ` ${gap < 0 ? '−' : '+'}${km(Math.abs(gap))} km`);
    return li;
  }));
}

/** Leiste beim Zuschauen, ohne `who` ist sie weg. */
export function showWatching(who: Racer | null, others = false): void {
  el('watching').hidden = !who;
  document.body.classList.toggle('watching', !!who);
  if (!who) return;
  el('watching-name').textContent = who.name;
  el('watching-style').textContent = who.style;
  el('watching').querySelector<HTMLElement>("[data-menu='race:next']")!.hidden = !others;
}

/**
 * Tafel mit allen Teilnehmern. Solange noch jemand fliegt, ist die Reihenfolge vorläufig.
 * `host`: wer online die nächste Runde startet, leer, wenn man das selbst ist.
 */
export function fillRaceTable(race: Race, host: string | null = null): void {
  const [me] = race.racers;
  const left = race.airborne.length;
  const place = race.place(me);
  el('race-title').textContent = !race.over ? 'Du bist unten' : place === 1 ? 'Gewonnen!' : `Platz ${place} von ${race.racers.length}`;
  const text = race.over ? `Alle sind gelandet.${host ? ` ${host} startet die nächste Runde.` : ''}` : `Noch ${left === 1 ? 'einer fliegt' : `${left} fliegen`}. Es zählen die Punkte, nicht nur die Strecke.`;
  // Nur bei Änderung, sonst liest die Sprachausgabe denselben Satz immer wieder vor.
  if (el('race-text').textContent !== text) el('race-text').textContent = text;
  el('race-table').replaceChildren(...race.standing.map((r) => {
    const row = make('tr', '', r === me ? 'me' : '');
    const who = make('td', '', 'who');
    const dot = make('i');
    dot.style.background = rgb(r);
    who.append(dot, make('b', r.name), make('small', r.style));
    const { result } = r.game.state;
    row.append(make('td', landed(r) && race.over ? `${race.place(r)}.` : '', 'place'), who, make('td', `${km(kmOf(r))} km`), make('td', doing(r), 'doing'), make('td', result ? String(result.points) : '…', 'points'));
    return row;
  }));
  const screen = el('race');
  for (const [choice, on] of [
    ['race:watch', !race.over], ['race:skip', !race.over && !race.online], ['again', race.over && !race.online], ['new', race.over && !race.online], ['report', race.over],
    ['lobby:start', race.over && race.online && host === ''], ['lobby:room', race.over && race.online], ['title', !race.online],
  ] as const)
    screen.querySelector<HTMLElement>(`[data-menu='${choice}']`)!.hidden = !on;
}

export function showRaceTable(race: Race, host: string | null = null): void {
  fillRaceTable(race, host);
  showScreen('race');
  el('race').scrollTop = 0;
  focusRace();
}

/** Der Knopf, den man als Nächstes braucht */
export const focusRace = () =>
  el('race').querySelector<HTMLElement>('.actions button:not([hidden])')?.focus({ preventScroll: true });
