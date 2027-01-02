// "One Address": just over a minute for the launch of leoclubofesoftunicolombo.esu.lk. Everybody asks the club the same few questions. A cursor types
// them, types one address instead, and opens like a window on the website, where each of the four elements answers one. Then it closes again.
// All times are in beats: 32 frames each, which is 112.5 a minute, so 128 beats is 68 seconds. score.py uses the same numbers.
import { bezier, clamp, easeIn, easeInOut, easeOut, hash, knock, lerp, prog, smooth, spring } from '../film/motion';
import { measure } from '../film/type';
import { at, blend, hex, mul, pose, Stage, turn, type Colour, type Look, type Pose, type Room, type Slab } from './stage';

export { HEIGHT, WIDTH } from './stage';
export const FPS = 60;
export const BEATS = 128, PER_BEAT = 32;
export const FRAMES = BEATS * PER_BEAT;

export type Pictures = Record<string, HTMLImageElement>;

const INK = hex('#0c0c0d'), WHITE = [1, 1, 1], PAPER = hex('#f3f0e9'), GREY = hex('#8d8a84');
const FIRE = hex('#e4532a'), AIR = hex('#c9d2db'), WATER = hex('#2a8bd4'), EARTH = hex('#5bab3d');
const go = (b: number, from: number, to: number, ease: (p: number) => number = easeInOut) => ease(prog(b, from, to));
const bounce = (b: number, from: number, hz = 1.7, z = 0.5) => spring((b - from) / 2, hz, z);
const swift = bezier(0.5, 0, 0.1, 1), sink = bezier(0.5, 0, 0.85, 0.3);
// The place of the last thing in a list that has already begun.
const latest = <T>(list: T[], begun: (one: T) => boolean) => { let i = list.length - 1; while (i >= 0 && !begun(list[i])) i--; return i; };
const mix3 = (a: number[], b: number[], p: number) => a.map((v, i) => lerp(v, b[i], p));

// When things fly, a frame is made of more moments.
const BUSY = [[15.2, 16.5], [24, 25.6], [33.6, 35.2], [46, 47.4], [48, 49.4], [50, 51.4], [52, 54.6], [56, 57], [59.2, 61], [64.9, 66.4], [76.4, 78.1], [87, 88.3], [91, 92.3], [94, 96], [97, 98.4], [108.2, 108.9], [109.4, 113.1]];

// ---------------------------------------------------------------- the rooms
const ROOM = { paper: 0, dark: 1, fire: 2, air: 3, water: 4, earth: 5 };
const LIGHTS: Room[] = [
  { low: hex('#a8a49b'), high: hex('#ffffff'), key: 0.8 },
  { low: hex('#0b0b0d'), high: hex('#5a5a62'), key: 1 },
  { low: hex('#7d1220'), high: hex('#ffa060'), key: 1 },
  { low: hex('#93a6b8'), high: hex('#ffffff'), key: 0.8 },
  { low: hex('#073a86'), high: hex('#94deff'), key: 1 },
  { low: hex('#17512a'), high: hex('#d8f090'), key: 1 },
];
const CHANGES: [number, number, number][] = [ // beat, room, how long it takes
  [46, ROOM.fire, 1.5], [48, ROOM.air, 1.5], [50, ROOM.water, 1.5], [52, ROOM.earth, 1.5], [54, ROOM.fire, 1.5], [66, ROOM.air, 1.7], [78, ROOM.water, 1.7], [98, ROOM.earth, 1.7],
];
function roomAt(b: number) {
  let now = ROOM.dark, before = ROOM.dark, p = 1;
  for (const [beat, room, long] of CHANGES) if (b >= beat) { before = now; now = room; p = prog(b, beat, beat + long); }
  return { now, before, p };
}

// ---------------------------------------------------------------- typing
type Keys = number[];
const evenly = (text: string, from: number, to: number): Keys => [...text].map((_, i) => from + (to - from) * i / text.length);
export const ADDRESS = 'leoclubofesoftunicolombo.esu.lk';
const BURSTS: [string, number][] = [['leo', 0], ['club', 0.5], ['of', 1], ['esoft', 1.35], ['uni', 2], ['colombo', 2.5], ['.esu', 3.3], ['.lk', 3.85]];
export const addressKeys = (from: number, pace = 1): Keys => BURSTS.flatMap(([word, start]) => [...word].map((_, i) => from + (start + i * 0.095) * pace));
// Where the end of the typed part is, in ems, sliding rather than jumping from letter to letter.
function typed(text: string, keys: Keys, b: number) {
  const line = measure(text), end = (i: number) => i < 0 ? 0 : line.glyphs[i].x + line.glyphs[i].w;
  let x = 0;
  for (let i = 0; i < keys.length; i++) x += (end(i) - end(i - 1)) * smooth(keys[i] - 0.03, keys[i] + 0.13, b);
  return { end: x, width: line.width };
}

const QUESTIONS: [string, number, number, number[]][] = [ // text, first key, last key, where it waits
  ['what is a leo club?', 4, 5.8, [-4.6, 2.9, -7]],
  ['what do you actually do?', 7, 8.6, [5.2, -3.6, -6.5]],
  ['who runs it?', 9.75, 10.6, [-5.6, -2.9, -3.2]],
  ['can i join?', 11.6, 12.3, [4.6, 3.1, -4]],
];
const MORE: [string, number, number, number][] = [ // everything else people ask, all at once
  ['how do i join?', 0.4, 3.5, -14], ['who can join?', -8.6, 0.4, -8], ["what's new?", 3.1, -1.12, 1.8], ['where do i start?', 8.6, -0.55, -9], ['when do you meet?', -1.7, 3.72, 0.6], ['got any photos?', -9.5, 6.2, -13],
  ['do i need experience?', 4.2, -7.5, -13], ['which faculty?', 9.8, 7.3, -12], ['how can i help?', -3.4, -3.3, 1.7], ['who do i talk to?', 12.2, -6.1, -12], ["what's a leo?", -10.8, -2.0, -13], ['is it for me?', 3.3, 0.42, 3.4],
];

// The four questions the website answers. Typed, sent, then kept at the top while the answer plays.
const ASKED: { text: string; keys: Keys; sent: number; gone: number }[] = [
  { text: 'who runs it?', keys: evenly('who runs it?', 54.4, 55.4), sent: 55.75, gone: 64.9 },
  { text: "what's new?", keys: evenly("what's new?", 66.1, 67), sent: 67.35, gone: 76.9 },
  { text: 'what do you actually do?', keys: evenly('what do you actually do?', 78.1, 79.5), sent: 79.8, gone: 96.8 },
  { text: 'can i join?', keys: evenly('can i join?', 98.1, 98.95), sent: 99.25, gone: 108.7 },
];

// ---------------------------------------------------------------- the website, a slab 16:10
const SITE = { w: 17.28, h: 10.8, page: 2700 }, TILE = SITE.w / 16;
const css = (x: number, y: number) => [(x / 1440 - 0.5) * SITE.w, (0.5 - y / 900) * SITE.h];
const SWITCH = css(1372, 53);
const CHOSEN = [46, 48, 50, 52], FLIPS = [33.6, ...CHOSEN]; // Two beats for each element: one to turn over in, and one to look.
const ELEMENTS = ['fire', 'air', 'water', 'earth'], LABELS = ['Leadership', 'Inspiration', 'Compassion', 'Growth'];

const CELL = (columns: number, rows: number, i: number) => [(i % columns) / columns, Math.floor(i / columns) / rows, 1 / columns, 1 / rows];
// The glass: clear in the middle, with what is behind it a little softened, and a bright line round the edge that holds the shape.
const HELLO: Look = { bend: 0.24, spread: 0.10, deep: 0.10, gloss: 1.3, dim: 0.10, tint: [1.5, 1.5, 1.54], dense: 0.5, milk: 0.12, calm: 2.4, rim: 1, line: 3.7, shade: 0.6, inner: 24 };
const NUMBER: Look = { bend: 0.22, spread: 0.10, deep: 0.55, gloss: 1.3, dim: 0.15, tint: [1.22, 1.26, 1.30], dense: 0.5, milk: 0.16, calm: 3.2, rim: 1, line: 3.7, shade: 0.55, inner: 24 };
const YES: Look = { bend: 0.27, spread: 0.12, deep: 0.35, gloss: 1.3, dim: 0.15, tint: [1.7, 1.55, 1.5], dense: 0.5, milk: 0.14, rim: 1, line: 3.9, shade: 0.62, inner: 30 };
const COUNTED = [84.2, 88.2, 92.2]; // the beats the three numbers land on
const PAGE = { w: 3.75, h: 3.75 * 1132 / 800 };
const RING = 19, RADIUS = 10.4;

