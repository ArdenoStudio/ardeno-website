// "Six Metres": KO LANKA in half a minute. One thread is dyed, warped, woven, worn and signed, and the picture is made of it all the way.
// The film counts in beats (100 a minute) and the score in score.py counts the same ones.
import { imageTexture } from '../film/gl';
import { bezier, clamp, easeIn, easeInOut, easeKick, easeOut, hash, knock, lerp, mixLog, prog, pulse, smooth, spring } from '../film/motion';
import { letter, measure, small, TEXT } from '../film/type';
import { HEIGHT, Loom, WIDTH, mixRgb, rgb, type Cloth, type Vec, type Yarn } from './cloth';
import { ACROSS, BANDS, DYES, INK, IVORY, ORANGE, ROYAL, WARP, dye, weaveLength, type Art } from './designs';

export { HEIGHT, WIDTH };
export const FPS = 60, SECONDS = 31.2, FRAMES = Math.round(FPS * SECONDS);
const BEAT = 0.6, TAU = Math.PI * 2, CX = WIDTH / 2, CY = HEIGHT / 2;

export interface Assets { photos: Record<string, HTMLImageElement>; motifs: HTMLImageElement }
interface Photo { tex: WebGLTexture; w: number; h: number }

// When each scene takes over, in beats.
const AT = { warp: 4, loom: 11, weaver: 28, worn: 31, looks: 33, rail: 37, site: 41, label: 45.3 };
const SEW = { out: 45.667, end: 46.75, back: 47, done: 48 };

// The eighteen dyes land one after another: a held first, then on every third of a beat, the lilt of the drums.
const HANG = DYES.map((_, k) => k === 0 ? 4 : 4.667 + (k - 1) / 3);

// Every pick of the loom: when the reed lands and how many threads have been laid by then. It starts at a weaver's pace and ends at a dream's.
const PICKS: { at: number; rows: number }[] = [];
{
  const add = (times: number[], rows: number) => { const from = PICKS.length ? PICKS[PICKS.length - 1].rows : 0; times.forEach((at, i) => PICKS.push({ at, rows: Math.round(lerp(from, rows, (i + 1) / times.length)) })); };
  const every = (from: number, to: number, step: number) => { const list: number[] = []; for (let b = from; b < to - 0.01; b += step) list.push(b); return list; };
  add([12, 13, 14, ...every(14.5, 17, 0.5), ...every(17, 19.3, 1 / 3)], 214);
  add(every(19.333, 21.6, 1 / 3), 386);
  add(every(21.667, 23.9, 1 / 3), 627);
  add(every(24, 26.4, 1 / 6), 1969);
}
const CELL = 8, FELL = 640; // a thread's width, and where the cloth begins, in film pixels

interface Stop { at: number; target: Vec; back: Vec; distance: number; up: Vec; rest?: boolean }
const LEAN = 0.677; // how the orange cord lies in the photograph of the weaver
const PATH: Stop[] = [
  { at: 11, target: [CX, CY, 0], back: [0, 0, 1], distance: 1600, up: [0, -1, 0] },
  { at: 11.95, target: [900, FELL + 175, 6], back: [1, 0.085, 0.075], distance: 1330, up: [0, -0.12, 1] },
  { at: 13.0, target: [900, FELL + 165, 0], back: [1, 0.12, 0.05], distance: 1290, up: [0, 0, 1] },
  { at: 13.95, target: [920, FELL + 110, 0], back: [0.96, 0.30, 0.22], distance: 1330, up: [0, 0, 1] },
  { at: 15.3, target: [960, FELL - 110, 0], back: [0.30, 0.72, 0.74], distance: 1900, up: [0, -0.3, 1] },
  { at: 18.6, target: [960, FELL - 440, 0], back: [-0.20, 0.55, 0.92], distance: 2480, up: [0, -0.7, 0.7] },
  { at: 20.4, target: [960, FELL - 175, 0], back: [0.13, 0.22, 1], distance: 1900, up: [0.03, -1, 0] },
  { at: 23.5, target: [960, FELL - 190, 0], back: [-0.13, 0.20, 1], distance: 1850, up: [-0.03, -1, 0] },
  { at: 25.2, target: [960, FELL - 760, 0], back: [0.10, 0.36, 1], distance: 5400, up: [0.13, -1, 0] },
  { at: 26.5, target: [980, FELL - 1150, 0], back: [0.22, 0.86, 0.62], distance: 2700, up: [0.02, -0.7, 0.7] },
  { at: 27.3, target: [900, FELL - 520, 0], back: [0.05, 0.55, 0.62], distance: 1500, up: [0.2, -0.9, 0.3] },
  { at: 28, target: [CX, FELL, 0], back: [0, 0, 1], distance: 74, up: [Math.sin(LEAN), -Math.cos(LEAN), 0], rest: false },
];

const LOOKS = [
  { photo: 'lotus', name: ['Lotus'], dye: 'Lotus', fx: 0.5, fy: 0.42, zoom: 1.04 },
  { photo: 'high-tide', name: ['High', 'Tide'], dye: 'High Tide', fx: 0.47, fy: 0.2, zoom: 1.5 },
  { photo: 'turmeric', name: ['Turmeric'], dye: 'Turmeric', fx: 0.52, fy: 0.5, zoom: 1.12 },
  { photo: 'indigo', name: ['Indigo'], dye: 'Indigo', fx: 0.52, fy: 0.22, zoom: 1.42 },
  { photo: 'king-coconut', name: ['King', 'Coconut'], dye: 'King Coconut', fx: 0.5, fy: 0.24, zoom: 1.18 },
  { photo: 'lagoon', name: ['Lagoon'], dye: 'Lagoon', fx: 0.45, fy: 0.42, zoom: 1.12 },
];
const LOOK = 2 / 3;
const GARMENTS = ['022', '217', '231', '401', '076', '204', '274', '158', '232'];
const PAGES = ['home', 'colours', 'story', 'sarees', 'pieces'];

const paper = rgb(IVORY), ink = rgb(INK), royal = rgb(ROYAL), orange = rgb(ORANGE);
const pale = (c: Vec) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 > 0.56;

export class Film {
  private loom: Loom;
  private photos: Record<string, Photo> = {};
  private length!: Art;
  private lengthTex!: WebGLTexture;
  private mark!: WebGLTexture;
  private plain: Record<string, WebGLTexture> = {};

