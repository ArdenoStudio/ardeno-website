// Lettering: Cal Sans for everything that speaks, Inter for the small print. Letters are placed one by one so each can move on its own.

export const DISPLAY = 'FilmCalSans';
export const TEXT = 'FilmInter';

export interface Glyph { ch: string; x: number; w: number }
export interface Line { glyphs: Glyph[]; width: number }

const cache = new Map<string, Line>();
let ruler: CanvasRenderingContext2D | null = null;

// Positions in ems, kerning included. Cal Sans has a narrow word space, so at these sizes each one gets a little more air.
const AIR = 0.07;
export function measure(text: string, tracking = -0.02, font = `400 1000px ${DISPLAY}`): Line {
  const key = `${font}|${tracking}|${text}`;
  const known = cache.get(key);
  if (known) return known;
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = font;
  const glyphs: Glyph[] = [];
  let spaces = 0, end = 0;
  for (let i = 0; i < text.length; i++) {
    // A pair's kerning moves its second letter, so each letter is placed back from where the text up to and including it ends.
    const w = ruler.measureText(text[i]).width / 1000, after = ruler.measureText(text.slice(0, i + 1)).width / 1000;
    glyphs.push({ ch: text[i], x: after - w + tracking * i + spaces * AIR, w });
    if (text[i] === ' ') spaces++;
    end = after;
  }
  const line = { glyphs, width: end + tracking * (text.length - 1) + spaces * AIR };
  cache.set(key, line);
  return line;
}

export interface Pose { x: number; y: number; size: number; sx?: number; sy?: number; turn?: number; alpha?: number }

// Draws one letter standing on (x, y): x is the letter's centre and y its baseline, so scaling and turning happen from its foot.
export function letter(c: CanvasRenderingContext2D, glyph: Glyph, pose: Pose) {
  const { x, y, size, sx = 1, sy = 1, turn = 0, alpha = 1 } = pose;
  if (alpha <= 0.002 || Math.abs(sx) < 0.002 || Math.abs(sy) < 0.002 || glyph.ch === ' ') return;
  c.save();
  c.translate(x, y);
  if (turn) c.rotate(turn);
  c.scale(sx * size / 200, sy * size / 200);
  c.globalAlpha *= alpha;
  c.font = `400 200px ${DISPLAY}`;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillText(glyph.ch, -glyph.w * 100, 0);
  c.restore();
}

export function small(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, weight = 500, align: CanvasTextAlign = 'left') {
  c.font = `${weight} ${size}px ${TEXT}`;
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  c.fillText(text, x, y);
}
