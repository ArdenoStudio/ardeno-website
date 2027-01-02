// The loom: everything needed to draw yarn, woven cloth and the few solid things around them. Cloth is resolved thread by thread, so the
// same shader holds from a single crossing filling the screen to a photograph woven from a hundred thousand of them.
import { ADD_FRAG, FULL_VERT, LAYER_FRAG, RECT_FRAG } from '../film/shaders';
import { Program, createTarget, type Target, type Uniforms } from '../film/gl';

export type Vec = [number, number, number];
export const WIDTH = 1920, HEIGHT = 1080;

const MESH_VERT = `
layout(location=0) in vec4 pos; layout(location=1) in vec3 normal; layout(location=2) in vec3 along; layout(location=3) in vec4 data; layout(location=4) in vec4 tint;
out vec3 n, w; out vec4 d, c;
void main(){ n = normal; w = along; d = data; c = tint; gl_Position = pos; }`;

const LIGHT = `
const vec3 L = vec3(-.42, -.62, .66), V = vec3(0., 0., 1.);
float rnd(float x){ return fract(sin(x * 127.1 + 11.7) * 43758.5453); }
float rnd2(vec2 q){ vec3 v = fract(vec3(q.xyx) * .1031); v += dot(v, v.yzx + 33.33); return fract((v.x + v.y) * v.z); }
float noise(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(rnd2(i), rnd2(i + vec2(1., 0.)), f.x), mix(rnd2(i + vec2(0., 1.)), rnd2(i + 1.), f.x), f.y); }
// Light on a thread: soft on the round of it, and a long highlight that runs along its length, as it does on silk.
float body(vec3 n){ float k = .5 + .5 * dot(n, normalize(L)); return .30 + .90 * k * k; }
// Bright dye pales towards white instead of changing hue when the light is strong.
vec3 keep(vec3 c){ float m = max(max(c.r, c.g), max(c.b, 1e-4)), over = max(0., m - .90); vec3 d = c * (m > .90 ? (.90 + .10 * (1. - exp(-over * 6.))) / m : 1.); return mix(d, vec3(max(max(d.r, d.g), d.b)), .20 * (1. - exp(-over * 1.6))); }
float sheen(vec3 t, float tight){ float h = dot(t, normalize(normalize(L) + V)); return pow(max(0., 1. - h * h), tight); }
`;

