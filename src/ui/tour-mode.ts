import type { Level } from '../config/levels';
import { REGIONS } from '../config/regions';
import { Game } from '../core/game';
import type { Badge, BadgeId } from '../meta/badges';
import { load, save } from '../meta/storage';
import { keepTrip, parseSave, type TourSave } from '../tour/save';
import { isStageId, routeOf, type StageId } from '../tour/stages';
import { abort, canFly, choose, isBetter, isDone, land, newTrip, nextMorning, pass, score, SWIFT_DAYS, takeOff, tripGame, type Arrival, type LandingReport, type Trip } from '../tour/trip';
import { showScreen } from './screens';
import { fillTourButton, showStage, showTour, StageHud } from './tour';

const KEY = 'sailplane.tour';

export interface TourHost {
  /** Stufe aus dem Titel, gilt für neue Reisen */
  level(): Level;
  toast(text: string, tone: string, seconds?: number): void;
  /** Im letzten Flug neu verdient */
  badges(): Badge[];
  award(id: BadgeId): void;
  /** Meldet die sichtbare Seite, null im Flug, und schließt auf Wunsch ein anderes Spiel an. */
  page(name: 'tour' | 'tour-stage' | null, game?: Game, level?: Level): void;
}

/** Verbindet die Reise mit Speicher und Oberfläche. Die Regeln stehen in src/tour. */
export class TourMode {
  /** Auch noch beim Ausrollen, bis der Zwischenstand erscheint */
  flying = false;
  private store: TourSave = parseSave(load(KEY));
  private report: LandingReport | null = null;
  /** Etappenziele, die schon im Flug erreicht wurden */
  private arrivals: Arrival[] = [];
  /** Die offene Seite nach einem Flug, sonst die Karte */
  private staged = false;
  /** Geschaffte Etappen, dauerhaft gespeichert, als Aufkleber am Anhänger */
  get earnedStages(): readonly StageId[] {
    return this.store.earned;
  }
  private hud: StageHud | null = null;
  /** Was die Leertaste auf der Seite auslöst */
  private primary = 'tour:new';

  constructor(private readonly host: TourHost) {}

  private keep(trip: Trip | null): void {
    this.store = keepTrip(this.store, trip);
    save(KEY, this.store);
  }

  /** Für den Titel */
  fillButton(): void {
    this.clearHud();
    fillTourButton(this.store.trip);
  }

  /** Die Anzeige bleibt nach der Landung stehen, bis ein anderes Spiel dahinter liegt. */
  private clearHud(): void {
    this.hud?.remove();
    this.hud = null;
  }

  open(asking = false): void {
    this.clearHud();
    let interrupted = false;
    const { trip } = this.store;
    if (trip && trip.flight !== null) {
      // Die Seite wurde mitten im Flug geschlossen oder neu geladen.
      this.settle(abort(trip));
      interrupted = true;
    }
    this.show(asking, interrupted);
  }

  private show(asking = false, interrupted = false): void {
    this.staged = false;
    const { trip, best } = this.store;
    const backdrop = trip && !isDone(trip) ? tripGame(trip) : new Game(1, 'cumulus', undefined, REGIONS[routeOf(trip?.way)[trip ? trip.log.length - 1 : 0].region]);
    const level = trip && !isDone(trip) ? trip.level : this.host.level();
    this.host.page('tour', backdrop, level);
    this.primary = showTour({ trip, level, best: best[trip?.level ?? level] ?? null, asking, interrupted });
  }

  /** Leertaste */
  go(): void {
    this.choose(this.primary);
  }

  choose(choice: string): void {
    const { trip } = this.store;
    const running = trip !== null && !isDone(trip);
    switch (choice) {
      case 'tour:new':
        // Eine laufende Reise geht nur nach Rückfrage verloren.
        if (running) return this.open(true);
        return this.begin();
      case 'tour:replace': return this.begin();
      case 'tour:map': return this.open();
      case 'tour:fly': return running && canFly(trip) ? this.fly(trip) : this.open();
      case 'tour:wait':
        if (running && trip.flight === null) this.keep(nextMorning(trip));
        return this.open();
    }
    const way = choice.slice('tour:way:'.length);
    if (choice.startsWith('tour:way:') && running && isStageId(way)) this.pickWay(trip, way);
  }

  /** Wählt einen Weg und zeichnet die offene Seite neu, mit dem Fokus auf der Wahl. */
  private pickWay(trip: Trip, id: StageId): void {
    this.keep(choose(trip, id));
    if (this.staged) this.showStagePage();
    else this.show();
    document.querySelector<HTMLElement>(`#${this.staged ? 'tour-stage' : 'tour'} [data-menu='tour:way:${id}']`)?.focus({ preventScroll: true });
  }

  private begin(): void {
    this.keep(newTrip(Math.floor(Math.random() * 1e9), this.host.level()));
    this.open();
  }

  private fly(from: Trip): void {
    showScreen(null);
    const game = tripGame(from);
    this.flying = true;
    this.report = null;
    this.arrivals = [];
    this.host.page(null, game, from.level);
    this.hud = new StageHud(game, from);
    this.keep(takeOff(from));
    game.events.on('airfieldPassed', ({ count }) => {
      const { trip, arrivals } = pass(this.store.trip!, count, game.state.hour);
      this.keep(trip);
      this.arrivals.push(...arrivals);
      this.celebrate(trip);
      this.host.toast(this.hud!.passed(count, trip, arrivals), 'good', arrivals.length ? 4.5 : 2.4);
    });
    // Schon beim Aufsetzen speichern: Danach ändert auch ein Neuladen nichts mehr.
    game.events.on('touchdown', ({ result }) => this.settle(land(this.store.trip!, game, result)));
    game.events.on('finished', () => this.end());
    game.start(from.time);
    this.host.toast(this.hud.welcome(), 'good', 3);
  }

  private settle({ trip, report }: { trip: Trip; report: LandingReport }): void {
    this.report = report;
    this.keep(trip);
    this.celebrate(trip);
  }

  /** Abzeichen und Bestwert, sobald die Reise geschafft ist, auch schon im Flug */
  private celebrate(trip: Trip): void {
    if (!isDone(trip)) return;
    const total = score(trip);
    this.host.award('journey');
    if (total.days <= SWIFT_DAYS) this.host.award('swift');
    if (!isBetter(total, this.store.best[trip.level])) return;
    this.store = { ...this.store, best: { ...this.store.best, [trip.level]: total } };
    save(KEY, this.store);
  }

  /** „Flug beenden“ in der Pause */
  abort(): void {
    if (!this.report) this.settle(abort(this.store.trip!));
    this.end();
  }

  private end(): void {
    this.flying = false;
    this.host.page('tour-stage');
    this.showStagePage();
  }

  private showStagePage(): void {
    this.staged = true;
    this.primary = showStage(this.store.trip!, this.report!, [...this.arrivals, ...this.report!.arrivals], this.host.badges());
  }

  /** Nach der gewöhnlichen Anzeige aufrufen. */
  updateHud(): void {
    this.hud?.update();
  }
}
