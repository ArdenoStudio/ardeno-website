// Black water, lights that leave trails, and panels the lights fall on. Everything is worked out in linear light, so a hundred trails crossing
// burn out to white the way they would on film.
import { FULL_VERT } from '../film/shaders';
import { Program, createTarget, type Target, type Uniforms } from '../film/gl';

export type Vec = [number, number, number];
export const WIDTH = 1920, HEIGHT = 1080;

export const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a: Vec): Vec => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export interface Eye { pos: Vec; look: Vec; roll: number; lens: number; focus: number; blur: number }

// A flat thing in the world: a letter, a photograph, a page of the website or the emblem.
export interface Panel {
  at: Vec; right: Vec; up: Vec; w: number; h: number;
  tex: WebGLTexture; uv: [number, number, number, number];
  kind: 'picture' | 'letter' | 'glow';
  show: number;             // how far it has been exposed, 0 to 1
  lit: number;              // how much of the light around it, it picks up
  tint: Vec; alpha: number; corner: number;
  next?: WebGLTexture; spread?: [number, number, number]; // a second picture opening in a circle: where, and how far
  clear?: boolean;          // seen through: it neither hides lights nor catches them
}

export interface Ring { x: number; z: number; r: number; force: number; width: number }
export interface Sunk { tex: WebGLTexture; x: number; z: number; w: number; h: number; turn: number; radius: number; cx: number; cz: number; show: number }

// Trails: seven numbers a point (place, colour, width). Heads: eight (place, size, colour, strength).
export const POINTS = 44, STRANDS = 640;

const PROJECT = `
uniform mat4 view; uniform vec3 eye, fwd; uniform vec2 dof; uniform float lens, res, flip;
vec4 onto(vec3 p){ return view * vec4(p.x, p.y * flip, p.z, 1.); }
// How far out of focus something is, in pixels.
float coc(float depth){ return min(90., dof.y * abs(depth - dof.x) / max(depth, .2)) ; }`;

const TRAIL_VERT = `
layout(location=0) in vec3 prev; layout(location=1) in vec3 pos; layout(location=2) in vec3 next; layout(location=3) in vec4 tint; layout(location=4) in float side;
out vec4 c; out float s; out float high;
${PROJECT}
void main(){
  vec4 a = onto(prev), b = onto(pos), d = onto(next);
  high = pos.y; s = side; c = vec4(0.);
  if (b.w < .12) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 half_ = vec2(960., 540.), q = b.xy / b.w * half_;
  vec2 before = a.w > .12 ? q - a.xy / a.w * half_ : vec2(0.), after = d.w > .12 ? d.xy / d.w * half_ - q : vec2(0.);
  vec2 along = before + after;
  float l = length(along); along = l > 1e-4 ? along / l : vec2(1., 0.);
  float body = tint.a * lens / b.w, soft = coc(b.w), wide = max(body, 1.05) + soft;
  float keep = min(1., body / 1.05) * pow(max(body, 1.05) / wide, .9);
  c = vec4(tint.rgb * keep, 1.);
  q += vec2(-along.y, along.x) * side * wide * 1.9;
  gl_Position = vec4(q / half_ * b.w, b.z, b.w);
}`;
const TRAIL_FRAG = `
in vec4 c; in float s; in float high; out vec4 o;
void main(){ if (high < 0.) discard; float k = exp(-s * s * 5.) - .0067; o = vec4(c.rgb * k, min(1., k * max(max(c.r, c.g), c.b))); }`;