export class Film {
  private stage: Stage;
  private pic: Record<string, WebGLTexture> = {};
  private pointer!: WebGLTexture; private arrow!: WebGLTexture;

  constructor(canvas: HTMLCanvasElement, private pictures: Pictures, private scale = 1) { this.stage = new Stage(canvas, scale); }

  async prepare() {
    const s = this.stage;
    for (const [name, image] of Object.entries(this.pictures)) this.pic[name] = s.picture(image, image.naturalWidth, image.naturalHeight);
    s.letters("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789?.,'·:-", 'helo.ys0123456789');
    this.pointer = this.drawn(256, c => {
      c.translate(60, 26); c.scale(1.9, 1.9);
      c.beginPath(); c.moveTo(4, 2); c.lineTo(4, 84); c.lineTo(25, 65); c.lineTo(39, 97); c.lineTo(55, 90); c.lineTo(41, 59); c.lineTo(69, 58); c.closePath();
      c.lineJoin = 'round'; c.lineWidth = 13; c.strokeStyle = '#fff'; c.stroke(); c.fillStyle = '#0c0c0d'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#0c0c0d'; c.stroke();
    });
    this.arrow = this.drawn(256, c => { c.lineWidth = 26; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(58, 128); c.lineTo(198, 128); c.moveTo(140, 70); c.lineTo(198, 128); c.lineTo(140, 186); c.stroke(); });
  }
  private drawn(size: number, draw: (c: CanvasRenderingContext2D) => void) { const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; draw(canvas.getContext('2d')!); return this.stage.picture(canvas, size, size); }

  render(frame: number, samples = BUSY.some(([from, to]) => frame / PER_BEAT >= from && frame / PER_BEAT < to) ? 14 : 8) {
    const s = this.stage, b0 = frame / PER_BEAT, need = new Set<number>();
    for (const b of [b0 - 0.02, b0, b0 + 0.02]) { // the blur reaches a little to both sides, and a render can start on any frame
      if (b < 26.4 || b > 114.5) need.add(ROOM.paper);
      if (b >= 23.9 && b < 116.1) { const r = roomAt(b); need.add(r.now); need.add(r.before); }
      if (b >= 109.9 && b < 116.1) for (const id of [2, 3, 4, 5]) need.add(id);
    }
    const glow = blend([0.03, 0.03, 0.04], [0.30, 0.055, 0.03], go(b0, 35, 37)).map(v => v * 0.5);
    for (const id of need) s.sky(id, frame / FPS, glow, [0, -0.6, 7.5, 5]);
    s.begin();
    for (let k = 0; k < samples; k++) {
      // Each frame is several moments added up: that is the motion blur, and the smooth edges, and the rainbow in the glass.
      const b = (frame + ((k + 0.5) / samples - 0.5) * 0.55) / PER_BEAT;
      const jx = ((k * 0.7548776662 + 0.5) % 1) - 0.5, jy = ((k * 0.5698402909 + 0.5) % 1) - 0.5;
      s.moment([jx * 1.1, jy * 1.1], k * 2.39996, ((k * 0.618034 + 0.31) % 1) * 2 - 1);
      this.moment(b);
      s.keep(1 / samples);
    }
    s.finish(frame, 0);
  }

  private moment(b: number) {
    if (b < 24 || b >= 116) { this.paper(b); return; }
    if (b < 54.6) this.site(b); else if (b < 109.9) this.world(b); else this.together(b);
    if (b < 26.4) this.doors(go(b, 24, 26.3, bezier(0.35, 0, 0.35, 1)), lerp(12, 5, go(b, 24, 26.4, easeInOut)));
    if (b > 114.6) this.doors(1 - go(b, 114.7, 116, bezier(0.6, 0, 0.75, 1)), lerp(6, 12, go(b, 114.7, 116, easeInOut)));
  }

  // -------------------------------------------------------------- paper: the questions, the address, and the end
  private caret(x: number, y: number, h: number, w: number, on: number, colour: Colour = INK) { this.stage.rects([{ pose: at(x, y, 0.01), w, h, r: w / 2, soft: 0, colour, alpha: on }]); }

