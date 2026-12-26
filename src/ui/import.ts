import './import.css';
import { isWeather, WEATHER, type WeatherKind } from '../air/weather';
import { isRegion, REGION_IDS, REGIONS, type RegionId } from '../config/regions';
import { analyseFlight, flightSamples, type FlightAnalysis } from '../igc/analyse';
import { condense, planSize, type FlightPlan } from '../igc/condense';
import { lonStep } from '../igc/geo';
import { IgcError, MAX_BYTES, parseIgc } from '../igc/parse';
import { nearestRegion } from '../igc/region';
import { loadReal, realFlight, removeReal, saveReal, type RealFlight } from '../meta/real-flights';
import { km } from './format';
import { showScreen } from './screens';

/** Was zum Losfliegen gewählt wurde */
export interface RealStart {
  rival: RealFlight;
  region: RegionId;
  weather: WeatherKind;
}

const PAGE = `
  <h2>Echter Flug</h2>
  <div id="import-pick">
    <p>Ein echter Segelflug fliegt als Geist mit. Du brauchst dazu seine IGC-Datei.</p>
    <label id="import-drop"><input type="file" id="import-file" /><b>IGC-Datei wählen</b><span>oder hier hineinziehen</span></label>
    <p id="import-error" role="alert"></p>
    <div id="import-saved"><h3>Schon geflogen</h3><ul id="import-list"></ul></div>
    <details><summary>Wie komme ich an die Datei?</summary>
      <p>Flugrechner und Logger speichern jeden Flug als Datei mit der Endung .igc. Wer seine Flüge bei WeGlide oder in einem anderen Onlinewettbewerb hochlädt, kann sie auf der Seite des Flugs meist wieder herunterladen.</p></details>
    <p class="import-note">Die Datei bleibt in deinem Browser, nichts wird gesendet. Nach dem Losfliegen merkt er sich nur den verdichteten Flug mit Datum und Muster, keine Koordinaten und keinen Namen.</p>
  </div>
  <div id="import-view">
    <dl id="import-facts"></dl>
    <div class="import-charts">
      <figure><svg id="import-profile" viewBox="0 0 600 150" preserveAspectRatio="none" role="img" aria-label="Höhenprofil"></svg>
        <figcaption><span id="import-top"></span><span class="real">echte Höhe</span><span class="game">Geist im Spiel</span></figcaption></figure>
      <svg id="import-track" viewBox="0 0 100 100" role="img" aria-label="Flugweg von oben"></svg>
    </div>
    <p id="import-game"></p>
    <div class="import-choice">
      <label>Region <select id="import-region"></select></label>
      <label>Wetter <select id="import-weather"></select></label>
    </div>
    <p id="import-near" class="import-note"></p>
    <p class="import-note">Der Flug ist verdichtet: Eine Stunde dauert im Spiel 26 Sekunden, darum werden viele Bärte zu wenigen und lange Strecken kurz. Flugzeit und sehr hohes Tempo sind angeglichen. Gelände und Luft sind die des Spiels, und die Runde zählt nicht für die Bestwerte.</p>
  </div>
  <div class="actions">
    <button data-menu="import:fly">Gegen diesen Flug fliegen</button>
    <button data-menu="import:other" class="second">Andere Datei</button>
    <button data-menu="back" class="second">Zurück</button>
  </div>`;

const el = <T extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as T;
const focus = (target: HTMLElement) => target.focus({ preventScroll: true });
const metres = (v: number) => `${Math.round(v).toLocaleString('de-DE')} m`;
const hours = (seconds: number) => `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')} h`;
const day = (date: string | null) => date?.split('-').reverse().join('.') ?? 'ohne Datum';

