// Three hundred lights, one for every Leo, and where each of them is at any moment. There are never more than 300 in the picture, until the
// last one arrives.
import { clamp, easeInOut, easeOut, hash, lerp, pulse, smooth } from '../film/motion';
import { POINTS, add, cross, unit, type Lights, type Ring, type Vec } from './lights';

export const LEOS = 300, YOU = LEOS, BEAT = 0.5;
const TAU = Math.PI * 2;

// When each act begins, in beats.
export const AT = { first: 4, all: 12, fire: 16, air: 24, water: 32, earth: 40, site: 48, pages: 52, emblem: 56, one: 60, figures: 64, hush: 67, plus: 70, end: 74, done: 82 };

export type Element = 'fire' | 'air' | 'water' | 'earth';
export const ELEMENTS: Element[] = ['fire', 'air', 'water', 'earth'];
export const GLOW: Record<Element, Vec> = { fire: [1, 0.24, 0.045], air: [0.66, 0.80, 1], water: [0.06, 0.40, 1], earth: [0.20, 0.92, 0.10] };
export const CANDLE: Vec = [1, 0.44, 0.11];

export interface Traces { emblem: Record<Element, [number, number][][]>; figures: { x: number; w: number; loops: [number, number][][] }[] }

const mix3 = (a: Vec, b: Vec, p: number): Vec => [lerp(a[0], b[0], p), lerp(a[1], b[1], p), lerp(a[2], b[2], p)];
// A value that changes in straight lines from one beat to another.
const timed = (keys: [number, number][], b: number) => { let k = 0; while (k < keys.length - 1 && b >= keys[k + 1][0]) k++; const a = keys[k], c = keys[k + 1]; return c ? lerp(a[1], c[1], clamp((b - a[0]) / (c[0] - a[0]))) : a[1]; };
const h = (i: number, k: number) => hash(i * 3.17 + k * 57.3);
const team = (i: number) => i % 4;

// ---------------------------------------------------------------- the first light, and every one it lights

// The seeds of a sunflower: each new light lands in the widest gap left.
export const seat = (i: number): Vec => { const r = 0.64 * Math.sqrt(i), a = i * 2.399963; return [r * Math.cos(a), 0, r * Math.sin(a)]; };
// Every light lights one more, so their number doubles each beat. The sound does too: 128 of them in half a second is a note, middle C.
export const born = (i: number) => {
  if (i === 0) return -10;
  const g = Math.floor(Math.log2(i)), n = 2 ** g;
  return g < 8 ? AT.first + g + (i - n) / n : AT.all + (i - 256) / 44 * 0.5;
};
export const lit = (b: number) => { let n = 0; for (let i = 0; i < LEOS; i++) if (born(i) <= b + 1e-6) n++; return n; };
const HOP = 0.9;
const launch: Vec[] = [];
function hop(i: number, b: number): Vec {
  const start = born(i), p = clamp((b - start) / HOP), to = seat(i);
  if (i === 0) return to;
  const from = launch[i], e = p * p * (3 - 2 * p), far = Math.hypot(to[0] - from[0], to[2] - from[2]);
  return [lerp(from[0], to[0], e), from[1] * (1 - e) + (0.45 + far * 0.34) * 4 * p * (1 - p), lerp(from[2], to[2], e)];
}
for (let i = 0; i < LEOS; i++) launch.push(i === 0 ? [0, 0, 0] : hop(i - 2 ** Math.floor(Math.log2(i)), born(i)));

type Out = Float64Array; // x, y, z, strength, r, g, b

const colourOf = (i: number): Vec => GLOW[ELEMENTS[team(i)]];

function open(i: number, b: number, o: Out) {
  const start = born(i);
  if (b < start) { const p = launch[i]; o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; o[3] = 0; o[4] = o[5] = o[6] = 0; return; }
  const p = hop(i, b), age = b - start;
  // Once everybody is here they turn, take their colours, and draw in.
  const turn = smooth(12.6, 16, b) ** 2 * 5.2, draw = 1 - 0.985 * smooth(14.6, 16, b) ** 2.2, c = Math.cos(turn), s = Math.sin(turn), rise = smooth(14.8, 16, b) ** 2;
  o[0] = (p[0] * c - p[2] * s) * draw; o[2] = (p[0] * s + p[2] * c) * draw;
  o[1] = 0.13 + p[1] + 0.03 * Math.sin(b * 1.7 + i) * (1 - rise) + rise * (0.5 + 0.5 * h(i, 3));
  const wave = smooth(0, 0.8, b - 12.9 - Math.hypot(p[0], p[2]) * 0.075), tone = mix3(CANDLE, colourOf(i), wave);
  o[3] = (1 + 2.4 * Math.exp(-age * 3.2) * (i ? 1 : 0)) * (0.92 + 0.08 * Math.sin(b * 9 + i * 2.3)) * (i ? 1 : smooth(0.2, 1.8, b));
  o[4] = tone[0]; o[5] = tone[1]; o[6] = tone[2];
}