  private paper(b: number) {
    const s = this.stage;
    s.light(LIGHTS[ROOM.paper]);
    if (b >= 116) { this.ending(b); return; }
    const span = measure(ADDRESS).width, size = 11.8 / span, half = 11.8 / 2, keys = addressKeys(16.6);
    const edge = (t: number) => typed(ADDRESS, keys, t).end * size;
    let followed = 0; for (let i = 0; i < 12; i++) followed += edge(b - 0.55 + i * 0.075) / 12;
    const near = go(b, 16.0, 16.9) * (1 - go(b, 20.55, 21.9)), away = go(b, 20.55, 21.9);
    const eyeZ = b < 16 ? lerp(4.4 - 0.25 * smooth(0, 3.4, b), 12, go(b, 3.3, 5.4)) + 0.9 * smooth(5, 15, b) : lerp(12.9, 3.7, near) * (b > 20.55 ? 1 : 1) - 0.9 * away * (1 - near);
    const eyeX = b < 16 ? 0 : lerp(followed - 0.15 * near, half, away), tilt = 0.05 * near;
    s.camera([eyeX + tilt * 2, -0.05 * near + 0.25 * Math.sin(b * 0.35) * (b < 16 ? smooth(5, 9, b) : 0), eyeZ], [eyeX, 0.02, 0], 0);
    s.backdrop(ROOM.paper, ROOM.paper);

    // The questions. Whatever is not being typed drifts back into the paper; at beat 15 the cursor swallows all of it.
    const pull = (x: number, y: number, z: number, i: number) => {
      const far = Math.hypot(x, y, z * 0.5), p = sink(prog(b, 15.05 + far * 0.028 + hash(i) * 0.12, 15.75 + far * 0.04 + hash(i) * 0.12)); if (p >= 1) return null;
      const a = p * 1.5, k = 1 - p, c = Math.cos(a), n = Math.sin(a);
      return { x: (x * c - y * n) * k, y: (x * n + y * c) * k, z: z * k, s: 1 - p * 0.8, rz: a * 0.8, sx: 1 + p * 0.6 };
    };
    if (b < 16.6) {
      const thrown = (text: string, home: number[], z: number, colour: Colour, soft: number, alpha: number, appear: (i: number) => { a: number; s: number; dy: number }, shift: number, seed: number) =>
        s.write(text, at(home[0], home[1], home[2]), { size: z, colour, soft, alpha, each: (i, x) => {
          const show = appear(i); if (show.a <= 0) return null;
          const q = pull(home[0] + x + shift, home[1] + 0.3 * z, home[2], seed + i); if (!q) return null;
          return { dx: q.x - home[0] - x, dy: q.y - home[1] - 0.3 * z * q.s + show.dy, dz: q.z - home[2], s: show.s * q.s, a: show.a, rz: q.rz, sx: q.sx };
        } });
      MORE.forEach(([text, x, y, z], i) => {
        const start = 12.95 + i * 0.165, p = bounce(b, start, 2.4, 0.55); if (b < start) return;
        const soft = clamp(Math.abs(z) * 0.0055 - 0.012, 0, 0.09);
        thrown(text, [x, y, z + (1 - p) * -3], 0.95, blend(INK, PAPER, clamp(-z / 24, 0, 0.6)), soft, clamp((b - start) * 6) * (z > 1 ? 0.75 : 1), () => ({ a: 1, s: 0.7 + 0.3 * p, dy: 0 }), 0, 100 + i * 20);
      });
      QUESTIONS.forEach(([text, first, last, slot], q) => {
        if (b < first - 0.05) return;
        const keys = evenly(text, first, last), line = typed(text, keys, b), z = Math.min(1.3, 12.6 / line.width), next = QUESTIONS[q + 1]?.[1] ?? 13.35, back = go(b, next - 0.75, next + 0.35), home = mix3([0, -0.36 * z, 0], slot, back);
        thrown(text, home, z, blend(INK, PAPER, back * clamp(-slot[2] / 20, 0.1, 0.5)), back * clamp(-slot[2] * 0.006, 0, 0.05), 1, i => { const p = bounce(b, keys[i], 3.2, 0.5); return { a: b >= keys[i] ? 1 : 0, s: 0.62 + 0.38 * p, dy: (1 - p) * -0.18 * z }; }, (line.width - line.end) * z / 2, q * 30);
      });
    }

    // The address, up close.
    const enter = b - 22, press = enter > 0 ? Math.exp(-enter * 5) * Math.sin(Math.min(enter * 5, Math.PI)) : 0, shut = go(b, 22.35, 23.0, sink);
    if (b > 20.6 && shut < 1) {
      const grown = bounce(b, 20.75, 1.5, 0.62), w = (11.8 + 2.6) * grown * (1 - shut) * (1 - press * 0.05), h = 1.75 * Math.min(1.2, grown) * (1 - press * 0.14) * (1 - shut * 0.55), centre = half + 0.42 * (1 - shut), fade = clamp((b - 20.75) * 4);
      s.rects([{ pose: at(centre, -0.42, 0), w: w * 0.97, h: h * 0.9, r: h / 2, soft: 0.65, colour: hex('#6d5f4d'), alpha: 0.30 * fade }, { pose: at(centre, -0.10, 0), w, h, r: h / 2, soft: 0.10, colour: hex('#6d5f4d'), alpha: 0.22 * fade }]);
      s.rects([{ pose: at(centre, 0, 0), w, h, r: h / 2, soft: 0, colour: [1, 1, 1], alpha: 0.93 * fade }]);
      const button = bounce(b, 21.2, 2, 0.5) * (1 - go(b, 22.3, 22.6, sink)) * (1 - press * 0.28), bx = centre + w / 2 - h * 0.5;
      if (button > 0.01) { s.rects([{ pose: at(bx, 0, 0.01), w: 1.22 * button, h: 1.22 * button, r: 0.61 * button, soft: 0, colour: blend(INK, FIRE, clamp(press * 2)), alpha: 1 }]); s.image(at(bx, 0, 0.02), 0.72 * button, 0.72 * button, this.arrow, 1, 0, WHITE, false); }
      const ring = prog(b, 22.02, 22.7); if (ring > 0 && ring < 1) { const r = 0.6 + easeOut(ring) * 2.6; s.rects([{ pose: at(bx, 0, 0.005), w: r * 2, h: r * 2, r, soft: 0.02, colour: FIRE, alpha: 0.32 * (1 - ring) ** 2 }]); }
    }
    if (b > 16.5 && shut < 1) s.write(ADDRESS, at(0, -0.31 * size, 0), { size, colour: INK, each: (i, x) => {
      if (b < keys[i]) return null;
      const p = bounce(b, keys[i], 3.2, 0.5);
      return { dx: half - (shut * x * 1), dy: (1 - p) * -0.2 * size + shut * 0.31 * size + press * -0.03, s: (0.6 + 0.4 * p) * (1 - shut * 0.9), a: 1 - smooth(0.85, 1, shut) };
    } });

    // The cursor itself.
    let x = 0, y = 0, h = 1.3, w = 0.105, on = 1;
    const beat = b - Math.floor(b);
    if (b < 4) { on = b % 1 < 0.5 ? 1 : 0; h = 1.3; }
    else if (b < 16.4) {
      const q = latest(QUESTIONS, ([, first]) => b >= first), [text, first, last] = QUESTIONS[Math.max(0, q)], line = typed(text, evenly(text, first, last), b), z = Math.min(1.3, 12.6 / line.width), next = QUESTIONS[q + 1]?.[1] ?? 13.35, leave = go(b, next - 0.7, next - 0.1);
      const nextSize = QUESTIONS[q + 1] ? Math.min(1.3, 12.6 / measure(QUESTIONS[q + 1][0]).width) : 1.3;
      x = (line.end * z / 2 + 0.13 * z * smooth(0, 0.6, line.end)) * (1 - leave); h = lerp(z, nextSize, leave); w = h * 0.081;
      on = b > last + 0.3 && b < next - 0.7 && beat > 0.5 ? 0 : 1;
      const fed = smooth(15.3, 16.2, b) * (1 - smooth(16.3, 16.5, b)); w *= 1 + fed * 2.4; h *= 1 - fed * 0.12 + 0.05 * fed * Math.sin(b * 60);
    } else if (b < 20.9) { const e = typed(ADDRESS, keys, b).end; x = (e + 0.1 * smooth(0, 0.5, e)) * size; h = lerp(1.3, size * 1.12, go(b, 16.3, 16.9)) * (1 + 0.55 * knock((b - 16.4) / 2, 5, 9)); w = h * 0.075; }
    else { x = lerp(11.8 + 0.1 * size, half, shut); h = size * 1.12; w = h * 0.075; on = b < 22 && beat > 0.5 ? 0 : 1; if (b > 22.2 && b < 23.05) on = 1; const up = go(b, 23.05, 23.95, bezier(0.7, 0, 0.6, 1)); h = lerp(h, 13.5, up) * (1 + 0.25 * knock((b - 23.02) / 2, 6, 10) * (1 - up)); w = lerp(w, 0.055, up); }
    this.caret(x, y, h, w, on, b > 23.05 && b < 24 ? blend(INK, [3.2, 1.1, 0.5], smooth(23.45, 23.95, b)) : INK);
  }

  private ending(b: number) {
    const s = this.stage;
    s.camera([0, 0, 12.0 - 0.35 * smooth(117, 128, b)], [0, 0, 0]);
    s.backdrop(ROOM.paper, ROOM.paper);
    const keys = addressKeys(117.3, 0.62), line = typed(ADDRESS, keys, b), size = 13.0 / line.width, up = bounce(b, 120.6, 1.1, 0.8);
    const y = lerp(0, -0.55, up), down = bounce(b, 116, 1.5, 0.62), h = lerp(13.5, size * 1.12, down), x = (line.end * size / 2 + 0.1 * size * smooth(0, 0.5, line.end));
    s.write(ADDRESS, at(0, y - 0.31 * size, 0), { size, colour: INK, each: (i) => { if (b < keys[i]) return null; const p = bounce(b, keys[i], 3.2, 0.5); return { dx: (line.width - line.end) * size / 2, dy: (1 - p) * -0.2 * size, s: 0.6 + 0.4 * p }; } });
    const beat = b - Math.floor(b), steady = b < 120 || b > 127.5;
    this.caret(x, y, Math.max(0.2, h), lerp(0.055, size * 0.084, clamp(down)), steady || beat < 0.5 ? 1 : 0);

    // The club's own emblem lands like a coin.
    const coin = bounce(b, 120.8, 1.15, 0.62);
    if (b > 120.8) {
      const spin = (1 - go(b, 120.8, 123.2, easeOut)) * Math.PI * 3, cy = lerp(6.8, 2.05, coin);
      s.rects([{ pose: at(0.05, cy - 0.35, -0.3), w: 2.3 * Math.max(0.15, Math.abs(Math.cos(spin))), h: 2.4, r: 1.2, soft: 0.5, colour: hex('#6d5f4d'), alpha: 0.42 }]);
      const face = [0.018, 0.018, 0.964, 0.964];
      s.slabs([{ pose: pose(0, cy, 0, 0, spin + 0.10 * Math.sin((b - 123) * 0.8) * smooth(123, 125, b)), w: 2.65, h: 2.65, r: 1.325, d: 0.16, front: face, back: face, gloss: 1 }], this.pic.logo, this.pic.logo, { edge: hex('#c9a44c'), shade: 0.5 });
    }
    const a = go(b, 121.6, 122.6, easeOut), c = go(b, 122.1, 123.1, easeOut);
    if (a > 0) {
      const w = 2.62, cy = -2.02 - (1 - a) * 0.5;
      s.rects([{ pose: at(0, cy, 0), w: w * (0.7 + 0.3 * a), h: 0.68, r: 0.34, soft: 0, colour: INK, alpha: a }]);
      const ring = (b % 2) / 2; s.rects([{ pose: at(-0.86, cy, 0.01), w: 0.17 + ring * 0.34, h: 0.17 + ring * 0.34, r: 0.3, soft: 0, colour: EARTH, alpha: a * 0.5 * (1 - ring) }, { pose: at(-0.86, cy, 0.01), w: 0.19, h: 0.19, r: 0.1, soft: 0, colour: hex('#8be05f'), alpha: a }]);
      s.write('Now live', at(0.17, cy - 0.125, 0.01), { size: 0.4, colour: WHITE, alpha: a });
    }
    if (c > 0) s.write('Leo Club of ESOFT Uni Colombo  ·  Leo District 306 D3', at(0, -3.12 - (1 - c) * 0.4, 0), { size: 0.29, colour: blend(INK, PAPER, 0.18), alpha: c, face: 'text' });
  }

  // The paper is two doors. They hang in front of the camera, so when they are shut they are exactly the picture.
  private doors(open: number, far: number) {
    const s = this.stage, angle = open * 1.95; if (open >= 1) return;
    s.camera([0, 0, 0], [0, 0, -1]); s.clearDepth(); s.light(LIGHTS[ROOM.paper]);
    const w = 8.4, d = 0.22;
    s.slabs([-1, 1].map(side => ({ pose: mul(pose(side * w, 0, -far - d / 2, 0, -side * -angle), at(-side * w / 2, 0, 0)), w, h: 10.4, r: 0, d })), s.skyTexture(ROOM.paper), undefined, { mode: 2, edge: PAPER, shade: 1 });
  }

