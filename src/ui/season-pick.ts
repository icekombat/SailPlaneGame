/**
 * Die Jahreszeit für den freien Flug. Sie gehört zum Bild, nicht zur Strecke, darum steht sie
 * für sich und nicht im Wunsch: Tagesstrecke, Lektionen und Deutschlandflug bleiben Sommer.
 */
import { isSeason, SEASON_NAMES, SEASONS, type Season } from '../render/season';

const KEY = 'endanflug.season';

/** ?season=spring, summer, late oder autumn */
const fromAddress = new URLSearchParams(location.search).get('season');
export const fixedSeason: Season | null = isSeason(fromAddress) ? fromAddress : null;

function stored(): Season {
  try {
    const name = localStorage.getItem(KEY);
    return isSeason(name) ? name : 'summer';
  } catch {
    return 'summer';
  }
}

let picked: Season = fixedSeason ?? stored();
export const pickedSeason = () => picked;

export function pickSeason(name: string): void {
  if (!isSeason(name)) return;
  picked = name;
  try {
    localStorage.setItem(KEY, name);
  } catch {
    // Ohne Speicher gilt die Wahl eben nur bis zum Neuladen.
  }
}

/** Die vier Knöpfe fürs Klemmbrett */
export function seasonRow(): { row: HTMLElement; mark: () => void } {
  const row = document.createElement('div');
  row.id = 'season-list';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'Jahreszeit');
  const knobs = SEASONS.map((id) => {
    const knob = document.createElement('button');
    knob.dataset.menu = `season:${id}`;
    knob.textContent = SEASON_NAMES[id];
    row.append(knob);
    return [id, knob] as const;
  });
  return { row, mark: () => knobs.forEach(([id, knob]) => knob.setAttribute('aria-pressed', String(id === picked))) };
}
