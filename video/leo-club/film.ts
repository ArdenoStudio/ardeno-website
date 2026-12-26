// "Three Hundred and You": the film for leoclubofesoftunicolombo.esu.lk. One light for each Leo, on black water. 120 beats a minute; every time
// below is in beats, and score.py uses the same ones.
import { imageTexture } from '../film/gl';
import { clamp, easeIn, easeInOut, easeOut, hash, lerp, pulse, smooth, spring } from '../film/motion';
import { letter, measure, small } from '../film/type';
import { HEIGHT, Lights, WIDTH, add, cross, sub, unit, type Eye, type Panel, type Sunk, type Vec } from './lights';
import { ACCENT, AT, BEAT, EMBLEM, GLOW, PAGE, SHADE, STAGE, Swarm, accentAt, lit, pageAt, type Traces } from './swarm';

export { HEIGHT, WIDTH };
export const FPS = 60, SECONDS = AT.done * BEAT, FRAMES = Math.round(SECONDS * FPS);
const WHITE: Vec = [0.955, 0.945, 0.92], CREAM: Vec = [0.98, 0.78, 0.47];

export interface Assets { photos: Record<string, HTMLImageElement>; traces: Traces }
interface Photo { tex: WebGLTexture; w: number; h: number }
interface Glyph { x: number; w: number; uv: [number, number, number, number] }
interface Word { tex: WebGLTexture; glyphs: Glyph[]; width: number; up: number; down: number } // in ems
interface Shot { from: number; d: number; eye: (b: number) => Eye }

const eyeAt = (pos: Vec, look: Vec, lens = 1250, more: Partial<Eye> = {}): Eye => ({ pos, look, lens, roll: 0, focus: Math.hypot(...sub(look, pos)), blur: 9, ...more });
const between = (b: number, from: number, to: number) => clamp((b - from) / (to - from));

// Around the fire and the tree the camera goes from picture to picture. Each stands where the light is behind it and to its left.
const orbit = (angle: number, r: number, y: number): Vec => [Math.sin(angle) * r, y, Math.cos(angle) * r];
const beside = (angle: number, across: number, near: number, y: number): Vec => add(add([0, y, 0], [Math.cos(angle), 0, -Math.sin(angle)], across), [Math.sin(angle), 0, Math.cos(angle)], near);

const FIRE = [{ photo: 'oath', angle: 0.95, from: 20, title: 'Converge 2026', note: 'Charter Installation Ceremony' }, { photo: 'speech', angle: 1.95, from: 21.33 }, { photo: 'hoops', angle: 2.95, from: 22.67, title: 'Hoops for a Cause', note: '19 December 2026' }];
const AIR = [{ photo: 'movie-september', title: 'September Movie Date', note: '27 September 2026' }, { photo: 'noctelle', title: 'NOCTELLE ’26', note: '13 December 2026' }, { photo: 'ice-breaker', title: 'Ice Breaker Session', note: '31 July 2026' }, { photo: 'movie-august', title: 'August Movie Date', note: '20 August 2026' }];
const WATER = [{ photo: 'little-stars', title: 'Little Stars', note: 'Dry rations for 14 children' }, { photo: 'message-wall', title: 'Project Pink Hope', note: 'Handwritten notes and a cookie stall for breast cancer patients' }, { photo: 'pink-hope' }, { photo: 'sunshine', title: 'Project Sunshine', note: 'Meals and company for eight residents' }];
const EARTH = [{ photo: 'pooja-church', ...SHADE[0], y: 5.6, title: 'Ashirwadha Pooja', note: 'A church, a mosque, a kovil and a temple, all in Bambalapitiya' }, { photo: 'pooja-kovil', ...SHADE[1], y: 6.6 }, { photo: 'pooja-group', ...SHADE[2], y: 5.9 }];
const PAGES = ['home', 'projects', 'elementra', 'about'];
// Where the emblem sits on the About page, as a share of the page.
const FIG1 = { x: 0.275, y: 0.384, size: 0.300 };

export class Film {
  private engine: Lights; private swarm: Swarm; private photos: Record<string, Photo> = {}; private words: Record<string, Word> = {};