/** Ältere Logger schreiben Umlaute noch nicht in UTF-8. */
function decodeText(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

type Point = readonly [x: number, y: number];
const line = (points: readonly Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

function draw(svg: SVGElement, paths: ReadonlyArray<readonly [name: string, d: string]>): void {
  svg.replaceChildren(...paths.filter(([, d]) => d).map(([name, d]) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('class', name);
    path.setAttribute('d', d);
    return path;
  }));
}

/** Zeit und Höhe des Geists nach Plan, noch ohne Gelände */
function planPoints({ legs, final }: FlightPlan, start: number): Point[] {
  const points: Point[] = [[0, start]];
  let t = 0;
  for (const l of legs) {
    points.push([(t += l.glide), l.circle ? l.low : l.high]);
    if (l.circle) points.push([(t += l.circle), l.high]);
  }
  points.push([t + final.glide, 0]);
  return points;
}

/** Seite für echte Flüge: Datei lesen, ansehen, losfliegen. */
export class ImportPage {
  private flight: RealFlight | null = null;
  private details: FlightAnalysis | null = null;
  private fallback: RegionId = 'rhoen';
  /** Nur die zuletzt gewählte Datei zählt. */
  private reading = 0;

  constructor() {
    const page = el('import');
    page.innerHTML = PAGE;
    const file = el<HTMLInputElement>('import-file');
    file.addEventListener('change', () => {
      if (file.files?.[0]) void this.read(file.files[0]);
      // Dieselbe Datei soll sich noch einmal wählen lassen.
      file.value = '';
    });
    // Sonst öffnet der Browser die Datei und verlässt das Spiel.
    for (const type of ['dragover', 'drop'] as const) {
      addEventListener(type, (e) => {
        if (page.hidden) return;
        e.preventDefault();
        const dropped = type === 'drop' && e.dataTransfer?.files[0];
        page.classList.toggle('over', type === 'dragover');
        if (dropped) void this.read(dropped);
      });
    }
    addEventListener('dragleave', (e) => {
      if (!e.relatedTarget) page.classList.remove('over');
    });
    // In Listen und an der Dateiwahl gehören die Tasten dem Browser, nur Escape führt zurück.
    page.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' && (e.target as Element).matches('select, input, summary')) e.stopPropagation();
    });
    el('import-region').replaceChildren(...REGION_IDS.map((id) => new Option(REGIONS[id].name, id)));
    el('import-weather').replaceChildren(...Object.values(WEATHER).map((w) => new Option(w.name, w.kind)));
  }

  /** `region` gilt, wenn der Flug selbst keine vorgibt. */
  open(region: RegionId): void {
    this.fallback = region;
    this.pick();
    showScreen('import');
    focus(el('import-file'));
  }

  /** Verarbeitet `import:…`-Knöpfe. Liefert den Flug, wenn es losgehen soll. */
  choose(action: string): RealStart | null {
    const [kind, id] = action.split(':');
    if (kind === 'fly' && this.flight) {
      saveReal(this.flight);
      const region = el<HTMLSelectElement>('import-region').value;
      const weather = el<HTMLSelectElement>('import-weather').value;
      return { rival: this.flight, region: isRegion(region) ? region : this.fallback, weather: isWeather(weather) ? weather : 'cumulus' };
    }
    if (kind === 'other') {
      this.pick();
      focus(el('import-file'));
    }
    if (kind === 'open') {
      const found = loadReal().find((f) => f.id === id);
      if (found) this.show(found, null);
    }
    if (kind === 'delete') {
      removeReal(id);
      this.pick();
      focus(el('import-file'));
    }
    return null;
  }

  private async read(file: File): Promise<void> {
    const turn = ++this.reading;
    this.pick('Die Datei wird gelesen …');
    try {
      if (file.size > MAX_BYTES) throw new IgcError('size');
      const text = decodeText(await file.arrayBuffer());
      if (turn !== this.reading || el('import').hidden) return;
      const flight = analyseFlight(parseIgc(text));
      this.show(realFlight(flight, condense(flight)), flight);
    } catch (e) {
      if (turn === this.reading) this.pick(e instanceof IgcError ? e.message : 'Die Datei ließ sich nicht lesen.');
    }
  }

  /** Zeigt die Dateiwahl, auf Wunsch mit einer Meldung. */
  private pick(message = ''): void {
    if (!message) this.reading++;
    this.flight = this.details = null;
    el('import-error').textContent = message;
    const saved = loadReal();
    el('import-saved').hidden = !saved.length;
    el('import-list').replaceChildren(...saved.map((f) => {
      const item = document.createElement('li');
      const open = document.createElement('button');
      open.dataset.menu = `import:open:${f.id}`;
      open.textContent = `${day(f.date)} · ${f.type ? `${f.type} · ` : ''}${Math.round(f.km)} km`;
      const remove = document.createElement('button');
      remove.dataset.menu = `import:delete:${f.id}`;
      remove.textContent = 'Löschen';
      remove.setAttribute('aria-label', `Flug vom ${day(f.date)} löschen`);
      item.append(open, remove);
      return item;
    }));
    this.toggle(false);
  }

  private toggle(ready: boolean): void {
    el('import-pick').hidden = ready;
    el('import-view').hidden = !ready;
    for (const button of el('import').querySelectorAll<HTMLElement>("[data-menu='import:fly'], [data-menu='import:other']")) button.hidden = !ready;
    el('import').scrollTop = 0;
  }

  /** `details` fehlt bei gemerkten Flügen, dann gibt es nur den verdichteten Verlauf. */
  private show(flight: RealFlight, details: FlightAnalysis | null): void {
    this.flight = flight;
    this.details = details;
    const climb = details?.meanClimb;
    const facts: Array<[string, string]> = [
      ['Datum', day(flight.date)],
      ['Muster', flight.type ?? 'unbekannt'],
      ['Strecke', `${Math.round(flight.km)} km`],
      ['Dauer', hours(flight.seconds)],
      ['Größte Höhe', metres(flight.maxAlt)],
      ...(climb ? [['Steigen im Kreis', `${km(climb)} m/s`] as [string, string]] : []),
    ];
    el('import-facts').replaceChildren(...facts.map(([name, value]) => {
      const box = document.createElement('div');
      const term = document.createElement('dt');
      term.textContent = name;
      const text = document.createElement('dd');
      text.textContent = value;
      box.append(term, text);
      return box;
    }));
    this.drawProfile();
    this.drawTrack();

    const size = planSize(flight.plan);
    const circles = flight.plan.legs.filter((l) => l.circle).length;
    const real = details?.phases.filter((p) => p.kind === 'climb').length ?? 0;
    const minutes = `${Math.floor(size.seconds / 60)}:${String(Math.round(size.seconds) % 60).padStart(2, '0')}`;
    const climbs = !circles ? 'ohne Kreise' : `mit ${circles} ${circles === 1 ? 'Bart' : 'Bärten'}${real > circles ? ` statt ${real}` : ''}`;
    el('import-game').textContent = `Im Spiel: rund ${Math.round(size.metres / 1000)} km in ${minutes} Minuten, ${climbs}`;

    const near = details && nearestRegion(details.centre);
    el<HTMLSelectElement>('import-region').value = near?.id ?? this.fallback;
    el<HTMLSelectElement>('import-weather').value = 'cumulus';
    el('import-near').textContent = near && near.km > 150 ? `Diesen Teil der Welt gibt es im Spiel nicht. Am nächsten liegt: ${REGIONS[near.id].name}.` : '';
    this.toggle(true);
    focus(el('import').querySelector<HTMLElement>("[data-menu='import:fly']")!);
  }

  private drawProfile(): void {
    const { plan } = this.flight!;
    const samples = this.details ? flightSamples(this.details, 20) : [];
    const lead = this.details ? this.details.track[this.details.release].t - this.details.track[0].t : 0;
    const total = this.details?.seconds ?? 1;
    const top = Math.max(plan.top, ...samples.map((s) => s.alt), 300);
    const y = (alt: number) => 147 - (Math.max(0, alt) / top) * 140;
    const real = samples.map((s): Point => [(s.time / total) * 600, y(s.alt)]);
    const points = planPoints(plan, this.details ? this.details.track[this.details.release].alt - this.details.startAlt : 500);
    const end = points[points.length - 1][0];
    const from = (lead / total) * 600;
    draw(el<SVGElement>('import-profile'), [
      ['area', real.length ? `${line(real)}L600 150L0 150Z` : ''],
      ['game', line(points.map(([t, alt]): Point => [from + (t / end) * (600 - from), y(alt)]))],
    ]);
    el('import-top').textContent = `bis ${metres(top)} über dem Platz`;
    el('import').querySelector<HTMLElement>('.real')!.hidden = !real.length;
  }

  private drawTrack(): void {
    const svg = el<SVGElement>('import-track');
    svg.toggleAttribute('hidden', !this.details);
    if (!this.details) return;
    const { track, centre } = this.details;
    const step = Math.max(1, Math.floor(track.length / 1500));
    const shrink = Math.cos((centre.lat * Math.PI) / 180);
    const flat = track.filter((_, i) => i % step === 0).map((f): Point => [lonStep(track[0].lon, f.lon) * shrink, -f.lat]);
    const [xs, ys] = [flat.map((p) => p[0]), flat.map((p) => p[1])];
    const [left, right, high, low] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const scale = 92 / Math.max(right - left, low - high, 1e-6);
    const at = ([x, y]: Point): Point => [50 + (x - (left + right) / 2) * scale, 50 + (y - (high + low) / 2) * scale];
    const [x, y] = at(flat[0]);
    draw(svg, [['way', line(flat.map(at))], ['start', `M${x - 2.5} ${y}a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0Z`]]);
  }
}