  // -------------------------------------------------------------- the website: hello, the scroll, the four elements
  private site(b: number) {
    const s = this.stage, { now, before, p } = roomAt(b);
    s.light({ low: blend(LIGHTS[before].low, LIGHTS[now].low, p), high: blend(LIGHTS[before].high, LIGHTS[now].high, p), key: 1 });
    const in_ = go(b, 24, 28.4, bezier(0.3, 0, 0.2, 1)), back = go(b, 35.1, 37.4), level = go(b, 42.6, 45.4), near = go(b, 39.4, 42.4);
    let eye = [0.5 * Math.sin(b * 0.4) * in_ * (1 - back), 0.25 * Math.cos(b * 0.33) * in_ * (1 - back), lerp(19.5, 11.7, in_) - 0.35 * smooth(28, 35, b)], to = [0, 0, 0];
    eye = mix3(eye, [7.6 - 1.2 * smooth(36, 42, b), 1.7, 17.4], back); to = mix3(to, [0.3, -0.1, 0], back);
    eye = mix3(eye, [2.4, 0.4, 15.6], near); to = mix3(to, [0.4, 0.1, 0], near);
    eye = mix3(eye, [0, -0.35, 17.6 - 0.9 * smooth(45, 54, b)], level); to = mix3(to, [0, -0.5, 0], level);
    s.camera(eye, to, 0.02 * back * (1 - level));
    const origin = s.project([SWITCH[0], SWITCH[1], 0.2]), reach = swift(p) * 21;
    s.backdrop(before, now, [origin[0], origin[1], p >= 1 ? 40 : reach, (1 - p) * 0.9]);

    const leave = go(b, 53.75, 54.6, sink), group = pose(0, -13 * leave, 3 * leave, -0.9 * leave, 0, 0.10 * leave);
    const scroll = lerp(lerp(480, 1290, go(b, 38.3, 39.6)) * go(b, 36.7, 37.8), 0, go(b, 43.3, 44.9)), shown = [0, scroll / SITE.page, 1, 900 / SITE.page];
    // Which turn of the tiles is under way: the last one that has started.
    const turnNo = latest(FLIPS, f => b >= f), started = turnNo >= 0 ? FLIPS[turnNo] : 0, long = turnNo === 0 ? 2.1 : 1.3, settled = turnNo >= 0 && b >= started + long;
    const faces = [null, 'home', 'home', 'home-air', 'home-water', 'home-earth'];
    const slab: Slab = { pose: group, w: SITE.w, h: SITE.h, r: 0.42, d: 0.36, front: turnNo <= 1 ? shown : undefined, gloss: 0.6, soft: 0 };
    if (back > 0) s.rects([{ pose: mul(group, at(0, -1.1, -2.4)), w: SITE.w * 0.98, h: SITE.h * 0.98, r: 0.6, soft: 1.5, colour: [0, 0, 0], alpha: 0.5 * smooth(45.9, 47, b) * (1 - leave) }]);
    if (settled) s.slabs([slab], this.pic[faces[turnNo + 1]!], undefined, { edge: [0.3, 0.3, 0.33] });
    else {
      const list: Slab[] = [], first = turnNo <= 0, time = b / 2;
      for (let j = 0; j < 10; j++) for (let i = 0; i < 16; i++) {
        const x = (i - 7.5) * TILE, y = (4.5 - j) * TILE, seed = hash(i * 31 + j * 7);
        const wait = turnNo === 0 ? Math.hypot(x, y) / 10.2 * 0.95 + seed * 0.12 : Math.hypot(x - SWITCH[0], y - SWITCH[1]) / 18 * 0.66 + seed * 0.06;
        const q = turnNo < 0 ? 0 : (turnNo === 0 ? easeInOut : swift)(prog(b, started + wait, started + wait + (turnNo === 0 ? 1.0 : 0.56))), lift = Math.sin(q * Math.PI);
        const live = first ? (1 - q) : 0, swell = live * (0.34 * Math.sin(x * 0.55 + time * 1.7) + 0.26 * Math.sin(y * 0.8 - time * 1.3 + x * 0.2)), land = first ? 1 - go(b, 24.2 + Math.hypot(x, y) * 0.11, 26 + Math.hypot(x, y) * 0.11, easeOut) : 0;
        const gap = first ? 1 - q : lift, z = swell + lift * (first ? 1.3 : 0.9) - land * 3.2;
        const a = q * Math.PI, corner = !first && (i === 0 || i === 15) && (j === 0 || j === 9) ? (j === 0 ? 1 : 3) + ((i === 0) === (q < 0.5) ? 0 : 1) : 0;
        const uv = [i / 16, j / 10, 1 / 16, 1 / 10], page = [uv[0], shown[1] + uv[1] * shown[3], uv[2], uv[3] * shown[3]];
        list.push({
          pose: mul(group, pose(x, y, z, turnNo === 0 ? a : live * 0.10 * Math.cos(time * 1.4 + y), turnNo > 0 ? -a : live * 0.10 * Math.sin(time * 1.2 + x * 0.6), 0, 1 - lift * 0.10)),
          w: TILE * (1.002 - gap * 0.085), h: TILE * (1.002 - gap * 0.085), r: first ? gap * 0.17 : 0, d: 0.36 - gap * 0.12, front: turnNo === 1 || turnNo === 2 ? page : uv, back: turnNo <= 1 ? page : uv, upright: turnNo === 0, corner, gloss: 0.6, soft: 0, bevel: clamp(gap * 3),
        });
      }
      const lamp = (k: number) => [8.2 * Math.sin(time * (0.50 + k * 0.06) + k * 1.7), 4.2 * Math.sin(time * (0.62 - k * 0.05) + k * 2.6), 0.055, 0], bright = smooth(24, 27, b), kick = 1 + 0.5 * Math.exp(-(b % 2) * 2.2) * smooth(26, 27, b);
      const lampAt = [0, 1, 2, 3].flatMap(lamp), lampOf = [hex('#ff4a22'), AIR.map(v => v * 0.42), hex('#1e8fff'), hex('#4fc22c')].flatMap(c => [...c.map(v => v * 3.2 * (0.35 + 0.65 * bright) * kick), 0]);
      s.slabs(list, first ? s.white : this.pic[faces[turnNo]!], this.pic[faces[turnNo + 1] ?? 'home'], { mode: first ? 1 : 0, edge: first ? [0.012, 0.012, 0.014] : [0.3, 0.3, 0.33], round: 0.42, lampAt, lampOf, shade: 0.9 });
    }

    // "hello." in glass, big enough to bend the whole wall.
    if (b > 25 && b < 35.4) {
      const word = 'hello.', size = 5.1, line = measure(word);
      const spots = line.glyphs.map((g, i) => {
        const come = 25.35 + i * 0.25, q = bounce(b, come, 1.05, 0.52), off = go(b, 33.35 + i * 0.13, 34.6 + i * 0.13, sink), nod = [28, 30, 32].reduce((sum, t) => sum + knock((b - t - i * 0.12) / 2, 1.9, 4.2), 0);
        return { ch: g.ch, a: b < come ? 0 : 1, pose: pose((g.x + g.w / 2 - line.width / 2) * size * (1 - off * 0.35), -1.62 + (1 - q) * -1.5 + nod * 0.42 + off * 0.9, lerp(9.8, 1.9, q) + off * 9.6, (1 - q) * 0.9 - off * 0.5, 0.05 * Math.sin(b * 0.5 + i) + nod * 0.10, (1 - q) * (i % 2 ? 0.35 : -0.35) + nod * 0.03, size) };
      }).filter(g => g.a > 0 && g.pose[11] < eye[2] - 0.5);
      if (spots.length) {
        for (const g of spots) s.letterShadow(g.ch, mul(at(0.25, -0.35, -g.pose[11] + 0.55), g.pose), [0, 0, 0], 0.68, 0.10);
        s.look(true); s.clearDepth(); // the wall may swell, but never through the word
        for (const g of spots.sort((m, n) => m.pose[11] - n.pose[11])) s.glassLetter(g.ch, g.pose, HELLO);
      }
      const say = go(b, 27, 28.1, easeOut) * (1 - go(b, 33, 33.7, sink)); if (say > 0) {
        const text = 'the new home of the Leo Club of ESOFT Uni Colombo', w = s.width(text, 0.54) + 1.1;
        s.camera([0, 0, 12], [0, 0, 0]); s.clearDepth(); const pill = at(0, -3.72 - (1 - say) * 1.75, 0); // up from under the picture, and down again
        s.look(true); s.glassBox(pill, w, 1.02, 0.51, { bend: 0.3, frost: 0.20, deep: 0.3, bevel: 0.24, tint: hex('#101013'), dense: 0.70, dim: 0.1 }); s.write(text, mul(pill, at(0, -0.18, 0.02)), { size: 0.54, colour: WHITE });
        s.camera(eye, to);
      }
    }

    // The switch: one bar of glass, and whichever element is chosen opens up and says what it stands for.
    const shownBar = bounce(b, 44.9, 1.5, 0.62) * (1 - go(b, 53.6, 54.2, sink));
    if (shownBar > 0.01) {
      const small = 1.25, widths = LABELS.map((label, i) => small + (s.width(label, 0.72) + 0.55) * clamp(bounce(b, CHOSEN[i], 1.9, 0.72) - bounce(b, CHOSEN[i] + 2, 1.9, 0.72), 0, 1.2) * (b < CHOSEN[i] ? 0 : 1)), w = widths.reduce((x, y) => x + y) + 0.5, h = 1.62, y = -5.28 - (1 - shownBar) * 3;
      const bar = at(0, y, 1.7);
      s.rects([{ pose: at(0, y - 0.35, 1.69), w: w * 0.98, h, r: h / 2, soft: 0.55, colour: [0, 0, 0], alpha: 0.42 }]);
      s.look(true); s.glassBox(bar, w, h, h / 2, { bend: 0.55, frost: 0.10, deep: 0.5, tint: [0.96, 0.97, 1], dense: 0.20, bevel: 0.34, dim: 0.1, milk: 0.10, rim: 1, line: 3.4, shade: 0.5, inner: 18 });
      let x = -w / 2 + 0.25;
      widths.forEach((each, i) => {
        const open = clamp((each - small) / (s.width(LABELS[i], 0.72) + 0.55)), hit = b >= CHOSEN[i] ? knock((b - CHOSEN[i]) / 2, 2.6, 5) : 0;
        s.rects([{ pose: mul(bar, at(x + each / 2, 0, 0.02)), w: each - 0.08, h: 1.2, r: 0.6, soft: 0, colour: [1, 1, 1], alpha: 0.92 * open }]);
        s.image(mul(bar, at(x + small / 2, 0.02, 0.04, 1 + hit * 0.35 + open * 0.10)), 0.92, 0.92, this.pic[ELEMENTS[i]], 1, 0, i === 1 ? blend(WHITE, [0.30, 0.36, 0.44], open) : WHITE, false);
        if (open > 0.2) s.write(LABELS[i], mul(bar, at(x + small + (each - small - 0.35) / 2 - 0.02, -0.245, 0.05)), { size: 0.72, colour: INK, alpha: smooth(0.45, 0.95, open) });
        x += each;
      });
    }

    // Somebody is using it.
    const seen = go(b, 40.2, 40.7) * (1 - go(b, 53.5, 53.9));
    if (seen > 0) {
      const path: [number, number, number][] = [[40.2, 980, 1010], [41.2, 520, 420], [42.2, 860, 520], [43.1, 1040, 460], [45.5, 1384, 62], [54, 1384, 62]];
      let q = latest(path, ([t]) => b >= t); q = clamp(q, 0, path.length - 2);
      const p2 = go(b, path[q][0], path[q + 1][0]), c = css(lerp(path[q][1], path[q + 1][1], p2), lerp(path[q][2], path[q + 1][2], p2)), press = CHOSEN.reduce((m, t) => Math.max(m, Math.exp(-(((b - t) / 0.13) ** 2))), 0);
      s.image(mul(group, at(c[0] + 0.32, c[1] - 0.42, 0.75, 1 - press * 0.22)), 1.3, 1.3, this.pointer, seen, 0, WHITE, false);
    }
  }

