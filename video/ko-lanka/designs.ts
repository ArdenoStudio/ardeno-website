// What gets woven. The length is one strip 240 threads wide: words and figures are decided cell by cell, the way a loom would need them.
import { DISPLAY } from '../film/type';
import { hash } from '../film/motion';
import { mixRgb, rgb, type Vec } from './cloth';

// The house's own colour cards, in the order the film hangs them. Names and values are the ones on kolanka.lk.
export const DYES: [string, string][] = [
  ['King Coconut', '#e8662a'], ['Turmeric', '#e3a521'], ['Young Coconut', '#a7b83a'], ['Paddy', '#3f7d35'], ['Kandy Lake', '#2ba39b'], ['Lagoon', '#0f5e6b'],
  ['Monsoon', '#9fd0e6'], ['High Tide', '#3f86d0'], ['Indigo', '#1f2a5c'], ['Jambu', '#7a2e8e'], ['Lotus', '#e0457f'], ['Araliya', '#f0b3c0'],
  ['Betel', '#6b1830'], ['Cinnamon', '#9a5a35'], ['Ebony', '#1b1915'], ['Ash', '#8b8a88'], ['Ivory', '#efe9dd'], ['Madder', '#b3261e'],
];
export const INK = '#1b1915', IVORY = '#f3ece0', ROYAL = '#0000fe', ORANGE = '#e8662a';
export const dye = (name: string) => rgb(DYES.find(d => d[0] === name)![1]);

export const ACROSS = 240;
// Eighteen bands share the warp. New ones are hung on alternate sides, so the second lands right of the first, the third left, and so on.
export const BANDS = DYES.map((_, k) => ({ k, threads: k % 3 === 0 ? 14 : 13, place: k % 2 ? 100 + k : 100 - k })).sort((a, b) => a.place - b.place);
export const WARP: number[] = BANDS.flatMap(band => Array<number>(band.threads).fill(band.k));

export interface Art { width: number; height: number; data: ImageData }

export function weaveLength(motifs: HTMLImageElement): Art {
  const rows: Vec[][] = [];
  const ink = rgb(INK), ivory = rgb(IVORY), indigo = dye('Indigo');
  const blank = (count: number, colour: (x: number, y: number) => Vec) => { const from = rows.length; for (let y = 0; y < count; y++) rows.push(Array.from({ length: ACROSS }, (_, x) => colour(x, y))); return from; };

  const ruler = document.createElement('canvas');
  ruler.width = ACROSS; ruler.height = 120;
  const c = ruler.getContext('2d', { willReadFrequently: true })!;
  // Lettering is drawn small, then every cell is either in the letter or not.
  const write = (text: string, base: number, size: number, left: number, colour: (x: number, y: number, letter: number) => Vec, halo?: Vec) => {
    c.clearRect(0, 0, ACROSS, 120);
    c.fillStyle = '#fff';
    const step = (ch: string) => c.measureText(ch).width + (ch === ' ' ? size * 0.07 : size * 0.012), wide = () => { c.font = `400 ${size}px ${DISPLAY}`; return [...text].reduce((sum, ch) => sum + step(ch), 0); };
    // A line never runs off the edge of the cloth: it is set smaller until it fits between its margins.
    while (left + wide() > ACROSS - Math.min(left, 14)) size -= 1;
    const starts: number[] = [];
    let x = left;
    for (const ch of text) { starts.push(x); c.fillText(ch, x, 80); x += step(ch); }
    const image = c.getImageData(0, 0, ACROSS, 120).data, on = (px: number, py: number) => px >= 0 && px < ACROSS && py >= 0 && py < 120 && image[(py * ACROSS + px) * 4 + 3] > 118;
    for (let py = 0; py < 120; py++) for (let px = 0; px < ACROSS; px++) {
      const y = base - 80 + py;
      if (y < 0 || y >= rows.length) continue;
      if (on(px, py)) { let at = 0; while (at + 1 < starts.length && starts[at + 1] <= px) at++; rows[y][px] = colour(px, y, at); }
      else if (halo && (on(px - 1, py) || on(px + 1, py) || on(px, py - 1) || on(px, py + 1) || on(px - 1, py - 1))) rows[y][px] = halo;
    }
  };

  // The first words, over the striped warp crossed with ebony.
  blank(214, (x, y) => { const stripe = rgb(DYES[WARP[x]][1]); return mixRgb(stripe, ink, 0.40 + 0.10 * hash(y * 3.1) + (y % 7 === 0 ? 0.12 : 0)); });
  write('Woven', 66, 72, 14, () => ivory, ink);
  write('by hand', 129, 58, 13, () => ivory, ink);
  write('in Kandy.', 192, 54, 13, () => ivory, ink);

  // Kimono silk: indigo, with the running white lines of the first cloth.
  const kimono = blank(172, (x, y) => {
    const lines = [9, 23, 216, 230];
    if (lines.includes(x) && y % 8 < 5) return ivory;
    if (y === 3 || y === 168) return ivory;
    return mixRgb(indigo, ink, ((x >> 2) % 6 === 0 ? 0.28 : 0.06) + 0.08 * hash(y));
  });
  write('1989', kimono + 64, 72, 38, () => ivory);
  write('Kimono silk', kimono + 107, 32, 38, () => ivory);
  write('came first.', kimono + 143, 32, 38, () => ivory);

  // Then the island: every colour thrown across, one after another.
  const spectrum = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 17];
  blank(spectrum.length * 5, (x, y) => { const at = Math.floor(y / 5), own = rgb(DYES[spectrum[at]][1]); return y % 5 === 4 && x % 4 < 2 ? rgb(DYES[spectrum[Math.min(spectrum.length - 1, at + 1)]][1]) : own; });
  const island = blank(136, x => (x < 6 || x > 233 ? rgb(DYES[spectrum[Math.floor(rows.length / 5) % 15]][1]) : ink));
  const bright = [0, 1, 4, 10, 7, 2, 17];
  write('The island’s', island + 42, 39, 15, () => ivory);
  write('colours', island + 81, 50, 13, (_x, _y, letter) => rgb(DYES[bright[letter % bright.length]][1]));
  write('came next.', island + 122, 39, 15, () => ivory);
  blank(30, (_x, y) => rgb(DYES[spectrum[14 - Math.floor(y / 2)]][1]));

  // The figures from the site's own woven length, each of its threads thrown double so they hold from across a room.
  c.canvas.width = motifs.width; c.canvas.height = motifs.height;
  c.drawImage(motifs, 0, 0);
  const cells = c.getImageData(0, 0, motifs.width, motifs.height).data;
  const lift = (from: number, to: number) => { for (let y = from; y < to; y++) { const row = Array.from({ length: ACROSS }, (_, x): Vec => { const i = (y * motifs.width + (x >> 1)) * 4; return [cells[i] / 255, cells[i + 1] / 255, cells[i + 2] / 255]; }); rows.push(row, row); } };
  // Rings, then spirals and circles, then diamonds, then the lotus and the elephant.
  for (const [from, to] of [[48, 217], [309, 477], [573, 907]]) lift(from, to);

  const data = new ImageData(ACROSS, rows.length);
  rows.forEach((row, y) => row.forEach((v, x) => { const i = (y * ACROSS + x) * 4; data.data[i] = v[0] * 255; data.data[i + 1] = v[1] * 255; data.data[i + 2] = v[2] * 255; data.data[i + 3] = 255; }));
  return { width: ACROSS, height: rows.length, data };
}
