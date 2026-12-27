// "And to All, a Good Hunt": a bedtime story about the Secret Santa Hunt, the game the Leo Club of ESOFT Uni Colombo played at NOCTELLE '26. It is
// told by torchlight. A beam looks for presents that would rather not be found; the QR code on a gift tag turns out to be a town built of them.
// All times are in beats: 120 a minute, so 120 beats is 60 seconds. voice.py and score.py use the same numbers.
import { bezier, clamp, easeIn, easeInOut, easeOut, hash, knock, lerp, prog, smooth, spring } from '../film/motion';
import { CODE } from './code';
import { FACES, type Cushion } from './letters';
import { add, at, chain, cross, hex, mix, mul, norm, point, pose, scale, size, Stage, sub, turn, type Block, type Dot, type Gift, type Lamp, type Pose, type Rect, type V3, type Wrap } from './stage';

export { HEIGHT, WIDTH } from './stage';
export const FPS = 60;
export const BEATS = 120;
export const FRAMES = BEATS * 30;
export type Pictures = Record<string, HTMLImageElement>;

const go = (b: number, from: number, to: number, ease: (p: number) => number = easeInOut) => ease(prog(b, from, to));
const bounce = (b: number, from: number, hz = 1.6, z = 0.42) => spring((b - from) / 2, hz, z);
const TAU = Math.PI * 2;
const swift = bezier(0.5, 0, 0.1, 1), fall = (p: number) => p * p;
// Moves through a list of [beat, ...values], easing from one to the next.
function along(b: number, keys: number[][], ease: (p: number) => number = p => p * p * (3 - 2 * p)): number[] {
  if (b <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) if (b < keys[i][0]) { const p = ease(prog(b, keys[i - 1][0], keys[i][0])); return keys[i].slice(1).map((v, k) => lerp(keys[i - 1][k + 1], v, p)); }
  return keys[keys.length - 1].slice(1);
}
// The same, but without stopping at each one: for a camera in flight.
function flight(b: number, keys: number[][]): number[] {
  let i = 1; while (i < keys.length - 1 && b > keys[i][0]) i++;
  const [a, c, d, e] = [keys[Math.max(0, i - 2)], keys[i - 1], keys[i], keys[Math.min(keys.length - 1, i + 1)]], t = prog(b, c[0], d[0]), long = d[0] - c[0];
  return c.slice(1).map((_, k) => {
    const j = k + 1, m0 = d === c || c === a ? 0 : (d[j] - a[j]) / (d[0] - a[0]) * long, m1 = e === d ? 0 : (e[j] - c[j]) / (e[0] - c[0]) * long, t2 = t * t, t3 = t2 * t;
    return c[j] * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + d[j] * (3 * t2 - 2 * t3) + m1 * (t3 - t2);
  });
}

// ---------------------------------------------------------------- colours and people
const VELVET = hex('#7c0b1c'), WINE = hex('#4b0712'), CREAM = hex('#fbf1de'), GOLD = hex('#f0b54a'), BLUSH = hex('#ff9f8e'), SNOW = hex('#efe6d6');
const TORCH = [4.1, 3.35, 2.35], DARK = { low: [0.010, 0.003, 0.005], high: [0.022, 0.008, 0.012] };
const TEAMS = ['reindeer', 'elves', 'snowmen', 'gingerbread'], NAMES = ['Reindeer', 'Elves', 'Snowmen', 'Gingerbread'];
const SHADE = [[5.2, 2.0, 0.7], [0.7, 4.4, 1.1], [0.8, 2.7, 5.0], [5.0, 3.1, 0.5]]; // The game's own team colours, as light.
const HANG = 3.9; // How big a mascot usually is.

// When things fly, a frame is made of more moments.
const BUSY = [[16, 22.9], [26, 30], [37.2, 41.2], [45.4, 52], [57.4, 61.4], [87, 89.2], [97.4, 98.4]];

// The voice, for the few things that follow it word by word, is in voice.py.
const CITY = 33, HALF = (CITY - 1) / 2;
const dark = (r: number, c: number) => CODE[r]?.[c] === '#';
const corner = (r: number, c: number) => (r < 7 && (c < 7 || c > CITY - 8)) || (r > CITY - 8 && c < 7);
const PRIZE = (() => { let best = [0, 0], far = 99; for (let r = 8; r < CITY - 8; r++) for (let c = 8; c < CITY - 8; c++) { const d = Math.hypot(r - HALF - 1, c - HALF); if (dark(r, c) && d < far) { far = d; best = [r, c]; } } return { x: best[1] - HALF, z: best[0] - HALF, r: best[0], c: best[1] }; })();

export class Film {
  private s: Stage; private pic: Record<string, WebGLTexture> = {}; private soft: Record<string, Cushion> = {};
  private tag: WebGLTexture; private last: WebGLTexture; private query: WebGLTexture; private print: WebGLTexture | null = null;

  constructor(canvas: HTMLCanvasElement, pictures: Pictures, factor = 1) {
    const s = this.s = new Stage(canvas, factor);
    for (const [name, image] of Object.entries(pictures)) this.pic[name] = s.picture(image, image.naturalWidth, image.naturalHeight);
    for (const name of [...TEAMS, 'candy', 'penguins', 'microphone', 'coal']) this.soft[name] = s.cushion(pictures[name]);
    s.letters([['serif', "ReindrElvsSowmGgbaThcnutSNOCTL!.♪ 0123456789"], ['italic', "Theelvsardcidng…foyubtpqwk'SHPx,.!"], ['figures', '0123456789+−-:']]);
    this.tag = this.drawTag(pictures.tag, false); this.last = this.drawTag(pictures.tag, true);
    this.query = this.drawn(256, 384, c => {
      c.beginPath(); c.moveTo(56, 14); c.lineTo(200, 14); c.lineTo(244, 62); c.lineTo(244, 370); c.lineTo(12, 370); c.lineTo(12, 62); c.closePath(); c.fillStyle = '#f7ecd6'; c.fill();
      c.lineWidth = 5; c.strokeStyle = '#c08f3e'; c.save(); c.translate(128, 192); c.scale(0.9, 0.93); c.translate(-128, -192); c.stroke(); c.restore();
      c.fillStyle = '#6f030d'; c.beginPath(); c.arc(128, 44, 10, 0, TAU); c.fill(); c.font = FACES.figures.replace('1000px', '250px'); c.textAlign = 'center'; c.fillText('?', 128, 300);
    });
  }
  private drawn(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; draw(canvas.getContext('2d')!); return this.s.picture(canvas, w, h); }
  // The gift tag as it was printed. On the last one the small print is about the night.
  private drawTag(art: HTMLImageElement, end: boolean) {
    return this.drawn(1024, 1536, c => {
      c.drawImage(art, 0, 0, 1024, 1536); c.textAlign = 'center';
      const say = (text: string, y: number, px: number, face: keyof typeof FACES, colour: string) => { c.font = FACES[face].replace('1000px', `${px}px`); c.fillStyle = colour; c.fillText(text, 512, y); };
      if (end) { say('The Secret', 452, 118, 'serif', '#6f030d'); say('Santa Hunt', 556, 118, 'italic', '#6f030d'); } else { say('The Secret Santa Hunt', 436, 62, 'italic', '#6f030d'); say('N° 01', 556, 128, 'serif', '#6f030d'); }
      const cell = TAG.code / CITY, x = 512 - TAG.code / 2, y = TAG.y - TAG.code / 2;
      c.fillStyle = '#fbf6ec'; c.fillRect(x - 26, y - 26, TAG.code + 52, TAG.code + 52); c.strokeStyle = '#b08a45'; c.lineWidth = 3; c.strokeRect(x - 26, y - 26, TAG.code + 52, TAG.code + 52);
      c.fillStyle = '#2a0509'; for (let r = 0; r < CITY; r++) for (let k = 0; k < CITY; k++) if (dark(r, k)) c.fillRect(x + k * cell, y + r * cell, cell + 0.4, cell + 0.4);
      if (end) { say("NOCTELLE ’26 · 13 December 2026", 1192, 47, 'serif', '#6f030d'); say('Leo Club of ESOFT Uni Colombo', 1250, 47, 'italic', '#5a3a30'); }
      else { say('Scan me · or type XMAS26', 1190, 44, 'serif', '#5a3a30'); say('Please leave me where you found me', 1246, 46, 'italic', '#6f030d'); }
    });
  }

  render(frame: number, samples = BUSY.some(([from, to]) => frame / 30 >= from && frame / 30 < to) ? 10 : 6) {
    const s = this.s, b0 = frame / 30;
    if (b0 >= SNAP && b0 < 82 && !this.print) { this.expose(SNAP - 0.02, 8, (SNAP - 0.02) * 30, 0); this.print = s.photograph(); }
    this.expose(b0, samples, frame, 0.55);
    // Three flashes: the code is read, somebody takes a picture, and the winners land.
    const flash = (b0 >= 45 ? 0.16 * Math.exp(-(b0 - 45) * 7) * +(b0 < 47) : 0) + (b0 >= SNAP ? Math.exp(-(b0 - SNAP) * 3.4) * +(b0 < 80) : 0) + (b0 >= 60.75 ? 0.34 * Math.exp(-(b0 - 60.75) * 6) * +(b0 < 63) : 0);
    s.finish(frame, clamp(flash), 0.7 * smooth(63.5, 65, b0) * +(b0 < 70.5));
  }
  private expose(b0: number, samples: number, frame: number, open: number) {
    const s = this.s; s.begin(b0 / 2);
    for (let k = 0; k < samples; k++) {
      // Each frame is several moments added up: that is the motion blur, the smooth edges and the soft focus.
      const b = open ? (frame + ((k + 0.5) / samples - 0.5) * (b0 > 46 && b0 < 52 ? open * 0.75 : open)) / 30 : b0, r = Math.sqrt((k + 0.5) / samples), a = k * 2.39996;
      s.moment(k, [(((k * 0.7548776662 + 0.5) % 1) - 0.5) * 1.3, (((k * 0.5698402909 + 0.5) % 1) - 0.5) * 1.3], [r * Math.cos(a), r * Math.sin(a)]);
      this.moment(Math.max(0, b));
      s.keep(1 / samples);
    }
  }
  private moment(b: number) {
    if (b < 16.9) this.hall(b); else if (b < 33.0) this.teams(b); else if (b < 41) this.clock(b); else if (b < DIVE) this.find(b); else if (b < 62.9) this.town(b);
    else if (b < 70.5) this.coal(b); else if (b < SNAP) this.sing(b); else if (b < 86) this.late(b); else if (b < 104.6) this.podium(b); else this.goodnight(b);
  }