  constructor(canvas: HTMLCanvasElement, private assets: Assets, scale = 1) { this.engine = new Lights(canvas, scale); this.swarm = new Swarm(assets.traces); }

  async prepare() {
    const { gl } = this.engine;
    for (const [name, image] of Object.entries(this.assets.photos)) this.photos[name] = { tex: imageTexture(gl, image, image.naturalWidth, image.naturalHeight), w: image.naturalWidth, h: image.naturalHeight };
    for (const text of ['It starts with one.', 'Fire teaches us to', 'lead.', 'Air teaches us to', 'inspire.', 'Earth teaches us to', 'grow.', 'Choose your element.', 'Different', 'strengths,', 'one', 'purpose.', 'The plus is you.', 'Bring your strength.', 'We’ll find your purpose.']) this.words[text] = this.set(text);
    // What lies under the water: the words, laid out as one picture.
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1024;
    const x = c.getContext('2d')!; x.fillStyle = '#f7f5ee';
    const line = (text: string, size: number, y: number) => { const l = measure(text, -0.008); l.glyphs.forEach(g => letter(x, g, { x: 1024 + (g.x + g.w / 2 - l.width / 2) * size, y, size })); };
    line('Water teaches us to', 150, 300); line('adapt.', 640, 800);
    this.photos.adapt = { tex: imageTexture(gl, c, c.width, c.height), w: c.width, h: c.height };
  }

  // A line of lettering as separate letters, so each can come out of the water on its own.
  private set(text: string): Word {
    const size = text.length > 10 ? 150 : 420, pad = Math.round(size * 0.10), line = measure(text, -0.008), up = 0.80, down = 0.26, c = document.createElement('canvas');
    const cells = line.glyphs.filter(g => g.ch !== ' ').map(g => ({ g, w: Math.ceil(g.w * size) + pad * 2 }));
    c.width = cells.reduce((s, k) => s + k.w, 0); c.height = Math.ceil((up + down) * size);
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; let at = 0;
    const glyphs = cells.map(({ g, w }) => { letter(x, g, { x: at + pad + g.w * size / 2, y: up * size, size }); const uv: Glyph['uv'] = [at / c.width, 0, (at + w) / c.width, 1]; at += w; return { x: g.x + g.w / 2, w: w / size, uv }; });
    return { tex: imageTexture(this.engine.gl, c, c.width, c.height), glyphs, width: line.width, up, down };
  }

  // Places a line. `move` gives each letter its own offset, turn, brightness and presence.
  private write(list: Panel[], text: string, o: { at: Vec; size: number; align?: number; right?: Vec; up?: Vec; tint?: Vec; lit?: number; solid?: boolean; move: (i: number, n: number) => { d?: Vec; spin?: number; show?: number; alpha?: number; tall?: number } }) {
    const word = this.words[text], right = o.right ?? [1, 0, 0], up = o.up ?? [0, 1, 0], n = word.glyphs.length, out = cross(right, up);
    word.glyphs.forEach((g, i) => {
      const m = o.move(i, n), alpha = m.alpha ?? 1; if (alpha <= 0.004) return;
      const tall = m.tall ?? 1, high = (word.up + word.down) * o.size * tall, spin = m.spin ?? 0, r = spin ? unit(add([right[0] * Math.cos(spin), right[1] * Math.cos(spin), right[2] * Math.cos(spin)], out, Math.sin(spin))) : right;
      let at = add(o.at, right, (g.x - word.width * (o.align ?? 0.5)) * o.size); at = add(at, up, high / 2 - word.down * o.size * tall); if (m.d) at = add(at, m.d);
      list.push({ at, right: r, up, w: g.w * o.size, h: high, tex: word.tex, uv: g.uv, kind: 'letter', show: m.show ?? 1, lit: o.lit ?? 0, tint: o.tint ?? WHITE, alpha, corner: 0, clear: o.solid === false });
    });
  }

  private picture(name: string, at: Vec, h: number, o: Partial<Panel> & { right?: Vec; up?: Vec }): Panel {
    const p = this.photos[name];
    return { at, right: [1, 0, 0], up: [0, 1, 0], w: h * p.w / p.h, h, tex: p.tex, uv: [0, 0, 1, 1], kind: 'picture', show: 1, lit: 1, tint: [1, 1, 1], alpha: 1, corner: 0.16, ...o };
  }