// Yarn. d: across (-1..1 is the body), along in thread widths, width in pixels, alpha. Two plies twisted together, with loose fibres up close.
const YARN_FRAG = `
in vec3 n, w; in vec4 d, c; out vec4 o;
uniform float silk;
${LIGHT}
// One loose fibre: it leaves the thread, bows out and comes back.
float hair(vec2 q, float side, float k){
  float cell = floor(q.y * 2.6) + k, seed = cell * 7.3 + side * 31.;
  float from = (cell + rnd(seed)) / 2.6, run = .5 + 1.3 * rnd(seed + 1.), u = (q.y - from) / run;
  if (u < 0. || u > 1. || rnd(seed + 5.) < .25) return 0.;
  float rise = (.05 + .24 * rnd(seed + 2.)) * sin(3.1416 * pow(u, .7 + rnd(seed + 3.))) + .03 * sin(u * 19. + seed);
  return smoothstep(.011, .003, abs(abs(q.x) - .97 - rise)) * (.35 + .5 * rnd(seed + 4.));
}
void main(){
  vec3 t = normalize(w), b = normalize(cross(V, t));
  float px = d.z * .5, near = smoothstep(5., 26., d.z), close = smoothstep(50., 200., d.z);
  // Three strands laid round each other; the fibres of each run a little against the lay.
  float lay = d.y * .80 + asin(clamp(d.x, -1., 1.)) * .40, ply = fract(lay), q = ply * 2. - 1., ridge = sqrt(max(0., 1. - q * q)), id = floor(lay);
  float bulge = 1. + .06 * near * (ridge - .6), a = d.x / bulge, e = abs(a), z = sqrt(max(0., 1. - e * e));
  float run = d.y * .9 - q * .5, fine = noise(vec2(q * 11. + run * 1.6 + id * 9., run * .55)), finer = noise(vec2(q * 34. + run * 3.2 + id * 5., run * 1.1));
  float strand = fine * .55 + finer * .45;
  vec3 m = normalize(b * a + V * (z + .06) + normalize(t - b * .5) * q * -.62 * near + b * (strand - .5) * .9 * close);
  float crease = mix(1., .34 + .66 * smoothstep(0., .62, ridge), near);
  float lit = body(m) * crease * (1. - .42 * smoothstep(.45, 1., e));
  vec3 grain = normalize(t + b * .42 * near);
  vec3 col = c.rgb * lit * mix(1., .70 + .60 * strand, close);
  col += (c.rgb * .85 + .07) * sheen(normalize(grain + V * (strand - .5) * .3 * close), 20.) * z * silk * (.45 + .55 * ridge * near) * mix(1., .35 + 1.3 * finer, close);
  float cover = clamp((1. - e) * px + .5, 0., 1.), loose = 0.;
  if (close > 0. && e > .9) { vec2 h = vec2(d.x, d.y); float sd = sign(d.x); loose = (hair(h, sd, 0.) + hair(h, sd, -1.) + hair(h, sd, -2.) + hair(h, sd, -3.)) * close * .8; }
  float alpha = max(cover, min(loose, 1.));
  if (cover < 1.) col = mix(c.rgb * 1.05 + .05, col, cover / max(alpha, .001));
  alpha *= d.w * c.a;
  o = vec4(clamp(keep(col), 0., 1.) * alpha, alpha);
}`;

