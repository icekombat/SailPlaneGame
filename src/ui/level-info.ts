import { LEVEL_IDS, LEVELS, type Aids, type Level } from '../config/levels';
import type { Rules } from '../config/rules';

type Row = readonly [name: string, text: string];

const AIDS: Record<keyof Aids, Row> = {
  air: ['Sichtbarer Aufwind', 'Flimmern in der Thermik, Windstreifen am Hang'],
  trail: ['Farbige Flugspur', 'Zeigt, wo du gestiegen und gesunken bist'],
  hints: ['Texthinweise', 'Sagen dir, was du gerade tun kannst'],
  ring: ['Punkte am Kreis', 'Zeigen, wo es am stärksten steigt'],
  needle: ['Varionadel', 'Sonst zählt nur der Ton'],
  arrival: ['Endanflugrechner', 'Reicht die Höhe bis zum nächsten Platz?'],
  verdict: ['Urteil beim Zentrieren', 'Zum Beispiel „Perfekt!“ oder „Falsche Seite“'],
};

const SKILLS = {
  lanes: ['Weg wählen', 'In die andere Wolkenreihe wechseln, mit Q oder „Andere Reihe“'],
  widths: ['Kreis verstellen', 'Eng steigt kräftig, weit sinkt weniger: ↑ ↓ oder ▲ ▼ beim Kreisen'],
  turns: ['Drehrichtung', 'Links oder rechts herum: mit Q oder „Andersherum“ beim Kreisen'],
  flaps: ['Wölbklappen', 'Manche Flugzeuge: passend zum Tempo gestellt sinkt man etwas weniger (F)'],
} as const satisfies Partial<Record<keyof Rules, Row>>;

const RULES: Record<Exclude<keyof Rules, keyof typeof SKILLS>, Row> = {
  stall: ['Strömungsabriss', 'Zu langsam: Erst schüttelt es, dann kippt die Nase weg'],
  veil: ['Wetterwechsel', 'Hohe Wolken schwächen die Thermik eine Weile'],
  drift: ['Seitenwind im Bart', 'Der Kern wandert beim Steigen, zentriere oft nach'],
  lag: ['Träges Vario', 'Der Ton hinkt nach, drück kurz vor dem höchsten'],
  torn: ['Enge, böige Bärte', 'Der Aufwind schwankt, am Rand sinkt es stärker'],
};

function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

function group(table: HTMLTableElement, title: string, rows: Row[], has: (level: Level, row: number) => boolean, current: Level): void {
  const body = add(table, 'tbody');
  const head = add(body, 'tr');
  const name = add(head, 'th', title);
  name.scope = 'col';
  for (const id of LEVEL_IDS) {
    const cell = add(head, 'th', LEVELS[id].name);
    cell.scope = 'col';
    cell.classList.toggle('current', id === current);
  }
  rows.forEach(([label, text], i) => {
    const row = add(body, 'tr');
    const cell = add(row, 'th');
    cell.scope = 'row';
    add(cell, 'b', label);
    add(cell, 'span', text);
    for (const id of LEVEL_IDS) {
      const on = has(id, i);
      const mark = add(add(row, 'td'), 'i', on ? '✓' : '–');
      mark.className = on ? 'yes' : 'no';
      mark.setAttribute('role', 'img');
      mark.setAttribute('aria-label', on ? 'ja' : 'nein');
      mark.parentElement!.classList.toggle('current', id === current);
    }
  });
}

/** Füllt die Übersicht aus den echten Einstellungen, damit sie nie veraltet. */
export function fillLevelInfo(table: HTMLTableElement, current: Level): void {
  table.replaceChildren();
  const aids = Object.keys(AIDS) as Array<keyof Aids>;
  const rules = Object.keys(RULES) as Array<keyof typeof RULES>;
  const skills = Object.keys(SKILLS) as Array<keyof typeof SKILLS>;
  group(table, 'Selbst entscheiden', skills.map((k) => SKILLS[k]), (id, i) => LEVELS[id].rules[skills[i]], current);
  group(table, 'Erschwernisse', rules.map((k) => RULES[k]), (id, i) => LEVELS[id].rules[rules[i]], current);
  group(table, 'Hilfen', aids.map((k) => AIDS[k]), (id, i) => LEVELS[id].aids[aids[i]], current);
}