  // ---------------------------------------------------------------- the camera

  private shots: Shot[] = [
    { from: 0, d: 0, eye: b => { const p = between(b, 0, 5); return eyeAt([0.5 - 0.5 * p, lerp(0.42, 0.62, p), lerp(2.9, 3.7, p)], [0, 0.42, 0], 1250, { focus: 3, blur: 20 }); } },
    { from: 4.2, d: 6.5, eye: b => { const p = between(b, 4, 13), a = 0.35 * p; return eyeAt([Math.sin(a) * lerp(6, 15.5, p), lerp(2.5, 13.8, p), Math.cos(a) * lerp(6, 15.5, p)], [lerp(0, -2.4, p), 0, lerp(0, 0.9, p)], 1250, { blur: 16 }); } },
    { from: 12, d: 2.6, eye: b => { const a = 0.35 + (b - 12) * 0.05; return eyeAt([Math.sin(a) * 13, 17.5 - (b - 12) * 0.5, Math.cos(a) * 13], [-2.4 * (1 - smooth(14, 15.5, b)), 0, 0.6], 1250, { blur: 16 }); } },
    { from: 14.7, d: 1.3, eye: b => { const p = between(b, 14.7, 20.5); return eyeAt([lerp(-1.4, 1.2, p), lerp(1.15, 1.7, p), lerp(15.4, 13.9, p)], [0, lerp(3.9, 4.2, p), 0], 1180, { focus: 12.5 }); } },
    ...FIRE.map((q, k): Shot => ({ from: q.from - 0.28, d: 0.56, eye: b => { const a = q.angle - 0.05 + 0.055 * (b - q.from), p = orbit(a, 13.4 - 0.55 * (b - q.from), 2.2 + 0.2 * k), look = beside(q.angle, 3.4, 2, 3.9); return eyeAt(p, look, 1250, { roll: 0.018 * (k % 2 ? 1 : -1), focus: 9.5 }); } })),
    { from: AT.air - 0.4, d: 1.3, eye: b => { const p = between(b, 23.6, 28.4), a = lerp(-0.42, 0.06, easeOut(p)); return eyeAt([Math.sin(a) * 17.5, lerp(5.4, 8.2, p), Math.cos(a) * lerp(18, 16, p)], [0, 7.6, 0], 1250, { roll: lerp(-0.09, 0.03, p), focus: 15 }); } },
    { from: 27.6, d: 1.0, eye: b => { const p = between(b, 27.6, 32.4), a = lerp(0.1, 0.34, p); return eyeAt([Math.sin(a) * 15.6, lerp(8.0, 9.2, p), Math.cos(a) * 15.6], [0, 7.8, 0], 1250, { roll: lerp(0.03, -0.04, p), focus: 11 }); } },
    { from: AT.water - 0.6, d: 1.7, eye: b => { const p = between(b, 31, 40.5); return eyeAt([0, lerp(18.2, 15.6, p), 0.02], [0, 0, 0], 1180, { roll: lerp(-0.10, 0.10, p), focus: 17, blur: 16 }); } },
    { from: AT.earth - 0.5, d: 1.9, eye: b => { const p = between(b, 39.5, 44.5), a = lerp(-0.5, -0.12, p); return eyeAt([Math.sin(a) * 18, lerp(1.6, 3.2, p), Math.cos(a) * lerp(17.6, 16.4, p)], [0, lerp(4.9, 5.9, p), 0], 1130, { focus: 15.5 }); } },
    ...EARTH.map((q, k): Shot => ({ from: q.from - 0.3, d: 0.6, eye: b => { const a = q.angle - 0.05 + 0.055 * (b - q.from), p = orbit(a, 13.2 - 0.5 * (b - q.from), q.y - 0.6), look = beside(q.angle, 1.5, 2, q.y + 0.1); return eyeAt(p, look, 1250, { roll: 0.016 * (k % 2 ? 1 : -1), focus: 9 }); } })),
    { from: AT.site - 0.75, d: 1.15, eye: b => { const p = between(b, 47, 52); return eyeAt([lerp(-2.6, 1.6, p), lerp(4.1, 4.9, p), lerp(15.6, 14.4, p)], [0, 5.1, 0], 1250, { focus: 15 }); } },
    { from: AT.pages - 0.4, d: 0.5, eye: b => { const x = pageAt(b - 0.04), p = between(b, 51.6, 55); return eyeAt([x + lerp(2.2, -1.2, p), 4.7, 14.2], [x, 5.1, 0], 1250, { focus: 14.5 }); } },
    { from: AT.emblem - 1.1, d: 1.5, eye: b => { const p = between(b, 54.9, 64.5); return eyeAt([STAGE + lerp(0.9, -0.5, p), lerp(4.6, 5.4, p), lerp(18.2, 16.9, p)], [STAGE, 5.55, 0], 1250, { focus: 17 }); } },
    { from: AT.figures - 0.2, d: 2.0, eye: b => { const p = between(b, 63.8, 75); return eyeAt([STAGE + lerp(-1.2, 0.5, p), lerp(3.6, 4.4, p), lerp(18.4, 16.6, p)], [STAGE, 4.5, 0], 1250, { focus: 17, blur: 13 }); } },
    { from: AT.end - 0.1, d: 2.6, eye: b => { const p = between(b, 74, 82); return eyeAt([STAGE + lerp(0.5, 0, p), lerp(3.3, 3.9, p), lerp(16.6, 17.4, p)], [STAGE, 4.75, 0], 1250, { focus: 17, blur: 10 }); } },
  ];