// Cloth. d: position in threads (warp across, picks down), light, alpha. The art gives each crossing its colour; the structure decides which
// thread lies on top there.
const CLOTH_FRAG = `
in vec3 n, w; in vec4 d, c; out vec4 o;
uniform sampler2D art; uniform vec2 cells, pass; uniform float structure, woven, silk, fell, gloss, tile, blur; uniform vec4 warp;
${LIGHT}
void main(){
  vec2 q = d.xy, g = fwidth(q);
  float foot = max(g.x, g.y);
  // Nothing exists past the pick being laid, and that pick only as far as the shuttle has carried it.
  float edge = clamp((fell - q.y) / max(g.y, 1e-4) + .5, 0., 1.);
  if (edge <= 0.) discard;
  if (pass.x < pass.y && floor(q.y) >= floor(fell - .001) && (q.x < pass.x || q.x > pass.y)) discard;
  vec2 cell = floor(q), f = q - cell;
  vec2 at = tile > .5 ? mod(cell, cells) : clamp(cell, vec2(0.), cells - 1.);
  vec4 soft = blur > 0. ? textureLod(art, q / cells, blur) : texture(art, tile > .5 ? fract(q / cells) : q / cells);
  vec4 hard = textureLod(art, (at + .5) / cells, max(0., log2(float(textureSize(art, 0).x) / cells.x)));
  vec3 T = normalize(w), N = normalize(n);
  if (N.z < 0.) N = -N;
  vec3 B = normalize(cross(N, T));
  if (B.y < 0.) B = -B;

  // Plain weave, twill, or herringbone (a twill that turns back on itself every twelve threads).
  bool up; float a, run = 1.;
  if (structure < .5) { up = mod(cell.x + cell.y, 2.) < .5; a = up ? f.y : f.x; }
  else {
    float turn = structure < 1.5 ? 0. : step(12., mod(cell.x, 24.)), x = turn > .5 ? 23. - mod(cell.x, 24.) : (structure < 1.5 ? cell.x : mod(cell.x, 24.));
    float s = mod(x + cell.y, 4.);
    up = s < 1.5; run = 2.;
    a = up ? (s + f.y) * .5 : (s - 2. + (turn > .5 ? 1. - f.x : f.x)) * .5;
  }
  a = a * 2. - 1.;
  float across = (up ? f.x : f.y) * 2. - 1., e = abs(across) / .95, z = sqrt(max(0., 1. - e * e));
  vec3 t = up ? B : T, s = up ? T : B;
  float dive = a * a * a, id = up ? cell.x : cell.y + 371.;
  float macro = smoothstep(.10, .02, foot), micro = smoothstep(.022, .006, foot);
  float turn = a * run * .8 + across * .4 + rnd(id), ply = fract(turn), ridge = 1. - pow(abs(ply * 2. - 1.), 2.5);
  float strand = noise(vec2(turn * 24. + id, (up ? q.y : q.x) * 1.4 + across * 2.));
  vec3 m = normalize(N * (.30 + z) + s * across * .85 + t * dive * .95 - t * (ply - .5) * .8 * macro + s * (strand - .5) * .5 * micro);
  vec3 base = hard.a > .02 ? hard.rgb / hard.a : soft.rgb / max(soft.a, .001);
  base = mix(base, up ? warp.rgb : base, warp.a);
  base *= (up ? 1.05 : .94) * (.92 + .16 * rnd(id));
  float lit = body(m) * (1. - .55 * pow(abs(a), 5.)) * mix(1., .6 + .4 * smoothstep(0., .4, ridge), macro) * mix(1., .84 + .32 * strand, micro);
  vec3 near = base * lit * 1.05 + (base * .5 + .16) * sheen(normalize(t + N * dive * .5), 22.) * z * silk;
  near = mix(near, base * .16, smoothstep(.94, 1.03, e));

  // Further off the threads melt into cloth: its colour, the light on its folds, and the turn of colour in shot silk.
  vec3 far = soft.rgb / max(soft.a, .001);
  float lean = clamp(.5 + 1.3 * dot(N, T), 0., 1.);
  far = mix(far, mix(far, warp.rgb, lean), warp.a);
  float fold = body(N);
  vec3 wide = far * fold + (far * .5 + .12) * (sheen(T, 14.) + sheen(B, 14.)) * .5 * silk * smoothstep(.0, .25, 1. - N.z);
  vec3 cloth = mix(near * mix(1., fold, .6), wide, smoothstep(.34, .85, foot));
  vec3 plain = far * mix(1., fold, .85) + gloss * pow(max(0., dot(N, normalize(normalize(L) + V))), 60.);
  vec3 col = mix(plain, cloth, woven) * d.z;
  col = mix(col, c.rgb, c.a);
  float alpha = mix(soft.a, 1., tile) * d.w * edge;
  o = vec4(clamp(woven > 0. ? mix(col, keep(col), woven) : col, 0., 1.) * alpha, alpha);
}`;

// Solid things: the shuttle, the reed. d: gloss, kind, and a place on the object for grain and detail.
const SOLID_FRAG = `
in vec3 n, w; in vec4 d, c; out vec4 o;
${LIGHT}
void main(){
  vec3 N = normalize(n), base = c.rgb; if (N.z < 0.) N = -N;
  float gloss = d.x;
  if (d.y > .5 && d.y < 1.5) {
    // The shuttle: d.zw is along (-1..1) and around. Metal tips, a grained body, and the bobbin sitting in its well.
    float x = d.z, r = d.w, well = smoothstep(.02, 0., max(abs(x) - .44, abs(r) - .62));
    base *= .72 + .5 * noise(vec2(x * 7., r * 16. + noise(vec2(x * 3., r)) * 3.));
    float tip = smoothstep(.80, .82, abs(x));
    base = mix(base, vec3(.80, .78, .74), tip); gloss = mix(gloss, 1., tip);
    float bobbin = smoothstep(.02, 0., max(abs(x) - .37 + abs(r) * .12, abs(r) - .40));
    vec3 inside = mix(vec3(.10, .06, .04), w, bobbin * (.62 + .38 * sin(x * 210. + r * 9.)) * sqrt(max(0., 1. - r * r * 5.5)) * 1.1);
    base = mix(base, inside, well); gloss *= 1. - .8 * well;
  }
  if (d.y > 1.5) { float g = noise(vec2(d.z * 1.6, d.w * 22. + noise(vec2(d.z * .8, d.w * 2.)) * 5.)) * .6 + .4 * noise(vec2(d.z * 9., d.w * 90.)); base *= .66 + .62 * g; gloss *= .6 + .6 * g; }
  float k = body(N);
  vec3 col = base * k + gloss * pow(max(0., dot(N, normalize(normalize(L) + V))), 38.) * .8;
  o = vec4(clamp(col, 0., 1.) * c.a, c.a);
}`;