const HEAD_VERT = `
layout(location=0) in vec4 place; layout(location=1) in vec4 tint;
out vec2 q; out vec4 c; out float soft;
${PROJECT}
void main(){
  vec2 k = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1);
  vec4 b = onto(place.xyz); q = k; c = vec4(0.); soft = 0.;
  if (b.w < .12 || tint.a <= 0. || place.y < 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float body = place.w * lens / b.w, out_ = coc(b.w), wide = max(body, 1.3) + out_;
  soft = clamp(out_ / 7., 0., 1.);
  c = vec4(tint.rgb * tint.a * min(1., body / 1.3 + .15) * pow(max(body, 1.3) / wide, 1.25), 1.);
  gl_Position = vec4((b.xy / b.w + k * wide * mix(2.6, 1.12, soft) / vec2(960., 540.)) * b.w, b.z, b.w);
}`;
const HEAD_FRAG = `
in vec2 q; in vec4 c; in float soft; out vec4 o;
void main(){
  float r = length(q); if (r > 1.) discard;
  float point = exp(-r * r * 9.) * 1.5 + .10 * pow(1. - r, 3.);
  float disc = smoothstep(1., .90, r) * (.62 + .5 * smoothstep(.55, .92, r));
  float k = mix(point, disc, soft); o = vec4(c.rgb * k, min(1., k * max(max(c.r, c.g), c.b)));
}`;

const PANEL_VERT = `
uniform vec3 at, right, up; uniform vec2 size; uniform vec4 uv;
out vec2 t, m, q; out float high;
${PROJECT}
void main(){
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec3 p = at + right * (k.x - .5) * size.x + up * (k.y - .5) * size.y;
  high = p.y; m = k; q = (k - .5) * size; t = vec2(mix(uv.x, uv.z, k.x), mix(uv.w, uv.y, k.y));
  gl_Position = onto(p);
}`;
const PANEL_FRAG = `
in vec2 t, m, q; in float high; out vec4 o;
uniform sampler2D art, other, mask; uniform vec2 size; uniform vec4 cell; uniform vec3 tint, spread; uniform float kind, show, lit, alpha, corner, second, least;
vec3 lin(vec3 c){ return c * c * (.2 + .8 * c); }
// The film's last step is 1 - exp(-x). This is its inverse, so a picture that is fully exposed comes out as it went in.
vec3 expose(vec3 c){ return -log(1. - min(c, vec3(.975))); }
void main(){
  if (high < 0.) discard;
  vec3 light = lit > 0. ? texture(mask, cell.xy + m * cell.zw).rgb * lit : vec3(0.);
  if (kind > 1.5) { vec3 c = lin(texture(art, t).rgb); o = vec4(expose(c) * tint * show * alpha, 0.); return; }
  if (kind > .5) {
    float a = texture(art, t).a * alpha;
    if (a < least) discard;
    o = vec4((expose(lin(tint)) * show + tint * light) * a, a);
    return;
  }
  vec3 c = texture(art, t).rgb;
  if (second > .5) { float e = length(q - spread.xy) - spread.z; vec3 n = texture(other, t).rgb; c = mix(c, n, smoothstep(.02, -.02, e)); light += tint * .8 * exp(-e * e * 60.) * step(.01, spread.z); }
  c = lin(c) * (gl_FrontFacing ? 1. : .001); // from behind, only a dark board
  vec2 d = abs(q) - size * .5 + corner; float edge = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - corner, f = fwidth(edge);
  float a = clamp(.5 - edge / max(f, 1e-5), 0., 1.) * alpha;
  if (a < least) discard;
  o = vec4((expose(c) * show + c * light) * a, a);
}`;

// What the lights throw onto each panel, kept small and soft: one tile of an atlas for each panel.
const THROW_VERT = `
layout(location=0) in vec4 spot; layout(location=1) in vec4 tint;
out vec2 q; out vec3 c;
void main(){ vec2 k = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1); q = k; c = tint.rgb; gl_Position = vec4(spot.xy + k * spot.zw, 0., 1.); }`;
const THROW_FRAG = `in vec2 q; in vec3 c; out vec4 o; void main(){ float r = dot(q, q); if (r > 1.) discard; float f = 1. - r; o = vec4(c * f * f * f, 1.); }`;

// Rings on the water, added up as slopes on a map of the surface.
const RING_VERT = `
layout(location=0) in vec4 ring; layout(location=1) in float width;
out vec2 q; out vec3 d; uniform vec3 map;
void main(){ vec2 k = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1); float wide = ring.z + width * 2.6; q = k * wide; d = vec3(ring.z, ring.w, width); gl_Position = vec4((ring.xy + q - map.xy) / map.z, 0., 1.); }`;
const RING_FRAG = `
in vec2 q; in vec3 d; out vec4 o;
void main(){
  float r = length(q), e = (r - d.x) / d.z; if (abs(e) > 2.6) discard;
  float wave = exp(-e * e) * sin(e * 5.2) * d.y;
  o = vec4(q / max(r, .02) * wave, abs(wave), 1.);
}`;

