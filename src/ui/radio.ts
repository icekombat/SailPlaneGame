import './radio.css';
import { PREVIEW, type Sound } from '../audio/audio';
import type { AddResult } from '../audio/own-music';
import type { MusicChoice } from '../audio/settings';
import { placeSigns } from './base';

/** Sender im Radio, mit dem, was man dort hört */
export const STATIONS: ReadonlyArray<{ id: MusicChoice; name: string; text: string }> = [
  { id: 'calm', name: 'Ruhig', text: 'Weiche Flächen, einzelne Töne' },
  { id: 'acoustic', name: 'Akustisch', text: 'Gezupfte Gitarre und Klavier' },
  { id: 'electronic', name: 'Elektronisch', text: 'Sanfter Puls und warmer Bass' },
  { id: 'own', name: 'Eigene Musik', text: 'Dateien von deinem Gerät' },
  { id: 'off', name: 'Aus', text: 'Nur Geräusche und Vario' },
];

export const stationName = (id: MusicChoice): string => STATIONS.find((s) => s.id === id)!.name;

const PAGE = `
  <div class="sheet">
    <header><h2 id="radio-title">Radio</h2><button type="button" class="done" data-act="close">Fertig</button></header>
    <div class="stations" role="group" aria-label="Musik wählen"></div>
    <p class="status" role="status"></p>
    <label class="slider"><span>Musik</span><input type="range" min="0" max="100" step="5" data-level="music" /><output></output></label>
    <label class="slider"><span>Geräusche</span><input type="range" min="0" max="100" step="5" data-level="effects" /><output></output></label>
    <p>Das Vario, der Ton für Steigen und Sinken, bleibt auch bei leisen Geräuschen hörbar. Die Musik folgt der Uhrzeit: Abends wird sie ruhiger.</p>
    <section class="own" aria-labelledby="radio-own">
      <h3 id="radio-own">Eigene Musik</h3>
      <p>Deine Dateien bleiben auf diesem Gerät in deinem Browser. Nichts wird hochgeladen.</p>
      <label class="file"><input type="file" accept="audio/*" multiple />Dateien wählen</label>
      <p class="error" role="alert"></p>
      <ul aria-label="Deine Titel"></ul>
      <div class="tools">
        <label class="check"><input type="checkbox" data-act="shuffle" />Gemischt abspielen</label>
        <button type="button" data-act="next">Nächster Titel</button>
      </div>
    </section>
  </div>`;