// The averaged frame, with a slow fall of light to the corners and a breath of grain.
const SHOW_FRAG = `
in vec2 p; out vec4 o; uniform sampler2D sum; uniform float seed, corners;
float rnd(vec2 q){ vec3 v = fract(vec3(q.xyx) * .1031); v += dot(v, v.yzx + 33.33); return fract((v.x + v.y) * v.z); }
void main(){
  vec4 s = texture(sum, vec2(p.x / 1920., 1. - p.y / 1080.));
  vec3 c = s.rgb / s.a;
  vec2 q = (p - vec2(960., 540.)) / vec2(960., 540.);
  c *= 1. - corners * smoothstep(.35, 1.9, dot(q, q));
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float g = rnd(gl_FragCoord.xy + seed * 17.13) + rnd(gl_FragCoord.xy + 91.7 + seed * 5.7) - 1.;
  o = vec4(c + g * 1.4 / 255., 1.);
}`;

export const rgb = (hex: string): Vec => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as Vec;
export const mixRgb = (a: Vec, b: Vec, p: number): Vec => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p, a[2] + (b[2] - a[2]) * p];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const STRIDE = 18;

// Triangles gathered for one draw.
class Batch {
  data = new Float32Array(1 << 20);
  index = new Uint32Array(1 << 18);
  vertices = 0;
  count = 0;
  reset() { this.vertices = 0; this.count = 0; }
  room(vertices: number, indices: number) {
    while ((this.vertices + vertices) * STRIDE > this.data.length) { const next = new Float32Array(this.data.length * 2); next.set(this.data); this.data = next; }
    while (this.count + indices > this.index.length) { const next = new Uint32Array(this.index.length * 2); next.set(this.index); this.index = next; }
  }
}

export interface Camera { eye: Vec; m: [Vec, Vec, Vec]; f: number }
export interface Cloth {
  art: WebGLTexture; cells: [number, number]; structure?: number; woven?: number; silk?: number; warp?: [number, number, number, number]; fell?: number; pass?: [number, number];
  gloss?: number; tile?: boolean; blur?: number; tint?: [number, number, number, number]; light?: number; alpha?: number;
}
export interface Yarn { points: Vec[]; width: number; colour: Vec; alpha?: number; run?: number }

export class Loom {
  readonly gl: WebGL2RenderingContext;
  readonly ink: CanvasRenderingContext2D;
  camera!: Camera;
  jit = [0, 0];
  private programs: Record<'yarn' | 'cloth' | 'solid' | 'rect' | 'layer' | 'add' | 'show', Program>;
  private scene: Target;
  private sum: Target;
  private inkTexture: WebGLTexture;
  private empty: WebGLVertexArrayObject;
  private vao: WebGLVertexArrayObject;
  private vertexBuffer: WebGLBuffer;
  private indexBuffer: WebGLBuffer;
  private batch = new Batch();