  private eye(b: number): Eye {
    let eye = this.shots[0].eye(b);
    for (const shot of this.shots.slice(1)) {
      if (b <= shot.from) break;
      const p = (b - shot.from) / shot.d, to = shot.eye(b);
      if (p >= 1) { eye = to; continue; }
      const e = easeInOut(p), v = (x: Vec, y: Vec): Vec => [lerp(x[0], y[0], e), lerp(x[1], y[1], e), lerp(x[2], y[2], e)];
      eye = { pos: v(eye.pos, to.pos), look: v(eye.look, to.look), lens: lerp(eye.lens, to.lens, e), roll: lerp(eye.roll, to.roll, e), focus: lerp(eye.focus, to.focus, e), blur: lerp(eye.blur, to.blur, e) };
    }
    // Landings are felt.
    const hit = 0.16 * pulse(b - AT.fire, 5) + 0.05 * pulse(b - AT.earth, 5) + 0.06 * pulse(b - AT.one, 5) + 0.05 * pulse(b - AT.plus, 5);
    return b < AT.fire || hit < 1e-4 ? eye : { ...eye, pos: add(eye.pos, [Math.sin(b * 47) * hit, Math.cos(b * 39) * hit, 0]) };
  }

  // ---------------------------------------------------------------- what stands in the picture