const WATER_FRAG = `
in vec2 p; out vec4 o;
uniform sampler2D mirror, slopes, sunkA, sunkB;
uniform vec3 eye, right, up, fwd, map; uniform vec2 jit; uniform float lens, time, calm, gleam;
uniform vec4 boxA, boxB, openA, openB; uniform vec2 turns;
float rnd(vec2 q){ vec3 v = fract(vec3(q.xyx) * .1031); v += dot(v, v.yzx + 33.33); return fract((v.x + v.y) * v.z); }
vec3 waves(vec2 q){ // value noise with its slope
  vec2 i = floor(q), f = fract(q), u = f * f * (3. - 2. * f), du = 6. * f * (1. - f);
  float a = rnd(i), b = rnd(i + vec2(1., 0.)), c = rnd(i + vec2(0., 1.)), d = rnd(i + 1.), k = a - b - c + d;
  return vec3(du * (vec2(b - a, c - a) + k * u.yx), mix(mix(a, b, u.x), mix(c, d, u.x), u.y));
}
vec3 lin(vec3 c){ return c * c * (.2 + .8 * c); }
vec3 expose(vec3 c){ return -log(1. - min(c, vec3(.975))); }
// A picture lying under the surface, uncovered in a widening circle.
vec4 under(sampler2D s, vec4 box, vec4 open, float turn, vec2 q){
  if (open.w <= 0.) return vec4(0.);
  vec2 d = q - box.xy; float c = cos(turn), n = sin(turn); d = mat2(c, n, -n, c) * d;
  vec2 t = d / box.zw + .5; if (t.x < 0. || t.y < 0. || t.x > 1. || t.y > 1.) return vec4(0.);
  vec2 e = smoothstep(vec2(0.), vec2(.012 * box.w / box.z, .012), t) * smoothstep(vec2(0.), vec2(.012 * box.w / box.z, .012), 1. - t);
  float reach = length(q - open.xy) - open.z, shown = smoothstep(.25, -.35, reach) * e.x * e.y;
  vec4 k = texture(s, t);
  return vec4(expose(lin(k.rgb)) * open.w, k.a) * shown;
}
void main(){
  vec2 s = p + jit - vec2(960., 540.);
  vec3 ray = normalize(fwd * lens + right * s.x - up * s.y);
  if (ray.y > -.0008) { o = vec4(0.); return; }
  float far = eye.y / -ray.y; vec2 at = eye.xz + ray.xz * far;
  float fade = exp(-far * .018), near = 1. / (1. + far * .055);
  vec2 n = (waves(at * .62 + time * vec2(.10, .16)).xy * .55 + waves(at * 1.9 - time * vec2(.22, .13)).xy * .30 + waves(at * 5.3 + time * vec2(.31, -.4)).xy * .11 * near) * .085 * calm;
  vec2 cell = (at - map.xy) / map.z * .5 + .5; vec3 ring = vec3(0.);
  if (cell.x > 0. && cell.y > 0. && cell.x < 1. && cell.y < 1.) { vec2 rim = smoothstep(vec2(0.), vec2(.06), cell) * smoothstep(vec2(0.), vec2(.06), 1. - cell); ring = texture(slopes, cell).xyz * rim.x * rim.y; }
  // Seen through the water, a picture bends with the broad swell of the rings; their fine edges would only tear it.
  vec2 soft = vec2(0.);
  if (openA.w + openB.w > 0.) { for (int i = 0; i < 12; i++) { float a = float(i) * 2.399963, r = sqrt((float(i) + .5) / 12.) * .62; soft += texture(slopes, clamp(cell + vec2(cos(a), sin(a)) * r / map.z * .5, 0., 1.)).xy; } soft /= 12.; }
  vec2 swell = n * .8 + soft * .42;
  n += ring.xy * .34;
  float face = clamp(-ray.y, 0., 1.), shine = mix(.20, 1., pow(1. - face, 2.2));
  // The reflection slides with the slope of the water, further up and down than across, and spreads along the line of sight.
  vec2 side = vec2(dot(n, right.xz), dot(n, normalize(fwd.xz + 1e-4)));
  vec2 base = vec2(.5) + vec2(s.x, -s.y) / vec2(1920., 1080.), slide = vec2(side.x * .20, side.y * .42);
  float spread = mix(.012, .034, 1. - face), start = rnd(p + jit * 317. + time * 61.) - .5;
  vec3 seen = vec3(0.);
  for (int i = 0; i < 8; i++) { float k = (float(i) + start - 3.) / 4.; seen += texture(mirror, base + slide * (1. + k * .35) + vec2(0., k * spread)).rgb; }
  seen /= 8.;
  vec3 col = seen * shine * gleam * fade;
  vec2 bent = at + ray.xz / max(-ray.y, .25) * .35 + swell * 1.55;
  vec4 a = under(sunkA, boxA, openA, turns.x, bent), b = under(sunkB, boxB, openB, turns.y, bent);
  vec3 deep = mix(a.rgb, b.rgb, b.a > 0. ? clamp(b.a, 0., 1.) : 0.);
  col += deep * (1. - .5 * clamp(ring.z, 0., 1.)) + deep * ring.x * .5;
  // Crests catch a little of whatever is above them.
  col += (seen * 1.3 + deep * .5 + .004) * clamp(ring.z, 0., 1.5) * .5;
  o = vec4(col, clamp(max(a.a, b.a), 0., 1.));
}`;

