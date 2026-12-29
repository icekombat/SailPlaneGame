import { weatherFor, type WeatherKind } from '../air/weather';
import type { Level } from '../config/levels';
import type { PlaneChoice } from '../config/planes';
import { REGION_IDS, type RegionId } from '../config/regions';
import { TUNING } from '../config/tuning';
import type { Game } from '../core/game';
import { NO_CONTROLS, type RunResult } from '../core/state';
import { COLORS, type LobbyState, type PlayerInfo, type Refusal } from '../net/protocol';
import { poseOf, POSES_PER_SECOND, Remote } from '../net/remote';
import { landed, Race } from '../race/race';
import { Connection } from './connection';

/** Alles, was für alle in der Runde gleich ist */
export interface OnlineRoute {
  seed: number;
  region: RegionId;
  weather: WeatherKind;
  level: Level;
  plane: PlaneChoice;
}

export interface Hooks {
  /** Neuer Stand der Lobby, auch während des Flugs */
  changed(): void;
  /** Eine Runde beginnt. Muss mit `seat` das Rennen aufbauen. */
  begin(route: OnlineRoute): void;
  /** Der eigene Flug ist ohne Wertung vorbei. */
  dropped(): void;
  ended(why: Refusal | 'lost'): void;
  toast(text: string, good: boolean): void;
}

/** Ab diesem Rückstand wird ohne Eingaben aufgeholt, etwa nachdem das Handy gesperrt war. */
const BEHIND = 0.5;
/** So viel Flugzeit holt ein Bild höchstens auf. */
const CATCH_UP = 60;

/** Verbindet Lobby und Rennen: gemeinsamer Start, gemeinsame Uhr, Lagen und Wertungen. */
export class OnlineSession {
  readonly connection: Connection;
  race: Race | null = null;
  up = false;
  stranded = false;
  private remotes = new Map<number, Remote>();
  private round = 0;
  private startAt = 0;
  private sentAt = 0;
  private result: RunResult | null = null;

  constructor(code: string, name: string, create: boolean, private readonly hooks: Hooks) {
    this.connection = new Connection(code, name, create, () => (this.race && !this.result ? this.round : undefined), {
      lobby: (state) => this.update(state),
      pose: (id, round, pose) => {
        if (round === this.round) this.remotes.get(id)?.receive(pose);
      },
      link: (up) => {
        if (this.up && !up && this.race) hooks.toast('Verbindung weg, ich verbinde neu …', false);
        if (!this.up && up && this.race) hooks.toast('Wieder verbunden', true);
        this.up = up;
        hooks.changed();
      },
      end: (why) => hooks.ended(why),
    });
  }

  get lobby(): LobbyState | null {
    return this.connection.lobby;
  }
  get me(): PlayerInfo | undefined {
    return this.lobby?.players.find((p) => p.id === this.connection.id);
  }

  private update(state: LobbyState): void {
    const me = this.me;
    const { round } = state;
    if (state.phase === 'flight' && round && round.number !== this.round && me?.flying && !me.out && !me.score) {
      this.round = round.number;
      this.startAt = round.startAt;
      this.result = null;
      const { region, weather, level, plane } = round.settings;
      this.hooks.begin({
        seed: round.seed, level, plane,
        region: region === 'any' ? REGION_IDS[round.seed % REGION_IDS.length] : region,
        weather: weather === 'any' ? weatherFor(round.seed) : weather,
      });
    }
    if (this.race && round?.number === this.round) this.settle(state);
    this.hooks.changed();
  }

  /** Setzt den Spieler und alle anderen an den Start. `create` baut dieselbe Strecke noch einmal. */
  seat(mine: Game, create: () => Game): Race {
    const players = this.lobby!.players.filter((p) => p.flying);
    this.remotes = new Map();
    const others = players.filter((p) => p.id !== this.connection.id).map((p) => {
      const remote = new Remote(create());
      this.remotes.set(p.id, remote);
      return { name: p.name, style: '', color: COLORS[p.color % COLORS.length], game: remote.game, advance: (time: number) => remote.advance(time), presence: () => remote.presence };
    });
    this.race = new Race([{ name: 'Du', style: '', color: COLORS[(this.me?.color ?? 0) % COLORS.length], game: mine, advance: null }, ...others], true);
    return this.race;
  }

  private settle(state: LobbyState): void {
    for (const [id, remote] of this.remotes) {
      const p = state.players.find((one) => one.id === id);
      const racer = this.race!.racers.find((r) => r.game === remote.game)!;
      if (landed(racer) && racer.game.state.result) continue;
      if (p?.score) {
        remote.settle(p.score);
        this.hooks.toast(p.score.kind === 'crash' ? `${p.name} hatte Bruch` : `${p.name} ist gelandet`, p.score.kind !== 'crash');
      } else if (!p || p.out || state.phase !== 'flight') remote.settle(null);
    }
    const me = this.me;
    // Die Landung ging in einer Verbindungslücke verloren.
    if (this.result && state.phase === 'flight' && me && !me.score && !me.out) this.report();
    const mine = this.race!.racers[0].game;
    if (!this.result && (me?.out || state.phase !== 'flight') && mine.state.phase !== 'finished') {
      mine.halt();
      this.hooks.dropped();
    }
  }

  /** Meldet die eigene Landung. */
  finish(result: RunResult): void {
    this.result = result;
    this.connection.pose(this.round, poseOf(this.race!.racers[0].game));
    this.report();
  }

  private report(): void {
    const { kind, km, points, surface, soft } = this.result!;
    this.connection.finish(this.round, { kind, km, points, surface, soft });
  }

  /** Der Server ist weg. Der eigene Flug geht zu Ende, von den anderen kommt nichts mehr. */
  strand(): void {
    this.stranded = true;
    for (const remote of this.remotes.values()) if (!remote.game.state.result) remote.settle(null);
  }

  /** Eigenen Flug aufgeben, die anderen fliegen weiter. */
  quit(): void {
    if (this.race && !this.result) this.connection.quit(this.round);
    this.race = null;
  }

  /** Sekunden bis zum Start, danach 0 oder weniger */
  get countdown(): number {
    return this.race ? (this.startAt - this.connection.now) / 1000 : 0;
  }

  /**
   * Wie viele Sekunden das Rennen gerade hinter der gemeinsamen Uhr liegt.
   * Größere Rückstände fliegt es hier schon ohne Eingaben ab.
   */
  due(): number {
    const { race } = this;
    const time = -this.countdown;
    if (!race || time < 0) return 0;
    const mine = race.racers[0].game;
    if (mine.state.phase === 'ready') race.start();
    if (time - race.time > BEHIND)
      for (let i = 0; i < CATCH_UP / TUNING.step && time - race.time > TUNING.step; i++) race.step(NO_CONTROLS);
    const now = performance.now();
    if (!this.result && now - this.sentAt > 1000 / POSES_PER_SECOND) {
      this.sentAt = now;
      this.connection.pose(this.round, poseOf(mine));
    }
    return time - race.time;
  }

  leave(): void {
    this.race = null;
    this.connection.leave();
  }
}