  private panels(b: number): Panel[] {
    const list: Panel[] = [];
    if (b < 6.5) {
      const away = smooth(4.2, 5.6, b);
      this.write(list, 'It starts with one.', { at: [0, 0.86, -0.9], size: 0.46, lit: 0, move: (i, n) => { const far = Math.abs(i - (n - 1) / 2) / n, e = smooth(0.9 + far * 2.2, 2.3 + far * 2.2, b); return { show: e * (1 - away) * 0.95, alpha: e * (1 - away) }; } });
    }
    if (b > 15.9 && b < 21.5) {
      const go = smooth(20, 20.7, b);
      this.write(list, 'Fire teaches us to', { at: [0, 6.35, 3.1], size: 0.98, move: i => { const e = smooth(0, 0.7, b - 16.55 - i * 0.045); return { alpha: e * (1 - go), show: e, d: [0, (1 - easeOut(e)) * -0.5, 0] }; } });
      this.write(list, 'lead.', { at: [0, 1.28, 3.0], size: 5.4, lit: 1.0, move: i => { const e = spring((b - 16 - i * 0.09) * BEAT, 1.5, 0.62); return { d: [0, (1 - e) * -7.2, 0], show: 0.62 * (1 - go), alpha: 1 - go }; } });
    }
    if (b > 18.5 && b < 25.5) FIRE.forEach((q, k) => {
      const on = b - q.from, up = easeOut(clamp((on + 0.55) / 0.8)), sink = easeIn(clamp((on - 0.95) / 0.42)), tall = q.photo === 'hoops' ? 6.6 : 4.7;
      if (up <= 0 || sink >= 1) return;
      const right: Vec = [Math.cos(q.angle), 0, -Math.sin(q.angle)];
      list.push(this.picture(q.photo, beside(q.angle, k === 2 ? 4.6 : 5.3, 3.4, tall / 2 + 0.75 - (1 - up + sink) * 7.5), tall, { right, show: 0.25 + 0.75 * smooth(-0.25, 0.35, on), lit: 0.55 }));
    });
    if (b > 24 && b < 29.6) {
      const go = (i: number) => easeIn(clamp((b - 27.6 - i * 0.05) / 0.9));
      const float = (i: number, k: number): Vec => [0.05 * Math.sin(b * 1.1 + i), 0.13 * Math.sin(b * 1.4 + i * 0.9 + k), 0.25 * Math.sin(b * 0.9 + i * 1.3)];
      this.write(list, 'Air teaches us to', { at: [0, 9.95, 0.6], size: 0.98, move: i => { const e = easeOut(clamp((b - 24.75 - i * 0.045) / 0.9)), g = go(i * 0.4); return { alpha: smooth(0, 0.4, e) * (1 - g), d: add(float(i * 0.2, 2), [(1 - e) * 5 - g * 9, (1 - e) * 1.4 + g * 1.6, (1 - e) * -2]), spin: (1 - e) * -1.0 }; } });
      this.write(list, 'inspire.', { at: [0, 6.0, 0.4], size: 4.3, lit: 0.7, move: i => { const e = easeOut(clamp((b - 24.35 - i * 0.10) / 1.25)), g = go(i); return { alpha: smooth(0, 0.3, e) * (1 - smooth(0.6, 1, g)), d: add(float(i, 0), [(1 - e) * 13 - g * 17, (1 - e) * (3 + 3 * hash(i)) + g * 3, (1 - e) * -6 + g * 3]), spin: (1 - e) * -(2.2 + hash(i + 4)) + 0.16 * Math.sin(b * 1.2 + i) + g * 1.6, show: 0.72 }; } });
    }
    if (b > 27 && b < 33.5) AIR.forEach((q, k) => {
      const t = b - 28 - k, e = easeOut(clamp((t + 0.42) / 0.9)), g = easeIn(clamp((t - 0.42) / 0.62)); if (t < -0.42 || g >= 1) return;
      const a = 0.2, yaw = a + (1 - e) * -1.7 + 0.10 * Math.sin(b * 1.3 + k) + g * 1.9, pitch = 0.05 * Math.sin(b * 1.7 + k * 2) + (1 - e) * 0.5 - g * 0.4, lean = 0.06 * Math.sin(b * 1.1 + k) + (1 - e) * 0.35 + g * 0.4 * (k % 2 ? 1 : -1);
      let right: Vec = [Math.cos(yaw), 0, -Math.sin(yaw)]; const out: Vec = [Math.sin(yaw), 0, Math.cos(yaw)]; let up: Vec = unit(add([0, Math.cos(pitch), 0], out, Math.sin(pitch)));
      const r = right; right = unit(add([r[0] * Math.cos(lean), r[1], r[2] * Math.cos(lean)], up, Math.sin(lean))); up = unit(cross(cross(right, up), right));
      const tall = q.photo === 'noctelle' ? 7.6 : 6.6;
      list.push(this.picture(q.photo, [1.0 + (1 - e) * 13 - g * 15 + (t * -0.4), 7.8 + (1 - e) * -4 + g * 4.5, 4.2 - (1 - e) * 7 + g * 2], tall, { right, up, lit: 0.5, corner: 0.2, show: smooth(0, 0.5, e) }));
    });
    if (b > 40.5 && b < 45.4) {
      const go = smooth(43.7, 44.4, b);
      this.write(list, 'Earth teaches us to', { at: [-1.75, 3.72, 6.4], size: 0.62, move: i => { const e = smooth(0, 0.7, b - 42.0 - i * 0.045); return { alpha: e * (1 - go), show: e, d: [0, (1 - easeOut(e)) * -0.4, 0] }; } });
      this.write(list, 'grow.', { at: [-1.7, 1.05, 6.2], size: 3.15, lit: 0.8, move: i => { const e = spring((b - 41.25 - i * 0.16) * BEAT, 1.15, 0.6); return { tall: Math.max(0.001, e), d: [0, -0.95 * (1 - clamp(e)), 0], show: 0.66 * (1 - go), alpha: b > 41.25 + i * 0.16 ? 1 - go : 0 }; } });
    }
    if (b > 42.5 && b < 49) EARTH.forEach((q, k) => {
      const on = b - q.from, down = spring((on + 0.42) * BEAT, 1.5, 0.55), lift = easeIn(clamp((on - (k === 2 ? 0.42 : 0.92)) / 0.45)); if (on < -0.42 || lift >= 1) return;
      const right: Vec = [Math.cos(q.angle), 0, -Math.sin(q.angle)], swing = 0.03 * Math.sin(b * 1.6 + k), up: Vec = [0, 1, 0], r = unit(add(right, up, swing));
      list.push(this.picture(q.photo, beside(q.angle, 3.0, 4.4, q.y + (1 - down + lift) * 9), 5.0, { right: r, up: unit(add(up, right, -swing)), lit: 0.5, show: 0.3 + 0.7 * smooth(-0.3, 0.3, on) }));
    });
    if (b > 46.9 && b < 57) PAGES.forEach((name, k) => {
      const rise = k ? 1 : easeOut(clamp((b - 47.25) / 0.9)), x = k * PAGE.gap, near = Math.abs(pageAt(b) - x) / PAGE.gap; if (near > 1.4 || rise <= 0) return;
      const fade = k === 3 ? 1 - smooth(54.75, 55.2, b) : 1, yaw = clamp((x - pageAt(b)) / PAGE.gap, -1, 1) * -0.75, base: Partial<Panel> = { right: [Math.cos(yaw), 0, -Math.sin(yaw)], corner: 0.42, lit: 0.10, alpha: fade, show: smooth(0, 1, rise) * fade };
      if (k) { list.push(this.picture(`site-${name}`, [x, PAGE.y, -Math.abs(yaw) * 4], PAGE.h, base)); return; }
      const now = accentAt(b), was = Math.max(0, now - 1), open = easeOut(clamp((b - AT.site - now) / 0.95));
      list.push({ ...this.picture(`site-home-${ACCENT[was]}`, [x, PAGE.y - (1 - rise) * 9, -Math.abs(yaw) * 4], PAGE.h, base), next: this.photos[`site-home-${ACCENT[now]}`].tex, tint: GLOW[ACCENT[now]], spread: now ? [PAGE.w * 0.44, PAGE.h * 0.45, open * 17] : [0, 0, 40] });
    });
    if (b > 54.6 && b < 66) {
      // The emblem lifts off the page it is printed on, and the lights take over its lines.
      const lift = easeInOut(clamp((b - 55.0) / 1.1)), page: Vec = [STAGE + (FIG1.x - 0.5) * PAGE.w, PAGE.y + (0.5 - FIG1.y) * PAGE.h, 0.05], size = lerp(FIG1.size * PAGE.w, EMBLEM.size, lift);
      const art = Math.max(1 - smooth(55.5, 56.1, b), smooth(AT.one - 0.1, AT.one + 0.7, b)) * (1 - smooth(AT.figures - 0.2, AT.figures + 0.8, b));
      list.push(this.picture('emblem', [lerp(page[0], EMBLEM.x, lift), lerp(page[1], EMBLEM.y, lift), 0.05], size, { kind: 'glow', clear: true, corner: 0, lit: 0, show: art * smooth(54.6, 54.9, b) * (1 + 0.9 * pulse(b - AT.one - 0.25, 3)) }));
      const off = smooth(AT.figures - 0.2, AT.figures + 0.4, b), lines: [string, number, number, Vec][] = [['Different', 56.2, 8.35, WHITE], ['strengths,', 56.75, 6.25, WHITE], ['one', 60.0, 4.15, CREAM], ['purpose.', 60.25, 2.05, CREAM]];
      for (const [text, from, y, tint] of lines) this.write(list, text, { at: [STAGE - 11.6, y, 0], size: 2.42, align: 0, tint, lit: 0, move: i => { const e = easeOut(clamp((b - from - i * 0.055) / 0.85)); return { alpha: smooth(0, 0.5, e) * (1 - off), show: 0.96, d: [0, (1 - e) * -1.1, (1 - e) * -1.5] }; } });
    }
    if (b > 70.8 && b < 75.4) {
      const off = smooth(73.7, 74.4, b);
      this.write(list, 'The plus is you.', { at: [STAGE, 0.85, 1.2], size: 1.25, move: i => { const e = easeOut(clamp((b - 71 - i * 0.05) / 0.9)); return { alpha: smooth(0, 0.6, e) * (1 - off), show: 0.96, d: [0, (1 - e) * -0.9, 0] }; } });
    }
    if (b > 74.8) {
      const show = smooth(75.3, 76.6, b);
      list.push(this.picture('emblem', [STAGE, 10.0, -0.4], 2.9, { kind: 'glow', clear: true, corner: 0, lit: 0, show }));
      const lines: [string, number, number, Vec][] = [['Bring your strength.', 75.5, 6.55, WHITE], ['We’ll find your purpose.', 76.4, 4.70, CREAM]];
      for (const [text, from, y, tint] of lines) this.write(list, text, { at: [STAGE, y, 0], size: 1.82, tint, move: i => { const e = easeOut(clamp((b - from - i * 0.035) / 1.0)); return { alpha: smooth(0, 0.6, e), show: 0.96, d: [0, (1 - e) * -0.8, 0] }; } });
    }
    return list;
  }