  // ---------------------------------------------------------------- things
  // A mascot on its string. (x, y) is where its loop hangs when it is still, `long` how far above that it is tied.
  private hang(who: string, x: number, y: number, z: number, more: { s?: number; ry?: number; swing?: number; tip?: number; long?: number; string?: boolean; stretch?: number; glow?: number } = {}) {
    const { s = HANG, ry = 0, swing = 0, tip = 0, long = 8, string = true, stretch = 1, glow = 0 } = more, k = this.soft[who];
    const root = chain(at(x, y + long, z), turn(tip, 0, swing));
    if (string) this.s.blocks([{ pose: chain(root, at(0, -long / 2, 0), size(0.028, long, 0.028)), colour: hex('#8a1226'), fuzz: 0.6 }], false);
    this.s.puff(chain(root, at(0, -long, 0), turn(0, ry, 0), size(s / Math.sqrt(stretch), s * stretch, s), at(-k.hook, -0.49, 0)), this.pic[who], k, glow);
  }
  // A mascot standing on something: (x, y) is the ground under it.
  private stand(who: string, x: number, y: number, z: number, more: { s?: number; ry?: number; rz?: number; stretch?: number; lean?: number; glow?: number } = {}) {
    const { s = HANG, ry = 0, rz = 0, stretch = 1, lean = 0, glow = 0 } = more;
    this.s.puff(chain(at(x, y, z), turn(lean, 0, rz), size(s / Math.sqrt(stretch), s * stretch, s), at(0, 0.485, 0), turn(0, ry, 0)), this.pic[who], this.soft[who], glow);
  }
  // A present on the ground that can squash, hop and look round.
  private gift(wrap: Wrap, x: number, y: number, z: number, s: number, ry = 0, more: { stretch?: number; lean?: number; lift?: number; tilt?: number; glow?: number; dim?: number } = {}): Gift {
    const k = more.stretch ?? 1; return { pose: chain(at(x, y, z), turn(0, ry, more.lean ?? 0), size(s / Math.sqrt(k), s * k, s / Math.sqrt(k))), wrap, lift: more.lift, tilt: more.tilt, glow: more.glow, dim: more.dim };
  }
  private asked(g: Gift) { this.s.card(chain(g.pose, at(0.24, 0.42, 0.535), turn(-0.10, 0, -0.16)), this.query, 0.30, 0.45); }
  private walls(floor: number, wall: number, colour = VELVET, damask = 0.55) {
    this.s.cloth({ pose: at(-24, 16, wall), w: 48, h: 32, colour, damask });
    this.s.cloth({ pose: chain(at(-24, floor, wall), turn(Math.PI / 2, 0, 0), size(1, -1, 1)), w: 48, h: 34, colour: scale(colour, 0.7), damask: 0 });
  }
  // Fairy lights along a wire that sags between nails.
  private lights(from: V3, to: V3, count: number, sag: number, b: number, on = 1, salt = 0, r = 0.11): Dot[] {
    return Array.from({ length: count }, (_, i) => { const p = (i + 0.5) / count, q = mix(from, to, p); q[1] -= sag * 4 * p * (1 - p); const tw = 0.62 + 0.38 * Math.sin(b * 1.9 + hash(i + salt) * TAU); return { p: q, r: r * (1 + 0.25 * tw), colour: [3.4, 1.9, 0.75], a: tw * on }; });
  }
  private snow(b: number, count: number, middle: V3, room: V3, colour: V3 = [0.75, 0.72, 0.7], lit = true, r = 0.045, down = 0.42): Dot[] {
    return Array.from({ length: count }, (_, i) => {
      const wrap = (v: number, n: number) => ((v % n) + n) % n - n / 2, y = hash(i + 3) * room[1] - b * down * (0.6 + 0.8 * hash(i + 9));
      return { p: [middle[0] + wrap(hash(i) * room[0] + Math.sin(b * 0.35 + i) * 0.5, room[0]), middle[1] + wrap(y, room[1]), middle[2] + wrap(hash(i + 6) * room[2], room[2])], r: r * (0.5 + hash(i + 12)), colour, a: 0.9, lit };
    });
  }
  private confetti(b: number, from: number, origin: V3, count: number, power = 1, floor = -99): Block[] {
    const t = (b - from) / 2; if (t <= 0) return [];
    const colours = [GOLD, CREAM, hex('#3f9c4e'), hex('#c01c33'), hex('#7ccdf5')];
    return Array.from({ length: count }, (_, i) => {
      const a = hash(i) * TAU, up = 5 + 9 * hash(i + 40), out = (1.5 + 6 * hash(i + 80)) * power, drag = 1.7, k = (1 - Math.exp(-drag * t)) / drag;
      const y = origin[1] + up * power * k - 1.55 * Math.max(0, t - 0.25) ** 1.25, flat = y < floor;
      const p = pose(origin[0] + Math.cos(a) * out * k + Math.sin(t * 3 + i) * 0.22, flat ? floor + 0.02 : y, origin[2] + Math.sin(a) * out * k * 0.6, flat ? Math.PI / 2 : t * (3 + 5 * hash(i + 5)) + i, t * 2 * hash(i + 6) + i, flat ? i : t * 3 * hash(i + 7));
      return { pose: mul(p, size(0.13, 0.20, 0.012)), colour: colours[i % 5], gloss: 0.7, metal: i % 5 === 0 ? 1 : 0.1 };
    });
  }
  private sparks(b: number, from: number, origin: V3, count: number, colour: V3, power = 1): Dot[] {
    const t = (b - from) / 2; if (t <= 0 || t > 1.6) return [];
    return Array.from({ length: count }, (_, i) => { const a = hash(i + 200) * TAU, e = hash(i + 240) * 2 - 1, v = (3 + 8 * hash(i + 280)) * power, k = (1 - Math.exp(-2.6 * t)) / 2.6, f = Math.sqrt(1 - e * e); return { p: [origin[0] + Math.cos(a) * f * v * k, origin[1] + e * v * k - 1.3 * t * t, origin[2] + Math.sin(a) * f * v * k], r: 0.26 * (0.4 + hash(i + 300)), colour, a: Math.exp(-2.4 * t) * 1.6, star: 1 }; });
  }