// ---------------------------------------------------------------- fire: they climb

const climb = (i: number, b: number) => (0.40 + 0.20 * h(i, 3)) * (clamp(b, AT.fire, AT.air + 1.6) - AT.fire) + h(i, 4);
const HOT: Vec = [1, 0.56, 0.13], MID: Vec = [1, 0.20, 0.018], TIP: Vec = [0.70, 0.03, 0.008];
// Five tongues, the tallest in the middle. Each leans and flickers as one, so the strands in it read as a flame and not as sparks.
function fire(i: number, b: number, o: Out) {
  const k = i % 5, mid = k === 0, a = TAU * h(i, 1), rho = Math.sqrt(h(i, 2)), u = climb(i, b), s = u - Math.floor(u), age = Math.max(0, b - AT.fire), about = TAU * (k - 1) / 4 + 0.5 + b * 0.10;
  const grow = 1 - Math.exp(-age * 4.4) * Math.cos(age * 3.2), flick = (0.86 + 0.14 * Math.sin(b * 3.3 + k * 2.1)) * (1 + 0.14 * pulse(b % 1, 4)) * grow;
  const tall = (mid ? 13.2 : 7.4 + 2.6 * h(k, 9)) * (1 - 0.42 * rho * rho) * flick, girth = mid ? 2.7 : 2.0, away = mid ? 0 : 2.15;
  const body = 1.95 * Math.sqrt(s + 0.035) * (1 - s) ** 1.05, turn = a + s * 0.9 + b * 0.12, high = s ** 1.08, lick = s * s;
  const sway = (mid ? 1.0 : 0.8) * lick * Math.sin(b * 1.9 + k * 1.7) + (0.10 + 0.42 * s) * s * Math.sin(b * 4.4 - s * 7.5 + k * 2.6 + rho * 1.2), nod = 0.7 * lick * Math.cos(b * 1.6 + k * 2.3) + (0.10 + 0.36 * s) * s * Math.cos(b * 3.9 - s * 6.8 + k * 1.9);
  o[0] = away * Math.cos(about) * (1 - 0.62 * s) * grow + girth * rho * body * Math.cos(turn) + sway;
  o[1] = 0.05 + tall * high;
  o[2] = away * Math.sin(about) * (1 - 0.62 * s) * grow + girth * rho * body * Math.sin(turn) + nod;
  o[3] = smooth(0, 0.05, s) * (1 - s) ** 0.75 * (1.25 - 0.45 * rho);
  const c = s < 0.42 ? mix3(HOT, MID, s / 0.42) : mix3(MID, TIP, (s - 0.42) / 0.58);
  o[4] = c[0]; o[5] = c[1]; o[6] = c[2];
}

// ---------------------------------------------------------------- air: they are carried

const STREAMS = 15;
function air(i: number, b: number, o: Out) {
  const j = i % STREAMS, k = Math.floor(i / STREAMS), way = j % 3 === 0 ? -1 : 1, speed = 0.62 + 0.5 * h(j, 11);
  const a = TAU * j * 0.382 + way * ((b - AT.air) * speed - k * 0.12), r = 4.6 + 6.4 * h(j, 12) + 0.6 * Math.sin(3 * a + j), tilt = (h(j, 13) - 0.5) * 0.9, lean = TAU * h(j, 14);
  let x = r * Math.cos(a), z = r * Math.sin(a), y = 0.9 * Math.sin(2 * a + j * 2) + 0.35 * Math.sin(5 * a - b);
  const q = x * Math.cos(lean) + z * Math.sin(lean); y += q * Math.sin(tilt);
  const curl = 0.10 + 0.42 * h(i, 7) ** 2, c = a * 3.2 + h(i, 8) * TAU;
  x += curl * Math.cos(c) * Math.cos(a); z += curl * Math.cos(c) * Math.sin(a); y += curl * Math.sin(c);
  o[0] = x; o[1] = Math.max(0.3, 7.6 + (h(j, 15) - 0.5) * 7 + y); o[2] = z;
  const front = smooth(1.5, 4.5, z * 0.98 + x * 0.2) * smooth(27.4, 28.2, b);
  o[3] = 0.95 * (1 - 0.93 * front); o[4] = lerp(GLOW.air[0], 0.52, h(j, 16)); o[5] = lerp(GLOW.air[1], 0.70, h(j, 16)); o[6] = GLOW.air[2];
}

// ---------------------------------------------------------------- water: they fall

