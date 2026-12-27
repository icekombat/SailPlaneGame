import type { RegionId } from './regions';

/** Ein bekannter Ort, den man unterwegs überfliegt. */
export interface Sight {
  id: SightId;
  name: string;
  /** Ein kurzer Satz beim Überfliegen */
  text: string;
  /** Oben auf dem Berg oder unten im Land */
  place: 'summit' | 'ground';
  /** Höhe im Bild, 1 = ein Haus. Wahrzeichen sind größer als in echt, damit man sie erkennt. */
  size: number;
}

export type SightId =
  | 'westerhever' | 'kugelbake' | 'pfahlbauten'
  | 'schwerin' | 'eichen' | 'treptowerTor'
  | 'kran' | 'celle' | 'hebewerk'
  | 'sanssouci' | 'rabenstein' | 'tropen'
  | 'hermann' | 'sparrenburg' | 'externsteine'
  | 'brocken' | 'wernigerode' | 'stabkirche'
  | 'koenigstein' | 'barbarine' | 'bastei'
  | 'wartburg' | 'inselsberg' | 'schneekopf'
  | 'arber' | 'lusen' | 'baumei'
  | 'radom' | 'fliegerdenkmal' | 'fulda'
  | 'nuerburg' | 'laach' | 'eltz'
  | 'hohenzollern' | 'lichtenstein' | 'ulm'
  | 'feldberg' | 'stblasien' | 'kuckucksuhr'
  | 'neuschwanstein' | 'bartholomae' | 'schanze';

const ground = (id: SightId, size: number, name: string, text: string): Sight => ({ id, name, text, size, place: 'ground' });
const summit = (id: SightId, size: number, name: string, text: string): Sight => ({ id, name, text, size, place: 'summit' });