  // ---------------------------------------------------------------- 0 to 17: a torch in a dark hall
  private hall(b: number) {
    const s = this.s, F = -2.7, on = b < 1.5 ? 0 : b < 1.62 ? 0.7 : b < 1.74 ? 0.1 : 1; // It takes two clicks.
    const [ax, ay, az, wide] = along(b, [[1.5, -6.4, -2.4, -2, 13], [3.2, -5.6, 0.2, -5, 13], [4.6, -4.2, 1.7, -5.6, 14], [7.2, 3.6, 1.5, -5.6, 15], [8.6, 3.4, -1.6, -3, 13], [9.6, -3.3, -2.1, -1, 12], [10.9, -3.0, -2.2, -1, 12], [11.5, 0.7, -2.1, -0.6, 12], [12.5, 0.9, -2.2, -0.6, 12], [13.2, 7.6, -1.6, -1.6, 13], [14.3, 8.6, 2.4, -1.8, 24], [15.0, 8.0, 1.0, -1.8, 24], [15.5, 0.15, -2.4, 2.6, 7], [17, 0.15, -2.4, 2.6, 6]]);
    const shake = [Math.sin(b * 2.3) * 0.07 + Math.sin(b * 5.1) * 0.03, Math.sin(b * 1.9 + 1) * 0.06];
    const [ex, ey, ez, tx, ty, tz] = along(b, [[0, -0.8, 0.5, 13, -0.8, 0.5, 0], [7.5, 0.5, 0.6, 12.2, 0.5, 0.5, 0], [10, -1.0, 0.0, 11.2, -1.2, -0.7, 0], [12.6, 0.6, 0.0, 11.0, 0.8, -0.6, 0], [14.3, 4.6, 0.2, 12.4, 6.2, 0.9, 0], [15.6, 0.6, -1.3, 8.0, 0.3, -1.9, 2], [16.2, 0.2, -1.9, 6.4, 0.15, -2.25, 2.6]]);
    const dive = go(b, 16.35, 16.95, easeIn), eye = mix([ex, ey, ez], [0.15, -1.55, 2.9], dive), to = mix([tx, ty, tz], [0.15, -2.4, 2.55], dive), hand = add(eye, [1.7, -0.9 + 0.8 * dive, 0.4]);
    const pop = b > 16.1 ? spring((b - 16.1) / 2, 2.2, 0.35) : 0, sign = smooth(5.2, 6.4, b) * (1 - 0.75 * smooth(8, 9.6, b)) * (0.9 + 0.1 * Math.sin(b * 11));
    s.world({ lamps: [{ pos: hand, aim: [ax + shake[0], ay + shake[1], az], wide, soft: 0.3, colour: scale(TORCH, on * (1 - 0.6 * dive)), air: 1.0 }, { pos: [0.15, -2.1, 2.6], aim: [0.15, 5, 2.4], wide: 40, colour: scale([6, 4, 1.8], pop), air: 2.2 }, { pos: [0, 1.4, 1], aim: [0, 1.4, -6], wide: 62, soft: 0.9, colour: scale([0.9, 0.42, 0.14], sign) }], low: scale(DARK.low, 0.8), high: scale(DARK.high, 0.8), sparkle: 0.5 });
    s.camera(eye, to, 0, 40, 0.03);
    // Each present sits still until the light has been on it for a moment, then hops out of it.
    const hop = (wrap: Wrap, x0: number, x1: number, z: number, size_: number, seen: number, off: number, ry: number, dim = 1) => {
      const jump = prog(b, off, off + 0.55), again = prog(b, off + 0.62, off + 1.1), gone = b > off, start = knock((b - seen) / 2, 3.2, 5) * 0.22;
      const x = lerp(x0, lerp(x0, x1, 0.55), jump) + (x1 - x0) * 0.45 * again, y = 4 * jump * (1 - jump) * 0.9 + 4 * again * (1 - again) * 0.6;
      const crouch = -0.26 * smooth(off - 0.3, off - 0.05, b) * (1 - +gone) + 0.22 * Math.sin(jump * Math.PI) - 0.25 * Math.sin(clamp((b - off - 0.55) / 0.16) * Math.PI) * +(b < off + 0.75);
      return this.gift(wrap, x, F + y, z, size_, ry + knock((b - seen) / 2, 2.2, 3) * 0.5, { stretch: 1 + start + crouch, lean: -Math.sign(x1 - x0) * 0.28 * Math.sin(jump * Math.PI), dim });
    };
    const list = [hop('red', -3.3, -7.8, -1.0, 1.7, 9.6, 10.6, 0.5), hop('cream', 0.0, -2.4, -0.9, 1.35, 11.45, 12.25, -0.5, 0.45), hop('gold', 1.55, 3.4, -0.3, 1.1, 11.5, 12.45, 0.7), hop('green', -6.2, -9.5, 0.4, 1.3, 2.0, 2.5, 0.2)];
    const big = this.gift('green', 10.2, F, -2.6, 7.6, 0.62), tiny = this.gift('gold', 0.15, F, 2.6, 0.52, 0.55, { stretch: 1 + knock((b - 15.45) / 2, 3.5, 4) * 0.35 - 0.3 * smooth(15.85, 16.08, b) * +(b < 16.1) + 0.12 * pop, lift: pop * 0.9 + 3 * Math.max(0, (b - 16.25) / 2), tilt: pop * 0.5 });
    const draw = () => {
      s.gifts([...list, big, tiny]); this.walls(F, -6);
      s.card(at(0, 1.45, -5.75), this.pic.sign, 11.4, 11.4 * 240 / 1080, { kind: 1, glow: sign * 1.9 });
      for (const x of [-15.2, 0, 15.2]) s.card(at(x, 4.35, -5.4), this.pic.garland, 15.4, 1.12, { kind: 2, glow: 1.5 });
      this.asked(list[0]);
    };
    s.shadows(draw); draw(); s.air();
    s.dots([...this.snow(b, 150, [0, 1, 3], [22, 12, 14], [0.8, 0.75, 0.7], true, 0.035, 0.22), ...this.sparks(b, 16.1, [0.15, -2.1, 2.6], 26, [3, 2, 0.8], 0.16)]);
  }

  // ---------------------------------------------------------------- 17 to 33: the elves sort everyone into four teams
  private dial(b: number) { // The stitches, in the order they are sewn: from the left, along, and round into the face of a clock.
    const list: Block[] = [], sewn = (i: number) => bounce(b, 29.6 + i * 0.036, 3, 0.55);
    for (let i = 0; i < 60; i++) { const a = Math.PI / 2 - (i + 45) / 60 * TAU, k = sewn(i); if (k > 0.01) list.push({ pose: chain(pose(Math.cos(a) * 4.02, Math.sin(a) * 4.02, -1.02, 0, 0, a + ((i + 45) % 5 ? Math.PI / 2 : Math.PI / 2)), size(0.27 * k, 0.075, 0.075)), colour: GOLD, metal: 1, gloss: 0.6 }); }
    return list;
  }
  private hours(b: number, out = 0): Gift[] {
    return Array.from({ length: 12 }, (_, i) => {
      const a = Math.PI / 2 - i / 12 * TAU, k = bounce(b, 31.9 + i * 0.1, 1.9, 0.45), hit = this.hand(b), near = clamp(1 - Math.abs(((hit.tick - i + 18) % 12) - 6) * 1.4), r = 2.95 + out * (9 + 5 * hash(i)), up = (0.25 * near * Math.sin(clamp((b - hit.since) / 0.42) * Math.PI) + out * 7 * hash(i + 3));
      return { pose: chain(at(Math.cos(a) * r, Math.sin(a) * r, -1.1 + up), turn(out * 6 * hash(i + 7), out * 5 * hash(i + 8), a - Math.PI / 2), turn(Math.PI / 2, 0, 0), size(0.94 * Math.max(0.001, k))), wrap: (['gold', 'red', 'cream'] as Wrap[])[i % 3] };
    });
  }
  // The hand of the clock is a torch. It ticks round, then runs.
  private hand(b: number) {
    const k = clamp(Math.floor((b - 33.5) / 0.5), -1, 7), since = 33.5 + k * 0.5, step = k + bounce(b, since, 4.5, 0.5) - 1, run = b > 37.4 ? 24 * ((b - 37.4) / 2.1) ** 2.3 + (b - 37.4) * 0.4 : 0;
    const turned = b < 33.5 ? 0 : Math.max(0, step + 0) + run; return { turned, tick: Math.round(turned) % 12, since: b > 37.4 ? -9 : since };
  }
  private teams(b: number) {
    const s = this.s, wall = -1.2, inn = go(b, 17, 18.2, easeOut), eye = [0.6 * Math.sin((b - 17) * 0.12), 0.1, lerp(9.5, 12, inn) + 0.4 * Math.sin((b - 17) * 0.1)];
    const lit = smooth(29.8, 32.6, b), team = [0, 1, 2, 3].map(i => bounce(b, 21.4 + i * 0.5, 1.5, 0.5));
    const spots = TEAMS.map((_, i): Lamp => ({ pos: [(-5.35 + i * 3.55) * 0.75, 7.2, 5], aim: [-5.35 + i * 3.55, -0.5, wall], wide: 15, soft: 0.6, colour: scale(SHADE[i], 0.50 * clamp(team[i]) * (1 - smooth(24.6, 26, b))), air: 1.2 }));
    s.world({ lamps: [{ pos: mix([3.4, 5.4, 11], [0.4, 0.8, 11], lit), aim: [0, 0, 0], wide: lerp(lerp(17, 34, smooth(21, 22, b)), 28, lit), soft: 0.6, colour: scale([4.4, 3.7, 2.9], (0.35 + 0.65 * inn) * lerp(1, 0.42, smooth(31.4, 33, b))), air: 0.35 }, ...spots], low: [0.03, 0.010, 0.014], high: [0.075, 0.03, 0.034] });
    s.camera(eye, [0, 0, 0], 0, 40, 0.02);
    // First one mascot spins on its string and is somebody else every time it comes round.
    const all = ['reindeer', 'penguins', 'elves', 'candy', 'snowmen', 'gingerbread'], still = 21.2, spin = b < still ? -(((still - b) / 4.2) ** 2.1) * 13 * Math.PI : 0, now = all[((Math.round(-spin / Math.PI) % 6) + 6) % 6];
    const close = go(b, 24.7, 26, easeInOut), up = (i: number) => 11 * go(b, 31.5 + i * 0.12, 32.5 + i * 0.12, easeIn);
    // Then they are a cradle: the first swings in, the last swings out, and back again.
    const HITS = [26.5, 28, 29.5], ANGLE = 0.40, last = HITS.filter(h => h <= b).length, tap = last ? knock((b - HITS[last - 1]) / 2, 3.2, 5) * 0.030 : 0;
    const swing = (i: number) => {
      if (i === 0) { if (b < 26.5) return -ANGLE * Math.sin(prog(b, 25.2, 25.95) * Math.PI / 2) * (b < 25.95 ? 1 : Math.cos(prog(b, 25.95, 26.5) * Math.PI / 2)); if (b > 28 && b < 29.5) return -ANGLE * 0.8 * Math.sin(prog(b, 28, 29.5) * Math.PI); }
      if (i === 3) { if (b > 26.5 && b < 28) return ANGLE * 0.9 * Math.sin(prog(b, 26.5, 28) * Math.PI); if (b > 29.5 && b < 31) return ANGLE * 0.4 * Math.sin(prog(b, 29.5, 31) * Math.PI); }
      return tap * (i % 2 ? 1 : -1);
    };
    const draw = () => {
      if (b < still) this.hang(now, 0, lerp(9, 2.35, bounce(b, 16.9, 1.2, 0.55)), 0, { s: 4.6, ry: spin % Math.PI > Math.PI / 2 ? spin - Math.PI : spin % Math.PI < -Math.PI / 2 ? (spin % Math.PI) + Math.PI : spin % Math.PI, swing: Math.sin(b * 1.7) * 0.02 });
      else TEAMS.forEach((who, i) => {
        const x = lerp(-5.35 + i * 3.55, (i - 1.5) * 2.42, close), k = team[i], from = i === 0 ? 0 : x;
        this.hang(who, i === 0 ? lerp(from, x, go(b, still, 22.2, swift)) : x, (i === 0 ? lerp(2.35, 2.25, k) : lerp(9.5, 2.25, k)) + up(i), 0, { s: i === 0 ? lerp(4.6, HANG, k) : HANG, ry: (1 - clamp(k)) * 2 + 0.10 * Math.sin(b * 0.9 + i) * (1 - close * 0.7), swing: swing(i) + (1 - close) * 0.035 * Math.sin(b * 1.3 + i * 1.7), stretch: 1 + up(i) * 0.02 });
      });
      NAMES.forEach((name, i) => { const k = bounce(b, 21.7 + i * 0.5, 2, 0.45), off = go(b, 24.4 + i * 0.09, 25 + i * 0.09, easeIn); if (k > 0.01 && off < 1) s.write(name, chain(at(-5.35 + i * 3.55, -3.05 - off * 3, 0.5), turn(-off * 1.5, 0, 0)), { size: Math.max(0.001, k) * (i === 3 ? 0.62 : 0.72), deep: 0.14, quiet: true, colour: hex('#ffdc94'), metal: 0.3, gloss: 0.6, glow: 0.10 }); });
      if (b > 29.5) s.blocks(this.dial(b)); if (b > 31.8) s.gifts(this.hours(b));
      s.cloth({ pose: at(-14, 9, wall), w: 28, h: 18, colour: VELVET, damask: 0.8 });
      for (const x of [-7.7, 7.7]) s.card(at(x, 4.15, wall + 0.5), this.pic.garland, 15.4, 1.12, { kind: 2, glow: 1.6 * inn });
    };
    s.shadows(draw); draw(); s.air();
    s.dots([...this.snow(b, 90, [0, 0, 3], [18, 10, 6], [0.5, 0.46, 0.42], true, 0.03, 0.2), ...HITS.flatMap((h, i) => this.sparks(b, h, [(i % 2 ? 2.4 : -2.4), 0.2, 1], 16, [2.4, 1.7, 0.7], 0.35))]);
  }

