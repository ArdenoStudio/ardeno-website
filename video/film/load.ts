import calSans from '@fontsource/cal-sans/files/cal-sans-latin-400-normal.woff2';
import inter from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2';
import ceylonStories from './assets/ceylon-stories.webp';
import chs from './assets/chs.webp';
import dinaya from './assets/dinaya.webp';
import koLanka from './assets/ko-lanka.webp';
import koel from './assets/koel.webp';
import lankawa from './assets/lankawa.webp';
import motormila from './assets/motormila.webp';
import octane from './assets/octane.webp';
import propertylk from './assets/propertylk.webp';
import serendib from './assets/serendib.webp';
import wax from './assets/wax.webp';
import clip from './assets/sticker-clip.webp';
import coffee from './assets/sticker-coffee.webp';
import key from './assets/sticker-key.webp';
import { Film } from './film';
import { DISPLAY, TEXT } from './type';

const picture = async (src: string) => { const image = new Image(); image.src = src; await image.decode(); return image; };
const pictures = async (list: Record<string, string>) => Object.fromEntries(await Promise.all(Object.entries(list).map(async ([name, src]) => [name, await picture(src)] as const)));

export async function loadFilm(canvas: HTMLCanvasElement, scale = 1) {
  const fonts = [new FontFace(DISPLAY, `url(${calSans})`), new FontFace(TEXT, `url(${inter})`, { weight: '100 900' })];
  await Promise.all(fonts.map(async font => { document.fonts.add(await font.load()); }));
  const [images, stickers] = await Promise.all([
    pictures({ 'ko-lanka': koLanka, 'ceylon-stories': ceylonStories, chs, dinaya, koel, lankawa, motormila, octane, propertylk, serendib, wax }),
    pictures({ clip, coffee, key }),
  ]);
  const film = new Film(canvas, { images, stickers }, scale);
  await film.prepare();
  return film;
}
