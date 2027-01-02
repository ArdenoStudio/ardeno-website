import calSans from '@fontsource/cal-sans/files/cal-sans-latin-400-normal.woff2';
import inter from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2';
import { DISPLAY, TEXT } from '../film/type';
import garment022 from './assets/garment-022.webp';
import garment076 from './assets/garment-076.webp';
import garment158 from './assets/garment-158.webp';
import garment204 from './assets/garment-204.webp';
import garment217 from './assets/garment-217.webp';
import garment231 from './assets/garment-231.webp';
import garment232 from './assets/garment-232.webp';
import garment274 from './assets/garment-274.webp';
import garment401 from './assets/garment-401.webp';
import hero from './assets/hero.webp';
import highTide from './assets/high-tide.webp';
import indigo from './assets/indigo.webp';
import kingCoconut from './assets/king-coconut.webp';
import lagoon from './assets/lagoon.webp';
import motifs from './assets/length.png';
import lotus from './assets/lotus.webp';
import rail from './assets/rail.webp';
import siteColours from './assets/site-colours.webp';
import siteHome from './assets/site-home.webp';
import sitePieces from './assets/site-pieces.webp';
import siteSarees from './assets/site-sarees.webp';
import siteStory from './assets/site-story.webp';
import turmeric from './assets/turmeric.webp';
import weaver from './assets/weaver.webp';
import wordmark from './assets/wordmark.webp';
import { Film } from './film';

const picture = async (src: string) => { const image = new Image(); image.src = src; await image.decode(); return image; };

const PHOTOS = {
  weaver, hero, lotus, lagoon, turmeric, indigo, rail, wordmark, 'high-tide': highTide, 'king-coconut': kingCoconut,
  'garment-022': garment022, 'garment-076': garment076, 'garment-158': garment158, 'garment-204': garment204, 'garment-217': garment217, 'garment-231': garment231, 'garment-232': garment232, 'garment-274': garment274, 'garment-401': garment401,
  'site-home': siteHome, 'site-colours': siteColours, 'site-story': siteStory, 'site-sarees': siteSarees, 'site-pieces': sitePieces,
};

export async function loadFilm(canvas: HTMLCanvasElement, scale = 1) {
  const fonts = [new FontFace(DISPLAY, `url(${calSans})`), new FontFace(TEXT, `url(${inter})`, { weight: '100 900' })];
  await Promise.all(fonts.map(async font => { document.fonts.add(await font.load()); }));
  const [photos, length] = await Promise.all([Promise.all(Object.entries(PHOTOS).map(async ([name, src]) => [name, await picture(src)] as const)).then(Object.fromEntries), picture(motifs)]);
  const film = new Film(canvas, { photos, motifs: length }, scale);
  await film.prepare();
  return film;
}
