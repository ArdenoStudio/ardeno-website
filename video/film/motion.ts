// Every movement in the film is a pure function of time, so any frame can be drawn on its own, in any order, on any machine.

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
export const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const smooth = (a: number, b: number, x: number) => { const p = clamp((x - a) / (b - a)); return p * p * (3 - 2 * p); };
export const mixLog = (a: number, b: number, p: number) => Math.exp(lerp(Math.log(a), Math.log(b), p));
export const hash = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, s: number) => ((1 - 3 * b + 3 * a) * s + (3 * b - 6 * a)) * s * s + 3 * a * s;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, s = x;
    for (let i = 0; i < 26; i++) { if (at(x1, x2, s) < x) lo = s; else hi = s; s = (lo + hi) / 2; }
    return at(y1, y2, s);
  };
}
export const easeOut = bezier(0.16, 1, 0.3, 1);
export const easeInOut = bezier(0.7, 0, 0.2, 1);
export const easeIn = bezier(0.6, 0, 0.9, 0.35);
export const easeKick = bezier(0.22, 0.75, 0.15, 1);

// A damped spring from 0 to 1: `hz` swings a second, `z` damping (1 = no overshoot).
export function spring(t: number, hz: number, z: number) {
  if (t <= 0) return 0;
  const w = 2 * Math.PI * hz;
  if (z >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const d = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + (z * w / d) * Math.sin(d * t));
}
// A knock that rings and dies: 0, up to about 1, back through 0.
export const knock = (t: number, hz: number, decay: number) => t <= 0 ? 0 : Math.exp(-decay * t) * Math.sin(2 * Math.PI * hz * t);
export const pulse = (t: number, decay: number) => t < 0 ? 0 : Math.exp(-decay * t);