  // ---------------------------------------------------------------- 33 to 41: the clock starts
  private clock(b: number) {
    const s = this.s, { turned } = this.hand(b), a = Math.PI / 2 - turned / 12 * TAU, gone = go(b, 39.5, 40.9, easeOut), start = smooth(33, 33.6, b), wild = smooth(37.6, 39.4, b), off = 1 - smooth(40.2, 40.9, b);
    const hand: Lamp = { pos: [-Math.cos(a) * 0.4, -Math.sin(a) * 0.4, 0.15], aim: [Math.cos(a) * 6, Math.sin(a) * 6, -1.35], wide: 16, soft: 0.6, colour: scale(TORCH, start * 1.1 * (1 - gone)), air: 2.2 };
    const four = SHADE.map((c, i): Lamp => { const q = a + (i + 0.5) * Math.PI / 2 + b; return { pos: [0, 0, 0.6], aim: [Math.cos(q) * 6, Math.sin(q) * 6, lerp(-1.2, 7, gone)], wide: 19, soft: 0.6, colour: scale(c, 1.5 * wild * off), air: 1.8 }; });
    s.world({ lamps: [{ pos: [-3.5, 6, 10], aim: [0, 0, -1], wide: 28, soft: 0.8, colour: scale([4.4, 3.7, 2.9], 0.42 * (1 - 0.3 * gone)), air: 0 }, hand, ...four], low: mix([0.026, 0.009, 0.013], [0.07, 0.035, 0.04], start), high: mix([0.07, 0.03, 0.034], [0.24, 0.12, 0.11], start) });
    s.camera([0.6 * Math.sin((b - 17) * 0.12) * (1 - start), 0.1 * (1 - start), 12 + 0.4 * Math.sin((b - 17) * 0.1) * (1 - start) - 2.2 * gone - 0.6 * wild], [0, 0, 0], wild * 0.08 * Math.sin(b * 3), 40);
    const draw = () => {
      if (gone < 1) s.gifts(this.hours(b, gone));
      if (b < 41) s.blocks(this.dial(b).map((d, i) => ({ ...d, pose: chain(at(0, 0, gone * 9 * hash(i + 2)), size(1 + gone * (1 + 2 * hash(i))), d.pose) })));
      if (gone < 1) s.blocks([[-0.35, 0.95, 0.24, 0], [0.22, 0.34, 0.40, 1], [-0.35, 0.16, 0.08, 2]].map(([x, w, h, k]) => ({ pose: chain(at(0, 0, (k === 2 ? -0.62 : -0.85) + gone * 14), turn(gone * 3, 0, a), at(x * start, 0, 0), size(Math.max(0.01, w * start), h, k === 2 ? 0.1 : h)), colour: k === 1 ? GOLD : k ? hex('#c01c33') : hex('#d9dde2'), metal: k === 2 ? 0 : 1, gloss: 0.6 })));
      if (b > 39.45) s.write('Go!', chain(at(0, -0.75, lerp(-1, 6.5, go(b, 40.1, 41, easeIn))), turn(0, 0, 0.05)), { size: 3.4 * bounce(b, 39.45, 2, 0.4), deep: 0.22 });
      s.cloth({ pose: at(-14, 9, -1.2), w: 28, h: 18, colour: VELVET, damask: 0.8 });
      for (const x of [-7.7, 7.7]) s.card(at(x, 4.15 + 3 * gone, -0.7), this.pic.garland, 15.4, 1.12, { kind: 2, glow: 1.6 });
    };
    s.shadows(draw); draw(); s.air();
    s.dots([...this.snow(b, 90, [0, 0, 3], [18, 10, 6], [0.5, 0.46, 0.42], true, 0.03, 0.2), ...this.sparks(b, 39.5, [0, 0, 0.5], 60, [3, 2.1, 0.9], 1.3)]);
  }

  // ---------------------------------------------------------------- 41 to 46: you find it, you scan it
  private find(b: number) {
    const s = this.s, H = TAG.h, long = 7, sway = 0.34 * Math.exp(-(b - 41) * 0.62) * Math.cos((b - 41.2) * 2.1) * (1 - smooth(43.6, 44.7, b));
    const root = chain(at(0, H / 2 + long, 0), turn(0, 0, sway)), tag = chain(root, at(0, -long - H / 2, 0), turn(0, sway * 1.6 * (1 - smooth(43.4, 44.4, b)), 0));
    const cy = H * (0.5 - TAG.y / 1536), hold = go(b, 42.8, 44.2, easeInOut), dive = go(b, 45.05, DIVE, bezier(0.6, 0, 0.9, 0.6));
    const eye = mix(mix([-1.8, 0.6, 11.5], [0, cy, 7.6], hold), [0, cy, NEARBY], dive), to = mix(mix([0, 0.2, 0], [0, cy, 0], hold), [0, cy, 0], dive);
    const aim = mix([-9, -2, 0], [0, cy, 0], go(b, 41, 41.75, easeOut)), beep = b >= 45 ? Math.exp(-(b - 45) * 3) : 0;
    s.world({ lamps: [{ pos: add(eye, [1.5 * (1 - dive), -1.2 * (1 - dive), 0.6]), aim, wide: lerp(18, 26, hold), soft: 0.4, colour: scale(TORCH, lerp(1, 0.93, hold) * (1 + 0.5 * beep)), air: 0.7 * (1 - hold) }, { pos: [-8, 6, 3], aim: [0, 0, -2], wide: 30, colour: [0.9, 0.25, 0.25] }], low: DARK.low, high: DARK.high });
    s.camera(eye, to, 0.05 * (1 - hold), 40, 0.10 * (1 - hold));
    const draw = () => {
      this.walls(-6, -7, WINE); s.card(tag, this.tag, H * 2 / 3, H, { curl: 0.02 * (1 - hold), glow: 0.04, dim: 0.36 });
      s.blocks([{ pose: chain(root, at(0, -long / 2 + 0.05, 0.02), size(0.05, long, 0.05)), colour: GOLD, metal: 0.8, gloss: 0.5 }], false);
    };
    s.shadows(draw); draw(); s.air();
    s.dots([...this.lights([-11, 4, -5], [11, 3, -5], 26, 1.6, b, 0.8, 5, 0.17), ...this.lights([-11, -2.2, -6], [11, -3, -6], 22, 1.2, b, 0.5, 60, 0.17), ...this.snow(b, 120, [0, 0, 4], [16, 9, 10], [0.6, 0.56, 0.5], true, 0.03, 0.25)]);
    this.finder(point(tag, [0, cy, 0.05]), H * TAG.code / 1536 / 2 + 0.24, b, 43.45, 45, at());
  }
  // The four corners of the scanner on the phone, and its line.
  private finder(p: V3, half: number, b: number, from: number, read: number, way: Pose) {
    const k = bounce(b, from, 2, 0.5), done = b >= read, out = go(b, read + 0.05, read + 0.9, easeIn); if (k < 0.01 || out >= 1) return;
    const r = half * lerp(1.9, 1, k) * (1 + 0.08 * Math.exp(-Math.max(0, b - read) * 5) * +done + out), colour = done ? [0.05, 0.75, 0.16] : [0.62, 0.02, 0.05], list: Rect[] = [], w = half * 0.065, long = half * 0.42, alpha = clamp(k) * (1 - out);
    for (const x of [-1, 1]) for (const y of [-1, 1]) { list.push({ pose: chain(at(...(p as [number, number, number])), way, at(x * (r - long / 2 + w / 2), y * r, 0)), w: long, h: w, r: w / 2, colour, alpha }, { pose: chain(at(...(p as [number, number, number])), way, at(x * r, y * (r - long / 2 + w / 2), 0)), w, h: long, r: w / 2, colour, alpha }); }
    const line = Math.sin((b - from) * 3.6) * 0.9; if (!done) list.push({ pose: chain(at(...(p as [number, number, number])), way, at(0, line * r, 0)), w: r * 1.8, h: w * 0.5, r: w * 0.25, colour, alpha: 0.9 * smooth(from + 0.2, from + 0.5, b), soft: half * 0.03 });
    this.s.rects(list);
  }

