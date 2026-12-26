import { LOCKUP } from '../../components/Website/brandLockup';
import { bezier, clamp, easeIn, easeInOut, easeKick, easeOut, hash, knock, lerp, mixLog, prog, pulse, smooth, spring } from './motion';
import { Program, type Target, type Uniforms, createTarget, floatTexture, imageTexture } from './gl';
import { ADD_FRAG, CARD_FRAG, CARD_VERT, DOTS_FRAG, FULL_VERT, GLASS_FRAG, LAYER_FRAG, RECT_FRAG, SHOW_FRAG, SPLIT_FRAG } from './shaders';
import { DISPLAY, TEXT, letter, measure, small } from './type';

// "Dot": twenty seconds, one take. A single Signal dot bounces out a sentence, divides into a halftone screen, draws what the studio
// makes, becomes the handle that turns the thinking into the making, swallows the whole portfolio, knocks out the studio's statement,
// dives into the glass A and floods the screen, then lands once more as the last full stop.
//
// The score runs at 120 beats a minute, so a beat is half a second and every hit below sits on (or between) beats.

export const FPS = 60;
export const SECONDS = 20;
export const FRAMES = FPS * SECONDS;
export const WIDTH = 1920;
export const HEIGHT = 1080;

const SIGNAL = '#ff3301', PAPER = '#f4f4f2', INK = '#20211f', DEEP = '#151613', MUTED = '#62635f', PLUM = '#7a1f4a';
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const CX = WIDTH / 2, CY = HEIGHT / 2;
const TAU = Math.PI * 2;
// The full stop in Cal Sans, in ems: its radius, and its centre from the pen and from the baseline.
const STOP = { r: 0.0895, x: 0.1115, y: 0.0745 };

export interface Assets { images: Record<string, ImageBitmap | HTMLImageElement>; stickers: Record<string, ImageBitmap | HTMLImageElement> }

// ---------------------------------------------------------------- 0 to 3s: Big ideas start small.

const OPEN = { size: 352, base: 652, left: 128, gap: 0.2 };
const WORDS = (() => [['Big', 1, 0.5], ['ideas', 0.62, 1], ['start', 0.384, 1.5], ['small', 0.238, 2]] as [string, number, number][])();
const LAND = 2.5;

// ---------------------------------------------------------------- 3 to 6s: the screen of dots

const PITCH = 1350 / 64; // sixty-four rows, so thirteen divisions of one dot fill it exactly
const COLS = 128, ROWS = 64;
const FAINT = 1.45;
const SPLITS = [0.2, 0.16, 0.13, 0.1, 0.08, 0.065, 0.055, 0.045, 0.04, 0.035, 0.03, 0.03, 0.03];
const FIRST_DOT = 130;
const THIN = 0.785; // what a division does to a dot's radius
const PACKED = FIRST_DOT * THIN ** SPLITS.length; // the radius they all reach together on the downbeat