export const FALL = 0.95, EVERY = 2, SKY = 16;
const shower = (i: number, b: number) => (clamp(b, AT.water, AT.earth + 1.2) - AT.water + FALL - h(i, 21) * EVERY) / EVERY;
const drop = (i: number, n: number): [number, number] => [(h(i, 22 + n * 7) - 0.5) * 30, (h(i, 23 + n * 7) - 0.5) * 17];
export const lands = (i: number, n: number) => AT.water + h(i, 21) * EVERY + n * EVERY;
function water(i: number, b: number, o: Out) {
  const u = shower(i, b), n = Math.floor(u), since = (u - n) * EVERY, [x, z] = drop(i, n), p = since / FALL;
  o[0] = x; o[2] = z; o[1] = p < 1 ? 0.06 + SKY * (1 - p ** 1.7) : 0.06;
  // Over a photograph the rain only shows as it lands, so nobody's face is hidden.
  const over = smooth(35.8, 36.4, b);
  o[3] = p < 1 ? lerp(0.25 + 0.9 * p, 0.9 * p ** 6, over) : lerp(2.4, 1.3, over) * Math.exp(-(since - FALL) * lerp(4.2, 6, over));
  o[4] = 0.10; o[5] = 0.50; o[6] = 1;
}

// ---------------------------------------------------------------- earth: they grow

// When each photograph under the tree is looked at, and from which side.
export const SHADE = [{ angle: 0.75, from: 44 }, { angle: 1.70, from: 45.33 }, { angle: 2.65, from: 46.67 }];
// Lights that would pass in front of the people in it go dark.
const shaded = (x: number, z: number, b: number) => SHADE.reduce((most, q) => {
  const on = smooth(q.from - 0.5, q.from - 0.1, b) * (1 - smooth(q.from + 1.25, q.from + 1.6, b)); if (on <= 0) return most;
  return Math.max(most, on * smooth(2.4, 3.9, x * Math.sin(q.angle) + z * Math.cos(q.angle)) * smooth(-3.6, -2.0, x * Math.cos(q.angle) - z * Math.sin(q.angle)));
}, 0);

const CROWN: Vec = [0, 7.4, 0];
const ball = (n: number, count: number, low: number): Vec => { const y = 1 - (n + 0.5) / count * (1 - low), r = Math.sqrt(1 - y * y), a = n * 2.399963; return [r * Math.cos(a), y, r * Math.sin(a)]; };
const nearest = (d: Vec, list: Vec[]) => list.reduce((best, v, i) => (v[0] * d[0] + v[1] * d[1] + v[2] * d[2] > list[best][0] * d[0] + list[best][1] * d[1] + list[best][2] * d[2] ? i : best), 0);
const LIMBS = Array.from({ length: 7 }, (_, n) => ball(n, 7, -0.25)), BOUGHS = Array.from({ length: 30 }, (_, n) => ball(n, 30, -0.42));
const TREE = Array.from({ length: LEOS }, (_, i) => {
  const d = ball(i, LEOS, -0.5), size = 0.72 + 0.28 * h(i, 31) ** 0.5, bough = BOUGHS[nearest(d, BOUGHS)], limb = LIMBS[nearest(bough, LIMBS)], a = TAU * h(i, 32), w = 0.14 + 0.20 * h(i, 33);
  const by = (v: Vec, x: number, y: number, z: number, drop_ = 0): Vec => [CROWN[0] + v[0] * x, CROWN[1] + v[1] * y - drop_, CROWN[2] + v[2] * z];
  const ring = (y: number, r: number, turn: number, lean: number): Vec => [Math.cos(a + turn) * r + lean, y, Math.sin(a + turn) * r];
  const jig = (v: Vec, k: number): Vec => [v[0] + (h(i, 34) - 0.5) * k, v[1] + (h(i, 35) - 0.5) * k, v[2] + (h(i, 36) - 0.5) * k];
  const tip = by(d, 6.3 * size, 4.1 * size, 5.6 * size);
  const nodes: Vec[] = [ring(0.0, 0.7 + 2.0 * h(i, 37) ** 2, -0.4, 0), ring(0.7, w * 1.8, 0, 0), ring(2.3, w * 1.25, 0.9, 0.22), ring(3.9, w * 1.3, 1.8, -0.05), jig(by(limb, 2.2, 1.2, 2.0, 1.2), 0.42), jig(by(bough, 4.4, 2.9, 3.9, 0.25), 0.34), tip];
  return { nodes, tip, out: unit(add(d, [0, 0.35, 0])), size: 0.55 + 0.42 * h(i, 38), late: h(i, 39) };
});
const curve = (n: Vec[], q: number): Vec => {
  const k = Math.min(n.length - 2, Math.floor(q * (n.length - 1))), t = q * (n.length - 1) - k, a = n[Math.max(0, k - 1)], b = n[k], c = n[k + 1], d = n[Math.min(n.length - 1, k + 2)];
  const f = (x: number) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t * t * t);
  return [f(0), f(1), f(2)];
};
const leafAt = (i: number, q: number): Vec => {
  const { tip, out, size } = TREE[i], flat = unit(cross(out, [0.3, 1, 0.2])), a = q * TAU;
  return add(add(tip, out, size * (1 - Math.cos(a)) / 2), flat, size * 0.36 * Math.sin(a) * (0.55 + 0.45 * Math.sin(q * Math.PI)));
};
const grown = (i: number, b: number) => easeInOut(clamp((b - AT.earth - 0.1 - TREE[i].late * 0.9) / 2.7));
const leafed = (i: number, b: number) => easeOut(clamp((b - AT.earth - 2.7 - TREE[i].late * 1.3) / 1.1));
const breeze = (p: Vec, b: number): Vec => { const k = clamp((p[1] - 2) / 9) ** 1.5; return [p[0] + k * 0.28 * Math.sin(b * 0.9 + p[2] * 0.3), p[1] + k * 0.08 * Math.sin(b * 1.3 + p[0] * 0.5), p[2] + k * 0.2 * Math.sin(b * 0.7 + p[0] * 0.3)]; };
function earth(i: number, b: number, o: Out) {
  const q = grown(i, b), l = leafed(i, b), p = breeze(l > 0 ? leafAt(i, l) : curve(TREE[i].nodes, q), b);
  o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
  o[3] = lerp(1.5, 0.75 + 0.35 * Math.sin(b * 2.2 + i * 1.9), l) * (1 - 0.97 * shaded(p[0], p[2], b));
  const c = mix3([0.35, 1, 0.12], [1, 0.86, 0.24], l); o[4] = c[0]; o[5] = c[1]; o[6] = c[2];
}