  // ---------------------------------------------------------------- 46 to 63: a town built of presents
  private town(b: number) {
    const s = this.s, P = PRIZE, prize: V3 = [P.x, 0, P.z];
    const [ex, ey, ez, tx, ty, tz, roll] = flight(b, ROUTE);
    const down = go(b, 54.3, 55.9, bezier(0.6, 0, 0.15, 1)), ring = go(b, 55.0, 56.4, easeOut), orbit = 0.7 + (b - 55) * 0.12, close = 4.9 - 0.7 * go(b, 57.4, 60.6, easeInOut) + 2.6 * go(b, 60.75, 61.6, easeOut);
    const low: V3 = [P.x + Math.sin(orbit) * close, 1.5 + 0.5 * go(b, 60.75, 61.6, easeOut), P.z + Math.cos(orbit) * close], burst = b > 60.75;
    const eye = b < 54.3 ? [ex, ey, ez] : [lerp(0, low[0], down), Math.exp(lerp(Math.log(61), Math.log(low[1]), down)), lerp(0.01, low[2], down ** 0.6)], to = b < 54.3 ? [tx, ty, tz] : mix([0, 0, 0], [P.x, burst ? lerp(0.7, 2.1, go(b, 60.75, 61.5, easeOut)) : 0.7, P.z], down);
    const high = smooth(4, 24, eye[1]), rise = (r: number, c: number) => bounce(b, DIVE + 0.15 + Math.hypot(r - HALF, c - HALF) * 0.035, 1.7, 0.45), dim = smooth(54.2, 55.2, b);
    // The light runs ahead of the camera while it is low, and stands over the whole town when it is high.
    const ahead = norm([to[0] - eye[0], 0, to[2] - eye[2]]), sun: Lamp = { pos: mix(add(eye, [-3.5, 7.5, 2]), [-13, 58, 12], high), aim: mix(add(eye, [ahead[0] * 6, -eye[1], ahead[2] * 6]), [0, 0, 0], high), wide: lerp(44, 32, high), soft: 0.6, colour: scale([4.4, 3.8, 3.1], lerp(0.55, 3.7, high ** 1.6) * (1 - 0.95 * dim)) };
    const spot: Lamp = { pos: [P.x - 1.5, 9, P.z + 2.4], aim: prize, wide: 13, soft: 0.5, colour: scale(TORCH, 0.62 * smooth(54.2, 54.5, b)), air: 1.4 };
    // Four torches race each other through the streets. Whoever is first gets it.
    const race = SHADE.map((c, i): Lamp => { const a = orbit + Math.PI + (i - 1.5) * 0.85, p = go(b, 57.3, 60.7, bezier(0.4, 0.05, 0.6, 1)), far = lerp(15, 0.6, p), w = Math.sin(b * 2.2 + i * 2) * 0.22 * (1 - p), q: V3 = [P.x + Math.sin(a + w) * far, 0, P.z + Math.cos(a + w) * far]; return { pos: [q[0] * 1.15 + 1, 9, q[2] * 1.15], aim: q, wide: 13, soft: 0.4, colour: scale(c, 0.62 * smooth(56.9, 57.6, b)), air: 1.8 }; });
    const lamps = b < 54.2 ? [sun] : b < 56.8 ? [spot, sun] : [spot, ...race];
    s.world({ lamps, low: mix([0.10, 0.075, 0.075], [0.012, 0.006, 0.010], dim), high: mix([0.17, 0.15, 0.17], [0.022, 0.012, 0.018], dim), sparkle: 0.8, fog: [0.017, 0.007, 0.013, 0.075 * (1 - high) + 0.0001] });
    s.camera(eye, to, b < 54.3 ? roll : 0, 40, 0.02 * (1 - high));
    const gifts: Gift[] = [], flat = b < DIVE + 0.1;
    for (let r = 0; r < CITY; r++) for (let c = 0; c < CITY; c++) {
      if (!dark(r, c) || (r === P.r && c === P.c)) continue;
      const mid = corner(r, c) && ((r + 1) % (CITY - 7) > 2 && (r % (CITY - 7)) > 1 && (r % (CITY - 7)) < 5 && (c % (CITY - 7)) > 1 && (c % (CITY - 7)) < 5); // The middle of each corner mark is one large present.
      if (mid && !(r % (CITY - 7) === 3 && c % (CITY - 7) === 3)) continue;
      const x = c - HALF, z = r - HALF, n = r * CITY + c, k = rise(r, c), near = Math.hypot(x - eye[0], z - eye[2]), hop = b > 46.6 && b < 51.5 ? 0.30 * Math.max(0, Math.sin((b * 2 + hash(n)) * Math.PI)) * smooth(9, 3, near) : 0;
      // When the gold one is found, everybody steps back to give it room.
      const away = Math.hypot(x - P.x, z - P.z), push = ring * Math.max(0, 3.9 - away) * 1.0 * +(b > 54.9), dir = [(x - P.x) / away, (z - P.z) / away];
      gifts.push({ pose: chain(at(x + dir[0] * push, hop, z + dir[1] * push), turn(0, (hash(n + 7) - 0.5) * 0.10 * k, 0), size(mid ? 3 : 1.0, (mid ? 2.3 : 0.75 + 0.45 * hash(n + 3)) * Math.max(0.02, k), mid ? 3 : 1.0)), wrap: hash(n) < 0.17 ? 'green' : 'red', dim: lerp(0.9, 0.36, high) });
    }
    const shine = smooth(54.1, 54.4, b), lift = go(b, 58.6, 60.7, easeInOut), pop = burst ? spring((b - 60.75) / 2, 2.2, 0.35) : 0, tremble = smooth(59, 60.7, b) * (1 - +burst) * Math.sin(b * 40) * 0.05;
    const gold: Gift = this.gift('gold', P.x + tremble, 0.55 * lift * (1 - +burst) + 0.3 * Math.exp(-Math.max(0, b - 60.75) * 3) * +burst, P.z, lerp(1.0, 1.45, ring), lerp(0, 0.75 + (b - 55) * 0.3, ring), { stretch: Math.max(0.03, rise(P.r, P.c)) * (1 + 0.1 * knock((b - 55.6) / 2, 2.4, 3)), glow: 0.35 * shine * (1 - down) + 0.05, lift: pop * 0.6 + 5 * Math.max(0, (b - 60.9) / 2), tilt: pop * 0.6 });
    const draw = () => {
      s.blocks([{ pose: chain(at(0, -0.5, 0), size(90, 1, 90)), colour: scale(SNOW, 0.95), gloss: 0.1, fuzz: 0.31 }], false);
      s.gifts(gifts, false); s.gifts([gold]);
      if (b > 46.7 && b < 52) TENS.forEach(([r, c, t], i) => { const k = bounce(b, t, 1.8, 0.4), out = go(b, t + 1.35, t + 1.75, easeIn); if (k < 0.02 || out >= 1) return; const p: V3 = [c - HALF, 0.9 + 1.1 * k, r - HALF], look = Math.atan2(eye[0] - p[0], eye[2] - p[2]); s.write('+10', chain(at(p[0], p[1], p[2]), turn(0, look, 0.10 * (i % 2 ? 1 : -1))), { size: 1.5 * k * (1 - out), face: 'figures', deep: 0.18 }); });
      if (burst) { const look = Math.atan2(eye[0] - P.x, eye[2] - P.z); s.write('+50', chain(at(P.x, 0.4 + 1.25 * bounce(b, 60.75, 1.5, 0.45), P.z), turn(-0.05, look + 0.35 * Math.exp(-(b - 60.75) * 2), 0)), { size: 2.5 * bounce(b, 60.75, 1.8, 0.42), face: 'figures', deep: 0.22 }); }
    };
    if (!flat) s.shadows(draw); draw(); if (b > 54.2) s.air();
    s.dots([...this.snow(b, 220, [eye[0] + ahead[0] * 5, 4, eye[2] + ahead[2] * 5], [18, 9, 18], [0.9, 0.88, 0.85], true, 0.04, 0.5).map(d => ({ ...d, a: (1 - high) * 0.9 })), ...this.sparks(b, 60.75, [P.x, 1.6, P.z], 90, [3.4, 2.4, 1.0], 1.1), ...(b > 54.1 && b < 57.5 ? [{ p: [P.x + 0.3, 1.5, P.z + 0.3], r: lerp(5.5, 0.9, down) * (0.75 + 0.25 * Math.sin(b * 9)), colour: [3.2, 2.3, 1.0], a: shine * (1 - smooth(56, 57.4, b)), star: 1 }] as Dot[] : [])]);
    if (b > 52.2 && b < 54.4) this.finder([0, 3, 0], 18.4, b, 52.5, 53.5, turn(-Math.PI / 2, 0, 0));
  }