  // -------------------------------------------------------------- the four rooms
  private world(b: number) {
    const s = this.stage, { now, before, p } = roomAt(b), light = { low: blend(LIGHTS[before].low, LIGHTS[now].low, p), high: blend(LIGHTS[before].high, LIGHTS[now].high, p), key: 1 };
    s.light(light);
    const q = latest(ASKED, a => b >= a.keys[0] - 1.3), bar = this.asked(b, Math.max(0, q));
    s.camera([0, 0, 12], [0, 0, 0]);
    s.backdrop(before, now, [bar.bx, bar.by, p >= 1 ? 40 : swift(p) * 21, (1 - p) * 0.8]);
    if (b > 55.4 && b < 66.8) this.team(b);
    if (b > 66.8 && b < 79) this.magazine(b);
    if (b > 79 && b < 98.9) this.sea(b);
    if (b > 99) this.yes(b);
    s.camera([0, 0, 12], [0, 0, 0]); s.clearDepth();
    this.question(b, Math.max(0, q), bar, before === ROOM.air && now !== ROOM.air ? 1 - smooth(0, 0.25, p) : now === ROOM.air ? smooth(0.1, 0.35, p) : 0);
  }

  // The bar the questions are typed in: in the middle while it is being typed, then up and out of the way.
  private asked(b: number, q: number) {
    const { text, keys, sent, gone } = ASKED[q], prior = ASKED[q - 1], final = q === ASKED.length - 1; // nobody has another question after the last one, so it just leaves
    const up = b < sent && prior ? 1 - go(b, prior.gone, prior.gone + 0.9) : go(b, sent, sent + 0.95) * (final ? 1 : 1 - go(b, gone, gone + 0.9));
    const old = prior && b < keys[0] - 0.02 ? prior : null, line = typed((old ?? ASKED[q]).text, (old ?? ASKED[q]).keys, b), erase = old ? go(b, old.gone, old.gone + 0.75) : final ? 0 : go(b, gone, gone + 0.75), end = line.end * (1 - erase);
    const size = lerp(1.16, 0.62, up), h = size * 1.62, w = end * size + size * 2.25, y = lerp(0, 3.62, up), show = bounce(b, 53.95, 1.7, 0.6) * (1 - go(b, 108.3, 108.95, sink)), hit = Math.exp(-(((b - sent) / 0.14) ** 2));
    return { text: (old ?? ASKED[q]).text, keys: (old ?? ASKED[q]).keys, end, size, w, h, y, show, hit, up, sent, bx: w / 2 - h / 2, by: y, full: line.width };
  }
  private question(b: number, q: number, o: ReturnType<Film['asked']>, ink: number) {
    const s = this.stage; if (o.show <= 0.01) return;
    const k = o.show * (1 - o.hit * 0.045), lift = at(0, (o.y + (1 - o.show) * 2) * 10 / 12, 2, 10 / 12 * k), colour = blend(WHITE, INK, ink); // z = 2 so that it is in front of everything
    s.rects([{ pose: mul(lift, at(0, -0.22, -0.02)), w: o.w, h: o.h, r: o.h / 2, soft: 0.42, colour: [0, 0, 0], alpha: lerp(0.24, 0.16, ink) }]);
    s.look(true);
    s.glassBox(lift, o.w, o.h, o.h / 2, { bend: 0.5 * o.size, frost: 0.08 * o.size, deep: 0.4, bevel: 0.36 * o.size, tint: [1, 1, 1], dense: lerp(0.06, 0.62, ink), gloss: 1.2, dim: lerp(0.15, 0.12, ink), milk: lerp(0.10, 0.2, ink), rim: 1, line: 3.4, shade: lerp(0.45, 0.35, ink), inner: 18 });
    const left = -o.w / 2 + 0.68 * o.size, base = -0.32 * o.size;
    s.write(o.text, mul(lift, at(left, base, 0.02)), { size: o.size, colour, each: (i, x, w) => { if (b < o.keys[i] || (x + w / 2) > o.end * o.size + 0.02) return null; const p = bounce(b, o.keys[i], 3.2, 0.5); return { s: 0.6 + 0.4 * p, dy: (1 - p) * -0.2 * o.size }; } }, -1);
    const typing = b < o.sent + 0.2 || o.up < 0.98; if (typing || b % 1 < 0.5) s.rects([{ pose: mul(lift, at(left + (o.end + 0.08) * o.size, 0, 0.02)), w: 0.075 * o.size, h: 0.98 * o.size, r: 0.04, soft: 0, colour, alpha: typing ? 1 : 0.7 }]);
    const r = o.h * 0.74 * (1 - o.hit * 0.25); s.rects([{ pose: mul(lift, at(o.bx, 0, 0.03)), w: r, h: r, r: r / 2, soft: 0, colour: blend(WHITE, INK, ink), alpha: 1 }]);
    s.image(mul(lift, at(o.bx, 0, 0.04)), r * 0.58, r * 0.58, this.arrow, 1, 0, blend(INK, WHITE, ink), false);
  }