// ---------------------------------------------------------------- the website: they run round its edge

export const PAGE = { w: 13.6, h: 8.5, y: 5.35, gap: 17 };
export const pageAt = (b: number) => PAGE.gap * [0, 1, 2].reduce((n, k) => n + easeInOut(clamp((b - AT.pages + 0.35 - k) / 0.7)), 0);
export const ACCENT: Element[] = ['fire', 'air', 'water', 'earth'];
const edge = (u: number, w: number, hh: number, r: number): [number, number] => {
  const a = w - 2 * r, c = hh - 2 * r, arc = TAU * r / 4, all = 2 * (a + c) + 4 * arc; let d = (u - Math.floor(u)) * all;
  const turn = (cx: number, cy: number, from: number): [number, number] => [cx + r * Math.cos(from - d / r), cy + r * Math.sin(from - d / r)];
  if (d < a) return [-a / 2 + d, hh / 2]; d -= a;
  if (d < arc) return turn(a / 2, c / 2, TAU / 4); d -= arc;
  if (d < c) return [w / 2, c / 2 - d]; d -= c;
  if (d < arc) return turn(a / 2, -c / 2, 0); d -= arc;
  if (d < a) return [a / 2 - d, -hh / 2]; d -= a;
  if (d < arc) return turn(-a / 2, -c / 2, -TAU / 4); d -= arc;
  if (d < c) return [-w / 2, -c / 2 + d]; d -= c;
  return turn(-a / 2, c / 2, TAU / 2);
};
export const accentAt = (b: number) => clamp(Math.floor(b - AT.site), 0, 3);
function site(i: number, b: number, o: Out) {
  const late = b - 0.10 * h(i, 41), beat = b - Math.floor(b), out = 0.16 + 0.55 * h(i, 42) ** 3 + 0.85 * pulse(beat, 6) * h(i, 43) ** 2 * (b < AT.pages ? 1 : 0.3);
  const u = i / LEOS + (b - AT.site) * 0.055 * (1 + 0.5 * h(i, 44)), [x, y] = edge(u, PAGE.w + out * 2, PAGE.h + out * 2, 0.45 + out);
  o[0] = pageAt(late) + x; o[1] = PAGE.y + y; o[2] = 0.12 + (h(i, 45) - 0.5) * 0.6 * out;
  const now = accentAt(b), was = Math.max(0, now - 1), e = smooth(0, 0.4, b - AT.site - now - Math.abs(u - Math.floor(u) - 0.25) * 0.4);
  const tint = b < AT.pages ? mix3(GLOW[ACCENT[was]], GLOW[ACCENT[now]], now ? e : 1) : mix3(GLOW.earth, colourOf(i), smooth(AT.pages, AT.pages + 0.6, b));
  o[3] = 0.9; o[4] = tint[0]; o[5] = tint[1]; o[6] = tint[2];
}