const stroke = (d: string) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`;
// The site's own contact-band shapes (DotMorph.tsx), with lettering for brands.
const SERVICES: { word: string; shape: string }[] = [
  { word: 'brands.', shape: 'Aa' },
  { word: 'websites.', shape: `<rect x="22" y="36" width="196" height="168" rx="22" fill="none" stroke="#fff" stroke-width="13"/>${stroke('M22 84H218')}<circle cx="52" cy="61" r="8" fill="#fff"/><circle cx="78" cy="61" r="8" fill="#fff"/><rect x="50" y="110" width="76" height="66" rx="10" fill="#fff"/>${stroke('M152 118H188M152 144H188M152 170H174')}` },
  { word: 'booking systems.', shape: `<rect x="30" y="44" width="180" height="168" rx="22" fill="none" stroke="#fff" stroke-width="13"/>${stroke('M30 94H210M80 24V58M160 24V58')}<rect x="60" y="116" width="30" height="28" rx="7" fill="#fff"/><rect x="106" y="116" width="30" height="28" rx="7" fill="#fff"/><rect x="152" y="116" width="30" height="28" rx="7" fill="#fff"/><rect x="60" y="160" width="30" height="28" rx="7" fill="#fff"/>${stroke('M112 172L126 186L156 158')}` },
  { word: 'AI assistants.', shape: '<path d="M52 34H188A28 28 0 0 1 216 62V142A28 28 0 0 1 188 170H112L66 212V170H52A28 28 0 0 1 24 142V62A28 28 0 0 1 52 34Z" fill="none" stroke="#fff" stroke-width="13" stroke-linejoin="round"/><path d="M120 58C124 88 134 98 164 102C134 106 124 116 120 146C116 116 106 106 76 102C106 98 116 88 120 58Z" fill="#fff"/>' },
];
const ICON = { x: 1478, y: 540, size: 800 };

// ---------------------------------------------------------------- 6 to 8s: the thinking, the making

const STAGE = { x: 280, y: 262, w: 1360, h: 850, radius: 26 };
const STAGE_TYPE = { size: 116, base: 186 };

// ---------------------------------------------------------------- 8 to 12s: made real

const RING: { image: string; name: string; what: string }[] = [
  { image: 'ko-lanka', name: 'KO Lanka', what: 'Handloom house' },
  { image: 'octane', name: 'Octane', what: 'Fuel price intelligence' },
  { image: 'ceylon-stories', name: 'Ceylon Stories', what: 'Gallery café and tea house' },
  { image: 'motormila', name: 'Motormila', what: 'Vehicle market intelligence' },
  { image: 'chs', name: 'Ceylon Hygiene Solutions', what: 'Brand identity and website' },
  { image: 'koel', name: 'koel', what: 'CSE alerts on Telegram' },
  { image: 'serendib', name: 'Serendib Trading', what: 'Vehicle imports' },
  { image: 'dinaya', name: 'Dinaya', what: 'Booking pages' },
  { image: 'propertylk', name: 'PropertyLK', what: 'Property intelligence' },
  { image: 'wax', name: 'Wax In The City', what: 'Waxing and skin care' },
  { image: 'lankawa', name: 'Lankawa', what: 'Civic and national intelligence' },
];
const RADIUS = STAGE.w * 1.07 * RING.length / TAU;
const TURNS = [9, 9.5, 10, 10.25, 10.5, 10.75, 11];
const LENS = 1600;

// ---------------------------------------------------------------- 12 to 16s: small team, big ideas

const SAY = { size: 232, tracking: 0.012 };
const LINES: { text: string; x: number; base: number; at: number; hit: number }[] = [
  { text: 'SMALL TEAM.', x: 134, base: 288, at: 12, hit: 1180 },
  { text: 'BIG IDEAS.', x: 532, base: 516, at: 12.5, hit: 760 },
  { text: 'ALL IN ON', x: 238, base: 744, at: 13, hit: 1080 },
  { text: 'GOOD WORK', x: 0, base: 972, at: 13.5, hit: 640 },
];
const STICKERS: { image: string; x: number; y: number; size: number; angle: number; at: number }[] = [
  { image: 'clip', x: 1596, y: 236, size: 330, angle: 0.2, at: 12.75 },
  { image: 'key', x: 372, y: 446, size: 268, angle: -0.24, at: 13.25 },
  { image: 'coffee', x: 1010, y: 884, size: 330, angle: 0.13, at: 13.75 },
];
const LEAVES = 15; // the full stop leaves the statement
const DIVE = 16; // and goes into the A

// ---------------------------------------------------------------- 16 to 20s: Ardeno

const LOCK = { scale: 2.32, y: 440, at: 16.42 };
const LAST = { text: 'Your next chapter starts here', size: 74, base: 736, at: 17, land: 18 };
const MARK_UNIT = 140; // half the A's height in its own path units
const MARK_CENTRE = [377.5, 749.7];

const arc = (from: number[], to: number[], rise: number, u: number) => [lerp(from[0], to[0], u), lerp(from[1], to[1], u) - rise * 4 * u * (1 - u)];

export class Film {
  private gl: WebGL2RenderingContext;
  private programs: Record<'split' | 'dots' | 'rect' | 'card' | 'layer' | 'glass' | 'add' | 'show', Program>;
  private scene: Target;
  private back: Target;
  private sum: Target;
  private ink: CanvasRenderingContext2D;
  private inkTexture: WebGLTexture;
  private photos: Record<string, WebGLTexture> = {};
  private stickers: Record<string, { art: HTMLCanvasElement; shadow: HTMLCanvasElement }> = {};
  private dotsTexture: WebGLTexture;
  private dotsData = new Float32Array(COLS * 2 * ROWS * 2 * 4);
  private field: WebGLTexture;
  private icons: Float32Array[] = [];
  private tone: Float32Array;
  private mesh: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer };
  private mark: Path2D;
  private wordmark: Path2D[];
  private words: { text: string; size: number; x: number; at: number; line: ReturnType<typeof measure> }[];
  private stop: number[];
  private lines: (typeof LINES[number] & { line: ReturnType<typeof measure> })[];
  private period: number[];
  private jit = [0, 0];
  private empty: WebGLVertexArrayObject;

  constructor(readonly canvas: HTMLCanvasElement, assets: Assets, private res = 1) {
    canvas.width = WIDTH * res; canvas.height = HEIGHT * res;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('The film needs WebGL 2');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('The film needs float render targets');
    this.gl = gl;
    const full = (fragment: string) => new Program(gl, FULL_VERT, fragment);
    this.programs = { split: full(SPLIT_FRAG), dots: full(DOTS_FRAG), rect: full(RECT_FRAG), card: new Program(gl, CARD_VERT, CARD_FRAG), layer: full(LAYER_FRAG), glass: full(GLASS_FRAG), add: full(ADD_FRAG), show: full(SHOW_FRAG) };
    this.scene = createTarget(gl, canvas.width, canvas.height, false);
    this.back = createTarget(gl, canvas.width, canvas.height, false);
    this.sum = createTarget(gl, canvas.width, canvas.height, true);
    this.empty = gl.createVertexArray()!;

    const inkCanvas = document.createElement('canvas');
    inkCanvas.width = canvas.width; inkCanvas.height = canvas.height;
    this.ink = inkCanvas.getContext('2d', { willReadFrequently: true })!;
    this.inkTexture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.inkTexture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, canvas.width, canvas.height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    for (const [name, image] of Object.entries(assets.images)) this.photos[name] = imageTexture(gl, image, image.width, image.height);
    for (const [name, image] of Object.entries(assets.stickers)) this.stickers[name] = cutOut(image);
    this.dotsTexture = floatTexture(gl, COLS * 2, ROWS * 2, false, this.dotsData);
    this.mark = new Path2D(LOCKUP.mark.d);
    this.wordmark = LOCKUP.glyphs.map(glyph => { const [x, y, sx, sy] = (glyph.transform.match(/-?[\d.]+/g) ?? []).map(Number), path = new Path2D(); path.addPath(new Path2D(glyph.d), new DOMMatrix([sx, 0, 0, sy, x, y])); return path; });
    const size = 384;
    this.field = floatTexture(gl, size, size, true, distanceField(LOCKUP.mark.d, this.mark, size));

    const buffer = gl.createBuffer()!, vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
    gl.bindVertexArray(null);
    this.mesh = { vao, buffer };

    let x = OPEN.left;
    this.words = WORDS.map(([text, k, at]) => {
      const line = measure(text), wordSize = OPEN.size * k, word = { text, size: wordSize, x, at, line };
      x += (line.width + OPEN.gap) * wordSize;
      return word;
    });
    const last = this.words[3];
    this.stop = [last.x + (last.line.width - 0.02 + STOP.x) * last.size, OPEN.base - STOP.y * last.size, STOP.r * last.size];
    this.lines = LINES.map(line => ({ ...line, line: measure(line.text, SAY.tracking) }));
    const end = this.lines[3];
    end.x = 1796 - (end.line.width + SAY.tracking + 0.223) * SAY.size;
    this.period = [end.x + (end.line.width + SAY.tracking + STOP.x) * SAY.size, end.base - STOP.y * SAY.size, STOP.r * SAY.size];
    this.tone = this.photoTone(assets.images['ko-lanka']);
  }

  // Fonts have to be ready before the shapes that use lettering can be read.
  async prepare() {
    this.icons = await Promise.all(SERVICES.map(service => this.iconDots(service.shape)));
  }

  // How many moments are averaged into a frame: more where things are quick.
  static samples(t: number) {
    if (t >= 18.75) return 6;
    if (t >= 14.05 && t < 16.1) return 14;
    // The dive, the ring winding up and the flood move furthest between frames.
    if ((t > 2.66 && t < 3.02) || (t > 11.05 && t < 11.56) || (t > 12 && t < 12.35) || (t > 16.05 && t < 16.52)) return 32;
    if (t > 8.9 && t < 11.1) return 26;
    return 18;
  }

  render(frame: number, samples = Film.samples(frame / FPS)) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sum.fbo);
    gl.viewport(0, 0, this.sum.width, this.sum.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (let i = 0; i < samples; i++) {
      // A 200 degree shutter: a touch longer than film, which suits springs.
      const t = clamp((frame + ((i + 0.5) / samples - 0.5) * 0.56) / FPS, 0, SECONDS);
      // R2 sequence: even coverage of the pixel in any number of steps.
      this.jit = samples > 1 ? [((0.5 + i * 0.7548776662) % 1 - 0.5) / this.res, ((0.5 + i * 0.5698402910) % 1 - 0.5) / this.res] : [0, 0];
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
      gl.viewport(0, 0, this.scene.width, this.scene.height);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.draw(t);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sum.fbo);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.pass('add', { frame: { tex: this.scene.tex, unit: 0 }, weight: 1 / samples });
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.pass('show', { sum: { tex: this.sum.tex, unit: 0 }, seed: frame % 97 });
    gl.finish();
  }

  // ------------------------------------------------------------------------------------------------ plumbing

  private pass(name: 'split' | 'dots' | 'rect' | 'layer' | 'glass' | 'add' | 'show', uniforms: Uniforms) {
    this.programs[name].use({ ...uniforms, jit: this.jit, res: this.res });
    this.gl.bindVertexArray(this.empty);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  private fill(hex: string) {
    const [r, g, b] = rgb(hex);
    this.gl.clearColor(r, g, b, 1);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }

  // Flat drawing happens on a 2D canvas, `lay` puts it over whatever has been drawn so far.
  private begin() {
    const c = this.ink;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(this.res, 0, 0, this.res, -this.jit[0] * this.res, -this.jit[1] * this.res);
    c.globalAlpha = 1;
    return c;
  }

  private lay() {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.inkTexture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.ink.canvas);
    this.pass('layer', { layer: { tex: this.inkTexture, unit: 0 } });
  }

  private dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, sx = 1, sy = 1, turn = 0, colour = SIGNAL) {
    if (r <= 0) return;
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(x, y, r * sx, r * sy, turn, 0, TAU);
    c.fill();
  }

  // The site's click sparks: short strokes that shoot out of a landing.
  private sparks(c: CanvasRenderingContext2D, x: number, y: number, t: number, reach: number, colour: string, count = 7) {
    const p = prog(t, 0, 0.32);
    if (t <= 0 || p >= 1) return;
    c.strokeStyle = colour;
    c.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const a = Math.PI + Math.PI * (i + 0.5) / count + (hash(i + x) - 0.5) * 0.25, far = reach * (0.75 + 0.5 * hash(i * 3 + y));
      const head = far * easeOut(p), tail = far * easeOut(clamp(p * 1.25 - 0.25)) ;
      c.lineWidth = Math.max(0.01, reach * 0.055 * (1 - p));
      c.beginPath();
      c.moveTo(x + Math.cos(a) * (tail + reach * 0.3), y + Math.sin(a) * (tail + reach * 0.3));
      c.lineTo(x + Math.cos(a) * (head + reach * 0.3), y + Math.sin(a) * (head + reach * 0.3));
      c.stroke();
    }
  }

  // A pool of colour spreading from a point with a lively edge.
  private pool(c: CanvasRenderingContext2D, x: number, y: number, r: number, lively: number, t: number, colour: string) {
    if (r <= 0) return;
    c.fillStyle = colour;
    c.beginPath();
    for (let i = 0; i <= 120; i++) {
      const a = i / 120 * TAU;
      const w = 1 + lively * (0.5 * Math.sin(a * 5 + t * 9) + 0.32 * Math.sin(a * 8 - t * 13 + 1) + 0.22 * Math.sin(a * 13 + t * 7 + 2));
      const px = x + Math.cos(a) * r * w, py = y + Math.sin(a) * r * w;
      if (i) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.fill();
  }

  // ------------------------------------------------------------------------------------------------ the take

  private draw(t: number) {
    if (t < 3) this.opening(t);
    else if (t < 4) this.dividing(t);
    else if (t < 8) this.screen(t);
    else if (t < 12) this.gallery(t);
    else this.statement(t);
  }

  private opening(t: number) {
    this.fill(PAPER);
    const c = this.begin();
    const { base } = OPEN;
    const centre = (i: number) => this.words[i].x + this.words[i].line.width * this.words[i].size / 2;
    const reach = (i: number) => this.words[i].x + this.words[i].line.width * this.words[i].size;

    // The camera opens out a step on every word, then falls into the full stop.
    const views = [[centre(0), base - 112, 2.02], [(OPEN.left + reach(1)) / 2, base - 104, 1.44], [(OPEN.left + reach(2)) / 2, base - 100, 1.18], [CX, base - 96, 1]];
    let [vx, vy, vz] = views[0];
    for (let i = 1; i < 4; i++) {
      const p = easeKick(prog(t, i * 0.5, i * 0.5 + 0.62));
      vx = lerp(vx, views[i][0], p); vy = lerp(vy, views[i][1], p); vz = lerp(vz, views[i][2], p);
    }
    vz *= 1 + 0.035 * t;
    const [sx, sy, sr] = this.stop;
    const fall = bezier(0.72, 0, 0.36, 1)(prog(t, 2.6, 3));
    const zoom = mixLog(vz, FIRST_DOT / sr, fall);
    const at = [lerp(CX + (sx - vx) * vz, CX, fall), lerp(CY + (sy - vy) * vz, CY, fall)];
    // Letters sit nearer the lens than the dot, so they rush past it.
    const near = mixLog(vz, FIRST_DOT / sr * 7.5, fall);
    const place = (x: number, y: number, z: number) => [at[0] + (x - sx) * z, at[1] + (y - sy) * z];

    c.fillStyle = INK;
    this.words.forEach((word, w) => {
      const hitX = centre(w);
      word.line.glyphs.forEach((glyph, g) => {
        const x = word.x + (glyph.x + glyph.w / 2) * word.size, away = Math.abs(x - hitX);
        const pop = spring(t - word.at + 0.012 - away / 6200, 3.1, 0.36);
        if (pop <= 0) return;
        let lift = 0, tilt = 0;
        for (let later = w + 1; later < 5; later++) {
          const from = later < 4 ? centre(later) : sx, when = later < 4 ? this.words[later].at : LAND, d = from - x;
          const k = knock(t - when - d / 5200, 3.4, 8) * Math.exp(-d / 900) * (later < 4 ? 1 : 0.5);
          lift += k * 34 * (word.size / OPEN.size + 0.12); tilt += k * 0.035 * (g % 2 ? 1 : -1);
        }
        const [px, py] = place(x, base - lift, near);
        letter(c, glyph, { x: px, y: py, size: word.size * near, sy: pop, sx: 1 + (1 - pop) * 0.42, turn: tilt });
      });
    });

    // The dot.
    const radii = [44, 29, 19, 12.5, sr];
    const spots: number[][] = [0, 1, 2, 3].map(i => [centre(i), base]).concat([[sx, sy + sr]]);
    const times = [0.5, 1, 1.5, 2, LAND], rises = [340, 236, 158, 96];
    let x: number, foot: number, r: number, speed = 0, lean = 0;
    if (t < 0.5) {
      const u = t / 0.5;
      [x, foot, r] = [spots[0][0], base - 392 * (1 - u * u), radii[0]];
      speed = u;
    } else if (t < LAND) {
      const i = Math.min(3, Math.floor((t - 0.5) / 0.5)), u = (t - times[i]) / 0.5;
      [x, foot] = arc(spots[i], spots[i + 1], rises[i], u);
      r = lerp(radii[i], radii[i + 1], u);
      speed = Math.abs(1 - 2 * u);
      lean = Math.atan2(rises[i] * 4 * (1 - 2 * u), spots[i + 1][0] - spots[i][0]);
    } else {
      const u = t - LAND, hop = u < 0.17 ? 4 * (u / 0.17) * (1 - u / 0.17) * 13 : u < 0.27 ? 4 * ((u - 0.17) / 0.1) * (1 - (u - 0.17) / 0.1) * 4 : 0;
      [x, foot, r] = [sx, sy + sr - hop, sr];
    }
    let flat = 0;
    for (const when of times) flat = Math.max(flat, Math.exp(-(((t - when) / 0.028) ** 2)));
    const wobble = t > LAND ? knock(t - LAND, 7, 9) * 0.22 : 0;
    const squashY = (1 - 0.46 * flat) * (1 + wobble), long = 1 + 0.3 * speed * speed * (1 - flat);
    const [bx, by] = place(x, foot, zoom);
    c.save();
    c.translate(bx, by - r * zoom * squashY);
    if (flat < 0.05 && t < LAND) { c.rotate(t < 0.5 ? Math.PI / 2 : -lean); this.dot(c, 0, 0, r * zoom, long, 1 / Math.sqrt(long)); }
    else this.dot(c, 0, 0, r * zoom, 1 / squashY ** 0.8, squashY);
    c.restore();
    times.forEach((when, i) => { const [px, py] = place(spots[i][0], spots[i][1], zoom); this.sparks(c, px, py, t - when, radii[i] * 2.7 * zoom, i % 2 ? INK : SIGNAL); });
    this.lay();
  }

  private dividing(t: number) {
    this.fill(PAPER);
    let start = 3, m = 0, n = 0, r = FIRST_DOT;
    for (let i = 0; i < SPLITS.length; i++) {
      const across = i % 2 === 0, u = (t - start) / SPLITS[i];
      if (u < 1 || i === SPLITS.length - 1) {
        const cell = [COLS * PITCH / 2 ** m, ROWS * PITCH / 2 ** n];
        // The first divisions are slow enough to feel the pull; after that they run away.
        const e = i < 4 ? spring(clamp(u) * 0.5, 1.5, 0.62) / spring(0.5, 1.5, 0.62) : easeInOut(clamp(u));
        const off = (across ? cell[0] : cell[1]) / 4 * e, child = r * THIN;
        const size = lerp(r, child, smooth(0, 0.6, clamp(u))), breath = 1 + 0.16 * Math.sin(Math.PI * clamp(u / 0.35)) * (i < 3 ? 1 : 0);
        // Blending two dots that still overlap would make them look bigger, so that much is taken off again.
        const k = r * 1.5 * (1 - smooth(0.5, 1, clamp(u))), extra = k * 0.25 * Math.exp(-1.4 * (off / r) ** 2);
        this.pass('split', { cell, shift: [m === 0 ? 0.5 : 0, n === 0 ? 0.5 : 0], off: across ? [off, 0] : [0, off], r: size * breath - extra, k, zoom: 1, spin: 0.5 * (1 - easeOut(prog(t, 3.1, 3.98))) * smooth(3, 3.12, t) * -0.5, color: rgb(SIGNAL) });
        return;
      }
      if (across) m++; else n++;
      r *= THIN;
      start += SPLITS[i];
    }
  }

  // ------------------------------------------------------------------------------------------------ the screen

  private screen(t: number) {
    const divider = t < 7.42 ? lerp(2060, 1022, spring(t - 6.88, 1.9, 0.62)) - 32 * smooth(7.0, 7.42, t) : lerp(990, -90, bezier(0.62, -0.14, 0.3, 1)(prog(t, 7.42, 7.94)));
    this.fill(PAPER);
    if (divider > 0) this.halftone(t, divider);

    if (divider < WIDTH + 60) {
      const from = divider;
      this.pass('rect', { rect: [-10, -10, WIDTH + 20, HEIGHT + 20], color: [...rgb(PLUM), 1], radius: 0, blur: 0, from });
      this.pass('rect', { rect: [STAGE.x + 10, STAGE.y + 40, STAGE.w - 20, STAGE.h], color: [0.1, 0, 0.06, 0.5], radius: 40, blur: 70, from });
      this.panel('ko-lanka', 0, { D: RADIUS + LENS, tilt: 0, y: STAGE.y + STAGE.h / 2 - CY, bend: 0, radius: RADIUS, scale: 1 }, PLUM, from);
    }

    const c = this.begin();
    if (t < 6.2) this.weBuild(c, t);
    if (t > 6.2) {
      const thinking = measure('The thinking.', -0.025), making = measure('The making.', -0.025);
      const { size, base } = STAGE_TYPE;
      c.save();
      c.beginPath(); c.rect(-10, 0, divider + 10, HEIGHT); c.clip();
      c.fillStyle = INK;
      thinking.glyphs.forEach((glyph, i) => {
        const pop = spring(t - 6.3 - i * 0.018, 3, 0.42);
        letter(c, glyph, { x: STAGE.x + (glyph.x + glyph.w / 2) * size, y: base, size, sy: pop, sx: 1 + (1 - pop) * 0.35 });
      });
      c.restore();
      c.save();
      c.beginPath(); c.rect(divider, 0, WIDTH + 20 - divider, HEIGHT); c.clip();
      c.fillStyle = PAPER;
      making.glyphs.forEach((glyph, i) => letter(c, glyph, { x: STAGE.x + STAGE.w - (making.width - glyph.x - glyph.w / 2) * size, y: base - knock(t - 7.02 - (making.glyphs.length - i) * 0.016, 3, 8) * 26, size }));
      c.restore();
    }
    if (divider < WIDTH + 80) {
      // The dot again: the handle on the line between the two.
      const y = 690, grip = spring(t - 6.92, 2.4, 0.4), pull = clamp((t < 7.42 ? 0 : prog(t, 7.42, 7.62)));
      c.fillStyle = SIGNAL;
      c.fillRect(divider - 2.5, -10, 5, HEIGHT + 20);
      this.dot(c, divider, y, 52 * grip, 1 + 0.12 * pull, 1 - 0.1 * pull);
      c.strokeStyle = INK; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round';
      c.save(); c.translate(divider, y); c.scale(grip, grip);
      c.beginPath(); c.moveTo(-22, 0); c.lineTo(22, 0); c.moveTo(-12, -10); c.lineTo(-22, 0); c.lineTo(-12, 10); c.moveTo(12, -10); c.lineTo(22, 0); c.lineTo(12, 10); c.stroke();
      c.restore();
    }
    this.lay();
  }

  // "We build", and the word after it rolling over on the beat.
  private weBuild(c: CanvasRenderingContext2D, t: number) {
    const size = 132, x0 = 118, first = 516, second = 658;
    const leave = (i: number) => easeIn(prog(t, 5.93 + i * 0.006, 6.1 + i * 0.006));
    c.fillStyle = MUTED;
    measure('We build', -0.025).glyphs.forEach((glyph, i) => {
      const pop = spring(t - 3.98 - i * 0.02, 3, 0.42) * (1 - leave(i));
      letter(c, glyph, { x: x0 + (glyph.x + glyph.w / 2) * size, y: first, size, sy: pop, sx: 1 + (1 - Math.min(1, pop)) * 0.35 });
    });
    c.save();
    c.beginPath(); c.rect(0, second - size * 0.84, 1400, size * 1.12); c.clip();
    c.fillStyle = INK;
    SERVICES.forEach((service, k) => {
      const on = 4 + k * 0.5, off = on + 0.5;
      if (t < on - 0.05 || t > off + 0.5) return;
      measure(service.word, -0.025).glyphs.forEach((glyph, i) => {
        const come = spring(t - on + 0.03 - i * 0.012, 2.7, 0.62), go = k === 3 ? leave(i) : easeInOut(prog(t, off - 0.07 + i * 0.007, off + 0.15 + i * 0.007));
        const y = second + (1 - come) * size * 1.15 - go * size * 1.2;
        letter(c, glyph, { x: x0 + (glyph.x + glyph.w / 2) * size, y, size, turn: (1 - come) * 0.12 });
      });
    });
    c.restore();
  }

  // The radius of a coarse dot between 4 and 6 seconds: every change of picture is a wave of springs added to the last.
  private coarse(i: number, x: number, y: number, t: number) {
    const far = Math.hypot(x - ICON.x, y - ICON.y), scatter = hash(i) * 0.05;
    // They arrive packed together and thin out as the first picture passes through them.
    let r = FAINT + (PACKED - FAINT) * (1 - spring(t - 4 - far / 4600 - scatter, 2.4, 0.9)), last = FAINT;
    for (let k = 0; k < this.icons.length; k++) {
      const next = this.icons[k][i], since = t - 4 - k * 0.5 - far / 4600 - scatter;
      if (since <= 0) { if (t < 4 + k * 0.5) break; last = next; continue; }
      r += (next - last) * spring(since + 0.02, 3.6, 0.5);
      last = next;
      const ring = (far - since * 2600) / 130;
      if (ring > -3 && ring < 3) r += 3.4 * Math.exp(-ring * ring) * Math.exp(-since * 4.5);
    }
    return Math.max(0, r);
  }

  private halftone(t: number, divider: number) {
    const { gl } = this, fine = t >= 6;
    const cols = fine ? COLS * 2 : COLS, rows = fine ? ROWS * 2 : ROWS, pitch = fine ? PITCH / 2 : PITCH, data = this.dotsData;
    const u = fine ? easeOut(prog(t, 6, 6.2)) : 0;
    let parents: Float32Array | null = null;
    if (fine && t < 6.9) {
      parents = new Float32Array(COLS * ROWS);
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
        const x = CX + (i + 0.5 - COLS / 2) * PITCH;
        if (x > -40 && x < WIDTH + 40) parents[j * COLS + i] = this.coarse(j * COLS + i, x, CY + (j + 0.5 - ROWS / 2) * PITCH, t);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const index = j * cols + i, o = index * 4;
      const x = CX + (i + 0.5 - cols / 2) * pitch, y = CY + (j + 0.5 - rows / 2) * pitch;
      if (x < -30 || x > WIDTH + 30 || y < -30 || y > HEIGHT + 30) { data[o] = 0; continue; }
      if (!fine) { data[o] = this.coarse(index, x, y, t); data[o + 1] = data[o + 2] = data[o + 3] = 0; continue; }
      const target = this.tone[index], since = t - 6.1 - Math.hypot(x - ICON.x, y - ICON.y) / 5200 - hash(index) * 0.05;
      const s = spring(since, 2.8, 0.55);
      const parent = parents ? parents[(j >> 1) * COLS + (i >> 1)] : FAINT;
      let r = lerp(lerp(parent, parent / 2, u), target, s), show = 0;
      const gap = divider - x;
      if (gap < 210 && target > 0 && x > STAGE.x && x < STAGE.x + STAGE.w && y > STAGE.y) {
        // Beside the line the dots swell until they are windows on to the real thing.
        const swell = smooth(210, 0, gap);
        r += pitch * 0.62 * swell; show = smooth(0.12, 0.62, swell);
      }
      data[o] = Math.max(0, r); data[o + 1] = show;
      data[o + 2] = (i & 1 ? -1 : 1) * (1 - u) * pitch / 2; data[o + 3] = (j & 1 ? -1 : 1) * (1 - u) * pitch / 2;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.dotsTexture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.FLOAT, data, 0);
    this.pass('dots', { dots: { tex: this.dotsTexture, unit: 0 }, photo: { tex: this.photos['ko-lanka'], unit: 1 }, grid: [cols, rows], pitch, card: [STAGE.x, STAGE.y, STAGE.w, STAGE.h], color: rgb(SIGNAL), alpha: 1 });
  }

  // ------------------------------------------------------------------------------------------------ the gallery

  // One screen on the ring. `bend` wraps it from flat to following the ring's curve.
  private panel(image: string, angle: number, view: { D: number; tilt: number; y: number; bend: number; radius: number; scale: number }, haze: string, from = -100, fogAt?: (z: number) => number) {
    const { gl } = this, { D, tilt, y, bend, radius, scale } = view;
    const w = STAGE.w * scale, h = STAGE.h * scale, steps = bend > 0 ? 20 : 1, ct = Math.cos(tilt), st = Math.sin(tilt);
    const data: number[] = [];
    const point = (u: number, v: number) => {
      const lx = (u - 0.5) * w, ly = (v - 0.5) * h, a = angle + lx / Math.max(radius, 1);
      const X = lerp(radius * Math.sin(angle) + lx * Math.cos(angle), radius * Math.sin(a), bend), Z = lerp(-radius * Math.cos(angle) + lx * Math.sin(angle), -radius * Math.cos(a), bend);
      const depth = D + Z * ct + ly * st, down = ly * ct - Z * st;
      return [(LENS * X - this.jit[0] * depth) / CX, -((y - this.jit[1]) * depth + LENS * down) / CY, 0, depth, Z] as const;
    };
    const left = point(0.02, 0.5), right = point(0.98, 0.5), flipped = left[0] / left[3] > right[0] / right[3];
    for (let i = 0; i <= steps; i++) for (const v of [0, 1]) {
      const [px, py, pz, pw, Z] = point(i / steps, v);
      data.push(px, py, pz, pw, flipped ? 1 - i / steps : i / steps, v, fogAt ? fogAt(Z) : 0);
    }
    gl.bindVertexArray(this.mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    this.programs.card.use({ image: { tex: this.photos[image], unit: 0 }, size: [STAGE.w, STAGE.h], radius: STAGE.radius, from: from * this.res, sheen: fogAt ? 1 : 0, haze: rgb(haze) });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, data.length / 7);
  }

  private gallery(t: number) {
    const { gl } = this, out = spring(t - 8, 0.95, 0.8), gone = easeIn(prog(t, 11.02, 11.52));
    const background = [0, 1, 2].map(i => lerp(rgb(PLUM)[i], rgb(DEEP)[i], smooth(8, 8.55, t)));
    gl.clearColor(background[0], background[1], background[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const hex = `#${background.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;

    const step = TAU / RING.length;
    let turned = 0;
    TURNS.forEach((when, i) => { turned += spring(t - when + 0.05, i < 3 ? 2 : 3.1, i < 3 ? 0.6 : 0.72); });
    const angle = turned * step + 0.05 * Math.sin((t - 8) * 1.3) * out + 5.2 * gone * gone + 0.06 * (t - 8);
    const small3 = 1 - gone, radius = RADIUS * Math.max(0.0001, small3);
    const view = { D: RADIUS + LENS + 860 * out, tilt: 0.15 * out, y: lerp(STAGE.y + STAGE.h / 2 - CY, -98, out) + 40 * gone, bend: out, radius, scale: small3 };
    // The first frame is the stage exactly as it was left: the neighbours wait out of sight, the far side is still plum.
    const part = 0.8 * (1 - easeOut(prog(t, 8, 8.62))), veil = 1 - smooth(8.02, 8.5, t);
    const cards = RING.map((item, i) => { let a = i * step - angle; a -= TAU * Math.round(a / TAU); a += Math.sign(a) * part * smooth(0.2, 0.55, Math.abs(a)) * (1 - Math.abs(a) / Math.PI); return { item, a, z: -Math.cos(a) }; }).sort((a, b) => b.z - a.z);
    const fog = (z: number) => Math.max(0.8 * out * smooth(-RADIUS * 0.95, RADIUS * 0.6, z / Math.max(small3, 0.001)), veil * smooth(-RADIUS * 0.98, -RADIUS * 0.5, z));

    for (const card of cards) if (card.z >= 0 && gone < 0.995) this.panel(card.item.image, card.a, view, hex, -100, fog);
    if (t < 8.3) this.pass('rect', { rect: [STAGE.x + 10, STAGE.y + 40, STAGE.w - 20, STAGE.h], color: [0.1, 0, 0.06, 0.5 * (1 - smooth(8, 8.3, t))], radius: 40, blur: 70, from: -100 });

    let c = this.begin();
    const making = measure('The making.', -0.025);
    if (t < 8.4) {
      c.fillStyle = PAPER;
      making.glyphs.forEach((glyph, i) => {
        const go = easeIn(prog(t, 7.98 + i * 0.008, 8.16 + i * 0.008));
        letter(c, glyph, { x: STAGE.x + STAGE.w - (making.width - glyph.x - glyph.w / 2) * STAGE_TYPE.size, y: STAGE_TYPE.base - go * 260, size: STAGE_TYPE.size });
      });
    }
    // The headline stands in the middle of the ring: far screens pass behind it, near ones in front.
    const real = measure('Made real.', -0.03), size = 372, pull = easeIn(prog(t, 11.1, 11.5));
    const left = CX - real.width * size / 2;
    c.fillStyle = PAPER;
    real.glyphs.forEach((glyph, i) => {
      const pop = spring(t - 8.42 - i * 0.032, 2.5, 0.42);
      let beat = 0;
      for (const when of TURNS) beat += knock(t - when - Math.abs(i - 4.5) * 0.012, 3, 9);
      const x = left + (glyph.x + glyph.w / 2) * size, y = 366 - beat * 9;
      const inward = clamp(pull * 1.25 - Math.abs(x - CX) / WIDTH * 0.25);
      if (glyph.ch === '.') return; // the full stop is the dot, below
      letter(c, glyph, { x: lerp(x, CX, inward), y: lerp(y, 540, inward), size, sy: pop * (1 - inward), sx: (1 + (1 - pop) * 0.3) * (1 - inward), turn: inward * (i - 4.5) * 0.3 });
    });
    // Its full stop is what everything falls into.
    const last = real.glyphs[real.glyphs.length - 1], drop = spring(t - 8.86, 2.6, 0.5);
    const home = [left + (last.x + STOP.x) * size, 366 - STOP.y * size], glide = easeInOut(prog(t, 11, 11.36));
    const heart = [lerp(home[0], CX, glide), lerp(home[1], 520, glide)];
    const fed = spring(t - 11.3, 2.6, 0.34) * 62 + STOP.r * size * (1 - glide) * clamp(drop, 0, 1.4) + 14 * glide * (1 - smooth(11.3, 11.4, t));
    this.lay();

    for (const card of cards) if (card.z < 0 && gone < 0.995) this.panel(card.item.image, card.a, view, hex, -100, fog);

    c = this.begin();
    // Names roll over with the ring.
    const starts = [8.62, ...TURNS];
    starts.forEach((on, k) => {
      const off = k + 1 < starts.length ? starts[k + 1] : 11.16;
      if (t < on - 0.05 || t > off + 0.3) return;
      const { name, what } = RING[k % RING.length], nameSize = 50, line = measure(name, -0.02);
      c.font = `500 25px ${TEXT}`;
      const whatWidth = c.measureText(what).width, width = line.width * nameSize + 30 + whatWidth, x0 = CX - width / 2 + 16;
      const come = spring(t - on + 0.03, 2.8, 0.7), go = easeInOut(prog(t, off - 0.05, off + 0.1));
      c.save();
      c.beginPath(); c.rect(0, 962, WIDTH, 68); c.clip();
      const y = 1012 + (1 - come) * 66 - go * 66;
      this.dot(c, x0 - 26, y - 16, 8);
      c.fillStyle = PAPER;
      line.glyphs.forEach(glyph => letter(c, glyph, { x: x0 + (glyph.x + glyph.w / 2) * nameSize, y, size: nameSize }));
      c.fillStyle = 'rgba(244,244,242,.62)';
      small(c, what, x0 + line.width * nameSize + 30, y, 25);
      c.restore();
    });

    if (glide < 0.02) this.dot(c, heart[0], heart[1] - (1 - drop) * 300 * (drop < 1 ? 1 : 0.4), STOP.r * size * clamp(drop * 2));
    else {
      if (t < 11.5) this.dot(c, heart[0], heart[1], fed);
      else {
        // It winds up, then goes for the first line of the statement.
        const u = prog(t, 11.56, 12), to = [this.lines[0].hit, this.lines[0].base - 40];
        const wind = Math.sin(Math.PI * prog(t, 11.46, 11.6)), [x, y] = arc(heart, to, 270, u), r = lerp(fed, 40, easeInOut(u)), fast = Math.abs(1 - 2 * u) * (u > 0 ? 1 : 0);
        const lean = Math.atan2(to[1] - heart[1] - 270 * 4 * (1 - 2 * u), to[0] - heart[0]), long = 1 + 0.3 * fast * fast;
        this.dot(c, x, y + wind * 16, r, u > 0 ? long : 1 + 0.2 * wind, u > 0 ? 1 / Math.sqrt(long) : 1 - 0.22 * wind, u > 0 ? lean : 0);
      }
    }
    this.lay();
  }

  // ------------------------------------------------------------------------------------------------ the statement, and Ardeno

  private statement(t: number) {
    const { gl } = this;
    this.fill(t < 12.6 ? DEEP : PAPER);
    let c = this.begin();
    if (t < 12.6) this.pool(c, this.lines[0].hit, this.lines[0].base, 2150 * bezier(0.2, 0.55, 0.45, 1)(prog(t, 12, 12.34)), 0.11 * (1 - prog(t, 12, 12.34)), t, PAPER);

    if (t < 16.3) {
      this.setLines(c, t);
      for (const sticker of STICKERS) this.sticker(c, sticker, t);
    }
    this.lay();

    // The glass A drifts in over the words and bends them.
    const enter = easeOut(prog(t, 13.96, 15.7)), dye = prog(t, DIVE, DIVE + 0.13);
    if (t > 13.96 && t < DIVE + 0.14) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.scene.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.back.fbo);
      gl.blitFramebuffer(0, 0, this.scene.width, this.scene.height, 0, 0, this.back.width, this.back.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
      const settle = easeInOut(prog(t, 15.1, 15.95));
      const ry = (1 - enter) * -6.6 + 0.42 * Math.sin((t - 14) * 1.9) * (1 - settle), rx = -0.34 * (1 - settle) * Math.cos((t - 14) * 1.5), rz = 0.3 * (1 - enter);
      const hit = knock(t - DIVE, 5, 9);
      const place = [lerp(2420, CX, enter) , lerp(452, CY, easeInOut(prog(t, 14, 15.8))) + 14 * Math.sin((t - 14) * 2.6) * (1 - settle) + 26 * hit, 250 * (1 - smooth(15.4, DIVE, t))];
      const size = 262 + 46 * (1 - settle);
      this.pass('glass', { field: { tex: this.field, unit: 0 }, back: { tex: this.back.tex, unit: 1 }, place, size, turn: rotation(rx, ry, rz), color: rgb(SIGNAL), dyeAt: [0, 0, 0.2], dye, shade: smooth(13.96, 14.3, t) * (1 - dye), lift: 0.6 + place[2] / 300 });
    }

    c = this.begin();
    if (t < DIVE) this.hero(c, t);
    if (t >= DIVE + 0.08) this.ardeno(c, t);
    this.lay();
  }

  private setLines(c: CanvasRenderingContext2D, t: number) {
    c.fillStyle = INK;
    const { size } = SAY;
    this.lines.forEach((line, l) => {
      if (t < line.at) return;
      line.line.glyphs.forEach((glyph, g) => {
        const x = line.x + (glyph.x + glyph.w / 2) * size, away = Math.abs(x - line.hit), id = l * 20 + g;
        const p = spring(t - line.at - away / 7600, 2.5, 0.5), scale = clamp(p * 1.15, 0, 1.6);
        let lift = 0;
        for (let later = l + 1; later < 5; later++) {
          const when = later < 4 ? this.lines[later].at : 14, hx = later < 4 ? this.lines[later].hit : this.period[0], hy = later < 4 ? this.lines[later].base : this.period[1];
          const d = Math.hypot(hx - x, (hy - line.base) * 1.2);
          lift += knock(t - when - d / 5200, 3.2, 8) * Math.exp(-d / 620) * 30;
        }
        for (const sticker of STICKERS) { const d = Math.hypot(sticker.x - x, sticker.y - line.base + 80); lift -= knock(t - sticker.at - d / 6000, 3.4, 9) * Math.exp(-d / 330) * 26; }
        // When the full stop goes, the sentence comes apart: nearest letters first.
        const from = Math.hypot(this.period[0] - x, this.period[1] - line.base), loose = Math.max(0, t - LEAVES - 0.12 - from / 3900 - hash(id) * 0.05);
        const drop = 3300 * loose * loose - 150 * loose, spin = (hash(id + 3) - 0.5) * 7 * loose;
        letter(c, glyph, { x: lerp(line.hit, x, p) + (hash(id + 7) - 0.5) * 420 * loose, y: line.base - lift + drop + (1 - p) * -60, size, sx: scale, sy: scale, turn: (1 - p) * (hash(id) - 0.5) * 2.4 + spin });
      });
    });
  }

  private sticker(c: CanvasRenderingContext2D, sticker: typeof STICKERS[number], t: number) {
    const since = t - sticker.at + 0.13;
    if (since <= 0) return;
    const { art, shadow } = this.stickers[sticker.image];
    const down = easeIn(clamp(since / 0.13)), rest = since - 0.13;
    const high = 1 - down, give = knock(rest, 5.5, 11);
    const from = Math.hypot(this.period[0] - sticker.x, this.period[1] - sticker.y), loose = Math.max(0, t - LEAVES - 0.16 - from / 3900);
    const drop = 3300 * loose * loose - 420 * loose, spin = sticker.angle * 12 * loose;
    const scale = sticker.size / 720 * (1 + 0.95 * high - give * 0.1), turn = sticker.angle + high * sticker.angle * 1.6 + give * 0.09 * Math.sign(sticker.angle) + 0.012 * Math.sin(t * 2.2 + sticker.x) + spin;
    c.save();
    c.globalAlpha = clamp(since / 0.05) * (0.34 - 0.14 * high);
    c.translate(sticker.x + 8 + 60 * high, sticker.y + 16 + 90 * high + drop);
    c.rotate(turn); c.scale(scale, scale);
    c.drawImage(shadow, -shadow.width / 2, -shadow.height / 2);
    c.restore();
    c.save();
    c.globalAlpha = clamp(since / 0.05);
    c.translate(sticker.x, sticker.y + drop);
    c.rotate(turn); c.scale(scale, scale);
    c.drawImage(art, -art.width / 2, -art.height / 2);
    c.restore();
  }

  // The dot, knocking the statement out line by line, resting as its full stop, then leaping into the A.
  private hero(c: CanvasRenderingContext2D, t: number) {
    const radii = [40, 35, 31, 27, this.period[2]];
    const spots = this.lines.map(line => [line.hit, line.base]).concat([[this.period[0], this.period[1] + this.period[2]]]);
    const times = [12, 12.5, 13, 13.5, 14], rises = [150, 128, 140, 210];
    let x: number, foot: number, r: number, speed = 0, lean = 0, air = true;
    if (t < 14) {
      const i = Math.min(3, Math.floor((t - 12) / 0.5)), u = (t - times[i]) / 0.5, from = spots[i], to = spots[i + 1];
      [x, foot] = arc(from, to, rises[i], u);
      r = lerp(radii[i], radii[i + 1], u);
      const vy = (to[1] - from[1]) - rises[i] * 4 * (1 - 2 * u), vx = to[0] - from[0];
      speed = clamp(Math.hypot(vx, vy) / 1500); lean = Math.atan2(vy, vx);
    } else if (t < LEAVES) {
      const u = t - 14, hop = u < 0.2 ? 4 * (u / 0.2) * (1 - u / 0.2) * 40 : u < 0.32 ? 4 * ((u - 0.2) / 0.12) * (1 - (u - 0.2) / 0.12) * 12 : 0;
      [x, foot, r, air] = [spots[4][0], spots[4][1] - hop, radii[4], false];
    } else {
      const u = prog(t, LEAVES, DIVE), from = spots[4], to = [CX, CY + 40];
      // Quick up, a long look down, quick in.
      const [px, py] = arc(from, to, 640, u);
      [x, foot, r] = [px, py, lerp(radii[4], 46, smooth(0, 0.6, u))];
      const vy = (to[1] - from[1]) - 640 * 4 * (1 - 2 * u), vx = to[0] - from[0];
      speed = clamp(Math.hypot(vx, vy) / 3000); lean = Math.atan2(vy, vx);
    }
    let flat = 0;
    for (const when of times) flat = Math.max(flat, Math.exp(-(((t - when) / 0.028) ** 2)));
    // A crouch before the leap.
    flat = Math.max(flat, smooth(14.8, 14.94, t) * (1 - smooth(14.95, 15.01, t)) * 1.05);
    const wobble = t > 14 && t < 14.8 ? knock(t - 14, 6, 8) * 0.2 : 0, squash = (1 - 0.44 * flat) * (1 + wobble), long = 1 + 0.34 * speed * speed * (1 - flat);
    c.save();
    c.translate(x, foot - r * squash);
    if (air && flat < 0.05) { c.rotate(lean); this.dot(c, 0, 0, r, long, 1 / Math.sqrt(long)); }
    else this.dot(c, 0, 0, r, 1 / squash ** 0.8, squash);
    c.restore();
    times.forEach((when, i) => this.sparks(c, spots[i][0], spots[i][1], t - when, radii[i] * 2.9, i === 0 ? INK : SIGNAL));
    this.sparks(c, spots[4][0], spots[4][1], t - LEAVES, 74, SIGNAL);
  }

  private ardeno(c: CanvasRenderingContext2D, t: number) {
    const burst = DIVE + 0.08, spread = bezier(0.16, 0.6, 0.4, 1)(prog(t, burst, burst + 0.44));
    // Drops thrown ahead of the flood.
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * TAU + hash(i) * 0.5, u = prog(t, burst, burst + 0.34 + hash(i + 5) * 0.14);
      if (u < 1) this.dot(c, CX + Math.cos(a) * (150 + 1150 * easeOut(u) * (0.6 + 0.6 * hash(i + 9))), CY + Math.sin(a) * (150 + 1150 * easeOut(u) * (0.6 + 0.6 * hash(i + 9))), (16 + 34 * hash(i + 2)) * (1 - u * 0.5), 1.5, 0.75, a);
    }
    this.pool(c, CX, CY, 60 + 1500 * spread, 0.12 * (1 - spread), t, SIGNAL);
    if (t < burst + 0.2) {
      // The flood starts as the A's own outline, swelling.
      const k = 262 / MARK_UNIT * 1.16;
      c.save();
      c.translate(CX, CY); c.scale(k, k); c.translate(-MARK_CENTRE[0], -MARK_CENTRE[1]);
      c.strokeStyle = SIGNAL; c.lineJoin = 'round'; c.lineWidth = (24 + 1900 * spread) / k;
      c.stroke(this.mark);
      c.restore();
    }
    if (t > burst + 0.44) { c.fillStyle = SIGNAL; c.fillRect(-10, -10, WIDTH + 20, HEIGHT + 20); }

    // A faint screen of dots under everything, rippling on the landings.
    if (t > 16.3) this.ripple(c, t);

    // The A: it punches out of the flood, then steps aside for the name.
    const total = LOCKUP.width * LOCK.scale, x0 = CX - total / 2 - 38, move = spring(t - LOCK.at, 1.75, 0.68);
    const small4 = LOCK.scale * 0.35702883, big = 262 / MARK_UNIT * (1 + 0.16 * (1 - spring(t - burst, 3, 0.4)));
    const mx = lerp(CX, x0 + (8 + (MARK_CENTRE[0] - 240.135815) * 0.35702883) * LOCK.scale, move), my = lerp(CY, LOCK.y, move), k = lerp(big, small4, move);
    c.save();
    c.translate(mx, my); c.scale(k, k); c.rotate(-0.05 * Math.sin(Math.PI * clamp(move))); c.translate(-MARK_CENTRE[0], -MARK_CENTRE[1]);
    c.fillStyle = PAPER;
    c.fill(this.mark);
    c.restore();

    const base = 106.25; // the wordmark's baseline inside the lockup
    this.wordmark.forEach((path, i) => {
      const pop = spring(t - LOCK.at - 0.12 - i * 0.05, 2.9, 0.38);
      if (pop <= 0) return;
      const box = [135.5, 218.4, 263.7, 346.7, 423.6, 499.7, 582][i], next = [135.5, 218.4, 263.7, 346.7, 423.6, 499.7, 582][i + 1], mid = (box + next) / 2;
      const nudge = knock(t - LAST.land - 0.05 - i * 0.02, 3.2, 8) * 1.8;
      c.save();
      c.translate(x0 + mid * LOCK.scale, LOCK.y + (base - 58 - nudge) * LOCK.scale);
      c.scale(LOCK.scale * (1 + (1 - pop) * 0.35), LOCK.scale * pop);
      c.translate(-mid, -base);
      c.fill(path);
      c.restore();
    });
    const tag = spring(t - 17, 2.8, 0.55);
    if (tag > 0) {
      c.save();
      c.translate(x0 + total + 8, LOCK.y - 42 * LOCK.scale / 2); c.scale(tag, tag);
      c.fillStyle = PAPER; c.font = `400 40px ${DISPLAY}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.fillText('studio', 0, 0);
      c.restore();
    }

    // The last line, and the dot's last landing.
    const line = measure(LAST.text, -0.015), whole = line.width + STOP.x + 0.1, left = CX - whole * LAST.size / 2;
    c.save();
    c.beginPath(); c.rect(0, LAST.base - LAST.size * 0.86, WIDTH, LAST.size * 1.14); c.clip();
    c.fillStyle = INK;
    line.glyphs.forEach((glyph, i) => {
      const come = spring(t - LAST.at - i * 0.013, 2.3, 0.72), x = left + (glyph.x + glyph.w / 2) * LAST.size;
      const d = left + line.width * LAST.size - x, hop = knock(t - LAST.land - d / 2600, 3.2, 8) * Math.exp(-d / 420) * 9;
      letter(c, glyph, { x, y: LAST.base + (1 - come) * LAST.size * 1.2 - hop, size: LAST.size, turn: (1 - come) * 0.1 });
    });
    c.restore();
    const r = STOP.r * LAST.size * 1.25, sx = left + (line.width + STOP.x - 0.005) * LAST.size, floor = LAST.base + 1;
    if (t > 17.4) {
      const u = prog(t, 17.42, LAST.land), after = t - LAST.land;
      const hop = after < 0 ? 760 * (1 - u * u) : after < 0.28 ? 4 * (after / 0.28) * (1 - after / 0.28) * 62 : after < 0.44 ? 4 * ((after - 0.28) / 0.16) * (1 - (after - 0.28) / 0.16) * 17 : after < 0.53 ? 4 * ((after - 0.44) / 0.09) * (1 - (after - 0.44) / 0.09) * 4 : 0;
      const flat = Math.max(Math.exp(-((after / 0.026) ** 2)), 0.7 * Math.exp(-(((after - 0.28) / 0.02) ** 2))), squash = 1 - 0.44 * flat, long = after < 0 ? 1 + 0.4 * u * u * (1 - flat) : 1;
      const size = lerp(4, 1, u) * r;
      this.dot(c, sx, floor - hop - size * squash * long, size, 1 / (squash * long) ** 0.7, squash * long, 0, PAPER);
      this.sparks(c, sx, floor, after, 46, PAPER);
    }

    const foot = easeOut(prog(t, 18.2, 18.8));
    if (foot > 0) {
      c.globalAlpha = foot;
      c.fillStyle = INK;
      const y = 986 + (1 - foot) * 26;
      small(c, 'ardenostudio.com', 96, y, 27, 500);
      const to = 'Everywhere', width = (c.font = `500 27px ${TEXT}`, c.measureText(to).width), right = WIDTH - 96;
      small(c, to, right - width, y, 27, 500);
      c.strokeStyle = INK; c.lineWidth = 2.6; c.lineCap = 'round'; c.lineJoin = 'round';
      const ax = right - width - 30;
      c.beginPath(); c.moveTo(ax, y - 3); c.lineTo(ax + 14, y - 17); c.moveTo(ax + 3, y - 17); c.lineTo(ax + 14, y - 17); c.lineTo(ax + 14, y - 6); c.stroke();
      small(c, 'Colombo', ax - 13, y, 27, 500, 'right');
      c.globalAlpha = 1;
    }
  }

  private ripple(c: CanvasRenderingContext2D, t: number) {
    const pitch = 30, waves: [number, number, number, number][] = [[16.1, CX, CY, 7], [LAST.land, CX + 425, LAST.base, 6.4], [19, CX, LOCK.y, 3.6]];
    c.fillStyle = PAPER;
    c.globalAlpha = 0.5 * smooth(16.3, 16.9, t);
    c.beginPath();
    for (let j = 0; j < 37; j++) for (let i = 0; i < 65; i++) {
      const x = CX + (i - 32) * pitch + (j % 2 ? pitch / 2 : 0), y = CY + (j - 18) * pitch * 0.98;
      const edge = Math.max(Math.abs(x - CX) / 1000, Math.abs(y - CY) / 560), calm = 1 - smooth(0.85, 0.35, Math.hypot((x - CX) / 900, (y - 580) / 330));
      // Clear of the small print.
      if (Math.abs(y - 978) < 34 && (x < 380 || x > 1470)) continue;
      if (x > 1560 && x < 1760 && Math.abs(y - 380) < 40) continue;
      let r = 1.5 * smooth(0.25, 1, edge);
      for (const [when, wx, wy, high] of waves) {
        const since = t - when;
        if (since <= 0 || since > 2) continue;
        const ring = (Math.hypot(x - wx, y - wy) - since * 1250) / 120;
        if (ring > -3 && ring < 3) r += high * Math.exp(-ring * ring) * Math.exp(-since * 1.7) * (0.35 + 0.65 * calm);
      }
      if (r < 0.2) continue;
      c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU);
    }
    c.fill();
    c.globalAlpha = 1;
  }

  // ------------------------------------------------------------------------------------------------ things read once

  // How big each dot is for a service's picture: its coverage, shaded from top left to bottom right like the site's, over a faint screen
  // that clears away behind the words.
  private async iconDots(shape: string) {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH; canvas.height = HEIGHT;
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    const { x, y, size } = ICON;
    if (shape === 'Aa') {
      c.fillStyle = '#fff'; c.font = `400 610px ${DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillText('Aa', x, y + 214);
    } else {
      const image = new Image();
      image.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="960" viewBox="0 0 240 240">${shape}</svg>`)}`;
      await image.decode();
      c.drawImage(image, x - size / 2, y - size / 2, size, size);
    }
    const { data } = c.getImageData(0, 0, WIDTH, HEIGHT), out = new Float32Array(COLS * ROWS);
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const px = CX + (i + 0.5 - COLS / 2) * PITCH, py = CY + (j + 0.5 - ROWS / 2) * PITCH;
      let ink = 0;
      for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
        const sx = Math.round(px + u * PITCH / 5), sy = Math.round(py + v * PITCH / 5);
        if (sx >= 0 && sy >= 0 && sx < WIDTH && sy < HEIGHT) ink += data[(sy * WIDTH + sx) * 4 + 3] / 255 / 25;
      }
      const shade = 1 - 0.3 * clamp(((px - x + size / 2) / size + (py - y + size / 2) / size) / 2);
      out[j * COLS + i] = Math.max(Math.pow(ink, 0.7) * shade * PITCH * 0.55, FAINT * smooth(560, 1160, px));
    }
    return out;
  }

  // The website as a halftone: its light and dark evened out so a face reads in dots, with the words left as empty blocks, the way a
  // layout is drawn before there is any copy.
  private photoTone(image: ImageBitmap | HTMLImageElement) {
    const cols = COLS * 2, rows = ROWS * 2, pitch = PITCH / 2, out = new Float32Array(cols * rows);
    const w = Math.round(STAGE.w / pitch * 2), h = Math.round(STAGE.h / pitch * 2);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const c = canvas.getContext('2d', { willReadFrequently: true })!;
    c.imageSmoothingQuality = 'high';
    c.drawImage(image, 0, 0, w, h);
    const { data } = c.getImageData(0, 0, w, h), light = new Float32Array(w * h);
    for (let i = 0; i < light.length; i++) light[i] = (0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2]) / 255;
    const blocks = [[28, 14, 250, 30], [262, 14, 110, 30], [382, 14, 200, 30], [566, 8, 150, 52], [968, 12, 200, 34], [1168, 10, 96, 40], [30, 724, 520, 56], [1118, 730, 130, 34]].map(b => b.map(v => v / 1280 * STAGE.w));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = CX + (i + 0.5 - cols / 2) * pitch, y = CY + (j + 0.5 - rows / 2) * pitch, lx = x - STAGE.x, ly = y - STAGE.y;
      const dx = Math.max(-lx + 12, lx - STAGE.w + 12, 0), dy = Math.max(-ly + 12, 0);
      if (lx < 0 || ly < 0 || lx > STAGE.w || Math.hypot(dx, dy) > 12) { out[j * cols + i] = (i & 1) && (j & 1) ? 1.2 : 0; continue; }
      const at = (px: number, py: number) => light[clamp(Math.round(py), 0, h - 1) * w + clamp(Math.round(px), 0, w - 1)];
      const px = lx / STAGE.w * w, py = ly / STAGE.h * h;
      const here = (at(px, py) * 2 + at(px + 1, py) + at(px, py + 1) + at(px - 1, py) + at(px, py - 1)) / 6;
      let mean = 0, square = 0, count = 0;
      for (let v = -36; v <= 36; v += 6) for (let u = -36; u <= 36; u += 6) { const q = at(px + u, py + v); mean += q; square += q * q; count++; }
      mean /= count;
      const spread = Math.sqrt(Math.max(square / count - mean * mean, 0.0016));
      const even = clamp(0.5 + (here - mean) / spread * 0.24 + (mean - 0.4) * 0.55);
      let r = Math.sqrt(1 - even) * pitch * 0.62;
      for (const [bx, by, bw, bh] of blocks) if (lx > bx && lx < bx + bw && ly > by && ly < by + bh) r = 0;
      out[j * cols + i] = r < 0.7 && r > 0 ? 0.7 : r;
    }
    return out;
  }
}