  // Fire. A ring of everyone who runs the club, one turn past all nineteen, then unrolled so that they stand side by side.
  private team(b: number) {
    const s = this.stage, step = Math.PI * 2 / RING, spin = (1 - go(b, 55.9, 57.7, easeOut)) * -2.6 + 0.10 * smooth(57.2, 59, b) + (Math.PI * 2 - 0.10) * go(b, 58.9, 61.3, bezier(0.6, 0, 0.35, 1)), flat = (d: number) => go(b, 61.15 + d, 62.55 + d);
    s.camera([0.5 * Math.sin((b - 57) * 0.5) * (1 - flat(0)), 0.3 * (1 - flat(0)), 12], [0, 0, 0]);
    const whirl = smooth(59.2, 59.8, b) * (1 - smooth(60.3, 60.9, b)), list: Slab[] = [], shadows: { pose: Pose; w: number; h: number; r: number; soft: number; colour: Colour; alpha: number }[] = [];
    for (let i = 0; i < RING; i++) {
      let a = (i * step - spin) % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2;
      const come = go(b, 55.55 + Math.abs(a) * 0.22, 57 + Math.abs(a) * 0.22, easeOut), u = flat(Math.abs(a) * 0.12), top = i < 10, col = top ? i - 4.5 : i - 14, wx = col * 1.56, wy = top ? 1.28 : -1.42;
      const off = go(b, 64.75 + (col + 5) * 0.055 + hash(i) * 0.1, 65.95 + (col + 5) * 0.055 + hash(i) * 0.1, sink), ripple = knock((b - 63 - (col + 5) * 0.09) / 2, 1.6, 3) * u, big = 3.15, arc = Math.sin(u * Math.PI);
      const x = lerp(Math.sin(a) * RADIUS, wx, u) + off * 17, y = lerp(-0.72, wy - 0.72, u) - (1 - come) * 9 + off * (2.5 * hash(i + 40)) + ripple * 0.16, z = lerp((Math.cos(a) - 1) * RADIUS, 0, u) + arc * 1.1 + off * 5 * (hash(i + 9) - 0.2) + ripple * 0.7;
      const p = pose(x, y, z, (1 - come) * -1.1 + off * 1.4 * (hash(i + 3) - 0.4), a * (1 - u) - off * 2.4 + ripple * 0.25, off * 1.2 * (hash(i + 5) - 0.3), lerp(1, 0.463, u)), w = big, h = big * 784 / 480;
      const facing = Math.max(smooth(-0.22, 0.10, Math.cos(a)), u); if (facing < 0.02) continue; // the far half of the ring would only show its back
      list.push({ pose: p, w, h, r: 0.21, d: 0.10, front: CELL(7, 3, i), alpha: facing, gloss: 0.12, soft: clamp(-z * 0.12, 0, 1.6) - 0.2 + whirl * 2.2 });
      if (u > 0.3 && off < 0.6) shadows.push({ pose: mul(at(0.10, -0.30, -0.9), p), w, h, r: 0.3, soft: 0.75, colour: hex('#4a0610'), alpha: 0.5 * smooth(0.3, 1, u) * (1 - off) });
    }
    s.rects(shadows);
    s.slabs(list, this.pic.team, s.white, { edge: [0.5, 0.30, 0.24], behind: hex('#ff7a48'), shade: 0.9 });
  }

  // Air. The magazine arrives on the wind, opens, and later leaves the same way, a page at a time.
  private magazine(b: number) {
    const s = this.stage, tex = this.pic.pages, uv = (i: number) => CELL(5, 3, i), t = b - 67;
    s.camera([0.9 * Math.sin(t * 0.22), 0.4 + 0.2 * Math.sin(t * 0.3), 12.2 - 0.9 * smooth(69, 76, b)], [0, 0, 0]);
    const come = go(b, 67.2, 69, bezier(0.16, 0.8, 0.25, 1)), flips = [69, 70.2, 71.3, 72.4, 73.6], opened = go(b, 68.95, 70.3), blow = (i: number) => go(b, 76.35 + i * 0.09, 77.9 + i * 0.09, sink);
    // Loose pages, far and near.
    for (let i = 0; i < 9; i++) {
      const h1 = hash(i * 7 + 1), h2 = hash(i * 11 + 2), h3 = hash(i * 13 + 5), near = i === 3 || i === 7, z = near ? 4.6 + h1 : -4 - h1 * 8, wide = near ? 9 : 15 + h1 * 6, speed = near ? 0.17 : 0.085 + h2 * 0.05, rush = go(b, 76.2, 78, sink) * 1.0;
      const p = ((h3 + (b - 67) * speed + 0.02 * Math.sin(b * 0.7 + i)) % 1) + rush, x = lerp(-wide, wide, p) - (1 - come) * 0, y = (near ? (i === 3 ? 3.1 : -3.4) : lerp(-5.5, 6, h2)) + 0.8 * Math.sin(b * 0.5 + i * 2) + p * 1.2, enter = clamp((b - 67.4 - h2) * 1.4);
      if (enter <= 0) continue;
      s.page(pose(x, y, z, 0.6 * Math.sin(b * 0.45 + i) - 0.3, 0.9 * Math.sin(b * 0.33 + i * 1.7), 0.5 * Math.sin(b * 0.28 + i * 2.3), 0.62 * enter), PAGE.w, PAGE.h, -0.45, 0.9 * Math.sin(b * 0.8 + i * 1.9), 0.3 * Math.sin(b * 0.6 + i), tex, uv([12, 13, 14, 4, 12, 9, 13, 14, 3][i]), uv([13, 14, 12, 9, 14, 3, 12, 13, 9][i]), near ? 3.6 : 1.2 + h1 * 1.4, 0);
    }
    const sway = 0.05 * Math.sin(b * 0.7), group = pose(lerp(-11, 0, come) - PAGE.w / 2 * (1 - opened), lerp(-4.5, -0.55, come) + 0.07 * Math.sin(b * 0.9), lerp(3, 0, come), lerp(0.9, -0.38, come), lerp(-1.6, 0.10 * Math.cos(b * 0.33), come), lerp(-1.1, sway * 0.6, come), 0.98);
    const gone = blow(0); if (gone < 1) s.rects([{ pose: mul(group, at(lerp(PAGE.w / 2, 0, opened) + 0.1, -0.65, -1.3)), w: lerp(PAGE.w, PAGE.w * 2, opened), h: PAGE.h * 0.96, r: 0.2, soft: 0.9, colour: hex('#40566b'), alpha: 0.42 * come * (1 - gone) }]);
    for (let i = 5; i >= 0; i--) {
      const f = flips[i] ?? 999, q = go(b, f, f + (i ? 1.12 : 1.35), bezier(0.45, 0, 0.3, 1)), bend = Math.sin(q * Math.PI) * -0.95 * (1 - q * 0.6) + Math.sin(q * Math.PI) * 0.5 * q, off = blow(i < 5 ? 4 - i : 0), n = hash(i + 60);
      const settle = i < 5 ? 0.10 * knock((b - f - 1.05) / 2, 1.6, 5) : 0, stack = q < 0.5 ? (5 - i) * 0.022 : i * 0.022;
      const loose = pose(off * 15, off * (2 + 5 * n), stack + off * 3 * (n - 0.2), off * 2.2 * (n - 0.3), -off * 2.6, off * 1.6 * (n - 0.4));
      s.page(mul(group, loose), PAGE.w, PAGE.h, q * Math.PI - settle + (q < 0.5 ? 0.02 : -0.02), bend + off * 1.6 * Math.sin(b * 3 + i), Math.sin(q * Math.PI) * 0.35, tex, uv(i * 2), uv(i * 2 + 1), 0, 1);
    }
    const say = go(b, 70.4, 71.3, easeOut) * (1 - go(b, 76, 76.6)); s.camera([0, 0, 12], [0, 0, 0]); if (say > 0) s.write('Elementra, our magazine', at(0, -4.08 - (1 - say) * 0.3, 0), { size: 0.46, colour: hex('#2b3947'), alpha: say });
  }