  // ---------------------------------------------------------------- 63 to 70.5: and coal
  private coal(b: number) {
    const s = this.s, F = -2.6, pop = b > 63.45 ? spring((b - 63.45) / 2, 1.8, 0.4) : 0, up = prog(b, 63.45, 64.35), y = F + 1.3 + (4 * up * (1 - up) * 2.7 - 1.15 * up), landed = b > 64.35, thud = Math.exp(-Math.max(0, b - 64.35) * 3) * +landed, slam = b > 65 ? Math.exp(-(b - 65) * 3) : 0;
    const tip = 1.50 * fall(prog(b, 67.8, 69.35)), end = b > 69.35 ? Math.exp(-(b - 69.35) * 3) : 0, shake = (thud * 0.05 + slam * 0.10 + end * 0.10) * Math.sin(b * 60);
    s.world({ lamps: [{ pos: [-1.2, 10, 4.5], aim: [0.2, F, 0.2], wide: 25, soft: 0.45, colour: [4.6, 4.2, 3.7], air: 0.75 }], low: DARK.low, high: DARK.high, sparkle: 0.35 });
    s.camera([lerp(0, 0.5, go(b, 63, 70)), 0.6 + shake, lerp(11.6, 10.4, go(b, 63, 70))], [0.1, -0.55 + shake, 0], 0, 38, 0.03);
    const box = this.gift('red', -2.3, F, -0.6, 2.2, 0.45, { stretch: 1 + 0.10 * Math.sin(b * 26) * smooth(62.9, 63.3, b) * +(b < 63.45) + 0.12 * knock((b - 63.45) / 2, 2.5, 4), lift: pop * 0.32, tilt: pop * 0.95 });
    const draw = () => {
      s.gifts([box]);
      if (b > 63.45) s.puff(chain(at(lerp(-2.3, 0.75, up), landed ? F + 0.86 : y, lerp(-0.6, 2.0, up)), turn(0.1, 0.25, lerp(2.4, 0.06, up) + 0.12 * knock((b - 64.35) / 2, 2.6, 5)), size(2.05)), this.pic.coal, this.soft.coal, 0.02, 0, 0.30);
      if (b > 64.4) s.write('−5', chain(at(2.4, F + 0.02 + 9 * (1 - fall(prog(b, 64.4, 65))), -1.4), turn(tip, -0.22, 0.05 * knock((b - 65) / 2, 2, 3)), at(0, 0.0, 0)), { size: 4.4, face: 'figures', colour: BLUSH, metal: 0, gloss: 0.5, deep: 0.2, glow: 0.03 });
      this.walls(F, -7, WINE, 0.4); this.asked(box);
    };
    s.shadows(draw); draw(); s.air();
    const puff = (from: number, x: number, z: number, n: number, wide: number): Dot[] => b <= from ? [] : Array.from({ length: n }, (_, i) => { const t = (b - from) / 2, a = hash(i + from) * TAU, k = 1 - Math.exp(-3 * t); return { p: [x + Math.cos(a) * wide * k * (0.5 + hash(i)), F + 0.15 + 0.7 * k * hash(i + 4), z + Math.sin(a) * wide * k * 0.6], r: 0.35 + 0.6 * k, colour: [0.10, 0.09, 0.085], a: Math.exp(-2.2 * t), lit: true }; });
    s.dots([...puff(63.45, -2.3, -0.4, 20, 1.2).map(d => ({ ...d, p: add(d.p, [0, 1.9, 0]) })), ...puff(64.35, 0.75, 2, 30, 1.8), ...puff(65, 2.4, -1.2, 40, 2.6), ...puff(69.35, 2.2, 1, 40, 3), ...this.snow(b, 60, [0, 1, 2], [12, 9, 8], [0.5, 0.5, 0.5], true, 0.03, 0.2)]);
  }

  // ---------------------------------------------------------------- 70.5 to 77: carols, and a pose
  private sing(b: number) {
    const s = this.s, F = -3.1, NOTES = [71, 71.5, 72, 73, 73.5, 74, 75, 75.5, 76, 76.5], beat = (i: number) => { const n = NOTES.filter(t => t <= b + 0.02 * i); return n.length ? Math.exp(-(b - n[n.length - 1]) * 4.5) : 0; }, posed = go(b, 75.9, 76.6, swift), sway = Math.sin((b - 71) * Math.PI / 2) * 0.13 * (1 - posed);
    s.world({ lamps: [{ pos: [-2.5, 9, 10], aim: [0, -1, -0.5], wide: 28, soft: 0.6, colour: scale([4.6, 3.9, 3.0], 1), air: 0.35 }, ...SHADE.map((c, i): Lamp => ({ pos: [-7.5 + i * 5, 7.5, -2.5], aim: [-4.6 + i * 3.07 + Math.sin(b * 0.8 + i) * 1.4, F, 0.5], wide: 13, soft: 0.6, colour: scale(c, 0.5), air: 1.3 }))], low: [0.035, 0.012, 0.018], high: [0.08, 0.035, 0.04] });
    s.camera([0.8 * Math.sin((b - 70.5) * 0.3) * (1 - posed), 0.1, lerp(lerp(9.5, 12.0, go(b, 70.5, 72.5, easeOut)), 11.2, posed)], [0, -0.35, 0], 0, 40, 0.03);
    const POSES: [number, number, number, number, number][] = [[-3.7, F, 0.7, 0.26, -0.1], [-1.35, F, -0.4, -0.16, 0], [1.5, F, 0.1, 0.13, 0], [4.0, F, 0.6, -0.34, 0.1]];
    const draw = () => {
      TEAMS.forEach((who, i) => {
        const x0 = [-5.1, -2.35, 2.35, 5.1][i], z0 = i % 3 ? -0.9 : 0.1, [px, py, pz, rz, ry] = POSES[i], j = Math.max(0, beat(i)), jump = i === 3 || i === 1 ? 1.5 * Math.sin(prog(b, 76, 77.6) * Math.PI) : 0;
        this.stand(who, lerp(x0, px, posed), lerp(F, py, posed) + 0.34 * j * (1 - posed) + jump, lerp(z0, pz, posed), { s: 4.1, rz: lerp(sway * (i % 2 ? 1 : -1), rz, posed), ry: ry * posed + sway * 1.2, stretch: 1 + 0.07 * j * (1 - posed) - 0.05 * Math.exp(-Math.abs(b - 75.95) * 6) });
      });
      s.puff(chain(at(0, F + 1.55 - 5 * go(b, 75.6, 76.3, easeIn), 2.4), turn(0, 0, -sway * 0.35), size(3.1)), this.pic.microphone, this.soft.microphone, 0, 0.1, 0.2);
      NOTES.slice(0, 9).forEach((t, i) => { const p = (b - t) / 3.4; if (p <= 0 || p > 1 || posed > 0.9) return; const side = i % 2 ? 1 : -1, x = side * (0.9 + p * (3.4 + 2.6 * hash(i + 3))); s.write('♪', chain(at(x, -0.7 + p * (3.6 + 1.6 * hash(i)), 2.6 + p * 1.6), turn(0, Math.sin(b * 2 + i) * 0.7, side * -0.2)), { size: 1.05 * bounce(b, t, 2, 0.5) * (1 - posed), deep: 0.13, colour: [GOLD, hex('#5fcf7a'), hex('#7ccdf5'), hex('#ff7a9a')][i % 4], metal: 0.85 }); });
      s.cloth({ pose: at(-15, 9, -3.6), w: 30, h: 12.2, colour: VELVET, folds: 15, deep: 0.42, sway: 0.4 });
      s.cloth({ pose: chain(at(-20, F, -4.5), turn(Math.PI / 2, 0, 0), size(1, -1, 1)), w: 40, h: 22, colour: scale(VELVET, 0.7) });
      for (const x of [-7.7, 7.7]) s.card(at(x, 4.0, -2.4), this.pic.garland, 15.4, 1.12, { kind: 2, glow: 2 });
    };
    s.shadows(draw); draw(); s.air(); s.dots(this.snow(b, 70, [0, 0, 4], [16, 9, 7], [0.5, 0.46, 0.42], true, 0.03, 0.2));
  }