  // ---------------------------------------------------------------- what lies under the water

  private sunk(b: number): [Sunk | null, Sunk | null] {
    if (b < AT.water || b > AT.earth + 1.4) return [null, null];
    const items = [{ name: 'adapt', from: 32.9, w: 25, cx: 0, cz: 1.2 }, ...WATER.map((q, k) => ({ name: q.photo, from: 36 + k, w: k === 1 ? 17.2 : k === 0 ? 27 : 25, cx: [-6, 5, -3, 6][k], cz: [-2, 2, 3, -3][k] }))];
    const now = items.reduce((n, q, k) => (b >= q.from ? k : n), -1); if (now < 0) return [null, null];
    const out = 1 - smooth(AT.earth - 0.2, AT.earth + 0.9, b);
    // Only two can lie there at once, so the one before is gone by the time the next opens, also where it was wider.
    const left = 1 - smooth(0.35, 0.9, b - items[now].from);
    const make = (k: number): Sunk => { const q = items[k], p = this.photos[q.name], t = b - q.from; return { tex: p.tex, x: 0, z: 0, w: q.w, h: q.w * p.h / p.w, turn: 0, cx: q.cx, cz: q.cz, radius: easeOut(clamp(t / 1.7)) * 25, show: 0.92 * out }; };
    const last = now ? make(now - 1) : null; if (last) last.show *= left;
    return [last, make(now)];
  }

