// Lettering as shapes. Every letter becomes a distance field, which stage.ts cuts out of solid gold. The mascots go through the same first step
// and are then blown up like cushions, so flat pictures of felt ornaments become things that can turn.

export const FACES = { serif: '600 1000px FilmCormorant', italic: 'italic 500 1000px FilmCormorant', figures: '700 1000px FilmPlayfair' };
export type Face = keyof typeof FACES;
const ABOVE = 0.95, BELOW = 0.32, PAD = 0.1;

export interface Cell { uv: number[]; w: number; h: number; oy: number } // The picture's place, its size in ems, and how far its middle is above the baseline.
export interface Sheet { tex: WebGLTexture; cells: Map<string, Cell> }

const FAR = 1e20;
function distance1d(f: Float64Array, v: Int32Array, z: Float64Array, d: Float64Array, n: number) {
  v[0] = 0; z[0] = -FAR; z[1] = FAR;
  for (let q = 1, k = 0; q < n; q++) {
    let s = 0;
    do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = FAR;
  }
  for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = f[r] + (q - r) * (q - r); }
}
function distance2d(grid: Float64Array, w: number, h: number) {
  const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), z = new Float64Array(n + 1), v = new Int32Array(n);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = grid[y * w + x]; distance1d(f, v, z, d, h); for (let y = 0; y < h; y++) grid[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = grid[y * w + x]; distance1d(f, v, z, d, w); for (let x = 0; x < w; x++) grid[y * w + x] = Math.sqrt(d[x]); }
}
// Signed distance to a drawn shape in pixels, positive inside.
function field(rgba: Uint8ClampedArray, w: number, h: number) {
  const out = new Float64Array(w * h), inn = new Float64Array(w * h), sdf = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = rgba[i * 4 + 3] / 255;
    out[i] = a >= 1 ? 0 : a <= 0 ? FAR : Math.max(0, 0.5 - a) ** 2;
    inn[i] = a >= 1 ? FAR : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  distance2d(out, w, h); distance2d(inn, w, h);
  for (let i = 0; i < w * h; i++) sdf[i] = inn[i] - out[i];
  return sdf;
}

const texture = (gl: WebGL2RenderingContext, format: number, layout: number, w: number, h: number, data: Float32Array) => {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, layout, gl.FLOAT, data);
  for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
  return tex;
};

// A quaver, for the singing: drawn rather than typed, because neither typeface has one.
const NOTE = '♪';
function quaver(c: CanvasRenderingContext2D, em: number) {
  c.save(); c.scale(em, em); c.beginPath(); c.ellipse(0.17, -0.09, 0.155, 0.112, -0.38, 0, Math.PI * 2); c.fill();
  c.fillRect(0.262, -0.80, 0.052, 0.70);
  c.beginPath(); c.moveTo(0.262, -0.82); c.bezierCurveTo(0.30, -0.60, 0.56, -0.56, 0.47, -0.27); c.bezierCurveTo(0.47, -0.45, 0.36, -0.52, 0.262, -0.54); c.fill();
  c.restore();
}

export function makeSheet(gl: WebGL2RenderingContext, sets: [Face, string][], em: number, width: number): Sheet {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true })!;
  const tall = Math.ceil((ABOVE + BELOW + PAD * 2) * em), places: { key: string; face: Face; ch: string; x: number; y: number; w: number; adv: number }[] = [];
  let x = 0, y = 0;
  for (const [face, chars] of sets) for (const ch of new Set(chars)) {
    if (ch === ' ') continue;
    c.font = FACES[face];
    const adv = ch === NOTE ? 0.52 : c.measureText(ch).width / 1000, w = Math.ceil((adv + PAD * 2 + 0.16) * em);
    if (x + w > width) { x = 0; y += tall; }
    places.push({ key: face + ch, face, ch, x, y, w, adv });
    x += w;
  }
  const height = y + tall, data = new Float32Array(width * height).fill(-PAD), cells = new Map<string, Cell>();
  canvas.width = Math.max(...places.map(p => p.w)); canvas.height = tall;
  for (const p of places) {
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.save(); c.translate(p.w / 2 - p.adv * em / 2, (ABOVE + PAD) * em);
    if (p.ch === NOTE) quaver(c, em); else { c.font = FACES[p.face].replace('1000px', `${em}px`); c.fillText(p.ch, 0, 0); }
    c.restore();
    const sdf = field(c.getImageData(0, 0, p.w, tall).data, p.w, tall);
    for (let j = 0; j < tall; j++) for (let i = 0; i < p.w; i++) data[(p.y + j) * width + p.x + i] = sdf[j * p.w + i] / em;
    cells.set(p.key, { uv: [p.x / width, p.y / height, p.w / width, tall / height], w: p.w / em, h: tall / em, oy: (ABOVE - BELOW) / 2 });
  }
  return { tex: texture(gl, gl.R16F, gl.RED, width, height, data), cells };
}

// A picture with a clear outline, filled with air: the slope of its surface and how far it stands out, 1 at the fullest point.
export interface Cushion { skin: WebGLTexture; hook: number } // `hook` is where across the top its loop is, from -0.5 to 0.5.
export function inflate(gl: WebGL2RenderingContext, image: HTMLImageElement, size = 256): Cushion {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true })!, n = size;
  canvas.width = canvas.height = n; c.drawImage(image, 0, 0, n, n);
  const alpha = c.getImageData(0, 0, n, n).data, sdf = field(alpha, n, n), u = new Float32Array(n * n);
  for (let round = 0; round < 220; round++) for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    const i = y * n + x;
    if (sdf[i] > 0) u[i] += 1.92 * ((u[i - 1] + u[i + 1] + u[i - n] + u[i + n] + 4) / 4 - u[i]);
  }
  // Wide parts would stand out too far, so the height is levelled: more a cushion than a balloon.
  let tall = 0; for (const v of u) tall = Math.max(tall, v);
  const high = new Float32Array(n * n), data = new Float32Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const v = Math.max(0, u[i]) / tall; high[i] = Math.sqrt(v / (0.35 + 0.65 * v)); }
  const thick = 0.17 * n; // The same as in stage.ts: how thick a cushion is for its size.
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    const i = y * n + x, gx = (high[i + 1] - high[i - 1]) / 2 * thick, gy = (high[i + n] - high[i - n]) / 2 * thick, long = Math.hypot(gx, gy, 1);
    data[i * 4] = -gx / long; data[i * 4 + 1] = gy / long; data[i * 4 + 2] = high[i]; data[i * 4 + 3] = sdf[i] / n;
  }
  let hook = 0;
  for (let y = 0; y < n; y++) { let sum = 0, many = 0; for (let x = 0; x < n; x++) if (alpha[(y * n + x) * 4 + 3] > 128) { sum += x; many++; } if (many) { hook = sum / many / n - 0.5; break; } }
  return { skin: texture(gl, gl.RGBA16F, gl.RGBA, n, n, data), hook };
}
