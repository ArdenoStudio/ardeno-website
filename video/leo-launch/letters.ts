// Lettering as shapes. Every letter becomes a distance field, so it stays sharp at any size and can go soft with depth, and a few of them are
// also blown up like balloons, which gives the glass letters a surface to bend light with.
import { DISPLAY, TEXT } from '../film/type';

const ABOVE = 0.98, BELOW = 0.32;

export interface Cell { uv: number[]; w: number; h: number; oy: number } // The picture's place, its size in ems, and how far its middle is above the baseline.
export interface Sheet { tex: WebGLTexture; cells: Map<string, Cell> }

export const FONTS = { display: `400 1000px ${DISPLAY}`, text: `500 1000px ${TEXT}` };
export type Face = keyof typeof FONTS;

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

// Signed distance to a drawn letter in pixels, positive inside. The grey pixels on its outline say where between two pixels the edge is.
function field(alpha: Uint8ClampedArray, w: number, h: number) {
  const out = new Float64Array(w * h), inn = new Float64Array(w * h), sdf = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const a = alpha[i * 4 + 3] / 255;
    out[i] = a >= 1 ? 0 : a <= 0 ? FAR : Math.max(0, 0.5 - a) ** 2;
    inn[i] = a >= 1 ? FAR : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  distance2d(out, w, h); distance2d(inn, w, h);
  for (let i = 0; i < w * h; i++) sdf[i] = inn[i] - out[i];
  return sdf;
}

const soften = (from: Float32Array, w: number, h: number, passes: number) => {
  let a = from;
  for (let pass = 0; pass < passes; pass++) {
    const b = a.slice();
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; b[i] = (a[i] * 4 + (a[i - 1] + a[i + 1] + a[i - w] + a[i + w]) * 2 + a[i - w - 1] + a[i - w + 1] + a[i + w - 1] + a[i + w + 1]) / 16; }
    a = b;
  }
  return a;
};

// A skin stretched over the letter and filled with air: the slope of its surface, which points outwards at the rim and nowhere in the middle.
function inflate(sdf: Float32Array, w: number, h: number) {
  const u = new Float32Array(w * h), omega = 1.93;
  for (let round = 0; round < 170; round++) {
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (sdf[i] > 0) u[i] += omega * ((u[i - 1] + u[i + 1] + u[i - w] + u[i + w] + 4) / 4 - u[i]);
    }
  }
  let nx = new Float32Array(w * h), ny = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (sdf[i] < -2) continue;
    const gx = (u[i + 1] - u[i - 1]) / 2, gy = (u[i + w] - u[i - w]) / 2, tall = Math.sqrt(Math.max(u[i], 0.8)) * 2, long = Math.hypot(gx, gy, tall);
    nx[i] = -gx / long; ny[i] = gy / long;
  }
  const calm = soften(sdf, w, h, 6);
  // At the very rim the skin is steeper than a pixel can hold, so there the direction comes from the outline itself.
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, near = Math.min(1, Math.max(0, (9 - sdf[i]) / 7));
    if (near <= 0 || sdf[i] < -4) continue;
    const gx = calm[i + 1] - calm[i - 1], gy = calm[i + w] - calm[i - w], long = Math.hypot(gx, gy) || 1, steep = Math.max(Math.hypot(nx[i], ny[i]), 0.97 - 0.035 * Math.max(0, sdf[i]));
    nx[i] += (-gx / long * steep - nx[i]) * near; ny[i] += (gy / long * steep - ny[i]) * near;
  }
  for (let pass = 0; pass < 3; pass++) for (const from of [nx, ny]) {
    const to = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      let sum = 0, weight = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const j = i + b * w + a; if (sdf[j] > -3.5) { sum += from[j]; weight++; } }
      to[i] = weight ? sum / weight : 0;
    }
    if (from === nx) nx = to; else ny = to;
  }
  return { nx, ny };
}

export function makeSheet(gl: WebGL2RenderingContext, sets: [Face, string][], em: number, pad: number, width: number, puffed: boolean): Sheet {
  const fine = puffed ? 3 : 1, canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true })!;
  const tall = Math.ceil((ABOVE + BELOW + pad * 2) * em), places: { key: string; face: Face; ch: string; x: number; y: number; w: number; adv: number }[] = [];
  let x = 0, y = 0;
  for (const [face, chars] of sets) for (const ch of new Set(chars)) {
    if (ch === ' ') continue;
    c.font = FONTS[face];
    const adv = c.measureText(ch).width / 1000, w = Math.ceil((adv + pad * 2 + 0.06) * em);
    if (x + w > width) { x = 0; y += tall; }
    places.push({ key: face + ch, face, ch, x, y, w, adv });
    x += w;
  }
  const height = y + tall, bands = puffed ? 4 : 1, data = new Float32Array(width * height * bands), cells = new Map<string, Cell>();
  if (!puffed) data.fill(-pad);
  canvas.width = Math.max(...places.map(p => p.w)) * fine; canvas.height = tall * fine;
  for (const p of places) {
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.font = FONTS[p.face].replace('1000px', `${em * fine}px`);
    c.fillText(p.ch, (p.w / 2 - p.adv * em / 2) * fine, (ABOVE + pad) * em * fine);
    // The glass ones are measured three times finer than they are kept, because glass shows every wobble in an outline.
    const large = field(c.getImageData(0, 0, p.w * fine, tall * fine).data, p.w * fine, tall * fine), sdf = fine === 1 ? large : new Float32Array(p.w * tall);
    if (fine > 1) for (let j = 0; j < tall; j++) for (let i = 0; i < p.w; i++) { let sum = 0; for (let b = 0; b < fine; b++) for (let a = 0; a < fine; a++) sum += large[(j * fine + b) * p.w * fine + i * fine + a]; sdf[j * p.w + i] = sum / fine ** 3; }
    const skin = puffed ? inflate(sdf, p.w, tall) : null;
    for (let j = 0; j < tall; j++) for (let i = 0; i < p.w; i++) {
      const from = j * p.w + i, to = ((p.y + j) * width + p.x + i) * bands;
      data[to] = sdf[from] / em;
      if (skin) { data[to + 1] = skin.nx[from]; data[to + 2] = skin.ny[from]; }
    }
    cells.set(p.key, { uv: [p.x / width, p.y / height, p.w / width, tall / height], w: p.w / em, h: tall / em, oy: (ABOVE - BELOW) / 2 });
  }
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texStorage2D(gl.TEXTURE_2D, puffed ? 1 : 5, puffed ? gl.RGBA16F : gl.R16F, width, height);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, puffed ? gl.RGBA : gl.RED, gl.FLOAT, data);
  if (!puffed) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, puffed ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return { tex, cells };
}