  constructor(readonly canvas: HTMLCanvasElement, readonly res = 1) {
    canvas.width = WIDTH * res; canvas.height = HEIGHT * res;
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('The film needs WebGL 2');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('The film needs float render targets');
    this.gl = gl;
    const mesh = (fragment: string) => new Program(gl, MESH_VERT, fragment), full = (fragment: string) => new Program(gl, FULL_VERT, fragment);
    this.programs = { yarn: mesh(YARN_FRAG), cloth: mesh(CLOTH_FRAG), solid: mesh(SOLID_FRAG), rect: full(RECT_FRAG), layer: full(LAYER_FRAG), add: full(ADD_FRAG), show: full(SHOW_FRAG) };
    this.scene = createTarget(gl, canvas.width, canvas.height, false);
    const depth = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, canvas.width, canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    this.sum = createTarget(gl, canvas.width, canvas.height, true);

    const inkCanvas = document.createElement('canvas');
    inkCanvas.width = canvas.width; inkCanvas.height = canvas.height;
    this.ink = inkCanvas.getContext('2d', { willReadFrequently: true })!;
    this.inkTexture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.inkTexture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, canvas.width, canvas.height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.empty = gl.createVertexArray()!;
    this.vao = gl.createVertexArray()!;
    this.vertexBuffer = gl.createBuffer()!;
    this.indexBuffer = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    let offset = 0;
    [4, 3, 3, 4, 4].forEach((size, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, offset); offset += size * 4; });
    gl.bindVertexArray(null);
    this.front();
  }

  // ------------------------------------------------------------------------------------------------ the frame

  expose(frame: number, fps: number, samples: number, last: number, draw: (t: number) => void, corners: number) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sum.fbo);
    gl.viewport(0, 0, this.sum.width, this.sum.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (let i = 0; i < samples; i++) {
      const t = Math.min(last, Math.max(0, (frame + ((i + 0.5) / samples - 0.5) * 0.56) / fps));
      this.jit = samples > 1 ? [((0.5 + i * 0.7548776662) % 1 - 0.5) / this.res, ((0.5 + i * 0.5698402910) % 1 - 0.5) / this.res] : [0, 0];
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
      gl.viewport(0, 0, this.scene.width, this.scene.height);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.front();
      draw(t);
      this.deep(false);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sum.fbo);
      gl.blendFunc(gl.ONE, gl.ONE);
      this.pass('add', { frame: { tex: this.scene.tex, unit: 0 }, weight: 1 / samples });
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.pass('show', { sum: { tex: this.sum.tex, unit: 0 }, seed: frame % 97, corners });
    gl.finish();
  }

  private pass(name: 'rect' | 'layer' | 'add' | 'show', uniforms: Uniforms) {
    this.programs[name].use({ ...uniforms, jit: this.jit, res: this.res });
    this.gl.bindVertexArray(this.empty);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  fill(colour: Vec) { this.gl.clearColor(colour[0], colour[1], colour[2], 1); this.gl.clear(this.gl.COLOR_BUFFER_BIT); }
  deep(on: boolean) { const { gl } = this; if (on) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); } else gl.disable(gl.DEPTH_TEST); }
  shade(x: number, y: number, w: number, h: number, blur: number, alpha: number, colour: Vec = [0, 0, 0], radius = 0) {
    this.pass('rect', { rect: [x, y, w, h], color: [...colour, alpha], radius, blur, from: -100 });
  }

  begin() {
    const c = this.ink;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(this.res, 0, 0, this.res, -this.jit[0] * this.res, -this.jit[1] * this.res);
    c.globalAlpha = 1;
    return c;
  }
  lay() {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.inkTexture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.ink.canvas);
    this.pass('layer', { layer: { tex: this.inkTexture, unit: 0 } });
  }

  // Only draw between two heights of the picture; with none given, everywhere again.
  window(top?: number, bottom = HEIGHT) {
    const { gl, res } = this;
    if (top === undefined) { gl.disable(gl.SCISSOR_TEST); return; }
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, Math.round((HEIGHT - bottom) * res), WIDTH * res, Math.max(0, Math.round((bottom - top) * res)));
  }

  // ------------------------------------------------------------------------------------------------ the camera

  // The world is measured in film pixels with y down and z towards the viewer; seen from the front, z = 0 is the picture itself.
  front(f = 1600) { this.camera = { eye: [WIDTH / 2, HEIGHT / 2, f], m: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], f }; }

  // Looking at `target` from `distance` away in the direction `back`, with `up` pointing up the picture.
  look(target: Vec, back: Vec, distance: number, up: Vec, f = 1600) {
    const z = unit(back), x = unit(cross([-up[0], -up[1], -up[2]], z));
    this.camera = { eye: [target[0] + z[0] * distance, target[1] + z[1] * distance, target[2] + z[2] * distance], m: [x, cross(z, x), z], f };
  }
  turn(v: Vec): Vec { const { m } = this.camera; return [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]]; }
  see(p: Vec): Vec { return this.turn(sub(p, this.camera.eye)); }

  private put(at: number, seen: Vec, normal: Vec, along: Vec, a: number, b: number, c: number, d: number, tint: ArrayLike<number>) {
    const { data } = this.batch, i = at * STRIDE, depth = -seen[2], { f } = this.camera, n = 12, far = 40000;
    data[i] = (f * seen[0] - this.jit[0] * depth) / (WIDTH / 2);
    data[i + 1] = -(f * seen[1] - this.jit[1] * depth) / (HEIGHT / 2);
    data[i + 2] = ((far + n) * depth - 2 * far * n) / (far - n);
    data[i + 3] = depth;
    data[i + 4] = normal[0]; data[i + 5] = normal[1]; data[i + 6] = normal[2];
    data[i + 7] = along[0]; data[i + 8] = along[1]; data[i + 9] = along[2];
    data[i + 10] = a; data[i + 11] = b; data[i + 12] = c; data[i + 13] = d;
    data[i + 14] = tint[0]; data[i + 15] = tint[1]; data[i + 16] = tint[2]; data[i + 17] = tint[3];
  }

  private send(program: Program, uniforms: Uniforms) {
    const { gl, batch } = this;
    if (!batch.count) return;
    program.use(uniforms);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.vertices * STRIDE), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, batch.index.subarray(0, batch.count), gl.DYNAMIC_DRAW);
    gl.drawElements(gl.TRIANGLES, batch.count, gl.UNSIGNED_INT, 0);
    batch.reset();
  }

  // A surface from a function of (u, v): its light comes from its own shape.
  private surface(shape: (u: number, v: number) => Vec, nu: number, nv: number, fillIn: (u: number, v: number) => readonly [number, number, number, number], tint: ArrayLike<number>, along?: Vec) {
    const { batch } = this, W = nu + 1, points: Vec[] = new Array(W * (nv + 1));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) points[j * W + i] = this.see(shape(i / nu, j / nv));
    batch.room(points.length, nu * nv * 6);
    const first = batch.vertices;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const du = sub(points[j * W + Math.min(nu, i + 1)], points[j * W + Math.max(0, i - 1)]), dv = sub(points[Math.min(nv, j + 1) * W + i], points[Math.max(0, j - 1) * W + i]);
      const [a, b, c, d] = fillIn(i / nu, j / nv);
      this.put(first + j * W + i, points[j * W + i], unit(cross(du, dv)), along ?? unit(du), a, b, c, d, tint);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = first + j * W + i;
      batch.index.set([p, p + 1, p + W, p + 1, p + W + 1, p + W], batch.count);
      batch.count += 6;
    }
    batch.vertices += points.length;
  }

  // ------------------------------------------------------------------------------------------------ the materials

  cloth(shape: (u: number, v: number) => Vec, detail: [number, number], picks: [number, number, number, number], options: Cloth) {
    const { art, cells, structure = 1, woven = 1, silk = 0.5, warp = [0, 0, 0, 0], fell = 1e6, pass = [1, 0], gloss = 0, tile = false, blur = 0, tint = [0, 0, 0, 0], light = 1, alpha = 1 } = options;
    const [x0, y0, x1, y1] = picks;
    this.surface(shape, detail[0], detail[1], (u, v) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, light, alpha], tint);
    this.send(this.programs.cloth, { art: { tex: art, unit: 0 }, cells, structure, woven, silk, warp, fell, pass, gloss, tile: tile ? 1 : 0, blur });
  }

  // A flat piece of cloth facing the viewer, given as x, y, width and height.
  flat(rect: [number, number, number, number], picks: [number, number, number, number], options: Cloth, z = 0) {
    this.cloth((u, v) => [rect[0] + rect[2] * u, rect[1] + rect[3] * v, z], [1, 1], picks, options);
  }

  yarns(list: Yarn[], silk = 0.6) {
    const { batch, camera } = this;
    for (const { points, width, colour, alpha = 1, run = 0 } of list) {
      const n = points.length;
      batch.room(n * 2, (n - 1) * 6);
      const first = batch.vertices, seen = points.map(p => this.see(p));
      let length = run;
      for (let i = 0; i < n; i++) {
        const before = seen[Math.max(0, i - 1)], after = seen[Math.min(n - 1, i + 1)], t = unit(sub(after, before)), depth = Math.max(1, -seen[i][2]);
        if (i) length += Math.hypot(...sub(points[i], points[i - 1])) / width;
        const px = width * camera.f / depth, seenPx = Math.max(px, 1.15), out = 1 + 1 / seenPx + (px > 60 ? 0.34 : 0), half = seenPx / 2 * depth / camera.f;
        const side = unit(cross([0, 0, 1], t)), fade = alpha * Math.min(1, px / 1.15);
        for (const s of [-1, 1]) this.put(first + i * 2 + (s > 0 ? 1 : 0), [seen[i][0] + side[0] * s * half * out, seen[i][1] + side[1] * s * half * out, seen[i][2]], [0, 0, 1], t, s * out, length, px, fade, [...colour, 1]);
        if (i) { const p = first + i * 2 - 2; batch.index.set([p, p + 1, p + 2, p + 1, p + 3, p + 2], batch.count); batch.count += 6; }
      }
      batch.vertices += n * 2;
    }
    this.send(this.programs.yarn, { silk });
  }

  // A rounded wooden beam lying along x.
  beam(x0: number, x1: number, y: number, z: number, half: [number, number], colour: Vec) {
    const round = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.5);
    this.surface((u, v) => { const a = v * Math.PI * 2; return [x0 + (x1 - x0) * u, y + round(Math.sin(a)) * half[0], z + round(Math.cos(a)) * half[1]]; }, 2, 28, (u, v) => [0.4, 2, u * (x1 - x0) / 400, v * 6], [...colour, 1]);
    this.send(this.programs.solid, {});
  }

  // The shuttle, lying along x with its well facing up out of the cloth.
  shuttle(at: Vec, length: number, thread: Vec, lean = 0) {
    const R = length * 0.105, c = Math.cos(lean), s = Math.sin(lean);
    this.surface((u, v) => {
      const x = u * 2 - 1, a = v * Math.PI * 2, r = R * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 2.3)), 0.72) + 0.4;
      const lx = x * length / 2, ly = Math.sin(a) * r, lz = Math.cos(a) * r * 0.72;
      return [at[0] + lx * c - ly * s, at[1] + lx * s + ly * c, at[2] + lz];
    }, 44, 22, (u, v) => { const a = v > 0.5 ? v - 1 : v; return [0.5, 1, u * 2 - 1, a * 4]; }, [0.62, 0.34, 0.17, 1], thread);
    this.send(this.programs.solid, {});
  }
}
