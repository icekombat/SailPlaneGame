import './style.css';
import { Sound } from './audio/audio';
import { isWeather } from './air/weather';
import { TUNING } from './config/tuning';
import { Game } from './core/game';
import { NO_CONTROLS } from './core/state';
import { Input } from './input/input';
import { Renderer } from './render/renderer';
import { Hud } from './ui/hud';
import { hideResult, showPause, showResult, showTitle } from './ui/screens';

const input = new Input(document.body);
const renderer = new Renderer(document.getElementById('view') as HTMLCanvasElement);
const sound = new Sound();
const hud = new Hud();

/** Mit ?seed=123 lässt sich dieselbe Strecke immer wieder fliegen. */
const seedParam = new URLSearchParams(location.search).get('seed');
const fixedSeed = seedParam !== null && /^\d+$/.test(seedParam) ? Number(seedParam) : null;
/** ?weather=blue, windy, showers oder cumulus erzwingt eine Wetterlage. */
const weatherParam = new URLSearchParams(location.search).get('weather');
let game!: Game;
let paused = false;
let rest = 0;

function newGame(): void {
  game = new Game(fixedSeed ?? Math.floor(Math.random() * 1e9), isWeather(weatherParam) ? weatherParam : undefined);
  renderer.attach(game);
  sound.attach(game);
  hud.attach(game);
  game.events.on('finished', ({ result }) => {
    showResult(result);
    input.clear();
  });
  rest = 0;
  if (import.meta.env.DEV) Object.assign(window, { game, renderer });
}

function setPaused(on: boolean): void {
  paused = on && game.state.phase !== 'ready' && game.state.phase !== 'finished';
  showPause(paused);
}

function begin(): void {
  showTitle(false, game.state.weather);
  hideResult();
  setPaused(false);
  if (game.state.phase !== 'ready') newGame();
  game.start();
  input.clear();
}

/** Tasten, die nicht zum Fliegen gehören. */
function handleMenuKeys(): void {
  if (input.take('mute')) hud.toast(sound.toggleMute() ? 'Ton aus' : 'Ton an', 'good');
  const { phase } = game.state;
  if (input.take('restart') && phase !== 'ready') begin();
  if (input.take('pause')) setPaused(!paused);
  if (paused || phase === 'ready' || phase === 'finished') {
    if (input.take('action')) paused ? setPaused(false) : begin();
  }
}

let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  // Zuerst einplanen: ein Fehler in einem Bild darf das Spiel nicht anhalten.
  requestAnimationFrame(frame);
  handleMenuKeys();
  if (!paused) {
    rest += dt;
    if (rest >= TUNING.step) {
      let controls = input.controls();
      while (rest >= TUNING.step) {
        renderer.remember();
        game.step(controls);
        controls = { ...controls, action: NO_CONTROLS.action, exit: NO_CONTROLS.exit };
        rest -= TUNING.step;
      }
    }
  }
  renderer.draw(paused ? 0 : dt, rest / TUNING.step);
  sound.update(game, dt, !paused);
  hud.update(game, dt);
}

// Safari gibt den Ton nur direkt in der Eingabe selbst frei.
for (const type of ['pointerup', 'keydown'] as const) addEventListener(type, () => sound.unlock());

addEventListener('blur', () => setPaused(true));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    setPaused(true);
    sound.update(game, 0, false);
  }
});

document.getElementById('boot')?.remove();
newGame();
showTitle(true, game.state.weather);
requestAnimationFrame(frame);