// ---------------------------------------------------------------------------------------------------- helpers

function rotation(x: number, y: number, z: number) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  // Columns of Rz * Rx * Ry.
  return [cz * cy - sz * sx * sy, sz * cy + cz * sx * sy, -cx * sy, -sz * cx, cz * cx, sx, cz * sy + sz * sx * cy, sz * sy - cz * sx * cy, cx * cy];
}

// The site's sticker look: a white paper edge around the photograph, and a soft contact shadow kept apart so it can move on its own.
function cutOut(image: ImageBitmap | HTMLImageElement) {
  const pad = 60, w = image.width + pad * 2, h = image.height + pad * 2, edge = 13;
  const make = () => { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; return canvas; };
  const solid = make(), s = solid.getContext('2d')!;
  for (let i = 0; i < 48; i++) s.drawImage(image, pad + Math.cos(i / 48 * TAU) * edge, pad + Math.sin(i / 48 * TAU) * edge);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = '#fff'; s.fillRect(0, 0, w, h);
  const art = make(), a = art.getContext('2d')!;
  a.drawImage(solid, 0, 0);
  a.drawImage(image, pad, pad);
  const shadow = make(), d = shadow.getContext('2d')!;
  d.filter = 'blur(16px) brightness(0)';
  d.drawImage(solid, 0, 0);
  return { art, shadow };
}