const COPY_FRAG = `in vec2 p; out vec4 o; uniform sampler2D frame; uniform float weight; void main(){ o = texture(frame, vec2(p.x / 1920., 1. - p.y / 1080.)) * weight; }`;
// Only light glows: whatever is marked solid keeps nearly all of its own.
const DOWN_FRAG = `
in vec2 p; out vec4 o; uniform sampler2D frame; uniform vec2 px; uniform float first;
vec3 take(vec2 u){ vec4 c = texture(frame, u); return c.rgb * (1. - .90 * first * clamp(c.a, 0., 1.)); }
void main(){
  vec2 u = vec2(p.x / 1920., 1. - p.y / 1080.); vec3 c = take(u) * 4. + take(u + px * vec2(1., 1.)) + take(u + px * vec2(-1., 1.)) + take(u + px * vec2(1., -1.)) + take(u - px);
  o = vec4(min(c / 8., vec3(60.)), 1.);
}`;
const UP_FRAG = `
in vec2 p; out vec4 o; uniform sampler2D frame; uniform vec2 px; uniform float weight;
void main(){
  vec2 u = vec2(p.x / 1920., 1. - p.y / 1080.); vec3 c = vec3(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture(frame, u + px * vec2(x, y)).rgb * float((2 - abs(x)) * (2 - abs(y)));
  o = vec4(c / 16. * weight, 1.);
}`;
const SHOW_FRAG = `
in vec2 p; out vec4 o; uniform sampler2D sum, glow, words; uniform float seed, bloom, gain, corners;
float rnd(vec2 q){ vec3 v = fract(vec3(q.xyx) * .1031); v += dot(v, v.yzx + 33.33); return fract((v.x + v.y) * v.z); }
void main(){
  vec2 u = vec2(p.x / 1920., 1. - p.y / 1080.);
  vec3 c = texture(sum, u).rgb + texture(glow, u).rgb * bloom;
  vec2 e = (p - vec2(960., 540.)) / vec2(960., 540.); c *= gain * (1. - corners * smoothstep(.5, 1.5, length(e)));
  c = 1. - exp(-c);
  c = c * 1.0 / (.2 + .8 * pow(max(c, 1e-6), vec3(.4))) ; c = pow(max(c, 0.), vec3(.5));
  vec4 w = texture(words, vec2(u.x, 1. - u.y)); c = c * (1. - w.a) + w.rgb;
  float grain = rnd(p + seed) + rnd(p + seed + 41.) - 1.;
  o = vec4(c + grain * (1.6 / 255. + .010 * smoothstep(0., .25, c.g) * (1. - c.g)), 1.);
}`;

interface Buffer { vao: WebGLVertexArrayObject; vbo: WebGLBuffer }

