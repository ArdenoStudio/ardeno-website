import calSans from '@fontsource/cal-sans/files/cal-sans-latin-400-normal.woff2';
import inter from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2';
import { DISPLAY, TEXT } from '../film/type';
import emblem from './assets/emblem.webp';
import hoops from './assets/hoops.webp';
import iceBreaker from './assets/ice-breaker.webp';
import littleStars from './assets/little-stars.webp';
import messageWall from './assets/message-wall.webp';
import movieAugust from './assets/movie-august.webp';
import movieSeptember from './assets/movie-september.webp';
import noctelle from './assets/noctelle.webp';
import oath from './assets/oath.webp';
import pinkHope from './assets/pink-hope.webp';
import poojaChurch from './assets/pooja-church.webp';
import poojaGroup from './assets/pooja-group.webp';
import poojaKovil from './assets/pooja-kovil.webp';
import siteAbout from './assets/site-about.webp';
import siteElementra from './assets/site-elementra.webp';
import siteAir from './assets/site-home-air.webp';
import siteEarth from './assets/site-home-earth.webp';
import siteFire from './assets/site-home-fire.webp';
import siteWater from './assets/site-home-water.webp';
import siteProjects from './assets/site-projects.webp';
import speech from './assets/speech.webp';
import sunshine from './assets/sunshine.webp';
import traces from './assets/traces.json';
import { Film } from './film';
import type { Traces } from './swarm';

const picture = async (src: string) => { const image = new Image(); image.src = src; await image.decode(); return image; };

const PHOTOS = {
  emblem, hoops, noctelle, oath, speech, sunshine, 'ice-breaker': iceBreaker, 'little-stars': littleStars, 'message-wall': messageWall, 'movie-august': movieAugust, 'movie-september': movieSeptember,
  'pink-hope': pinkHope, 'pooja-church': poojaChurch, 'pooja-group': poojaGroup, 'pooja-kovil': poojaKovil,
  'site-home-fire': siteFire, 'site-home-air': siteAir, 'site-home-water': siteWater, 'site-home-earth': siteEarth, 'site-projects': siteProjects, 'site-elementra': siteElementra, 'site-about': siteAbout,
};

export async function loadFilm(canvas: HTMLCanvasElement, scale = 1) {
  const fonts = [new FontFace(DISPLAY, `url(${calSans})`), new FontFace(TEXT, `url(${inter})`, { weight: '100 900' })];
  await Promise.all(fonts.map(async font => { document.fonts.add(await font.load()); }));
  const photos = Object.fromEntries(await Promise.all(Object.entries(PHOTOS).map(async ([name, src]) => [name, await picture(src)] as const)));
  const film = new Film(canvas, { photos, traces: traces as unknown as Traces }, scale);
  await film.prepare();
  return film;
}