// Signed distance to the A's outline on a square grid from -1.5 to 1.5, in half-heights of the A.
function distanceField(d: string, path: Path2D, size: number) {
  const edges: number[][] = [];
  let start = [0, 0], at = [0, 0];
  const unit = (x: number, y: number) => [(x - MARK_CENTRE[0]) / MARK_UNIT, (y - MARK_CENTRE[1]) / MARK_UNIT];
  const line = (to: number[]) => { if (Math.hypot(to[0] - at[0], to[1] - at[1]) > 1e-6) edges.push([...at, ...to]); at = to; };
  for (const [, command, rest] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
    const v = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    if (command === 'M') { at = start = unit(v[0], v[1]); for (let i = 2; i < v.length; i += 2) line(unit(v[i], v[i + 1])); }
    if (command === 'L') for (let i = 0; i < v.length; i += 2) line(unit(v[i], v[i + 1]));
    if (command === 'C') for (let i = 0; i < v.length; i += 6) {
      const a = at, b = unit(v[i], v[i + 1]), c = unit(v[i + 2], v[i + 3]), e = unit(v[i + 4], v[i + 5]);
      for (let k = 1; k <= 14; k++) { const u = k / 14, w = 1 - u; line([0, 1].map(q => w * w * w * a[q] + 3 * w * w * u * b[q] + 3 * w * u * u * c[q] + u * u * u * e[q])); }
    }
    if (command === 'Z') line(start);
  }
  const probe = document.createElement('canvas').getContext('2d')!, out = new Float32Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = ((i + 0.5) / size - 0.5) * 3, y = ((j + 0.5) / size - 0.5) * 3;
    let best = 1e9;
    for (const [ax, ay, bx, by] of edges) {
      const ex = bx - ax, ey = by - ay, u = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)), px = ax + ex * u - x, py = ay + ey * u - y;
      best = Math.min(best, px * px + py * py);
    }
    const inside = probe.isPointInPath(path, x * MARK_UNIT + MARK_CENTRE[0], y * MARK_UNIT + MARK_CENTRE[1]);
    out[(j * size + i) * 4] = Math.sqrt(best) * (inside ? -1 : 1);
  }
  return out;
}