  // ---------------------------------------------------------------- the small print

  private print(b: number) {
    const c = this.engine.words; c.clearRect(0, 0, WIDTH, HEIGHT);
    // How many are lit.
    if (b > 0.9 && b < 16) {
      const n = lit(b), in_ = smooth(3.2, 4, b) * (1 - smooth(15.1, 15.7, b)), size = 150, text = String(n), line = measure(text), at = b < AT.first ? 0 : Math.floor(Math.min(b, AT.all)), pop = b >= AT.first ? pulse(b - at, 7) : 0;
      c.fillStyle = '#f7f4ec'; c.globalAlpha = in_;
      line.glyphs.forEach(g => letter(c, g, { x: 96 + (g.x + g.w / 2) * size, y: 976, size: size * (1 + 0.05 * pop) }));
      c.globalAlpha = in_ * 0.72; small(c, n === 1 ? 'Leo' : 'Leos', 96 + line.width * size + 24, 976, 46, 480);
      c.globalAlpha = 1;
    }
    const caption = ({ title, note }: { photo: string; title?: string; note?: string }, alpha: number) => {
      if (alpha <= 0.003 || !title || !note) return;
      c.globalAlpha = alpha; c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = 18; c.fillStyle = '#f7f4ec';
      const line = measure(title, -0.01); line.glyphs.forEach(g => letter(c, g, { x: 96 + (g.x + g.w / 2) * 46, y: 950, size: 46 }));
      c.globalAlpha = alpha * 0.8; small(c, note, 97, 988, 25, 480); c.shadowBlur = 0; c.globalAlpha = 1;
    };
    const run = (from: number, to: number) => smooth(from - 0.05, from + 0.22, b) * (1 - smooth(to - 0.22, to, b));
    caption(FIRE[0], run(20, 22.6)); caption(FIRE[2], run(22.75, 23.95));
    AIR.forEach((q, k) => caption(q, run(28 + k - 0.05, 28.95 + k)));
    caption(WATER[0], run(36.15, 37)); caption(WATER[1], run(37.1, 39)); caption(WATER[3], run(39.1, 40));
    caption(EARTH[0], run(44, 47.4));
    const page = (text: string, from: number, to: number) => { const e = run(from, to); if (e <= 0.003) return; c.globalAlpha = e; c.fillStyle = '#f7f4ec'; const l = measure(text); l.glyphs.forEach((g, i) => letter(c, g, { x: 960 + (g.x + g.w / 2 - l.width / 2) * 66, y: 1010 + (1 - easeOut(clamp((b - from - i * 0.02) / 0.5))) * 24, size: 66 })); c.globalAlpha = 1; };
    page('Choose your element.', 48.1, 52);
    if (b > 77) { const e = smooth(77.2, 78.3, b); c.globalAlpha = e * 0.95; c.fillStyle = '#f7f4ec'; small(c, 'leoclubofesoftunicolombo.esu.lk', 960, 664, 34, 560, 'center'); c.globalAlpha = e * 0.62; small(c, 'Leo Club of ESOFT Uni Colombo   ·   Leo District 306 D3', 960, 706, 22, 480, 'center'); c.globalAlpha = 1; }
  }

