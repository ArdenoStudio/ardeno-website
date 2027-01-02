import cormorantItalic from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff2';
import cormorant from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2';
import playfair from '@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff2';
import candy from './assets/candy-canes.webp';
import coal from './assets/coal.webp';
import elves from './assets/elves.webp';
import garland from './assets/garland.webp';
import gingerbread from './assets/gingerbread.webp';
import microphone from './assets/microphone.webp';
import penguins from './assets/penguins.webp';
import photos from './assets/photos.webp';
import reindeer from './assets/reindeer.webp';
import sign from './assets/sign.webp';
import snowmen from './assets/snowmen.webp';
import tag from './assets/tag.webp';
import { Film } from './film';

const PICTURES = { reindeer, elves, snowmen, gingerbread, candy, penguins, microphone, coal, garland, sign, tag, photos };
const picture = async (src: string) => { const image = new Image(); image.src = src; await image.decode(); return image; };

export async function loadFilm(canvas: HTMLCanvasElement, scale = 1) {
  const fonts = [new FontFace('FilmCormorant', `url(${cormorant})`, { weight: '600' }), new FontFace('FilmCormorant', `url(${cormorantItalic})`, { weight: '500', style: 'italic' }), new FontFace('FilmPlayfair', `url(${playfair})`, { weight: '700' })];
  await Promise.all(fonts.map(async font => { document.fonts.add(await font.load()); }));
  return new Film(canvas, Object.fromEntries(await Promise.all(Object.entries(PICTURES).map(async ([name, src]) => [name, await picture(src)] as const))), scale);
}