  constructor(readonly canvas: HTMLCanvasElement, private assets: Assets, res = 1) { this.loom = new Loom(canvas, res); }

  async prepare() {
    const { gl } = this.loom;
    for (const [name, image] of Object.entries(this.assets.photos)) this.photos[name] = { tex: imageTexture(gl, image, image.width, image.height), w: image.width, h: image.height };
    const mark = document.createElement('canvas'), name = this.assets.photos.wordmark, c = mark.getContext('2d')!;
    mark.width = name.width; mark.height = name.height;
    c.drawImage(name, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = IVORY;
    c.fillRect(0, 0, mark.width, mark.height);
    this.mark = imageTexture(gl, mark, mark.width, mark.height);
    this.length = weaveLength(this.assets.motifs);
    this.lengthTex = imageTexture(gl, this.length.data, this.length.width, this.length.height);
    const spot = (key: string, colour: Vec, other = colour) => {
      const data = new ImageData(8, 8);
      for (let i = 0; i < 64; i++) { const v = (i >> 3) % 8 === 7 ? other : colour; data.data.set([v[0] * 255, v[1] * 255, v[2] * 255, 255], i * 4); }
      this.plain[key] = imageTexture(gl, data, 8, 8);
    };
    for (const [name, hex] of DYES) spot(name, rgb(hex));
    spot('royal', royal); spot('paper', paper);
  }

  static samples(t: number) {
    const b = t / BEAT;
    if (b > 50.4) return 8;
    if (b > 2 && b < 3.3) return 10;
    if (b < 1.2 || (b >= 11 && b < 12) || (b >= 27.2 && b < 28.6)) return 20;
    if (b >= AT.rail && b < AT.label + 0.3) return 18;
    return 14;
  }

  render(frame: number, samples = Film.samples(frame / FPS)) {
    const b = frame / FPS / BEAT, corners = 0.5 * (1 - smooth(4, 4.4, b)) + 0.42 * smooth(11, 12, b) * (1 - smooth(AT.rail - 0.1, AT.rail, b)) + 0.34 * smooth(AT.site, AT.site + 0.1, b);
    this.loom.expose(frame, FPS, samples, SECONDS, t => this.draw(t), corners);
  }

  private draw(t: number) {
    const b = t / BEAT;
    if (b < AT.warp) this.yarn(b);
    else if (b < AT.loom) this.warp(b);
    else if (b < AT.weaver) this.weaving(b);
    else if (b < AT.worn) this.weaver(b);
    else if (b < AT.rail) this.worn(b);
    else if (b < AT.site) this.rail(b);
    else this.ending(b);
    if (b > 11.6 && b < 47.5) this.metres(b);
  }

  // ------------------------------------------------------------------------------------------------ 1. it starts as yarn

  private yarn(b: number) {
    const { loom } = this, t = b * BEAT;
    loom.fill(ink);
    // Thrown across so close that it fills the picture, pulled tight on the beat, then the view draws back from it.
    const width = b < 3.45 ? mixLog(470, 24, easeInOut(prog(b, 1.02, 2.7))) : mixLog(24, 150, easeIn(prog(b, 3.45, 4)));
    const zoom = width / 24, head = lerp(-1500, 3200, bezier(0.4, 0.1, 0.4, 1)(prog(b, -0.3, 0.72))), taut = easeIn(prog(b, 0.35, 1));
    const swing = lerp(-0.17, 0, easeInOut(prog(b, 1, 2.7))) + Math.PI / 2 * easeInOut(prog(b, 3.4, 4));
    const pluck = (x: number) => {
      let y = 0;
      for (const [at, size, hz] of [[1, 34, 8.5], [2.667, 26, 9.5], [3.333, 16, 10.5]] as const) if (b > at) y += size * Math.exp(-4.2 * (b - at) * BEAT) * Math.sin(TAU * hz * (b - at) * BEAT) * Math.cos(clamp(x / 1500, -1, 1) * Math.PI / 2);
      return y;
    };
    const slack = (x: number) => (1 - taut) * (120 * Math.sin(x * 0.0021 - t * 9) + 46 * Math.sin(x * 0.0053 + t * 13));
    const cs = Math.cos(swing), sn = Math.sin(swing), points: Vec[] = [];
    for (let i = 0; i <= 90; i++) {
      const x = lerp(-1500, Math.min(1500, head), i / 90), y = slack(x) + pluck(x) * Math.min(2.2, zoom);
      points.push([CX + x * cs - y * sn, CY + x * sn + y * cs, 0]);
    }

    const words = (text: string, size: number, left: number, base: number, up: boolean, from: number, c: CanvasRenderingContext2D) => {
      const line = measure(text, -0.03);
      c.save();
      c.beginPath();
      if (up) c.rect(0, 0, WIDTH, CY - 6); else c.rect(0, CY + 6, WIDTH, CY);
      c.clip();
      c.fillStyle = IVORY;
      line.glyphs.forEach((glyph, i) => {
        const p = spring((b - from - i * 0.045) * BEAT, 2.1, 0.62), gone = easeIn(prog(b, 3.36 + i * 0.012, 3.66 + i * 0.012));
        const x = left + (glyph.x + glyph.w / 2) * size, shift = (up ? 1 : -1) * size * 1.12 * (1 - p + gone);
        letter(c, glyph, { x, y: base + shift + pluck(x - CX) * 0.9 * clamp(p), size });
      });
      c.restore();
    };
    if (b > 1.9) {
      const c = loom.begin();
      words('It starts', 390, 132, CY - 46, true, 1.95, c);
      words('as yarn.', 390, 560, CY + 318, false, 2.2, c);
      loom.lay();
    }
    // Its neighbours arrive as it stands up, so the first colour is already a whole band.
    const list: Yarn[] = [];
    const beside = easeOut(prog(b, 3.72, 4.0));
    if (beside > 0) for (let i = -7; i <= 7; i++) if (i) {
      const off = i * width * 1.0 + Math.sign(i) * 900 * (1 - beside);
      list.push({ points: points.map(p => [p[0] + off * sn, p[1] + off * cs, 0] as Vec), width, colour: orange, run: hash(i) * 9 });
    }
    list.push({ points, width, colour: orange, run: -b * 0.5 });
    loom.yarns(list, 0.7);
  }

  // ------------------------------------------------------------------------------------------------ 2. eighteen colours

  // Where each band of the warp stands: the newest is wide open and squeezes shut as the next one lands.
  private bands(b: number) {
    const share = BANDS.map(({ k }) => {
      const since = (b - HANG[k]) * BEAT, next = k < 17 ? HANG[k + 1] : 10.5;
      if (since <= -0.04) return 0;
      const open = k === 0 ? 1 : clamp(spring(since + 0.04, 3.1, 0.72), 0, 1.3), shut = clamp(spring((b - next) * BEAT + 0.04, 3.1, 0.85), 0, 1.02);
      return open * lerp(1, 1 + 8.5 * (1 - shut), smooth(0, 1, open)) * lerp(1, BANDS.find(x => x.k === k)!.threads / 13.333, prog(b, 10.8, 11));
    });
    const total = share.reduce((a, v) => a + v, 0);
    let x = 0;
    return BANDS.map((band, i) => { const w = share[i] / total * WIDTH, at = { ...band, x, w }; x += w; return at; });
  }

  private warp(b: number) {
    const { loom } = this;
    loom.fill(ink);
    const bands = this.bands(b), list: Yarn[] = [];
    for (const { k, threads, x, w } of bands) {
      if (w < 0.5) continue;
      const since = (b - HANG[k]) * BEAT, colour = rgb(DYES[k][1]), each = w / threads;
      for (let i = 0; i < threads; i++) {
        const id = k * 20 + i, down = k === 0 ? 1 : easeOut(prog(since, -0.03 + hash(id) * 0.05, 0.17 + hash(id + 3) * 0.09)), end = lerp(-60, 1130, down);
        const ring = knock(since - 0.05 - Math.abs(i - threads / 2) * 0.006, 6.5, 6) * Math.min(18, each * 0.5), cx = x + (i + 0.5) * each;
        const points: Vec[] = [];
        const steps = Math.abs(ring) > 0.05 || down < 1 ? 12 : 2;
        for (let s = 0; s <= steps; s++) { const y = lerp(-40, end, s / steps); points.push([cx + ring * Math.sin(Math.PI * clamp(y / HEIGHT)), y, 0]); }
        list.push({ points, width: each * 1.0, colour, run: hash(id) * 40 - (1 - Math.exp(-since * 7)) * 260 / each });
      }
    }
    loom.yarns(list, 0.7);

    const c = loom.begin();
    for (const { k, x, w } of bands) {
      const from = HANG[k], next = k < 17 ? HANG[k + 1] : 10.42;
      if (b < from - 0.05 || b > next + 0.25 || w < 4) continue;
      const colour = rgb(DYES[k][1]), name = DYES[k][0], line = measure(name, -0.03), size = 214, dark = pale(colour);
      const come = spring((b - from) * BEAT + 0.045, 3.4, 0.62), go = easeIn(prog(b, next - 0.02, next + 0.22));
      c.save();
      c.beginPath(); c.rect(x, 0, w, HEIGHT); c.clip();
      // A soft bed so the name reads over the threads.
      const bed = c.createLinearGradient(0, 640, 0, HEIGHT), tone = dark ? '243,236,224' : '20,18,15';
      bed.addColorStop(0, `rgba(${tone},0)`); bed.addColorStop(1, `rgba(${tone},${0.42 * clamp(come)})`);
      c.fillStyle = bed; c.fillRect(x, 640, w, 440);
      c.fillStyle = dark ? INK : IVORY;
      const left = k % 2 ? x + w - line.width * size - 56 : x + 56;
      line.glyphs.forEach((glyph, i) => letter(c, glyph, { x: Math.max(left, k % 2 ? -1e5 : left) + (glyph.x + glyph.w / 2) * size, y: 984 + (1 - come) * (170 + i * 12) + go * 260, size }));
      c.restore();
    }
    loom.lay();
  }

  // ------------------------------------------------------------------------------------------------ 3. the loom

  private laid(b: number) {
    let rows = 0;
    for (let i = 0; i < PICKS.length; i++) {
      const { at } = PICKS[i], gap = (PICKS[i + 1]?.at ?? at + 0.17) - at, share = PICKS[i].rows - (PICKS[i - 1]?.rows ?? 0);
      if (b <= at - 0.02) break;
      rows += share * easeKick(prog(b, at - 0.02, at + Math.min(0.42, gap * 1.1)));
    }
    return rows;
  }

  // Where the shuttle is between picks, and which way it is going.
  private flight(b: number) {
    let i = -1;
    while (i + 1 < PICKS.length && PICKS[i + 1].at <= b) i++;
    const from = i < 0 ? 11.35 : PICKS[i].at, to = PICKS[i + 1]?.at ?? from + 1 / 6, gap = to - from, way = i % 2 === 0 ? -1 : 1;
    const u = bezier(0.45, 0.05, 0.4, 1)(prog(b, from + gap * 0.16, to - gap * 0.12));
    return { x: CX + way * lerp(-1240, 1240, u), way, pick: i, since: b - from, gap };
  }

  // The camera's path: down off the warp and into the open shed for the first throws, up to read the words, over the growing length, low along
  // it once it is done, and into the one orange thread it ends on.
  private follow(b: number) {
    let i = 0;
    while (i < PATH.length - 2 && PATH[i + 1].at <= b) i++;
    const p = PATH[i], q = PATH[i + 1], h = q.at - p.at, u = clamp((b - p.at) / h), before = PATH[Math.max(0, i - 1)], after = PATH[Math.min(PATH.length - 1, i + 2)];
    // A curve through the stops that keeps moving, coming to rest only at the first and the last.
    const curve = (of: (k: Stop) => number) => {
      const v0 = of(p), v1 = of(q), m0 = i === 0 || p.rest ? 0 : (v1 - of(before)) / (q.at - before.at) * h, m1 = i + 2 >= PATH.length || q.rest ? 0 : (of(after) - v0) / (after.at - p.at) * h, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * v1 + (u3 - u2) * m1;
    };
    const vec = (of: (k: Stop) => Vec): Vec => [0, 1, 2].map(n => curve(k => of(k)[n])) as Vec;
    const target = vec(k => k.target), low = smooth(11.5, 12, b) * (1 - smooth(18, 20, b));
    target[1] += this.slam(b) * 5 * low;
    this.loom.look(target, vec(k => k.back), Math.exp(curve(k => Math.log(k.distance))), vec(k => k.up));
  }
  private slam(b: number) { let k = 0; for (const { at } of PICKS) if (b >= at && b < at + 1) k += pulse((b - at) * BEAT, 13); return Math.min(1.4, k); }

  private weaving(b: number) {
    const { loom } = this;
    loom.fill(ink);
    this.follow(b);
    const rows = this.laid(b), flight = this.flight(b), open = smooth(11.3, 11.9, b) * (1 - smooth(23.2, 24, b));
    // The shed: half the warp up, half down, changing places after every pick.
    const swap = easeInOut(prog(b, flight.pick < 0 ? 11 : PICKS[flight.pick].at + flight.gap * 0.02, (flight.pick < 0 ? 11.4 : PICKS[flight.pick].at) + flight.gap * 0.3)), side = (flight.pick % 2 === 0 ? 1 : -1) * lerp(-1, 1, swap);
    const height = lerp(92, 170, smooth(11.2, 11.8, b) * (1 - smooth(13.9, 14.8, b))) * open, shed = (y: number) => y < FELL ? 0 : y < FELL + 430 ? (y - FELL) / 430 : Math.max(0, 1 - (y - FELL - 430) / 620);
    const slam = this.slam(b), wordsFar = smooth(24, 24.5, b);

    // Far below, the floor of the workshop: "Slow by design", said while it goes like this.
    if (wordsFar > 0 && b < 26.4) this.slow(b);

    const top = b < 23.4 ? Math.max(0, rows - 700) : 0;
    const near = easeOut(prog(b, 23.6, 25.2)) * (1 - easeIn(prog(b, 27, 27.9))), sway = (y: number, x: number) => near * (70 * Math.sin(y * 0.0016 + b * 1.7) + 26 * Math.sin(y * 0.0039 - b * 2.3 + x * 0.001)) * smooth(0, 900, FELL - y);
    const wave = (u: number, v: number): Vec => {
      const x = lerp(CX - WIDTH / 2, CX + WIDTH / 2, u), y = lerp(FELL - (rows - top) * CELL, FELL, v);
      return [x + near * 60 * Math.sin(y * 0.0011 + b * 1.1) * smooth(0, 1400, FELL - y), y, sway(y, x) + 3 * slam * Math.exp(-(FELL - y) / 160)];
    };
    const warpYarn = (up: boolean) => {
      const list: Yarn[] = [], tail = 2300;
      for (let i = 0; i < ACROSS; i++) {
        if ((i % 2 === 0) !== up) continue;
        const x = (i + 0.5) * CELL, z = (up ? 1 : -1) * side * height, colour = rgb(DYES[WARP[i]][1]), hum = (b < 23.5 ? slam : 0) * 3 * Math.sin(i * 1.9 + b * 90);
        const ys = b < 11.05 && !open ? [-60, 1200] : [rows > 0.5 ? FELL : FELL - 1400, FELL, FELL + 215, FELL + 430, FELL + 740, FELL + 1050, FELL + tail];
        list.push({ points: ys.map((y, n): Vec => [x, y, z * shed(y) + (n === 2 || n === 3 ? hum : 0)]), width: CELL, colour, run: hash(i) * 30 + rows * 1.0 });
      }
      return list;
    };
    const upper = side > 0;
    loom.yarns(warpYarn(!upper), 0.55);
    if (rows > 0.5) {
      loom.cloth(wave, [near > 0 ? 20 : 2, near > 0 ? 200 : 10], [0, top, ACROSS, rows], { art: this.lengthTex, cells: [ACROSS, this.length.height], structure: 1, silk: 0.5, fell: rows });
    }

    // The weft: our thread, from the edge of the cloth to the shuttle carrying it.
    const hold: Vec = [CX - flight.way * WIDTH / 2, FELL + 2, 0], at: Vec = [flight.x, FELL + lerp(118, 185, smooth(11.2, 11.8, b) * (1 - smooth(13.9, 14.8, b))), 0];
    const weft = b < 14 || Math.floor(flight.pick / 3) % 2 === 0 ? orange : paper;
    const last: Yarn = { points: [[0, FELL, 2], [CX, FELL, 2], [WIDTH, FELL, 2]], width: CELL * 1.15, colour: b > 26 ? orange : weft, run: b > 27 ? 0 : b * 3 };
    if (flight.pick >= -1 && b > 11.35 && b < AT.weaver) {
      const p = clamp((flight.x - hold[0]) / (WIDTH * flight.way)), loose = 26 * (1 - p), end: Vec = [clamp(at[0], -200, 2120), lerp(FELL + 2, at[1], 0.9), 0];
      const points: Vec[] = [];
      for (let i = 0; i <= 14; i++) { const u = i / 14; points.push([lerp(hold[0], end[0], u), lerp(hold[1], end[1], u * u) + loose * Math.sin(Math.PI * u), 0]); }
      if (b < 26.5) loom.yarns([{ points, width: 9, colour: weft }], 0.7);
      if (rows > 0 && b < 26.7) loom.yarns([last], 0.7);
      if (b < 26.7) loom.shuttle(at, 360, weft, 0.02 * flight.way);
    }
    loom.yarns(warpYarn(upper), 0.55);
    if (b >= 26.7) loom.yarns([last], 0.7);
    if (b > 11.5 && b < 20.4) this.reed(b);
  }

  // The reed swings in and beats the pick home.
  private reed(b: number) {
    const { loom } = this;
    let hit = 0;
    for (let i = 0; i < PICKS.length && PICKS[i].at < 20.4; i++) {
      const { at } = PICKS[i], gap = at - (PICKS[i - 1]?.at ?? at - 1), next = (PICKS[i + 1]?.at ?? at + 1) - at;
      if (b > at - gap * 0.2 && b <= at) hit = Math.max(hit, easeIn(prog(b, at - gap * 0.2, at)));
      else if (b > at && b < at + next * 0.5) hit = Math.max(hit, 1 - easeInOut(prog(b, at, at + next * 0.5)));
    }
    const y = lerp(FELL + 390, FELL + 14, hit), show = smooth(11.5, 12, b) * (1 - smooth(19.4, 20.3, b)), drop = (1 - show) * 900, z = 190;
    if (show <= 0) return;
    const wires: Yarn[] = [];
    for (let i = 0; i <= 120; i++) wires.push({ points: [[i * 16, y, z + drop], [i * 16, y, drop - z]], width: 2.4, colour: [0.72, 0.62, 0.44], alpha: 0.75 * show });
    loom.yarns(wires, 1);
    loom.beam(-110, WIDTH + 110, y, z + 22 + drop, [17, 24], [0.56, 0.34, 0.19]);
  }

  private slow(b: number) {
    const { loom } = this, c = loom.begin(), come = (i: number, from: number) => spring((b - from - i * 0.03) * BEAT, 2.6, 0.6), off = easeIn(prog(b, 25.95, 26.3));
    c.fillStyle = IVORY;
    c.globalAlpha = 1 - off;
    const a = measure('Slow', -0.03), d = measure('by', -0.03), e = measure('design', -0.03);
    const put = (line: ReturnType<typeof measure>, left: number, base: number, s: number, from: number) => {
      c.save(); c.beginPath(); c.rect(0, base - s * 0.86, WIDTH, s * 1.14); c.clip();
      line.glyphs.forEach((glyph, i) => letter(c, glyph, { x: left + (glyph.x + glyph.w / 2) * s, y: base + (1 - come(i, from)) * s * 1.1, size: s }));
      c.restore();
    };
    put(a, 70, 330, 236, 24.3);
    put(d, 1408, 806, 168, 24.8); put(e, 1396, 956, 168, 24.95);
    loom.lay();
  }

  // Six metres is one weaver's day: the count runs under the whole film.
  private metres(b: number) {
    const { loom } = this, stops: [number, number][] = [[12, 0], [19, 0.9], [23.8, 2.1], [26.4, 4], [33, 4.4], [37, 4.9], [41, 5.3], [46, 6]];
    let m = 0;
    for (let i = 1; i < stops.length; i++) { const [b0, m0] = stops[i - 1], [b1, m1] = stops[i]; if (b >= b0) m = lerp(m0, m1, prog(b, b0, b1)); }
    const show = spring((b - 11.7) * BEAT, 2, 0.8) * (1 - easeIn(prog(b, 46.8, 47.2))), dark = b >= AT.rail + 0.16 && b < AT.site + 0.18, beat = b >= 46 ? knock((b - 46) * BEAT, 3, 7) : 0;
    const c = loom.begin();
    c.fillStyle = dark ? INK : IVORY;
    c.globalAlpha = clamp(show);
    if (!dark && b < AT.rail) { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(16,14,11,.82)'); g.addColorStop(0.5, 'rgba(16,14,11,.5)'); g.addColorStop(1, 'rgba(16,14,11,0)'); c.save(); c.translate(150, HEIGHT); c.scale(760, 300); c.fillStyle = g; c.fillRect(-1, -1, 2, 1); c.restore(); }
    const text = m.toFixed(1), y = 1010 + (1 - show) * 90, size = 92 * (1 + beat * 0.16);
    // Figures keep to fixed places so the count does not jitter.
    let x = 72;
    for (const ch of text) { const g = measure(ch, 0).glyphs[0], w = ch === '.' ? 0.27 : 0.64; letter(c, g, { x: x + w * size / 2, y, size }); x += w * size; }
    letter(c, measure('m', 0).glyphs[0], { x: x + 34, y, size: 46 });
    c.font = `500 27px ${TEXT}`;
    small(c, 'Six metres is', x + 88, y - 32, 27);
    small(c, 'one weaver’s day.', x + 88, y, 27);
    loom.lay();
  }

  // ------------------------------------------------------------------------------------------------ 4. the photographs, woven

  // A photograph as cloth: `cell` is the width of a thread when the picture just fills its frame, `zoom` moves in from there.
  private photo(name: string, rect: [number, number, number, number], view: { fx: number; fy: number; zoom?: number; cell?: number }, options: Partial<Cloth> & { grown?: number } = {}) {
    const { tex, w, h } = this.photos[name], { fx, fy, zoom = 1, cell = 4 } = view, fit = Math.max(rect[2] / w, rect[3] / h), scale = fit * zoom;
    const vw = rect[2] / scale, vh = rect[3] / scale, x = clamp(fx * w - vw / 2, 0, w - vw), y = clamp(fy * h - vh / 2, 0, h - vh), per = cell / fit;
    const picks: [number, number, number, number] = [x / per, y / per, (x + vw) / per, (y + vh) / per], { grown = 1, ...rest } = options;
    this.loom.flat(rect, picks, { art: tex, cells: [w / per, h / per], structure: 1, silk: 0.35, fell: grown >= 1 ? 1e6 : lerp(picks[1], picks[3], grown), ...rest });
  }

  private headline(lines: string[], left: number, base: number, size: number, from: number, until: number, b: number, gap = 0.92) {
    const { loom } = this, c = loom.begin();
    c.fillStyle = IVORY;
    lines.forEach((text, l) => {
      const line = measure(text, -0.03), y = base + l * size * gap;
      c.save(); c.beginPath(); c.rect(0, y - size * 0.88, WIDTH, size * 1.16); c.clip();
      line.glyphs.forEach((glyph, i) => {
        const p = spring((b - from - l * 0.16 - i * 0.03) * BEAT, 2.3, 0.66), go = easeIn(prog(b, until + i * 0.012, until + 0.24 + i * 0.012));
        letter(c, glyph, { x: left + (glyph.x + glyph.w / 2) * size, y: y + (1 - p) * size * 1.1 - go * size * 1.2, size });
      });
      c.restore();
    });
    loom.lay();
  }

  // The orange cord in the photograph is the thread the film has been following.
  private weaver(b: number) {
    const { loom } = this, out = bezier(0.3, 0, 0.12, 1)(prog(b, 28, 30.0)), zoom = mixLog(7.5, 1.0, out) * (1 + 0.05 * (b - 28) / 3);
    loom.fill(ink);
    this.photo('weaver', [0, 0, WIDTH, HEIGHT], { fx: lerp(0.3115, 0.5, easeInOut(prog(b, 28.1, 29.7))), fy: lerp(0.5814, 0.42, easeInOut(prog(b, 28.1, 29.7))), zoom, cell: 4 }, { woven: lerp(1, 0.2, smooth(29.2, 30.4, b)), silk: 0.3 });
    const over = 1 - smooth(28, 28.3, b);
    if (over > 0) {
      const a = -LEAN, points: Vec[] = [];
      for (let i = 0; i <= 20; i++) { const s = lerp(-1300, 1300, i / 20); points.push([CX + s * Math.cos(a), CY + s * Math.sin(a), 0]); }
      loom.yarns([{ points, width: lerp(190, 420, 1 - over), colour: orange, alpha: over, run: b * 3 }], 0.7);
    }
    this.headline(['Someone', 'throws it.'], 72, 270, 214, 28.9, 30.72, b);
  }

  private worn(b: number) {
    const { loom } = this;
    if (b < AT.looks + 0.2) {
      const enter = easeKick(prog(b, AT.worn - 0.02, AT.worn + 0.5)), out = bezier(0.3, 0, 0.12, 1)(prog(b, 31, 32.7));
      if (enter < 1) this.photo('weaver', [0, 0, WIDTH, HEIGHT], { fx: 0.5, fy: 0.42, zoom: 1.05 }, { woven: 0.2, silk: 0.3 });
      this.photo('hero', [0, 0, WIDTH, HEIGHT], { fx: lerp(0.5, 0.38, out), fy: lerp(0.86, 0.42, out), zoom: mixLog(4.2, 1.26, out) + 0.02 * (b - 31), cell: 4 }, { woven: lerp(1, 0.16, smooth(31.8, 32.8, b)), silk: 0.4, grown: enter });
      // The room goes quiet on the left for the words.
      const dim = smooth(31.4, 32, b), g = loom.begin().createLinearGradient(0, 0, 1050, 0);
      g.addColorStop(0, `rgba(20,16,12,${0.74 * dim})`); g.addColorStop(0.55, `rgba(20,16,12,${0.46 * dim})`); g.addColorStop(1, 'rgba(20,16,12,0)');
      loom.ink.fillStyle = g; loom.ink.fillRect(0, 0, 1050, HEIGHT); loom.lay();
      if (enter < 1) this.beam(0, WIDTH, enter * HEIGHT, orange, b);
      this.headline(['And ends', 'as this.'], 72, 500, 180, 31.5, 32.92, b);
    }
    LOOKS.forEach((look, k) => {
      const from = AT.looks + k * LOOK, since = b - from;
      if (since < 0 || since > LOOK + 0.4) return;
      const grown = easeKick(prog(since, 0, 0.36)), left = k % 2 === 0, w = 880, x = left ? 0 : WIDTH - w, colour = dye(look.dye), gx = left ? w : 0, gw = WIDTH - w;
      // Its colour, as cloth, with the light moving over it.
      const drift = b * 6, over = 70, picks: [number, number, number, number] = [0, drift, (gw + 2 * over) / 15, drift + (HEIGHT + 2 * over) / 15];
      loom.cloth((u, v) => [gx - over + (gw + 2 * over) * u, -over + (HEIGHT + 2 * over) * v, 20 * Math.sin(u * 5 + v * 2.4 + b * 2.2) + 14 * Math.sin(v * 5 - u * 3 - b * 1.6)], [22, 16], picks, { art: this.plain[look.dye], cells: [8, 8], structure: 2, tile: true, silk: 0.75, fell: grown >= 1 ? 1e6 : drift + (grown * HEIGHT + over) / 15 });
      this.photo(look.photo, [x, 0, w, HEIGHT], { fx: look.fx, fy: look.fy, zoom: look.zoom * (1 + 0.2 * (1 - easeOut(prog(since, 0, 0.9))) + 0.03 * since), cell: 4 }, { woven: lerp(1, 0.12, smooth(0.1, 0.5, since)), silk: 0.35, grown });
      if (grown < 1) this.beam(0, WIDTH, grown * HEIGHT, pale(colour) ? ink : paper, b);
      const c = loom.begin(), dark = pale(colour), size = look.name.length > 1 ? 246 : look.name[0].length > 7 ? 226 : 290;
      c.fillStyle = dark ? INK : IVORY;
      c.save(); c.beginPath(); c.rect(gx, 0, gw, HEIGHT * grown); c.clip();
      look.name.forEach((text, l) => {
        const line = measure(text, -0.03), y = 540 + size * 0.33 + (l - (look.name.length - 1) / 2) * size * 0.94;
        line.glyphs.forEach((glyph, i) => { const p = spring((since - 0.05 - i * 0.022 - l * 0.05) * BEAT, 3, 0.58); letter(c, glyph, { x: gx + (gw - line.width * size) / 2 + (glyph.x + glyph.w / 2) * size, y: y + (1 - p) * 130, size, sy: 0.5 + 0.5 * p }); });
      });
      c.restore();
      loom.lay();
    });
  }

  // The bright pick at the edge of cloth that is still growing.
  private beam(x0: number, x1: number, y: number, colour: Vec, b: number) { this.loom.yarns([{ points: [[x0 - 20, y, 1], [(x0 + x1) / 2, y, 1], [x1 + 20, y, 1]], width: 13, colour, run: b * 20 }], 0.8); }

  // ------------------------------------------------------------------------------------------------ 5. the rail

  private rail(b: number) {
    const { loom } = this, enter = easeKick(prog(b, AT.rail - 0.02, AT.rail + 0.34));
    if (enter < 1) { this.worn(b); loom.window(0, enter * HEIGHT); }
    loom.fill(paper);
    const c = loom.begin(), lines = [{ text: 'Go through', y: 560, colour: INK, from: 37.1 }, { text: 'the rail.', y: 906, colour: ROYAL, from: 37.25 }];
    for (const { text, y, colour, from } of lines) {
      const size = 366, line = measure(text, -0.035);
      c.save(); c.beginPath(); c.rect(0, y - size * 0.86, WIDTH, size * 1.16); c.clip();
      c.fillStyle = colour;
      line.glyphs.forEach((glyph, i) => { const p = spring((b - from - i * 0.025) * BEAT, 2.6, 0.62); letter(c, glyph, { x: (WIDTH - line.width * size) / 2 + (glyph.x + glyph.w / 2) * size, y: y + (1 - p) * size * 1.15, size }); });
      c.restore();
    }
    loom.lay();
    // Each push sends the hangers along; the cloth follows a moment later.
    const pushes = [37, 38, 39, 40], step = 740, w = 590, h = w * 992 / 640, rest = 372;
    let along = 0;
    for (const at of pushes) along += spring((b - at) * BEAT, 1.55, 0.78);
    const leave = easeIn(prog(b, 40.55, 41)), rail = this.photos.rail, ry = lerp(-200, 62, spring((b - 36.96) * BEAT, 2.2, 0.8));
    const hang = (i: number, shadow: boolean) => {
      const x = 2150 + i * rest - along * step - leave * 1700;
      if (x < -500 || x > 2450) return;
      let swing = 0;
      for (const at of pushes) swing += knock((b - at) * BEAT - 0.02 - hash(i) * 0.03, 1.35 + hash(i + 4) * 0.25, 2.5) * 0.30;
      swing += leave * 0.35;
      const { tex, w: iw, h: ih } = this.photos[`garment-${GARMENTS[i % GARMENTS.length]}`], turn = 0.32 * Math.sin(i * 2.1 + along * 1.2);
      const shape = (u: number, v: number): Vec => {
        const px = (u - 0.5) * w, py = v * h, lag = swing * (0.55 + 0.9 * v * v), cs = Math.cos(lag), sn = Math.sin(lag);
        const X = px * cs + py * sn, Y = -px * sn + py * cs;
        return [x + X * Math.cos(turn * 0.5) + (shadow ? 34 : 0), ry - 8 + Y + (shadow ? 26 : 0), px * Math.sin(turn) + 16 * Math.sin(u * 7 + v * 3 + b * 1.4 + i) * v + (shadow ? -30 : 30)];
      };
      loom.cloth(shape, [10, 14], [0, 0, iw / 3, ih / 3], { art: tex, cells: [iw / 3, ih / 3], woven: 0, silk: 0, ...(shadow ? { tint: [0.16, 0.11, 0.05, 1], alpha: 0.2, blur: 4.2 } : { light: 1.02 }) });
    };
    for (let i = 0; i < 16; i++) hang(i, true);
    if (rail) loom.flat([-30, ry - 32, WIDTH + 60, 58], [0, 0, rail.w / 4, rail.h / 4], { art: rail.tex, cells: [rail.w / 4, rail.h / 4], woven: 0, silk: 0 }, 0);
    for (let i = 0; i < 16; i++) hang(i, false);
    loom.window();
    if (enter < 1) this.beam(0, WIDTH, enter * HEIGHT, orange, b);
  }

  // ------------------------------------------------------------------------------------------------ 6. the site, then the label

  private ending(b: number) {
    const { loom } = this;
    // Royal cloth, lying in slow folds.
    const settle = smooth(45, 47, b), fold = (x: number, y: number) => {
      const k = lerp(1, 0.55, settle);
      return k * (60 * Math.sin(x * 0.0026 + y * 0.0041 + b * 0.32) + 40 * Math.sin(x * 0.0061 - y * 0.0033 - b * 0.24 + 1.3) + 20 * Math.sin(x * 0.0021 + y * 0.0118 + b * 0.4 + 4));
    };
    const enter = easeKick(prog(b, AT.site - 0.02, AT.site + 0.36));
    if (enter < 1) this.rail(b);
    loom.front();
    loom.cloth((u, v) => { const x = lerp(-60, WIDTH + 60, u), y = lerp(-50, HEIGHT + 50, v); return [x, y, fold(x, y)]; }, [72, 42], [0, 0, 204, 118], { art: this.plain.royal, cells: [8, 8], tile: true, structure: 2, silk: 1.1, fell: enter >= 1 ? 1e6 : 118 * (enter * HEIGHT + 50) / (HEIGHT + 100) });
    if (enter < 1) this.beam(0, WIDTH, enter * HEIGHT, orange, b);
    if (b < 46.2) this.bolt(b);
    if (b > AT.label) this.label(b, fold);
  }

  // The site itself, as a length of cloth pulled past the camera.
  private bolt(b: number) {
    const { loom } = this, tall = 800, wide = tall * 1.6, pull = [41.05, 42, 43, 44, 45].reduce((sum, at, i) => sum + spring((b - at) * BEAT, i === 4 ? 0.95 : 1.55, 0.86) * (i === 4 ? 4300 : i === 0 ? 2250 : 1560), 0);
    const start = 2420 - pull, end = start + PAGES.length * wide;
    if (end < -900) return;
    const yaw = 0.30 + 0.05 * Math.sin(b);
    loom.look([CX, CY, 0], [Math.sin(yaw), 0.02, Math.cos(yaw)], 1500, [-0.045, -1, 0], 1300);
    loom.deep(true);
    const at = (x: number, v: number): Vec => {
      const flutter = 1 + 1.1 * smooth(45, 46, b), phase = x * 0.0024 + b * 1.25;
      return [x, CY + (v - 0.5) * tall + 26 * Math.sin(x * 0.0017 - b * 0.9) + 14 * Math.sin(phase * 1.7 + v * 2), 120 * flutter * Math.sin(phase + v * 0.55) + 44 * Math.sin(phase * 2.1 - v * 1.4)];
    };
    PAGES.forEach((name, i) => {
      const x0 = start + i * wide;
      if (x0 > 3000 || x0 + wide < -1500) return;
      const { tex, w, h } = this.photos[`site-${name}`];
      // A woven hem above and below, then the page.
      loom.cloth((u, v) => at(x0 + u * wide, lerp(-0.045, 1.045, v)).map((q, n) => n === 2 ? q - 5 : q) as Vec, [44, 12], [0, 0, 200, 136], { art: this.plain.paper, cells: [8, 8], tile: true, structure: 2, silk: 0.4 });
      loom.cloth((u, v) => at(x0 + u * wide, v), [44, 22], [0, 0, w / 4, h / 4], { art: tex, cells: [w / 4, h / 4], structure: 1, woven: 0.16, silk: 0.3 });
    });
    loom.deep(false);
    loom.front();
  }

  // Their mark, signed the way it is drawn: sixteen running stitches over the name and sixteen back under it, all with the first thread.
  private label(b: number, fold: (x: number, y: number) => number) {
    const { loom } = this, W = 1240, x0 = CX - W / 2, scale = W / 1200, topY = 226, square = 37 * scale, pitch = 77 * scale, under = topY + 327 * scale, right = x0 + 15 * pitch + square;
    const out = prog(b, SEW.out, SEW.end) * 16, back = prog(b, SEW.back, SEW.done) * 16, dyed = (i: number) => smooth(SEW.done + i * 0.03, SEW.done + 0.5 + i * 0.03, b);

    // The name is laid pick by pick into the same folds.
    const grown = easeInOut(prog(b, 45.9, 47.7)), ny = topY + 112 * scale, nh = 140.7 * scale, threads = W / 5, picks = nh / 5;
    if (grown > 0) loom.cloth((u, v) => { const x = x0 + W * u, y = ny + nh * v; return [x, y, 0.35 * fold(x, y)]; }, [40, 6], [0, 0, threads, picks], { art: this.mark, cells: [threads, picks], structure: 1, woven: 0.7, silk: 0.4, fell: grown >= 1 ? 1e6 : picks * grown });

    const stitches: Yarn[] = [], sew = (count: number, y: number, way: number) => {
      for (let i = 0; i < 16; i++) {
        const p = easeOut(clamp(count - i));
        if (p <= 0) continue;
        const a = way > 0 ? x0 + i * pitch : right - i * pitch, colour = mixRgb(orange, paper, dyed(i));
        for (let s = 0; s < 5; s++) { const sy = y + (s + 0.5) * square / 5, reach = square * p; stitches.push({ points: [[a, sy, 2], [a + way * reach * 0.5, sy, 7], [a + way * reach, sy, 2]], width: square / 5 * 1.05, colour, run: i + s * 0.4 }); }
      }
    };
    if (out > 0) loom.shade(x0, topY + 6, out / 16 * W, square, 12, 0.25);
    if (back > 0) loom.shade(right - back / 16 * W, under + 6, back / 16 * W, square, 12, 0.25);
    sew(out, topY, 1); sew(back, under, -1);
    loom.yarns(stitches, 0.8);

    // The needle: along the top, round the end, back underneath and away, with the thread following it.
    if (b > AT.label && b < SEW.done + 0.8) {
      const mid = square / 2, enter = easeOut(prog(b, AT.label, SEW.out)), round = easeInOut(prog(b, SEW.end, SEW.back)), leave = easeIn(prog(b, SEW.done, SEW.done + 0.55)), hop = Math.sin((out + back) * TAU) * (round > 0 && round < 1 ? 0 : 1);
      const top = b < SEW.end, x = top ? lerp(-500, x0, enter) + out / 16 * W : b < SEW.back ? right + 150 * Math.sin(Math.PI * round) : right - back / 16 * W - leave * 1500;
      const y = top ? topY + mid : b < SEW.back ? lerp(topY + mid, under + mid, round) : under + mid + leave * 60;
      const way = lerp(1, -1, round), angle = (b < SEW.end ? 0 : Math.PI * round) + hop * 0.10 * (top ? 1 : -1), dx = Math.cos(angle), dy = Math.sin(angle), eye: Vec = [x + dx * 74, y + dy * 74 + hop * 9, 20];
      const last: Vec = top ? [x0 + out / 16 * W - 6, topY + mid, 3] : back > 0 || leave > 0 ? [right - Math.floor(back) * pitch, under + mid, 3] : [right, topY + mid, 3];
      const slack = 70 + 26 * hop, tail: Vec[] = [];
      for (let i = 0; i <= 16; i++) { const u = i / 16, k = Math.sin(Math.PI * u) * (1 - leave * 0.8); tail.push([lerp(last[0], eye[0], u) - way * 46 * k, lerp(last[1], eye[1], u) + slack * k, 8]); }
      if (out > 0) loom.yarns([{ points: tail, width: 8, colour: orange }], 0.7);
      const c = loom.begin();
      c.save(); c.translate(eye[0], eye[1]); c.rotate(angle);
      const steel = c.createLinearGradient(0, -5, 0, 5); steel.addColorStop(0, '#fff'); steel.addColorStop(0.45, '#d9dde6'); steel.addColorStop(1, '#7d8494');
      c.shadowColor = 'rgba(0,0,40,.45)'; c.shadowBlur = 10 * loom.res; c.shadowOffsetY = 9 * loom.res;
      c.fillStyle = steel; c.beginPath(); c.moveTo(-12, 0); c.quadraticCurveTo(-10, -5.5, 6, -5.5); c.lineTo(60, -4.4); c.lineTo(176, 0); c.lineTo(60, 4.4); c.lineTo(6, 5.5); c.quadraticCurveTo(-10, 5.5, -12, 0); c.fill();
      c.shadowColor = 'transparent'; c.fillStyle = ORANGE; c.beginPath(); c.ellipse(3, 0, 9, 2.1, 0, 0, TAU); c.fill();
      c.restore();
      loom.lay();
    }

    const d = loom.begin(), text = measure('Come and feel the cloth.', -0.025), size = 112;
    d.fillStyle = IVORY;
    d.save(); d.beginPath(); d.rect(0, 672, WIDTH, 150); d.clip();
    text.glyphs.forEach((glyph, i) => { const p = spring((b - SEW.done - i * 0.022) * BEAT, 2.4, 0.66); letter(d, glyph, { x: CX - text.width * size / 2 + (glyph.x + glyph.w / 2) * size, y: 778 + (1 - p) * 140, size }); });
    d.restore();
    const line = (words: string, x: number, y: number, s: number, from: number, align: CanvasTextAlign, weight = 500, alpha = 1) => { const p = easeOut(prog(b, from, from + 0.8)); d.globalAlpha = p * alpha; small(d, words, x, y + (1 - p) * 22, s, weight, align); d.globalAlpha = 1; };
    line('kolanka.lk', CX, 890, 48, 48.8, 'center', 600);
    line('Colombo', 96, 976, 30, 49.2, 'left', 600); line('702 Galle Road, Colombo 03', 96, 1014, 26, 49.3, 'left', 450, 0.85);
    line('AB’89 Kandy', WIDTH - 96, 976, 30, 49.2, 'right', 600); line('103 A26, Kandy 20000', WIDTH - 96, 1014, 26, 49.3, 'right', 450, 0.85);
    line('Site by Ardeno Studio', CX, 1014, 24, 49.6, 'center', 450, 0.8);
    loom.lay();
  }
}