  // ---------------------------------------------------------------- one frame

  // Lights carry their own long exposure. The camera and everything solid are averaged over a few moments of the open shutter instead.
  render(frame: number, samples?: number) {
    const time = Math.min(SECONDS, Math.max(0, frame / FPS)), b = time / BEAT, open = 0.5 / FPS / BEAT;
    if (!samples) {
      const e0 = this.eye(b - open / 2), e1 = this.eye(b + open / 2), move = Math.hypot(...sub(e0.pos, e1.pos)) + Math.hypot(...sub(e0.look, e1.look)), busy = Math.max(...[16, 24.4, 24.9, 28, 29, 30, 31, 32, 41.3, 47.5].map(t => pulse(Math.abs(b - t), 3)));
      samples = Math.round(clamp(3 + move * 26 + busy * 2.4, 3, 10));
    }
    const moments = Array.from({ length: samples }, (_, i) => b + ((i + 0.5) / samples! - 0.5) * (samples! > 1 ? open : 0));
    this.swarm.fill(this.engine, b); this.print(b);
    const flash = pulse(b - AT.fire, 3.2) * 0.9 + pulse(b - AT.one - 0.2, 4) * 0.25 + pulse(b - AT.plus, 3) * 0.35;
    this.engine.frame({
      moments: moments.map(m => ({ eye: this.eye(m), panels: this.panels(m) })), rings: this.swarm.rings(b), map: Swarm.map(b), sunk: this.sunk(b), time: time,
      calm: b < 24 ? 1 : lerp(1, 0.75, smooth(31, 33, b) * (1 - smooth(39, 41, b))), gleam: 0.85, bloom: 0.11 * (1 + flash), gain: (1 + flash * 0.5) * smooth(0, 0.6, b) * (1 - smooth(AT.done - 0.7, AT.done - 0.05, b)), corners: 0.42, seed: frame % 113,
    });
  }
}
