// Macht ein Bild vom laufenden Spiel, ohne ein Fenster zu öffnen.
//   node scripts/shot.mjs http://localhost:5181/ bild.png --size 390x844 --touch --wait 800 --click "[data-menu='school']" --eval "document.title" --key ArrowDown --wait 500
// --wait, --click, --eval, --key und --shot datei.png laufen in der angegebenen Reihenfolge. Am Ende entsteht immer das Bild aus dem zweiten Wert.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, out, ...rest] = process.argv.slice(2);
if (!url || !out) throw new Error('Aufruf: node scripts/shot.mjs <Adresse> <Bild.png> [--size BxH] [--touch] [Schritte …]');
let size = [1280, 720];
let touch = false;
const steps = [];
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === '--touch') touch = true;
  else if (rest[i] === '--size') size = rest[++i].split('x').map(Number);
  else if (/^--(wait|click|eval|key|shot)$/.test(rest[i])) steps.push([rest[i].slice(2), rest[++i]]);
  else throw new Error(`Unbekannt: ${rest[i]}`);
}

const browser = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(existsSync);
if (!browser) throw new Error('Weder Edge noch Chrome gefunden');

// Unter Last hält der Browser sein Profil manchmal zu lange fest. Der nächste Lauf räumt solche Reste weg.
for (const name of readdirSync(tmpdir())) {
  if (!name.startsWith('endanflug-shot-')) continue;
  const old = join(tmpdir(), name);
  try { if (Date.now() - statSync(old).mtimeMs > 600000) rmSync(old, { recursive: true, force: true }); } catch { /* noch in Gebrauch */ }
}
const profile = mkdtempSync(join(tmpdir(), 'endanflug-shot-'));
const child = spawn(browser, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--mute-audio', '--hide-scrollbars', ...(touch ? [] : ['--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2']), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
// Bleibt der Browser hängen, endet das Skript trotzdem.
const limit = 60000 + steps.reduce((sum, [kind, value]) => sum + (kind === 'wait' ? Number(value) : 0), 0);
setTimeout(() => {
  console.log('Abgebrochen: Der Browser antwortet nicht mehr.');
  child.kill();
  process.exit(1);
}, limit).unref();
try {
  const port = await new Promise((resolve, reject) => {
    let text = '';
    child.stderr.on('data', (d) => {
      const m = /ws:\/\/127\.0\.0\.1:(\d+)\//.exec((text += d));
      if (m) resolve(m[1]);
    });
    setTimeout(() => reject(new Error('Browser startet nicht')), 15000);
  });
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (socket.onopen = r));
  let id = 0;
  const open = new Map();
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) open.get(m.id)?.(m);
    else if (m.method === 'Runtime.exceptionThrown') {
      failed = true;
      console.log('FEHLER IM SPIEL:', m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    open.set(++id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });
  const shoot = async (file) => {
    const { result } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(file, Buffer.from(result.data, 'base64'));
    console.log('Bild:', file);
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 1, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url });
  await sleep(2500);
  for (const [kind, value] of steps) {
    if (kind === 'wait') await sleep(Number(value));
    if (kind === 'shot') await shoot(value);
    if (kind === 'key') for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, code: value, key: value === 'Space' ? ' ' : value });
    if (kind === 'click' || kind === 'eval') {
      const expression = kind === 'click' ? `(() => { const e = document.querySelector(${JSON.stringify(value)}); if (!e) return 'NICHT GEFUNDEN: ' + ${JSON.stringify(value)}; e.click(); return 'geklickt'; })()` : value;
      const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      console.log(kind, '→', result.exceptionDetails ? result.exceptionDetails.exception?.description : JSON.stringify(result.result.value));
    }
  }
  await shoot(out);
  await send('Browser.close');
} finally {
  // Erst wenn der Browser wirklich zu ist, gibt er sein Profil frei. Sonst bleiben je Bild gut 20 MB liegen.
  const closed = new Promise((r) => (child.exitCode !== null ? r() : child.once('exit', r)));
  await Promise.race([closed, sleep(3000)]);
  child.kill();
  for (let i = 0; i < 20 && existsSync(profile); i++) {
    try { rmSync(profile, { recursive: true, force: true }); } catch { await sleep(250); }
  }
  if (existsSync(profile)) console.error(`Nicht gelöscht: ${profile}`);
}
process.exit(failed ? 1 : 0);