// ---------------------------------------------------------------- the emblem and the figures: they draw

export const STAGE = PAGE.gap * 3;                                  // everything from here on happens in front of the last page
export const EMBLEM = { x: STAGE + 5.9, y: 6.0, size: 11.6 };
export const FIGURES = { x: STAGE - 8.35, y: 3.0, size: 7.3 };

interface Piece { loop: [number, number][]; from: number; run: number; lengths: number[]; total: number }
const measureLoop = (loop: [number, number][]) => { const lengths = [0]; for (let i = 1; i <= loop.length; i++) { const a = loop[i - 1], b = loop[i % loop.length]; lengths.push(lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } return { lengths, total: lengths[loop.length] }; };
const along = (p: Piece, d: number): [number, number] => {
  const at = ((d % p.total) + p.total) % p.total; let lo = 0, hi = p.loop.length;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p.lengths[m] <= at) lo = m; else hi = m; }
  const a = p.loop[lo], b = p.loop[(lo + 1) % p.loop.length], t = (at - p.lengths[lo]) / Math.max(1e-6, p.lengths[lo + 1] - p.lengths[lo]);
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
};
// Shares out the lines among `n` lights, so each draws a piece of about the same length.
function share(loops: [number, number][][], n: number): Piece[] {
  const sized = loops.map(loop => ({ loop, ...measureLoop(loop) })), all = sized.reduce((s, l) => s + l.total, 0);
  const counts = sized.map(l => Math.max(1, Math.round(n * l.total / all)));
  for (let k = 0; counts.reduce((a, c) => a + c, 0) !== n; k = 0) { const more = counts.reduce((a, c) => a + c, 0) < n ? 1 : -1; for (let i = 1; i < counts.length; i++) if (counts[i] > counts[k]) k = i; counts[k] += more; }
  return sized.flatMap((l, k) => Array.from({ length: counts[k] }, (_, i) => ({ ...l, from: l.total * i / counts[k], run: l.total / counts[k] })));
}

export class Swarm {
  private emblem: Piece[]; private digits: Piece[]; private cross: Piece;
  private out = new Float64Array(7); private was = new Float64Array(7); private line = new Float32Array(POINTS * 7);

  constructor(traces: Traces) {
    const icons = ELEMENTS.map(e => share(traces.emblem[e], LEOS / 4));
    this.emblem = Array.from({ length: LEOS }, (_, i) => icons[team(i)][i >> 2]);
    const place = (f: Traces['figures'][number]) => f.loops.map(l => l.map(([x, y]) => [x + f.x, y] as [number, number]));
    const each = traces.figures.slice(0, 3).map(f => share(place(f), LEOS / 3));
    this.digits = Array.from({ length: LEOS }, (_, i) => each[Math.floor(i / 100)][team(i) * 25 + Math.floor((i % 100) / 4)]);
    this.cross = share(place(traces.figures[3]), 1)[0];
    this.parts = [
      { from: -99, d: 0, late: 0, put: open }, { from: AT.fire, d: 0.55, late: 0.25, put: fire }, { from: AT.air - 0.15, d: 1.5, late: 0.7, put: air }, { from: AT.water - 0.35, d: 1.0, late: 0.45, put: water },
      { from: AT.earth - 0.3, d: 0.8, late: 0.3, put: earth }, { from: AT.site - 0.75, d: 0.95, late: 0.3, put: site }, { from: AT.emblem - 0.9, d: 1.0, late: 0.35, put: (i, b, o) => this.draw(i, b, o) },
      { from: AT.figures - 0.2, d: 1.3, late: 0.7, put: (i, b, o) => this.figure(i, b, o) }, { from: AT.end - 0.1, d: 1.5, late: 0.9, put: (i, b, o) => this.rest(i, b, o) },
    ];
  }
  private parts: { from: number; d: number; late: number; put: (i: number, b: number, o: Out) => void }[];

  // Each element is drawn on its own beat. Until then its lights wait on the emblem's gold ring.
  private drawn(i: number, b: number) { const p = this.emblem[i]; return easeInOut(clamp((b - AT.emblem - team(i) - 0.12 * h(i, 51)) / 0.85)) * p.run * 1.12; }
  private onEmblem = (q: [number, number]): Vec => [EMBLEM.x + q[0] * EMBLEM.size, EMBLEM.y + q[1] * EMBLEM.size, 0.06];
  private draw(i: number, b: number, o: Out) {
    const p = this.emblem[i], d = this.drawn(i, b), flow = Math.max(0, b - AT.emblem - team(i) - 1) * 0.004, spot = this.onEmblem(along(p, p.from + d + flow));
    const a = -TAU * (i / LEOS) - (b - AT.emblem) * 0.35, wait = 1 - smooth(-0.55, 0.05, b - AT.emblem - team(i)), r = EMBLEM.size * 0.4235 + 0.5 * h(i, 52) ** 2;
    o[0] = lerp(spot[0], EMBLEM.x + r * Math.cos(a), wait); o[1] = lerp(spot[1], EMBLEM.y + r * Math.sin(a), wait); o[2] = lerp(spot[2], 0.2 + 0.6 * (h(i, 53) - 0.5), wait);
    const c = colourOf(i); o[3] = lerp(1.2, 0.75, wait) * (1 - 0.72 * smooth(AT.one, AT.one + 0.8, b)); o[4] = c[0]; o[5] = c[1]; o[6] = c[2];
  }