  // ---------------------------------------------------------------- 77 to 86: the picture, then twenty-one minutes to seven
  private late(b: number) {
    const s = this.s, wall = -1.4, drop = go(b, 77.35, 78.3, easeInOut), out = go(b, 78.9, 79.8, easeIn), full = 2 * 12 * Math.tan(20 * Math.PI / 180) * 16 / 9;
    const offs = [82.6, 83.2, 83.8, 84.4], close = smooth(82, 84.6, b), dead = b > 85 ? 0 : 1;
    const four = SHADE.map((c, i): Lamp => ({ pos: [-6 + i * 4, -5.5, 7], aim: [-4.8 + i * 3.2 + Math.sin(b * 0.9 + i * 1.8) * 2.2, 0.4 + Math.cos(b * 0.7 + i) * 1.2, wall], wide: 12, soft: 0.45, colour: scale(c, 0.85 * smooth(78.6, 79.4, b) * +(b < offs[i])), air: 0.9 }));
    s.world({ lamps: [{ pos: [3, 4, 10.5], aim: [0, lerp(0, 0.2, close), wall], wide: lerp(30, 21, close), soft: 0.5, colour: scale(TORCH, 0.92 * dead * lerp(1, 0.8, close)), air: 0.4 }, ...four], low: scale([0.03, 0.011, 0.015], 0.3 + 0.7 * dead), high: scale([0.06, 0.026, 0.03], 0.3 + 0.7 * dead) });
    s.camera([0, 0, 12], [0, 0, 0], 0, 40, 0.01);
    const nine = go(b, 80.6, 81.1, bezier(0.5, 0, 0.2, 1.25)), clang = b > 81 ? knock((b - 81) / 2, 5, 2.2) * 0.02 : 0, big = bounce(b, 79.0, 1.5, 0.6);
    const draw = () => {
      if (big > 0.01) {
        const how = { size: 5.6, face: 'figures' as const, deep: 0.17 }, base = chain(at(0, -1.85 + (1 - big) * -7, 0), turn(clang, clang * 2, 0));
        s.write('6:3', chain(base, at(-1.55, 0, 0)), how);
        s.write(nine < 0.5 ? '8' : '9', chain(base, at(4.1, 1.9, 0), turn(nine < 0.5 ? nine * Math.PI : (nine - 1) * Math.PI, 0, 0), at(0, -1.9, 0)), how);
      }
      if (out < 1 && this.print) { // The picture somebody just took becomes a print and slips off the wall.
        const w = lerp(full, 6.0, drop), h = w * 9 / 16, p = chain(at(lerp(0, 0.2, drop), lerp(0, 0.1, drop) - 9 * out, lerp(0, 0.8, drop)), turn(0, 0, -0.07 * drop - 0.5 * out));
        s.blocks([{ pose: chain(p, at(0, -0.36 * drop, -0.04), size(w + 0.62 * drop, h + 1.3 * drop, 0.05)), colour: scale(CREAM, 0.42), gloss: 0.3 }]);
        s.card(chain(p, at(0, 0, 0.005)), this.print, w, -h, { glow: lerp(1.0, 0.18, drop) });
        if (drop > 0.4) s.write('Poster Pose', chain(p, at(0, -h / 2 - 0.70, 0.0)), { size: 0.62 * go(b, 77.9, 78.4, easeOut), face: 'italic', colour: hex('#7d0a20'), metal: 0, gloss: 0.3, deep: 0.05 });
      }
      s.cloth({ pose: at(-14, 9, -1.4), w: 28, h: 18, colour: VELVET, damask: 0.8 });
    };
    s.shadows(draw); draw(); s.air();
    s.dots(this.snow(b, 80, [0, 0, 3], [18, 10, 6], [0.5, 0.46, 0.42], true, 0.03, 0.2));
  }

  // ---------------------------------------------------------------- 86 to 104.6: the winners
  private podium(b: number) {
    const s = this.s, F = -3.2, open = go(b, 87.2, 89.3, bezier(0.6, 0, 0.2, 1)), LAND = [97.5, 90.75, 88.75], alive = smooth(92.6, 94.2, b), won = b > 97.5 ? 1 : 0, last = 102.75;
    const PL: { x: number; h: number; who: string; name: string; points: number; n: string }[] = [{ x: 0, h: 2.35, who: 'elves', name: 'Elves', points: 105, n: '1' }, { x: -3.75, h: 1.65, who: 'snowmen', name: 'Snowmen', points: 60, n: '2' }, { x: 3.75, h: 1.15, who: 'reindeer', name: 'Reindeer', points: 55, n: '3' }];
    const out = go(b, 103.3, 104.6, easeIn), eye: V3 = [1.0 * Math.sin((b - 86) * 0.16), lerp(-0.1, 0.5, open) + 9 * out, lerp(12.6, 14.2, go(b, 87, 92)) - 0.4 * go(b, 96.2, 98.2, easeInOut)], to: V3 = [0, lerp(-0.3, 0.55, open) + 11 * out, 0];
    const hunt = 1 - open, sweep = (i: number): Lamp => ({ pos: [i ? 7 : -7, 8, 11], aim: alive ? [Math.sin(b * 1.1 + i * 3) * 6, 1.4 + Math.cos(b * 0.9 + i) * 2, -4] : mix([Math.sin(b * 1.7 + i * 2.4) * 5.5, Math.sin(b * 2.3 + i) * 1.4 - 0.4, 3], [i ? 3.75 : -3.75, 0, 0], smooth(87, 88.4, b)), wide: 9, soft: 0.3, colour: scale(i ? SHADE[2] : SHADE[0], (hunt * 1.0 + 0.7 * alive) * smooth(86, 86.4, b)), air: 0.9 });
    const spot = (i: number): Lamp => { const p = PL[i]; return { pos: [p.x * 0.55, 11.5, 6], aim: [p.x, F + p.h + 1, 0], wide: i ? 11 : 13, soft: 0.45, colour: scale(TORCH, (i ? 0.6 : 0.68) * smooth(LAND[i] - 0.9, LAND[i] - 0.3, b)), air: i ? 0.5 : 1.3 }; };
    s.world({ lamps: [{ pos: [-3, 9.5, 12], aim: [0, -0.6, 0], wide: 28, soft: 0.6, colour: scale([3.6, 3.0, 2.3], smooth(87.4, 89.4, b) * (0.8 + 0.2 * alive)) }, spot(0), spot(1), spot(2), sweep(0), sweep(1)], low: mix([0.012, 0.004, 0.006], [0.05, 0.02, 0.022], alive), high: mix([0.025, 0.01, 0.013], [0.10, 0.05, 0.045], alive) });
    s.camera(eye, to, 0, 38, 0.02);
    const count = (i: number) => { const k = bounce(b, LAND[i] + 0.45, 2, 0.45); return k; }, total = Math.round(105 * go(b, 99.5, 102.6, p => 1 - (1 - p) ** 1.6)), dance = (i: number) => (b > last - 0.2 ? Math.abs(Math.sin((b - last) * Math.PI + (i % 2) * Math.PI / 2)) * 0.55 * smooth(last - 0.2, last + 0.3, b) : alive * 0.12 * Math.abs(Math.sin((b + i * 0.5) * Math.PI / 2)));
    const party = b > 97.5 ? this.confetti(b, 97.5, [0, 1.0, 0.5], 230, 1.15, F) : [], more = b > last ? this.confetti(b, last, [0, 0.5, 0], 200, 1.4, F) : [];
    const things = () => {
      PL.forEach((p, i) => {
        const y = F + p.h, land = LAND[i], drop = prog(b, land - 0.55, land), squash = b > land ? 1 - 0.20 * Math.exp(-(b - land) * 4) * Math.cos((b - land) * 9) : 1.06;
        s.blocks([{ pose: chain(at(p.x, F + p.h / 2, 0), size(3.4, p.h, 3.0)), colour: scale(VELVET, 0.8), fuzz: 0.8, gloss: 0.1 }, ...[0, 1].flatMap(top => [-1, 1].map(side => ({ pose: chain(at(p.x, F + (top ? p.h - 0.04 : 0.05), side * 1.5), size(3.48, 0.09, 0.09)), colour: GOLD, metal: 1, gloss: 0.6 }))), ...[-1, 1].map(side => ({ pose: chain(at(p.x + side * 1.70, F + p.h / 2, 1.5), size(0.09, p.h, 0.09)), colour: GOLD, metal: 1, gloss: 0.6 }))]);
        s.write(p.n, at(p.x, F + p.h / 2 - 0.42, 1.52), { size: i ? 1.05 : 1.45, face: 'figures', deep: 0.10 });
        if (b > land - 0.55) this.stand(p.who, p.x, y + 11 * (1 - fall(drop)) + dance(i), 0, { s: i ? 3.7 : 4.3, stretch: squash, ry: won && !i ? 0.2 * Math.sin((b - 97.5) * 1.2) : 0.1 * Math.sin(b * 0.8 + i), rz: 0.06 * Math.sin(b * Math.PI / 2 + i) * alive });
      });
      if (b > 92.6) this.stand('gingerbread', lerp(-13, -6.95, go(b, 92.7, 94.2, easeOut)), F + dance(3) * 1.4 + Math.abs(Math.sin(prog(b, 92.7, 94.2) * Math.PI * 3)) * 0.5, 1.7, { s: 3.0, ry: 0.35, rz: 0.08 * Math.sin(b * Math.PI / 2) });
    };
    const draw = () => {
      things();
      if (party.length) s.blocks(party, false); if (more.length) s.blocks(more, false);
      for (const side of [-1, 1]) s.cloth({ pose: chain(at(side < 0 ? -17.2 : 17.2, 11, 3.1), size(side < 0 ? 1 : -1, 1, 1)), w: 17.4, h: 11 - F - 0.03, colour: VELVET, folds: 11, deep: 0.36, gather: open * 0.56, sway: 0.5 + 2 * Math.sin(open * Math.PI), hem: 0.16 });
      PL.forEach((p, i) => {
        const k = count(i); if (k < 0.02) return; const y = F + p.h + (i ? 4.0 : 4.55), name = i ? 0.60 : 0.95;
        if (i) { s.write(p.name, at(p.x, y + 0.72, 0.4), { size: name * k, colour: CREAM, metal: 0, gloss: 0.45, deep: 0.1, glow: 0.05, quiet: true }); s.write(String(p.points), at(p.x, y - 0.12, 0.4), { size: 0.9 * k, face: 'figures', deep: 0.16, quiet: true }); }
        else if (b > 99.4) s.write(String(total), at(0, y - 0.3, 0.6), { size: (1.9 + 0.25 * bounce(b, last, 2, 0.3)) * bounce(b, 99.4, 2, 0.5), face: 'figures', deep: 0.18, quiet: true });
      });
      if (open > 0) s.cloth({ pose: at(-16, 11, -4.6), w: 32, h: 11 - F, colour: scale(VELVET, 0.75), folds: 13, deep: 0.5, sway: 0.3 });
      if (b > 88.8 && !s.shading) for (const x of [-7.7, 7.7]) s.card(at(x, 5.0, 2.2), this.pic.garland, 15.4, 1.12, { kind: 2, glow: 1.4 + 1.4 * alive });
    };
    s.shadows(draw);
    s.mirrored(F, () => { things(); s.cloth({ pose: at(-16, 11, -4.6), w: 32, h: 11 - F, colour: scale(VELVET, 0.75), folds: 13, deep: 0.5, sway: 0.3 }); for (const side of [-1, 1]) s.cloth({ pose: chain(at(side < 0 ? -17.2 : 17.2, 11, 3.1), size(side < 0 ? 1 : -1, 1, 1)), w: 17.4, h: 11 - F - 0.03, colour: VELVET, folds: 11, deep: 0.36, gather: open * 0.56, sway: 0.5 }); });
    s.cloth({ pose: chain(at(-24, F, -8), turn(Math.PI / 2, 0, 0), size(1, -1, 1)), w: 48, h: 26, colour: scale(WINE, 0.9), gloss: 0.45 }, 0.74);
    draw(); s.air();
    s.dots([...(b > 92.6 ? [0, 1, 2].flatMap(row => this.lights([-10, 5.4 - row * 1.5, -3.6], [10, 5.4 - row * 1.5, -3.6], 26, 1.2, b, 1, row * 40, 0.13).filter((_, i) => b > 92.7 + Math.abs(i - 12.5) * 0.09 + row * 0.15)) : []), ...this.sparks(b, 97.5, [0, 1.6, -0.8], 60, [2.0, 1.4, 0.6], 1.2), ...this.sparks(b, last, [0, 3, 1.2], 90, [3.2, 2.3, 1], 1.3), ...this.snow(b, 70, [0, 1, 6], [20, 11, 8], [0.5, 0.46, 0.42], true, 0.03, 0.2)]);
  }