export const SIGHTS: Record<RegionId, readonly [Sight, Sight, Sight]> = {
  kueste: [
    ground('westerhever', 4.4, 'Leuchtturm Westerheversand', 'Seit 1908 weist er Schiffen vor Eiderstedt den Weg.'),
    ground('kugelbake', 3.2, 'Kugelbake', 'Das hölzerne Seezeichen ist das Wahrzeichen von Cuxhaven.'),
    ground('pfahlbauten', 2.3, 'Pfahlbauten von St. Peter-Ording', 'Bei Sturmflut steht das Meer unter den Häusern.'),
  ],
  seen: [
    ground('schwerin', 4, 'Schweriner Schloss', 'Es steht auf einer Insel und ist heute Sitz des Landtags.'),
    ground('eichen', 2.8, 'Ivenacker Eichen', 'Die älteste ist rund tausend Jahre alt.'),
    ground('treptowerTor', 3.4, 'Treptower Tor', 'Eines der vier Stadttore von Neubrandenburg.'),
  ],
  heide: [
    ground('celle', 3, 'Celler Schloss', 'Hier residierten die Herzöge von Braunschweig-Lüneburg.'),
    ground('kran', 2.8, 'Alter Kran in Lüneburg', 'Im alten Hafen wurde früher das Salz der Stadt verladen.'),
    ground('hebewerk', 3.4, 'Schiffshebewerk Scharnebeck', 'Ein Aufzug für Schiffe, 38 Meter hoch.'),
  ],
  brandenburg: [
    ground('sanssouci', 2.4, 'Schloss Sanssouci', 'Friedrich der Große ließ es auf einem Weinberg in Potsdam bauen.'),
    ground('rabenstein', 3.2, 'Burg Rabenstein', 'Die Burg im Fläming steht über dem Dorf Raben.'),
    ground('tropen', 2.8, 'Tropical Islands', 'Die Halle wurde für Luftschiffe gebaut, heute badet man darin.'),
  ],
  teuto: [
    summit('hermann', 3.6, 'Hermannsdenkmal', 'Mit Sockel ist es über 53 Meter hoch.'),
    summit('sparrenburg', 3, 'Sparrenburg', 'Die Burg wacht über Bielefeld.'),
    ground('externsteine', 3, 'Externsteine', 'Eine Felsreihe aus Sandstein mitten im Wald.'),
  ],
  harz: [
    summit('brocken', 3.2, 'Brocken', 'Mit 1141 Metern ist er der höchste Berg im Norden Deutschlands.'),
    ground('wernigerode', 3, 'Rathaus Wernigerode', 'Das Fachwerkhaus mit den zwei spitzen Türmen steht am Marktplatz.'),
    ground('stabkirche', 3, 'Stabkirche Hahnenklee', 'Ihre Vorbilder stehen in Norwegen.'),
  ],
  sachsen: [
    summit('koenigstein', 2.6, 'Festung Königstein', 'Eine der größten Bergfestungen Europas.'),
    ground('bastei', 3.6, 'Basteibrücke', 'Sie verbindet die Felsen fast 200 Meter über der Elbe.'),
    summit('barbarine', 3.4, 'Barbarine', 'Die Felsnadel am Pfaffenstein ist 43 Meter hoch.'),
  ],
  thueringen: [
    ground('wartburg', 4, 'Wartburg', 'Hier übersetzte Martin Luther das Neue Testament ins Deutsche.'),
    summit('inselsberg', 3.4, 'Großer Inselsberg', '916 Meter hoch, direkt am Rennsteig und voller Sendemasten.'),
    summit('schneekopf', 3, 'Turm auf dem Schneekopf', 'Der Gipfel liegt auf 978 Metern, am Turm kann man klettern.'),
  ],
  rhoen: [
    summit('radom', 2.4, 'Radom auf der Wasserkuppe', 'Der Berg gilt als Wiege des Segelflugs.'),
    ground('fulda', 3.6, 'Dom zu Fulda', 'Hier liegt der heilige Bonifatius begraben.'),
    summit('fliegerdenkmal', 2.6, 'Fliegerdenkmal', 'Der Adler auf der Wasserkuppe erinnert seit 1923 an gefallene Flieger.'),
  ],
  eifel: [
    summit('nuerburg', 3, 'Nürburg', 'Nach der Burg ist die Rennstrecke zu ihren Füßen benannt.'),
    ground('laach', 3.2, 'Kloster Maria Laach', 'Die Abtei liegt an einem See, den ein Vulkan hinterlassen hat.'),
    ground('eltz', 4, 'Burg Eltz', 'Sie gehört seit über 800 Jahren derselben Familie.'),
  ],
  bayerwald: [
    summit('arber', 3, 'Großer Arber', 'Rund 1456 Meter hoch. Die weißen Kuppeln schützen Radargeräte.'),
    summit('lusen', 3.2, 'Lusen', 'Sein Gipfel ist ein Meer aus großen Felsblöcken.'),
    ground('baumei', 3.6, 'Baum-Ei bei Neuschönau', 'Der Baumwipfelpfad führt auf diesen 44 Meter hohen Turm.'),
  ],
  alb: [
    summit('hohenzollern', 3.6, 'Burg Hohenzollern', 'Die Stammburg des preußischen Königshauses.'),
    ground('ulm', 5, 'Ulmer Münster', 'Sein Turm ist über 161 Meter hoch.'),
    summit('lichtenstein', 3.4, 'Schloss Lichtenstein', 'Es sitzt hoch über dem Echaztal auf einem Felsen.'),
  ],
  schwarzwald: [
    ground('kuckucksuhr', 2.8, 'Riesen-Kuckucksuhr bei Triberg', 'Eine Uhr, so groß wie ein Haus.'),
    summit('feldberg', 3.2, 'Feldbergturm', 'Er steht am Feldberg, dem höchsten Berg des Schwarzwalds.'),
    ground('stblasien', 3.2, 'Dom St. Blasien', 'Seine Kuppel gehört zu den größten Europas.'),
  ],
  alpen: [
    ground('neuschwanstein', 5, 'Schloss Neuschwanstein', 'Das Märchenschloss von König Ludwig II.'),
    ground('bartholomae', 2.8, 'St. Bartholomä', 'Die Wallfahrtskirche liegt am Königssee unter dem Watzmann.'),
    ground('schanze', 3.8, 'Skisprungschanze Garmisch-Partenkirchen', 'Hier springen die Besten am Neujahrstag.'),
  ],
};

export const ALL_SIGHTS: readonly Sight[] = Object.values(SIGHTS).flat();
