import { REGION_IDS } from '../config/regions';
import type { Level } from '../config/levels';
import type { Game } from '../core/game';
import type { RunResult } from '../core/state';
import { distanceKm } from '../scoring/scoring';
import { SWIFT_DAYS } from '../tour/trip';
import { ridgeAt, type Ridge } from '../world/ridges';

export const BADGES = [
  // Eines je Kapitel der Flugschule. `school` gab es schon, als sie nur die Aufwinde kannte.
  { id: 'gliding', name: 'Ohne Motor', text: 'In der Flugschule lernen, warum das ohne Motor fliegt.' },
  { id: 'glider', name: 'Flugzeugkenner', text: 'In der Flugschule alles über das Flugzeug lernen.' },
  { id: 'school', name: 'Aufwindnase', text: 'In der Flugschule alle Arten von Aufwind finden.' },
  { id: 'touchdown', name: 'Platzreife', text: 'In der Flugschule landen lernen.' },
  { id: 'homing', name: 'Heimwärts', text: 'In der Flugschule den Endanflug lernen.' },
  { id: 'airfield', name: 'Heimgebracht', text: 'Auf einem Platz hinter dem Start landen.' },
  { id: 'soft', name: 'Samtpfote', text: 'Ganz weich aufsetzen.' },
  { id: 'centring', name: 'Feines Gehör', text: 'Dreimal hintereinander perfekt zentrieren.' },
  { id: 'ridge', name: 'Hangflieger', text: 'Einen ganzen Höhenrücken unter 300 m über dem Boden abfliegen.' },
  { id: 'rescue', name: 'Gerettet', text: 'Aus weniger als 150 m über dem Boden wieder über 800 m steigen.' },
  { id: 'distance', name: 'Streckenflieger', text: 'In einem Flug 50 km weit kommen.' },
  { id: 'late', name: 'Letztes Licht', text: 'Nach 20 Uhr heil landen.' },
  { id: 'pro', name: 'Mit den Ohren', text: 'In der Stufe „Nach Gehör“ auf einem Platz landen.' },
  { id: 'blue', name: 'Blauflieger', text: 'Bei Blauthermik auf einem Platz landen.' },
  { id: 'windy', name: 'Sturmvogel', text: 'Bei starkem Wind auf einem Platz landen.' },
  { id: 'showers', name: 'Regenflieger', text: 'Bei Schauern auf einem Platz landen.' },
  { id: 'kueste', name: 'Seewind', text: 'An der Nordseeküste auf einem Platz landen.' },
  { id: 'seen', name: 'Seenflieger', text: 'In der Seenplatte auf einem Platz landen.' },
  { id: 'heide', name: 'Heideflieger', text: 'In der Lüneburger Heide auf einem Platz landen.' },
  { id: 'brandenburg', name: 'Kiefern und Sand', text: 'In Brandenburg auf einem Platz landen.' },
  { id: 'teuto', name: 'Hermannsflug', text: 'Im Teutoburger Wald auf einem Platz landen.' },
  { id: 'harz', name: 'Hexentanz', text: 'Im Harz auf einem Platz landen.' },
  { id: 'sachsen', name: 'Felsenflieger', text: 'In der Sächsischen Schweiz auf einem Platz landen.' },
  { id: 'thueringen', name: 'Rennsteigläufer', text: 'Im Thüringer Wald auf einem Platz landen.' },
  { id: 'rhoen', name: 'Wasserkuppe', text: 'In der Rhön auf einem Platz landen.' },
  { id: 'eifel', name: 'Vulkanflieger', text: 'In der Vulkaneifel auf einem Platz landen.' },
  { id: 'bayerwald', name: 'Waldmeer', text: 'Im Bayerischen Wald auf einem Platz landen.' },
  { id: 'alb', name: 'Traufsegler', text: 'Auf der Schwäbischen Alb auf einem Platz landen.' },
  { id: 'schwarzwald', name: 'Über den Tannen', text: 'Im Schwarzwald auf einem Platz landen.' },
  { id: 'alpen', name: 'Gipfelstürmer', text: 'In den Alpen auf einem Platz landen.' },
  { id: 'sights', name: 'Reiselustig', text: 'Alle drei Wahrzeichen einer Region überfliegen.' },
  { id: 'atlas', name: 'Deutschlandreise', text: 'Alle 42 Wahrzeichen überfliegen.' },
  { id: 'tour', name: 'Von der Küste zu den Alpen', text: 'In allen vierzehn Regionen auf einem Platz landen.' },
  { id: 'journey', name: 'Deutschlandflieger', text: 'Den Deutschlandflug von der Nordsee bis zu den Alpen schaffen.' },
  { id: 'swift', name: 'Rückenwind', text: `Den Deutschlandflug in höchstens ${SWIFT_DAYS} Tagen schaffen.` },
] as const;

export type Badge = (typeof BADGES)[number];
export type BadgeId = Badge['id'];

/** Wer in jeder Region an einem Platz gelandet ist, hat ganz Deutschland beflogen. */
export const tourDone = (earned: ReadonlySet<string>) => REGION_IDS.every((id) => earned.has(id));

/** Schaut einem Flug zu und meldet jedes verdiente Abzeichen einmal. */
export class BadgeWatcher {
  private readonly earned = new Set<BadgeId>();
  private perfectTaps = 0;
  private wasLow = false;
  private ridge: Ridge | null = null;
  private lastX: number;

  constructor(private readonly game: Game, private readonly level: Level, private readonly onEarn: (id: BadgeId) => void) {
    this.lastX = game.state.glider.x;
    game.events.on('tap', ({ quality }) => {
      // „Zentriert“ heißt nur, dass es nichts mehr zu verbessern gab.
      if (quality === 'centred') return;
      this.perfectTaps = quality === 'perfect' ? this.perfectTaps + 1 : 0;
      if (this.perfectTaps >= 3) this.earn('centring');
    });
    game.events.on('touchdown', ({ result }) => this.landed(result));
  }

  /** Nach jedem Simulationsschritt aufrufen. */
  step(): void {
    const { state: s, world } = this.game;
    if (s.phase !== 'flying' && s.phase !== 'circling') return;
    const { x, alt } = s.glider;
    const agl = alt - world.heightAt(x);

    if (distanceKm(x) >= 50) this.earn('distance');
    if (agl < 150) this.wasLow = true;
    if (this.wasLow && agl > 800) this.earn('rescue');
    this.followRidge(x, agl);
    this.lastX = x;
  }

  private followRidge(x: number, agl: number): void {
    const here = ridgeAt(this.game.world, x);
    if (here && this.lastX < here.from) this.ridge = here;
    if (!this.ridge) return;
    if (x > this.ridge.to) this.earn('ridge');
    if (!here || agl >= 300) this.ridge = null;
  }

  private landed(result: RunResult): void {
    if (result.kind === 'crash') return;
    if (result.soft) this.earn('soft');
    if (result.hour >= 20) this.earn('late');
    // Am Startplatz gibt es keinen Bonus, dort zählt eine Landung nicht.
    if (result.kind !== 'airfield' || result.multiplier <= 1) return;
    this.earn('airfield');
    this.earn(this.game.world.regionAt(this.game.state.glider.x).id);
    if (this.level === 'pro') this.earn('pro');
    const { weather } = this.game.state;
    if (weather !== 'cumulus') this.earn(weather);
  }

  private earn(id: BadgeId): void {
    if (this.earned.has(id)) return;
    this.earned.add(id);
    this.onEarn(id);
  }
}