  private onFigure = (q: [number, number]): Vec => [FIGURES.x + q[0] * FIGURES.size, FIGURES.y + q[1] * FIGURES.size, 0];
  private figure(i: number, b: number, o: Out) {
    const p = this.digits[i], spot = this.onFigure(along(p, p.from + (b - AT.figures) * 0.05)), c = colourOf(i);
    o[0] = spot[0]; o[1] = spot[1]; o[2] = 0; o[3] = 0.8 * this.awake(b) * (1 + 1.6 * pulse(b - AT.plus - 0.02, 2)); o[4] = c[0]; o[5] = c[1]; o[6] = c[2];
  }
  // The figures dim while they wait, and come back up when they are complete.
  awake(b: number) { return lerp(1, 0.30, smooth(AT.hush - 0.4, AT.hush + 0.6, b) * (1 - smooth(AT.plus - 0.05, AT.plus + 0.15, b))); }

  // Back on the water, where the first light was. That seat is yours now.
  private rest(i: number, b: number, o: Out) {
    const s = seat(i === YOU ? 0 : i + 1), a = (b - AT.end) * 0.03, c = Math.cos(a), n = Math.sin(a), tone = i === YOU ? CANDLE : colourOf(i);
    o[0] = STAGE + (s[0] * c - s[2] * n) * 1.25; o[2] = -1 + (s[0] * n + s[2] * c) * 0.95; o[1] = 0.13 + 0.03 * Math.sin(b * 1.7 + i);
    o[3] = (i === YOU ? 2.2 : 0.9) * (0.92 + 0.08 * Math.sin(b * 9 + i * 2.3)); o[4] = tone[0]; o[5] = tone[1]; o[6] = tone[2];
  }

  // The one that was missing. It comes from behind the camera, from wherever you are sitting.
  private you(b: number, o: Out) {
    const p = clamp((b - AT.hush - 0.5) / (AT.plus - AT.hush - 0.5)), q = easeInOut(clamp((b - AT.plus) / 0.95)), start = this.onFigure(along(this.cross, 0));
    if (b < AT.plus) {
      const e = 1 - (1 - p) ** 2.1, a: Vec = [STAGE + 2.4, 5.6, 21], m: Vec = [STAGE + 6.4, 7.6, 9], f = (k: 0 | 1 | 2) => a[k] * (1 - e) ** 2 + 2 * m[k] * e * (1 - e) + start[k] * e * e;
      o[0] = f(0) + 0.12 * Math.sin(b * 3) * (1 - p); o[1] = f(1) + 0.16 * Math.sin(b * 2.3) * (1 - p); o[2] = f(2);
    } else { const s = this.onFigure(along(this.cross, this.cross.total * (q + Math.max(0, b - AT.plus - 0.95) * 0.06))); o[0] = s[0]; o[1] = s[1]; o[2] = 0.02; }
    o[3] = p > 0 ? 3.2 + 3 * pulse(b - AT.plus, 2) : 0; o[4] = CANDLE[0]; o[5] = CANDLE[1]; o[6] = CANDLE[2];
    const home = this.parts[8], e = easeInOut(clamp((b - home.from - 0.2) / home.d));
    if (e > 0) { this.was.set(o); this.rest(YOU, b, o); for (let k = 0; k < 7; k++) o[k] = lerp(this.was[k], o[k], e); o[1] += Math.sin(e * Math.PI) * 1.2; }
  }

  // Where light `i` is at beat `b`. While one act hands over to the next, each light goes when it is ready.
  at(i: number, b: number, o: Out) {
    if (i === YOU) { this.you(b, o); return; }
    const { parts, was } = this; let k = parts.length - 1;
    const ready = (n: number) => parts[n].from + parts[n].late * h(i, 60 + n);
    while (k > 0 && b < ready(k)) k--;
    parts[k].put(i, b, o);
    if (!k) return;
    const p = (b - ready(k)) / parts[k].d;
    if (p >= 1) return;
    const e = k === 1 ? easeOut(p) : easeInOut(p);
    was.set(o); parts[k - 1].put(i, b, o);
    for (let n = 0; n < 7; n++) o[n] = lerp(o[n], was[n], e);
  }
  // Goes up by one whenever a light starts again from somewhere else, so its trail can be cut there.
  private leap(i: number, b: number) { return i === YOU ? 0 : Math.floor(climb(i, b)) + 64 * Math.floor(shower(i, b)); }