  // Water. A sea made of the photographs on the site, and the three numbers standing in it.
  private sea(b: number) {
    const s = this.stage, stops = [-6, -26, -46], travel = go(b, 86.9, 88.45, bezier(0.65, 0, 0.3, 1)) + go(b, 90.9, 92.45, bezier(0.65, 0, 0.3, 1)), where = travel < 1 ? lerp(stops[0], stops[1], travel) : lerp(stops[1], stops[2], travel - 1);
    const dive = go(b, 79.7, 82.7, bezier(0.25, 0.6, 0.2, 1)), rise = go(b, 93.9, 95.9), eye = [0.7 * Math.sin((b - 84) * 0.45), lerp(lerp(8.5, 3.3, dive), 0.9, rise), where + lerp(19, 13.2, dive) - 0.35 * Math.sin((b - 83) * 0.3)], drop = go(b, 96.95, 98.4, sink);
    s.camera(eye, [0, lerp(lerp(-3.5, -0.35, dive), 0.35, rise), where], 0.035 * Math.sin(travel * Math.PI * 2) * -1);
    const time = b / 2, wave = (x: number, z: number) => 0.34 * Math.sin(x * 0.42 + time * 1.5) * Math.cos(z * 0.33 - time * 1.1) + 0.26 * Math.sin(z * 0.62 + x * 0.21 + time * 2.0);
    const splash = (x: number, z: number) => stops.reduce((sum, n, i) => { const t = (b - COUNTED[i]) / 2, r = Math.hypot(x, z - n); return t <= 0 || t > 2.4 ? sum : sum + 0.75 * Math.exp(-t * 1.5) * Math.exp(-(((r - t * 11) / 1.5) ** 2)); }, 0);
    const list: Slab[] = [], first = Math.ceil((where + lerp(19, 13.2, dive) - 1.5) / -1.62) /* not from the swaying eye: every photograph's place is counted from here */, blueNear = hex('#1f86dd');
    for (let k = first + 21; k >= first; k--) for (let i = 0; i < 23; i++) {
      const x = (i - 11 + (k % 2 ? 0.25 : -0.25)) * 1.98, z = -k * 1.62, deep = eye[2] - z, fog = smooth(20, 34, deep), id = ((k * 23 + i) % 383 + 383) % 383, n = hash(k * 41 + i);
      const y = -2.95 + wave(x, z) + splash(x, z) - go(b, 79.5, 81.5, t => 1 - easeOut(t)) * (3 + 5 * n) , tx = (wave(x, z + 0.3) - wave(x, z - 0.3)) / 0.6, ty = (wave(x + 0.3, z) - wave(x - 0.3, z)) / 0.6;
      // For the last number the sea stands up and becomes a wall: each photograph once.
      const place = (k - first) * 23 + i, wallRow = Math.floor(place / 28), wallCol = place % 28 + (wallRow === 13 ? (28 - 383 % 28) / 2 : 0), up = place < 383 ? go(b, 93.8 + (1 - wallRow / 14) * 0.5 + n * 0.25, 95.3 + (1 - wallRow / 14) * 0.5 + n * 0.25) : 0;
      let px = lerp(x, (wallCol - 13.5) * 1.03, up), py = lerp(y, 5.35 - wallRow * 0.79, up) + Math.sin(up * Math.PI) * 1.4, pz = lerp(z, stops[2] - 5.5, up);
      const falling = drop * (0.6 + n * 0.8); py -= falling * 27; 
      const clear = 1 - fog; if (clear <= 0.01 || pz > eye[2] - 0.6) continue;
      list.push({ pose: pose(px, py, pz, lerp(-Math.PI / 2 + Math.atan(tx), 0, up) - falling * (n - 0.3) * 2, 0, lerp(ty * -0.5, 0, up) + falling * (n - 0.5), 1), w: lerp(1.8, 0.98, up), h: lerp(1.44, 0.735, up), r: lerp(0.10, 0.06, up), d: 0.05, front: CELL(16, 24, id), alpha: 1, tint: blend(blend([1, 1, 1], [0.62, 0.90, 1.2], 0.22 * (1 - up)), blueNear.map(v => v * 0.6), fog * 0.85), gloss: 0.25 * (1 - up), soft: 0.1 });
    }
    s.slabs(list, this.pic.photos, undefined, { edge: [0.10, 0.36, 0.7], shade: 0.35, rough: true });

    // The twelve projects the club has finished, standing behind the 12.
    if (b < 88.5) {
      const cards: Slab[] = [];
      for (let i = 0; i < 12; i++) { const q = bounce(b, 82.9 + Math.abs(i - 5.5) * 0.13, 1.2, 0.6), a = (i - 5.5) * 0.115, R = 17; if (b > 82.9 + Math.abs(i - 5.5) * 0.13) cards.push({ pose: pose(Math.sin(a) * R, lerp(-6, 0.95, q) + 0.08 * Math.sin(b + i), stops[0] - 6.2 + (1 - Math.cos(a)) * R * 1.1, 0, -a * 1.3, 0), w: 1.78, h: 1.78 * 720 / 560, r: 0.11, d: 0.07, front: CELL(6, 2, i), gloss: 0.8, soft: 0.1 }); }
      s.slabs(cards, this.pic.projects, undefined, { edge: [0.2, 0.45, 0.8], shade: 0.6 });
    }
    const numbers: [number, number, string][] = [[12, COUNTED[0], 'projects completed'], [47, COUNTED[1], 'people supported'], [436, COUNTED[2], 'photos shared']];
    s.look(true);
    numbers.forEach(([value, hit], i) => {
      if (b < hit - 0.95 || Math.abs(stops[i] - eye[2]) < 1 || stops[i] > eye[2]) return;
      const q = bounce(b, hit - 0.85, 1.1, 0.55), count = Math.round(value * go(b, hit - 0.75, hit + 0.35, easeOut)), digits = String(count).padStart(String(value).length, '0'), size = i === 2 ? 5.3 : 6, pitch = 0.605 * size, sinkY = drop * 9;
      const stands = [...digits].map((ch, n) => ({ ch, p: pose((n - (digits.length - 1) / 2) * pitch, lerp(-9, -2.05, q) - sinkY + 0.10 * Math.sin(b * 1.1 + n), stops[i] + 0.2, 0, 0.06 * Math.sin(b * 0.8 + n * 1.4), 0.02 * Math.sin(b * 0.9 + n), size) }));
      for (const d of stands) s.letterShadow(d.ch, mul(at(0.05, -0.09, -0.06), d.p), hex('#03204f'), 0.55, 0.055);
      for (const d of stands) s.glassLetter(d.ch, d.p, NUMBER);
    });
    s.camera([0, 0, 12], [0, 0, 0]); s.clearDepth();
    numbers.forEach(([, hit, label], i) => {
      const p = go(b, hit - 0.1, hit + 0.8, easeOut) * (1 - go(b, i < 2 ? hit + 2.5 : 96.7, i < 2 ? hit + 3.15 : 97.35, sink)); if (p <= 0) return;
      const w = s.width(label, 0.62) + 1.0, pill = at(0, -3.62 - (1 - p) * 1.9, 0);
      s.look(true); s.glassBox(pill, w, 1.12, 0.56, { bend: 0.3, frost: 0.3, deep: 0.3, bevel: 0.26, tint: hex('#0a448c'), dense: 0.80, dim: 0.1, rim: 1 }); s.write(label, mul(pill, at(0, -0.2, 0.02)), { size: 0.62, colour: WHITE });
    });
  }