  // ---------------------------------------------------------------- 104.6 to 120: goodnight
  private goodnight(b: number) {
    const s = this.s, END = 21.5, off = b >= 118.55 ? 0 : 1, x = lerp(-2.4, END, bezier(0.35, 0.1, 0.25, 1)(prog(b, 104.6, 111.4))), up = go(b, 104.6, 105.7, easeOut);
    const eye: V3 = [x, lerp(-7, 0, up) + 0.15 * Math.sin(b * 0.5), 12], to: V3 = [x + 0.9 * (1 - smooth(109, 111.4, b)), lerp(-4, 0, up), 0];
    const peek = b > 116.4 ? bounce(b, 116.4, 1.5, 0.5) * (1 - go(b, 117.75, 118.15, easeIn)) : 0, look = smooth(116.9, 117.3, b) * (1 - smooth(118.0, 118.4, b));
    const aim = mix([x - 0.4, 0, 0], [END + 5.2, -3.3, 1], look);
    s.world({ lamps: [{ pos: add(eye, [2.4, 2.8, 0.5]), aim, wide: lerp(24, 16, look), soft: 0.55, colour: scale(TORCH, 0.98 * off), air: 0.3 }, { pos: [END, 7, 5], aim: [END, 0, 0], wide: 26, soft: 0.8, colour: scale([1.7, 1.3, 0.9], smooth(110, 111.5, b) * (off ? 1 : 0.18)) }], low: [0.022, 0.010, 0.014], high: [0.05, 0.026, 0.03] });
    s.camera(eye, to, 0, 40, 0.09);
    const HUNG: [number, number, number, number][] = [[-1.6, 0.1, 0, 0], [2.9, -0.5, -0.6, 1], [7.4, 0.35, 0.1, 2], [11.8, -0.35, -0.4, 3], [16.1, 0.2, -0.2, 4]]; // x, y, z, which photograph
    const tagIn = bounce(b, 107.9, 1.0, 0.5), sway = 0.10 * Math.exp(-Math.max(0, b - 109) * 0.45) * Math.cos((b - 109) * 1.9), H = 7.2, tie = 5;
    const draw = () => {
      HUNG.forEach(([px, py, pz, n], i) => {
        if (Math.abs(px - x) > 12) return; const a = 0.035 * Math.sin(b * 1.1 + i * 2) + 0.03, root = chain(at(px, 6.5, pz), turn(0, 0.12 * Math.sin(b * 0.7 + i), a * (i % 2 ? 1 : -1))), body = chain(root, at(0, py - 6.5, 0));
        s.blocks([{ pose: chain(body, at(0, -0.12, -0.03), size(4.04, 3.42, 0.04)), colour: scale(CREAM, 0.36), gloss: 0.25 }]); s.blocks([-1.3, 1.3].map(k => ({ pose: chain(root, at(k, (py - 6.5 + 1.6) / 2, 0), size(0.025, 6.5 - py - 1.55, 0.025)), colour: GOLD, metal: 0.7, gloss: 0.4 })), false);
        s.card(chain(body, at(0, 0.04, 0.0)), this.pic.photos, 3.72, 2.79, { uv: [(n % 3) / 3 + 0.001, Math.floor(n / 3) / 2 + 0.001, 0.3313, 0.498], glow: 0.22, dim: 0.42 });
      });
      ([['reindeer', 0.7, 3.1, -2.4], ['snowmen', 5.2, 2.6, -2.8], ['gingerbread', 9.6, 3.2, -2.5], ['elves', 14.0, 2.8, -2.2], ['elves', END - 6.0, 2.6, -0.8], ['reindeer', END + 5.7, 3.5, -1.2], ['snowmen', END - 9.6, 3.4, -2.5], ['gingerbread', END + 9.2, 2.4, -2]] as [string, number, number, number][]).forEach(([who, px, py, pz], i) => { if (Math.abs(px - x) < 13) this.hang(who, px, py, pz, { s: 3.1, ry: 0.5 * Math.sin(b * 0.5 + i * 1.9), swing: 0.04 * Math.sin(b * 0.9 + i) }); });
      s.cloth({ pose: at(-16, 11, -5.5), w: 62, h: 22, colour: scale(WINE, 0.9), damask: 0.5 });
      if (b > 107.9) { const root = chain(at(END, H / 2 + 0.28 + tie + 10 * (1 - tagIn), 0.6), turn(0, 0, sway)); s.card(chain(root, at(0, -tie - H / 2, 0), turn(0, 2.6 * (1 - clamp(tagIn)) * +(b < 110) + sway * 0.5, 0)), this.last, H * 2 / 3, H, { glow: 0.05, dim: 0.26 }); s.blocks([{ pose: chain(root, at(0, -tie / 2 + 0.05, 0.02), size(0.05, tie, 0.05)), colour: GOLD, metal: 0.8, gloss: 0.5 }], false); }
      for (let i = 0; i < 4; i++) s.card(at(-6 + i * 12.6, 4.35, -3.2), this.pic.garland, 12.8, 0.94, { kind: 2, glow: 1.9 });
      if (peek > 0.01) { const g = this.gift('red', END + 5.2, -6.0 + 2.1 * peek, 1.2, 1.7, 0.4 + 0.5 * Math.sin((b - 116.4) * 2.2) * (1 - look), { stretch: 1 + 0.2 * knock((b - 117.2) / 2, 3.4, 5) - 0.2 * smooth(117.5, 117.7, b) }); s.gifts([g]); this.asked(g); }
    };
    s.shadows(draw); draw(); s.air();
    s.dots([...this.lights([-9, 3.6, -3], [16, 3.6, -3], 44, 1.0, b, 1, 7, 0.15), ...this.lights([14, 3.9, -3], [38, 3.4, -3], 42, 1.2, b, 1, 90, 0.15), ...this.lights([-9, -2.6, -4.6], [38, -2.9, -4.6], 60, 0.6, b, 0.5, 160, 0.16), ...this.snow(b, 240, [x, 0, 2], [24, 12, 12], [0.95, 0.92, 0.9], false, 0.05, 0.55).map(d => ({ ...d, a: 0.42 * (off ? 1 : 0.6) }))]);
  }
}

const TAG = { h: 6.4, code: 440, y: 860 }; // How tall the tag is, how many of its 1536 pixels the code is, and how far down.
const NEARBY = 1.35, DIVE = 45.85, SNAP = 77;
// The way through the town: beat, where the camera is, what it looks at, and how far it leans.
const ROUTE = [
  [DIVE, 0, NEARBY / (TAG.h * TAG.code / 1536 / CITY), 0.01, 0, 0, 0, 0], [46.3, -1, 9, 6, -3, 0, 0, 0.1], [47.0, -5, 3.4, 11, -7, 0.7, 2, 0.16], [47.8, -10.5, 2.0, 3.0, -9.5, 0.7, -6, -0.12], [48.8, -8.5, 1.9, -8.0, -1, 0.6, -10.5, -0.22], [49.8, 1.8, 2.0, -9.2, 9, 0.6, -4.5, -0.2], [50.7, 8.6, 2.4, -1.2, 5.5, 0.6, 7, -0.06],
  [51.5, 6.0, 9, 8, 0, 0, 1, 0.05], [52.7, 0.3, 58, 3.0, 0, 0, 0, 0], [54.1, 0, 61, 0.01, 0, 0, 0, 0],
];
// Points jump out of the present nearest to what the camera is about to pass, now on its left and now on its right.
const TENS = Array.from({ length: 8 }, (_, i) => {
  const t = 46.75 + i * 0.5, [ex, , ez, tx, , tz] = flight(t + 1.0, ROUTE), ahead = norm([tx - ex, 0, tz - ez]), side = i % 2 ? 1 : -1, x = ex + ahead[0] * 5.4 - ahead[2] * 1.9 * side, z = ez + ahead[2] * 5.4 + ahead[0] * 1.9 * side;
  let best = [0, 0], near = 99; for (let r = 0; r < CITY; r++) for (let c = 0; c < CITY; c++) { const d = Math.hypot(c - HALF - x, r - HALF - z); if (dark(r, c) && d < near) { near = d; best = [r, c]; } }
  return [best[0], best[1], t];
});