  // How long a trail each act leaves, in seconds.
  private tail(b: number) {
    const keys: [number, number][] = [[0, 0.3], [4, 0.42], [12, 0.30], [15, 0.5], [16, 0.4], [16.6, 0.46], [23.7, 0.46], [25, 1.0], [31.3, 1.0], [32.2, 0.20], [39.6, 0.20], [40.4, 0.5], [44, 0.10], [47, 0.12], [47.8, 0.5], [49, 0.16], [51.4, 0.16], [52, 0.24], [54, 0.22], [55, 0.35], [56, 0.22], [60, 0.05], [63.6, 0.08], [64.4, 0.6], [66, 0.06], [73.8, 0.06], [74.6, 0.5], [76.5, 0.05]];
    return timed(keys, b);
  }

  // Everything the lights add to one frame.
  fill(engine: Lights, b: number) {
    const { out, line } = this;
    engine.begin();
    const keys: [number, number][] = [[0, 0.062], [13, 0.062], [16, 0.036], [23.8, 0.036], [25, 0.040], [31.6, 0.040], [32.6, 0.050], [39.6, 0.050], [41, 0.036], [47.4, 0.036], [48.2, 0.046], [55.2, 0.046], [56.2, 0.026], [63.8, 0.026], [65.5, 0.056], [74, 0.056], [76, 0.060]], size = timed(keys, b);
    const tail = this.tail(b), wide = b < 15 ? 0.030 : b < 24 ? 0.075 : b < 32 ? 0.030 : b < 40 ? 0.022 : 0.030;
    const heat = b < AT.fire ? 1 : lerp(1, 0.80, smooth(16, 16.6, b) * (1 - smooth(23.6, 24.6, b)));
    for (let i = 0; i <= LEOS; i++) {
      this.at(i, b, out);
      const strong = out[3];
      const [x, y, z] = out, big = i === YOU ? 0.10 : size, leap = this.leap(i, b), span = i === YOU ? Math.max(tail, 0.75 * (1 - smooth(AT.plus, AT.plus + 1, b))) : tail;
      if (strong > 0) engine.point(x, y, z, big, out[4], out[5], out[6], strong * 7.5 * lerp(1, 0.40, smooth(16, 16.6, b) * (1 - smooth(23.6, 24.6, b))));
      // The trail is the light's own past, fading.
      let n = 0;
      for (let j = 0; j < POINTS; j++) {
        const p = j / (POINTS - 1), back = b - span * p ** 1.25 / BEAT;
        if (j && this.leap(i, back) !== leap) break;
        if (j) this.at(i, back, out);
        if (out[3] <= 0) break;
        const k = out[3] * (1 - p) ** 1.5 * 0.95 * heat, o = n++ * 7;
        line[o] = out[0]; line[o + 1] = out[1]; line[o + 2] = out[2]; line[o + 3] = out[4] * k; line[o + 4] = out[5] * k; line[o + 5] = out[6] * k; line[o + 6] = wide * (1 - 0.55 * p) * (i === YOU ? 2 : 1);
      }
      if (n > 1 && !(b > AT.earth + 1.2 && b < AT.site - 0.8)) engine.strand(line, n);
    }
    if (b > AT.earth && b < AT.site + 0.8) this.tree(engine, b);
    if (b > AT.emblem && b < AT.figures + 1) this.icons(engine, b);
    if (b > AT.figures && b < AT.end + 1) this.neon(engine, b);
  }

  private path(engine: Lights, at: (q: number) => Vec, from: number, to: number, c: Vec, k: number, wide: number, thin = 1) {
    if (to - from < 1e-4 || k <= 0.003) return;
    const { line } = this;
    for (let j = 0; j < POINTS; j++) { const p = j / (POINTS - 1), v = at(lerp(to, from, p)); line.set([v[0], v[1], v[2], c[0] * k, c[1] * k, c[2] * k, wide * lerp(thin, 1, p)], j * 7); }
    engine.strand(line, POINTS);
  }