const megabytes = (bytes: number) => `${(bytes / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
const listed = (names: string[]) => names.map((n) => `„${n}“`).join(', ');

/** Was beim Hinzufügen schiefging, in freundlichen Worten */
export function addReport({ broken, full, temporary, added }: AddResult): string {
  const out: string[] = [];
  if (broken.length) out.push(`Das konnte dein Browser nicht abspielen: ${listed(broken)}. MP3 oder M4A klappen fast immer.`);
  if (full.length) out.push(`Kein Platz mehr für ${listed(full)}. Entferne einen Titel oder schaffe Speicher auf dem Gerät.`);
  if (temporary && added) out.push('Dein Browser lässt nichts speichern, etwa im privaten Fenster. Die Titel bleiben nur, bis du die Seite schließt.');
  return out.join(' ');
}

/** Baut das Radio und hängt es an alle Knöpfe mit `data-radio`. */
export function initRadio(sound: Sound): void {
  const dialog = document.createElement('dialog');
  dialog.id = 'radio';
  dialog.setAttribute('aria-labelledby', 'radio-title');
  dialog.innerHTML = PAGE;
  document.body.append(dialog);
  const find = <T extends Element = HTMLElement>(selector: string) => dialog.querySelector(selector) as unknown as T;
  const stations = find('.stations');
  const status = find('.status');
  const error = find('.error');
  const list = find('ul');
  const next = find<HTMLButtonElement>("[data-act='next']");
  const shuffle = find<HTMLInputElement>("[data-act='shuffle']");
  const { own, settings } = sound;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const say = (text: string): void => {
    status.textContent = text;
  };

  for (const station of STATIONS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.station = station.id;
    button.innerHTML = `<b>${station.name}</b><small>${station.text}</small>`;
    stations.append(button);
  }

  function showSign(): void {
    const info = document.getElementById('radio-info');
    if (info) info.textContent = stationName(settings.choice);
    placeSigns();
  }

  function showStations(): void {
    for (const b of stations.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.station === settings.choice));
  }

  function showTracks(): void {
    list.replaceChildren(
      ...own.library.tracks.map((track) => {
        const item = document.createElement('li');
        const play = document.createElement('button');
        play.type = 'button';
        play.dataset.play = String(track.id);
        play.textContent = `${track.name} (${own.broken.has(track.id) ? 'lässt sich nicht abspielen' : megabytes(track.size)})`;
        if (own.playing?.id === track.id && settings.choice === 'own') play.setAttribute('aria-current', 'true');
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.dataset.remove = String(track.id);
        remove.textContent = '✕';
        remove.setAttribute('aria-label', `${track.name} entfernen`);
        item.append(play, remove);
        return item;
      }),
    );
    next.disabled = own.library.tracks.length < 2 || settings.choice !== 'own';
  }

  function preview(): void {
    clearTimeout(timer);
    sound.playPreview();
    if (settings.choice === 'off') return say('Die Musik ist aus.');
    if (sound.muted) return say('Der Ton ist aus. Mit der Taste M schaltest du ihn wieder ein.');
    say(`Hörprobe: ${stationName(settings.choice)}`);
    timer = setTimeout(() => say(''), PREVIEW * 1000);
  }

  function choose(choice: MusicChoice): void {
    if (choice === 'own' && !own.library.tracks.length) {
      find<HTMLInputElement>("input[type='file']").focus();
      return say('Wähle zuerst unten eine oder mehrere Dateien.');
    }
    sound.set({ choice });
    showStations();
    showTracks();
    showSign();
    preview();
  }

  function open(): void {
    for (const input of dialog.querySelectorAll<HTMLInputElement>('[data-level]')) {
      input.value = String(Math.round(settings[input.dataset.level as 'music' | 'effects'] * 100));
      input.nextElementSibling!.textContent = `${input.value} %`;
    }
    shuffle.checked = settings.shuffle;
    error.textContent = '';
    say('');
    showStations();
    showTracks();
    dialog.showModal();
    find<HTMLElement>(`[data-station='${settings.choice}']`).focus();
  }

  dialog.addEventListener('click', (e) => {
    // Ein Klick neben das Radio schließt es.
    if (e.target === dialog) return dialog.close();
    const button = (e.target as Element).closest('button');
    if (!button) return;
    const { station, play, remove, act } = button.dataset;
    if (station) choose(station as MusicChoice);
    else if (play) {
      sound.stopPreview();
      if (settings.choice !== 'own') sound.set({ choice: 'own' });
      own.choose(Number(play));
      showStations();
      showTracks();
      showSign();
      // Wie bei den Sendern: hörbar auch aus der Pause heraus
      preview();
    } else if (remove) {
      void own.library.remove(Number(remove)).then(() => {
        own.broken.delete(Number(remove));
        own.reorder();
        if (!own.library.tracks.length && settings.choice === 'own') {
          sound.set({ choice: 'calm' });
          showStations();
          showSign();
          say('Keine eigenen Titel mehr, es läuft wieder „Ruhig“.');
        }
        showTracks();
      });
    } else if (act === 'next') own.next();
    else if (act === 'close') dialog.close();
  });

  dialog.addEventListener('input', (e) => {
    const input = e.target as HTMLInputElement;
    const which = input.dataset.level as 'music' | 'effects' | undefined;
    if (!which) return;
    input.nextElementSibling!.textContent = `${input.value} %`;
    sound.set({ [which]: Number(input.value) / 100 });
  });

  dialog.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    if (input === shuffle) return sound.set({ shuffle: shuffle.checked });
    if (input.type !== 'file' || !input.files?.length) return;
    const files = [...input.files];
    input.value = '';
    error.textContent = '';
    say('Dateien werden geprüft …');
    void own.library.add(files).then((result) => {
      own.reorder();
      error.textContent = addReport(result);
      say(result.added ? `${result.added === 1 ? 'Ein Titel' : `${result.added} Titel`} hinzugefügt.` : '');
      showTracks();
      if (result.added && settings.choice !== 'own') choose('own');
    });
  });

  dialog.addEventListener('close', () => {
    clearTimeout(timer);
    sound.stopPreview();
  });
  // Im Radio gehören alle Tasten dem Radio, sonst würde die Leertaste losfliegen oder die Pause beenden.
  dialog.addEventListener('keydown', (e) => e.stopPropagation());

  for (const opener of document.querySelectorAll<HTMLElement>('[data-radio]')) {
    opener.addEventListener('click', open);
    opener.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
    });
  }
  own.onchange = () => {
    if (dialog.open) showTracks();
  };
  void own.library.load().then(() => {
    own.reorder();
    showSign();
    if (dialog.open) showTracks();
  });
  showSign();
}