export class Lights {
  readonly gl: WebGL2RenderingContext;
  readonly words: CanvasRenderingContext2D; // small print, over everything
  private programs: Record<'trail' | 'head' | 'panel' | 'throw' | 'ring' | 'water' | 'copy' | 'down' | 'up' | 'show', Program>;
  private scene: Target; private mirror: Target; private sum: Target; private map: Target; private atlas: Target; private glow: Target[];
  private trail: Buffer & { ibo: WebGLBuffer }; private head: Buffer; private spots: Buffer; private rings: Buffer; private empty: WebGLVertexArrayObject;
  private wordsTex: WebGLTexture; private blank: WebGLTexture;
  private verts = new Float32Array(STRANDS * POINTS * 2 * 14);
  private strands = 0; private heads = new Float32Array(512 * 8); private headCount = 0;
  private sheet = new Float32Array(2048 * 8);
  private view: Uniforms = {};
  private eye!: Eye; private axes!: { right: Vec; up: Vec; fwd: Vec };
  private jit = [0, 0];

  constructor(readonly canvas: HTMLCanvasElement, readonly res = 1) {
    canvas.width = Math.round(WIDTH * res); canvas.height = Math.round(HEIGHT * res);
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true })!;
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This film needs float render targets.');
    gl.getExtension('OES_texture_float_linear');
    this.gl = gl;
    this.programs = {
      trail: new Program(gl, TRAIL_VERT, TRAIL_FRAG), head: new Program(gl, HEAD_VERT, HEAD_FRAG), panel: new Program(gl, PANEL_VERT, PANEL_FRAG), throw: new Program(gl, THROW_VERT, THROW_FRAG),
      ring: new Program(gl, RING_VERT, RING_FRAG), water: new Program(gl, FULL_VERT, WATER_FRAG), copy: new Program(gl, FULL_VERT, COPY_FRAG), down: new Program(gl, FULL_VERT, DOWN_FRAG), up: new Program(gl, FULL_VERT, UP_FRAG), show: new Program(gl, FULL_VERT, SHOW_FRAG),
    };
    const w = canvas.width, h = canvas.height;
    this.scene = this.deepTarget(w, h); this.mirror = this.deepTarget(w >> 1, h >> 1); this.sum = createTarget(gl, w, h, true);
    this.map = createTarget(gl, 1024, 1024, true); this.atlas = createTarget(gl, 768, 512, true);
    this.glow = Array.from({ length: 6 }, (_, i) => createTarget(gl, Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)), true));
    const buffer = (stride: number, attrs: [number, number, number][], step: boolean): Buffer => {
      const vao = gl.createVertexArray()!, vbo = gl.createBuffer()!;
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      for (const [at, size, offset] of attrs) { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4); if (step) gl.vertexAttribDivisor(at, 1); }
      return { vao, vbo };
    };
    this.trail = { ...buffer(14, [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 4, 9], [4, 1, 13]], false), ibo: gl.createBuffer()! };
    const index = new Uint32Array(STRANDS * (POINTS - 1) * 6);
    for (let s = 0, k = 0; s < STRANDS; s++) for (let i = 0; i < POINTS - 1; i++) { const a = (s * POINTS + i) * 2; index.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], k); k += 6; }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.trail.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    this.head = buffer(8, [[0, 4, 0], [1, 4, 4]], true);
    this.spots = buffer(8, [[0, 4, 0], [1, 4, 4]], true);
    this.rings = buffer(5, [[0, 4, 0], [1, 1, 4]], true);
    this.empty = gl.createVertexArray()!;
    const overlay = document.createElement('canvas'); overlay.width = w; overlay.height = h;
    this.words = overlay.getContext('2d')!; this.words.scale(res, res);
    const plain = (tw: number, th: number) => {
      const tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, tw, th);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      return tex;
    };
    this.wordsTex = plain(w, h); this.blank = plain(1, 1);
  }

  private deepTarget(width: number, height: number) {
    const { gl } = this, target = createTarget(gl, width, height, true), depth = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    return target;
  }

  // ---------------------------------------------------------------- what is in the frame

  begin() { this.strands = 0; this.headCount = 0; }

  // One trail: `points` holds x, y, z, r, g, b, width for each point, head first. Shorter trails end where they end.
  strand(points: Float32Array, count: number) {
    if (count < 2 || this.strands >= STRANDS) return;
    const { verts } = this;
    let v = this.strands++ * POINTS * 28;
    for (let i = 0; i < POINTS; i++) {
      const at = Math.min(i, count - 1) * 7, before = Math.max(0, Math.min(i, count - 1) - 1) * 7, after = Math.min(Math.min(i, count - 1) + 1, count - 1) * 7, live = i < count ? 1 : 0;
      for (let side = -1; side <= 1; side += 2, v += 14) {
        verts[v] = points[before]; verts[v + 1] = points[before + 1]; verts[v + 2] = points[before + 2];
        verts[v + 3] = points[at]; verts[v + 4] = points[at + 1]; verts[v + 5] = points[at + 2];
        verts[v + 6] = points[after]; verts[v + 7] = points[after + 1]; verts[v + 8] = points[after + 2];
        verts[v + 9] = points[at + 3] * live; verts[v + 10] = points[at + 4] * live; verts[v + 11] = points[at + 5] * live; verts[v + 12] = points[at + 6]; verts[v + 13] = side * live;
      }
    }
  }

  point(x: number, y: number, z: number, size: number, r: number, g: number, b: number, strength: number) {
    this.heads.set([x, y, z, size, r, g, b, strength], this.headCount++ * 8);
  }

  private aim(eye: Eye) {
    const fwd = unit(sub(eye.look, eye.pos));
    // Looking straight down there is no level to hold, so on the way there the picture turns, a little at a time, until its top is at -z.
    const tilt = Math.min(1, Math.max(0, (Math.acos(Math.min(1, Math.abs(fwd[1]))) - 0.03) / 0.57)), turn = Math.atan2(fwd[0], -fwd[2]) * tilt * tilt * (3 - 2 * tilt), level: Vec = [Math.cos(turn), 0, Math.sin(turn)];
    let right = unit(add(level, fwd, -dot(level, fwd))), up = cross(right, fwd);
    if (eye.roll) { const c = Math.cos(eye.roll), s = Math.sin(eye.roll), r = right; right = add([r[0] * c, r[1] * c, r[2] * c], up, s); up = add([up[0] * c, up[1] * c, up[2] * c], r, -s); }
    this.eye = eye; this.axes = { right, up, fwd };
  }

  // The same camera for the scene and for its reflection, which is the scene upside down under the water.
  private look(flip: number) {
    const { eye } = this, { right, up, fwd } = this.axes, a = eye.lens / 960, b = eye.lens / 540, near = 0.08, far = 260, p = eye.pos;
    const [jx, jy] = this.jit;
    const row = (v: Vec, k: number) => [v[0] * k, v[1] * k, v[2] * k, -dot(v, p) * k];
    const x = row(right, a), y = row(up, b), w = row(fwd, 1), zk = (far + near) / (far - near), z0 = -2 * far * near / (far - near);
    const m = new Float32Array(16);
    for (let i = 0; i < 4; i++) { m[i * 4] = x[i] - jx / 960 * w[i]; m[i * 4 + 1] = y[i] + jy / 540 * w[i]; m[i * 4 + 2] = w[i] * zk + (i === 3 ? z0 : 0); m[i * 4 + 3] = w[i]; }
    this.view = { view: m, eye: p, fwd, dof: [eye.focus, eye.blur], lens: eye.lens, res: this.res, flip };
  }

  private things(flip: number, panels: Panel[]) {
    const { gl } = this;
    this.look(flip);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.empty);
    const { fwd } = this.axes, deep = (q: Panel) => dot(sub([q.at[0], q.at[1] * flip, q.at[2]], this.eye.pos), fwd);
    const sorted = panels.map((q, i) => ({ q, i, z: deep(q) })).sort((a, b) => b.z - a.z);
    const paint = ({ q, i }: { q: Panel; i: number }, least: number) => {
      this.programs.panel.use({
        ...this.view, at: q.at, right: q.right, up: q.up, size: [q.w, q.h], uv: q.uv, art: { tex: q.tex, unit: 0 }, other: { tex: q.next ?? this.blank, unit: 1 }, mask: { tex: this.atlas.tex, unit: 2 },
        cell: [(i % 8) / 8, Math.floor(i / 8) / 8, 1 / 8, 1 / 8], tint: q.tint, kind: q.kind === 'glow' ? 2 : q.kind === 'letter' ? 1 : 0, show: q.show, lit: q.clear || i >= 64 ? 0 : q.lit, alpha: q.alpha, corner: q.corner,
        second: q.next ? 1 : 0, spread: q.spread ?? [0, 0, 0], least,
      });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    // Painted from back to front, then marked in the depth buffer only where they are truly solid, so letters that touch leave no seam.
    gl.depthMask(false); sorted.forEach(q => paint(q, 0.004));
    gl.depthMask(true); gl.colorMask(false, false, false, false); sorted.filter(({ q }) => !q.clear && q.alpha > 0.5).forEach(q => paint(q, 0.5)); gl.colorMask(true, true, true, true);
    gl.depthMask(false); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    if (this.strands) { gl.bindVertexArray(this.trail.vao); this.programs.trail.use(this.view); gl.drawElements(gl.TRIANGLES, this.strands * (POINTS - 1) * 6, gl.UNSIGNED_INT, 0); }
    if (this.headCount) { gl.bindVertexArray(this.head.vao); this.programs.head.use(this.view); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.headCount); }
    gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
  }

  // Splats every light onto the panels it is near.
  private throwLight(panels: Panel[]) {
    const { gl, heads, sheet } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.atlas.fbo); gl.clearColor(0, 0, 0, 0); gl.viewport(0, 0, this.atlas.width, this.atlas.height); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.spots.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.spots.vbo);
    panels.slice(0, 64).forEach((q, i) => {
      if (q.clear || q.lit <= 0 || q.kind === 'glow') return;
      const facing = cross(q.right, q.up); let n = 0;
      for (let k = 0; k < this.headCount; k++) {
        const j = k * 8, strength = heads[j + 7]; if (strength <= 0) continue;
        const dx = heads[j] - q.at[0], dy = heads[j + 1] - q.at[1], dz = heads[j + 2] - q.at[2];
        const away = Math.abs(dx * facing[0] + dy * facing[1] + dz * facing[2]), reach = 0.7 + away * 1.7;
        const u = (dx * q.right[0] + dy * q.right[1] + dz * q.right[2]) / (q.w / 2), v = (dx * q.up[0] + dy * q.up[1] + dz * q.up[2]) / (q.h / 2), ru = reach / (q.w / 2), rv = reach / (q.h / 2);
        if (Math.abs(u) > 1 + ru || Math.abs(v) > 1 + rv) continue;
        const force = strength * 0.11 / (0.25 + away * away * 0.55);
        if (force < 0.002) continue;
        sheet.set([u, v, ru, rv, heads[j + 4] * force, heads[j + 5] * force, heads[j + 6] * force, 1], n++ * 8);
      }
      if (!n) return;
      gl.viewport((i % 8) * 96, Math.floor(i / 8) * 64, 96, 64);
      gl.bufferData(gl.ARRAY_BUFFER, sheet.subarray(0, n * 8), gl.STREAM_DRAW);
      gl.enable(gl.SCISSOR_TEST); gl.scissor((i % 8) * 96, Math.floor(i / 8) * 64, 96, 64);
      this.programs.throw.use({}); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.disable(gl.SCISSOR_TEST);
    });
  }

  private ripple(rings: Ring[], map: Vec) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.map.fbo); gl.viewport(0, 0, this.map.width, this.map.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (!rings.length) return;
    const data = new Float32Array(rings.length * 5);
    rings.forEach((r, i) => data.set([r.x, r.z, r.r, r.force, r.width], i * 5));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.rings.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.rings.vbo); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    this.programs.ring.use({ map }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, rings.length);
  }

  private pass(program: Program, to: Target | null, uniforms: Uniforms) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fbo ?? null); gl.viewport(0, 0, to?.width ?? this.canvas.width, to?.height ?? this.canvas.height);
    program.use(uniforms); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---------------------------------------------------------------- one frame

  frame(o: { moments: { eye: Eye; panels: Panel[] }[]; rings: Ring[]; map: Vec; sunk: [Sunk | null, Sunk | null]; time: number; calm: number; gleam: number; bloom: number; gain: number; corners: number; seed: number }) {
    const { gl } = this, { moments } = o;
    this.ripple(o.rings, o.map);
    this.throwLight(moments[moments.length >> 1].panels);
    if (this.strands) { gl.bindBuffer(gl.ARRAY_BUFFER, this.trail.vbo); gl.bufferData(gl.ARRAY_BUFFER, this.verts.subarray(0, this.strands * POINTS * 28), gl.STREAM_DRAW); }
    if (this.headCount) { gl.bindBuffer(gl.ARRAY_BUFFER, this.head.vbo); gl.bufferData(gl.ARRAY_BUFFER, this.heads.subarray(0, this.headCount * 8), gl.STREAM_DRAW); }
    gl.bindVertexArray(this.trail.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.trail.ibo);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sum.fbo); gl.viewport(0, 0, this.sum.width, this.sum.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const boxes = (q: Sunk | null) => q ? [q.x, q.z, q.w, q.h] : [0, 0, 1, 1], opens = (q: Sunk | null) => q ? [q.cx, q.cz, q.radius, q.show] : [0, 0, 0, 0];
    moments.forEach(({ eye, panels }, i) => {
      this.jit = [((0.5 + i * 0.7548776662) % 1 - 0.5) / this.res, ((0.5 + i * 0.5698402910) % 1 - 0.5) / this.res];
      this.aim(eye);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirror.fbo); gl.viewport(0, 0, this.mirror.width, this.mirror.height); gl.clearColor(0, 0, 0, 1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.things(-1, panels);
      gl.disable(gl.BLEND);
      const { right, up, fwd } = this.axes;
      this.pass(this.programs.water, this.scene, {
        mirror: { tex: this.mirror.tex, unit: 0 }, slopes: { tex: this.map.tex, unit: 1 }, sunkA: { tex: o.sunk[0]?.tex ?? this.blank, unit: 2 }, sunkB: { tex: o.sunk[1]?.tex ?? this.blank, unit: 3 },
        eye: eye.pos, right, up, fwd, map: o.map, jit: this.jit, lens: eye.lens, time: o.time, calm: o.calm, gleam: o.gleam, boxA: boxes(o.sunk[0]), boxB: boxes(o.sunk[1]), openA: opens(o.sunk[0]), openB: opens(o.sunk[1]), turns: [o.sunk[0]?.turn ?? 0, o.sunk[1]?.turn ?? 0],
      });
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.things(1, panels);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      this.pass(this.programs.copy, this.sum, { frame: { tex: this.scene.tex, unit: 0 }, weight: 1 / moments.length });
    });

    gl.disable(gl.BLEND);
    this.glow.forEach((to, i) => { const from = i ? this.glow[i - 1] : this.sum; this.pass(this.programs.down, to, { frame: { tex: from.tex, unit: 0 }, px: [1 / from.width, 1 / from.height], first: i ? 0 : 1 }); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.glow.length - 1; i > 0; i--) this.pass(this.programs.up, this.glow[i - 1], { frame: { tex: this.glow[i].tex, unit: 0 }, px: [1 / this.glow[i].width, 1 / this.glow[i].height], weight: 0.9 });
    gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, this.wordsTex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.words.canvas);
    this.pass(this.programs.show, null, { sum: { tex: this.sum.tex, unit: 0 }, glow: { tex: this.glow[0].tex, unit: 1 }, words: { tex: this.wordsTex, unit: 2 }, seed: o.seed, bloom: o.bloom, gain: o.gain, corners: o.corners });
    gl.finish();
  }

  // Where a point in the world lands on the screen, for the small print that follows things.
  onScreen(eye: Eye, p: Vec): [number, number, number] {
    this.aim(eye); const d = sub(p, eye.pos), w = dot(d, this.axes.fwd);
    return [960 + dot(d, this.axes.right) / w * eye.lens, 540 - dot(d, this.axes.up) / w * eye.lens, w];
  }
}