  // What a climbing light leaves behind stays: three hundred of them make a tree.
  private tree(engine: Lights, b: number) {
    const gone = (i: number) => easeInOut(clamp((b - AT.site + 1.0 - TREE[i].late * 0.35) / 0.8));
    for (let i = 0; i < LEOS; i++) {
      const q = grown(i, b), l = leafed(i, b), g = gone(i);
      this.path(engine, s => breeze(curve(TREE[i].nodes, s), b), g, q, [0.20, 0.52, 0.06], 0.30 * (1 - g * 0.5), 0.030, 0.45);
      const { tip } = TREE[i];
      this.path(engine, s => breeze(leafAt(i, s), b), g, l, [0.36, 0.95, 0.10], 0.72 * (1 - g) * (1 - shaded(tip[0], tip[2], b)), 0.026);
    }
  }
  private icons(engine: Lights, b: number) {
    const fade = (1 - 0.86 * smooth(AT.one, AT.one + 0.9, b)) * (1 - smooth(AT.figures - 0.2, AT.figures + 0.5, b));
    for (let i = 0; i < LEOS; i++) { const p = this.emblem[i], d = this.drawn(i, b); this.path(engine, s => this.onEmblem(along(p, p.from + s)), 0, d, colourOf(i), 1.5 * fade * (1 + 1.2 * pulse(b - AT.emblem - team(i) - 0.8, 3)), 0.034); }
  }
  private neon(engine: Lights, b: number) {
    const on = smooth(AT.figures + 0.9, AT.figures + 2, b) * (1 - smooth(AT.end - 0.2, AT.end + 0.5, b)) * this.awake(b) * (1 + 1.2 * pulse(b - AT.plus - 0.02, 2));
    for (let i = 0; i < LEOS; i++) { const p = this.digits[i], s = (b - AT.figures) * 0.05, reach = p.run * 1.5 * smooth(AT.figures + 0.9, AT.figures + 1.9, b); this.path(engine, q => this.onFigure(along(p, p.from + s - q)), 0, reach, colourOf(i), 0.60 * on, 0.050); }
    const q = easeInOut(clamp((b - AT.plus) / 0.95));
    if (q > 0) for (let k = 0; k < 4; k++) { const a = k / 4 * q, c = (k + 1) / 4 * q; this.path(engine, s => this.onFigure(along(this.cross, this.cross.total * s)), a, c, CANDLE, 1.5 * (1 - smooth(AT.end - 0.2, AT.end + 0.5, b)) * (1 + pulse(b - AT.plus - 0.9, 2)), 0.062); }
  }

  // Every place the surface has just been touched.
  rings(b: number): Ring[] {
    const list: Ring[] = [];
    const touch = (x: number, z: number, at: number, force: number, width: number, speed: number, life: number) => { const age = b - at; if (age > 0 && age < life) list.push({ x, z, r: speed * age * (1 - 0.18 * age / life), force: force * (1 - age / life) ** 1.6, width: width * (1 + age * 0.35) }); };
    if (b < 16.5) for (let i = 0; i < LEOS; i++) { const s = seat(i); touch(s[0], s[2], i ? born(i) + HOP : 0.8, i ? 0.42 : 0.9, 0.18, 1.15, 2.2); }
    if (b < 16) for (const k of [1.6, 2.8]) touch(0, 0, k, 0.5, 0.16, 0.9, 2.4);
    if (b > 16 && b < 27) for (const k of [16, 18, 20, 22]) touch(0, 0, k, 2.0, 0.6, 5.2, 4);
    if (b > AT.water && b < AT.earth + 3) for (let i = 0; i < LEOS; i++) for (let n = Math.max(0, Math.floor((b - AT.water) / EVERY) - 2); n < 5; n++) { const at = lands(i, n), [x, z] = drop(i, n); if (at > AT.water + 0.4 && at < AT.earth + 0.2) touch(x, z, at, 0.50, 0.26, 1.7, 1.7); }
    if (b > AT.earth && b < AT.earth + 5) touch(0, 0, AT.earth, 2.2, 0.7, 5, 5);
    for (const k of [48, 49, 50, 51]) touch(0, 0.5, k, 1.1, 0.5, 6, 3);
    touch(EMBLEM.x, 0.4, AT.one, 2.0, 0.6, 5.4, 5);
    touch(STAGE + 6.9, 0.2, AT.plus, 2.2, 0.6, 5.4, 5);
    if (b > AT.end) for (let i = 0; i <= LEOS; i++) { const s = seat(i === YOU ? 0 : i + 1); touch(STAGE + s[0] * 1.25, -1 + s[2] * 0.95, AT.end + 1.35 + 0.9 * h(i, 68), 0.42, 0.17, 1.1, 2.4); }
    return list;
  }
  // The part of the water the map of rings covers.
  static map(b: number): Vec { return b < 9 ? [0, 0, lerp(3.2, 13, smooth(3, 9, b))] : b < 16 ? [0, 0, 13] : b < 27 ? [0, 0, 24] : b < 47.5 ? [0, 0, 18] : b < 55 ? [0, 0, 20] : [STAGE, 0, 22]; }
}