  // Earth. "yes." Then its full stop goes down the three steps by itself, and presses the button.
  private yes(b: number) {
    const s = this.stage, small = go(b, 100.7, 101.6), word = 'yes.', line = measure(word), size = lerp(5.8, 3.3, small), base = lerp(-1.75, -0.15, small), out = go(b, 104.7, 105.4, sink);
    const close = go(b, 108.05, 109), eye = [lerp(0.35 * Math.sin(b * 0.5), 5.0, close), lerp(0, -0.35, close), lerp(12, 7.2, close) + 3 * go(b, 109.35, 110.1, sink)], to = [lerp(0, 5.3, close), lerp(0, -0.45, close), 0];
    s.camera(eye, to);
    const letters = line.glyphs.map((g, i) => { const come = 99.35 + i * 0.16, q = bounce(b, come, 1.35, 0.45); return { ch: g.ch, x: (g.x + g.w / 2 - line.width / 2) * size, q, on: b > come, i }; });
    const dot = letters[3], dotAt = [dot.x, base + 0.082 * size];

    // The steps, straight from the site.
    const STEP = { w: 5.05, h: 5.05 * 0.55 }, spots = [[-5.2, -1.2], [0, -0.2], [5.2, 0.8]], hits = [106, 107, 108], cards: Slab[] = [];
    spots.forEach(([x, y], i) => {
      const q = bounce(b, 105 + i * 0.35, 1.2, 0.66); if (b < 105 + i * 0.35) return;
      const hit = knock((b - hits[i]) / 2, 2.2, 5), push = i === 2 ? Math.exp(-(((b - 109) / 0.16) ** 2)) : 0;
      const leave = go(b, 109.28 + i * 0.05, 109.88, sink);
      const p = pose(x, lerp(-9, y - STEP.h / 2, q) - hit * 0.26 - leave * 8.5, -push * 0.15, hit * 0.10 - push * 0.03, (1 - close) * (1 - i) * 0.09, 0);
      s.rects([{ pose: mul(at(0.1, -0.45, -1), p), w: STEP.w, h: STEP.h, r: 0.3, soft: 0.8, colour: hex('#06280f'), alpha: 0.5 * clamp(q) }]);
      cards.push({ pose: p, ...STEP, r: 0.24, d: 0.16, front: [0, i / 3, 1, 1 / 3], gloss: 0.6, soft: 0 });
    });
    s.slabs(cards, this.pic.steps, undefined, { edge: [0.35, 0.5, 0.3], shade: 0.8 });

    // What the full stop does: falls, bounces from step to step, and lands on the button.
    const button = [spots[2][0] + (0.8325 - 0.5) * STEP.w, spots[2][1] - STEP.h / 2 + (0.5 - 0.863) * STEP.h];
    const R = 0.50, stations: [number, number, number, number][] = [[105.05, dotAt[0], dotAt[1], 0.6], ...spots.map(([x, y], i): [number, number, number, number] => [hits[i], x + (i === 2 ? -0.4 : 0.2), y + R * 0.92, 0.1]), [109, button[0], button[1], 0.45]];
    let ball: number[] | null = null, squash = 0;
    if (b > 105.05) {
      const k = clamp(latest(stations, ([t]) => b >= t), 0, stations.length - 2), [t0, x0, y0, z0] = stations[k], [t1, x1, y1, z1] = stations[k + 1], p2 = clamp((b - t0) / (t1 - t0)), high = k === 0 ? 0.6 : k === 3 ? 1.1 : 1.35;
      ball = [lerp(x0, x1, p2), lerp(y0, y1, p2) + 4 * high * p2 * (1 - p2), lerp(z0, z1, k === 3 ? smooth(0, 0.6, p2) : p2)];
      squash = Math.max(...hits.map(t => Math.exp(-(((b - t) / 0.09) ** 2)))) * 0.28 + (b > 109 ? 0.3 * Math.exp(-(b - 109) * 6) : 0);
    }
    const pressed = b > 109 ? prog(b, 109, 109.9) : 0;
    if (pressed > 0 && pressed < 1) s.rects([{ pose: at(button[0], button[1], 0.12), w: 1.4 + easeOut(pressed) * 9, h: 0.5 + easeOut(pressed) * 9, r: 5, soft: 0.05, colour: hex('#b6f07c'), alpha: 0.55 * (1 - pressed) ** 1.6 }]);

    if (b < 105.6) {
      const show = letters.filter(l => l.on && (l.i < 3 ? out < 1 : b < 105.05)).map(l => ({ ...l, pose: pose(l.x, base - (l.i < 3 ? out * 8 : 0) + 0.10 * knock((b - 101.5 - l.i * 0.1) / 2, 2, 4), 0.6, (1 - l.q) * -0.8, 0.07 * Math.sin(b * 0.7 + l.i), (l.i < 3 ? out * (l.i - 1) * 0.7 : 0), size) }));
      const scaled = (l: typeof show[0]) => { const sy = Math.max(0.02, l.q), sx = clamp(1.25 - 0.25 * l.q, 0.7, 1.3), m = [...l.pose]; for (let k = 0; k < 3; k++) { m[k] *= sx; m[3 + k] *= sy; } return m; };
      for (const l of show) s.letterShadow(l.ch, mul(at(0.22, -0.32, -1.0), scaled(l)), hex('#06280f'), 0.62, 0.10);
      const say = (from: number) => go(b, from, from + 0.7, easeOut) * (1 - go(b, 104.6, 105.1, sink));
      s.look(true);
      for (const l of show) s.glassLetter(l.ch, scaled(l), YES);
      ([['any faculty.', 101.2, -1.75], ['no experience needed.', 103, -2.95]] as const).forEach(([text, from, y]) => { const a = say(from); if (a > 0) s.write(text, at(0, y - (b > 104 ? (1 - a) * 1.5 : 0), 0.6), { size: 1.02, colour: WHITE, alpha: clamp(a * 1.5), each: i => { const p = bounce(b, from + i * 0.045, 2.2, 0.6); return b < from + i * 0.045 ? null : { dy: (1 - p) * -0.6, s: 0.7 + 0.3 * p }; } }); });
    }
    if (ball) {
      const grow = lerp(0.085 * 3.3, R, go(b, 105.05, 105.6)), away = go(b, 109.15, 109.6, sink), r = grow * (1 - away);
      s.rects([{ pose: at(ball[0] + 0.05, ball[1] - r * 0.9, ball[2] - 0.35), w: r * 1.8, h: r * 1.5, r, soft: 0.22, colour: [0, 0.05, 0.01], alpha: 0.45 }], true);
      s.look(false); const m = at(ball[0], ball[1] - squash * r * 0.6, ball[2]); m[0] = 1 + squash * 0.6; m[4] = 1 - squash;
      s.glassBox(m, r * 2, r * 2, r, { bend: r * 1.5, spread: 0.2, deep: 0.8, bevel: r, gloss: 1.4, dim: 0.25, tint: [1.15, 1.2, 1.05], dense: 0.5, milk: 0.55 });
    }
  }

  // -------------------------------------------------------------- all four at once, and then one
  private together(b: number) {
    const s = this.stage, ids = [ROOM.fire, ROOM.air, ROOM.water, ROOM.earth], hits = [110, 110.4, 110.8, 111.2], join = go(b, 112.1, 113, bezier(0.6, 0, 0.3, 1)), melt = go(b, 112.15, 113.6), push = go(b, 113.2, 115.6, bezier(0.4, 0, 0.3, 1));
    const eye = [lerp(0, -2.1, push), lerp(0, -1.25, push), lerp(12, 8.2, push)];
    s.camera(eye, [lerp(0, -2.75, push), lerp(0, -1.5, push), 0], 0);
    s.light({ low: hex('#15151a'), high: hex('#d8dbe2'), key: 1 });
    if (melt <= 0) {
      s.backdrop(ROOM.earth, ROOM.earth);
      ids.forEach((id, i) => { const q = go(b, hits[i], hits[i] + 0.7, swift); if (q <= 0) return; const l = i % 2 === 0, t = i < 2; s.clip(l ? -8 : lerp(8, 0, q), t ? lerp(4.5, 0, q) : -4.5, l ? lerp(-8, 0, q) : 8, t ? 4.5 : lerp(-4.5, 0, q)); s.backdrop(id, id); });
      s.unclip();
    } else s.corners(ids, 0.004 + 3.6 * melt * melt);
    const names = ['home', 'home-air', 'home-water', 'home-earth'];
    const shadow: Parameters<Stage['rects']>[0] = [], panes = names.map((name, i) => {
      const l = i % 2 ? 1 : -1, t = i < 2 ? 1 : -1, q = bounce(b, hits[i], 1.75, 0.62), size = lerp(5.9, 13.4, join), nod = knock((b - 112) / 2, 2, 5) * 0;
      const snap = 0.55 * (1 - go(b, 112.85, 113.05, sink)) + 0.13, p = pose(lerp(l * (4 + (1 - q) * 9), 0, join), lerp(t * (2.25 + (1 - q) * 5), 0.05, join) + nod, lerp(Math.sin(join * Math.PI) * 1.2, 0, join) - i * lerp(0.02, snap, join), lerp(-t * 0.10, 0, join), lerp(-l * 0.22, 0, join) + Math.sin(join * Math.PI) * l * 0.5, lerp(l * t * 0.03 * q, 0, join));
      if (b > hits[i]) shadow.push({ pose: mul(at(0.05, -0.4, -1), p), w: size, h: size * 0.625, r: 0.3, soft: 0.7, colour: [0, 0, 0], alpha: 0.38 * (i && join > 0.9 ? 0.2 : 1) });
      return { name, i, on: b > hits[i], slab: { pose: p, w: size, h: size * 0.625, r: lerp(0.19, 0.3, join), d: 0.12, front: name === 'home' ? [0, 0, 1, 900 / SITE.page] : undefined, gloss: 0.5, soft: lerp(0.35, -0.2, join) } as Slab };
    });
    s.rects(shadow);
    for (const pane of panes.reverse()) if (pane.on) s.slabs([pane.slab], this.pic[pane.name], undefined, { edge: [FIRE, AIR, WATER, EARTH][pane.i].map(v => v * 1.5), shade: 0.8 });
  }
}
