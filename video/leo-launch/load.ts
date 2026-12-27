import calSans from '@fontsource/cal-sans/files/cal-sans-latin-400-normal.woff2';
import inter from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2';
import { DISPLAY, TEXT } from '../film/type';
import air from './assets/air.webp';
import earth from './assets/earth.webp';
import fire from './assets/fire.webp';
import homeAir from './assets/home-air.webp';
import homeEarth from './assets/home-earth.webp';
import homeWater from './assets/home-water.webp';
import home from './assets/home.webp';
import logo from './assets/logo.webp';
import pages from './assets/pages.webp';
import photos from './assets/photos.webp';
import projects from './assets/projects.webp';
import steps from './assets/steps.webp';
import team from './assets/team.webp';
import water from './assets/water.webp';
import { Film } from './film';

const PICTURES = { fire, air, water, earth, home, 'home-air': homeAir, 'home-water': homeWater, 'home-earth': homeEarth, logo, pages, photos, projects, steps, team };
const picture = async (src: string) => { const image = new Image(); image.src = src; await image.decode(); return image; };

export async function loadFilm(canvas: HTMLCanvasElement, scale = 1) {
  const fonts = [new FontFace(DISPLAY, `url(${calSans})`), new FontFace(TEXT, `url(${inter})`, { weight: '100 900' })];
  await Promise.all(fonts.map(async font => { document.fonts.add(await font.load()); }));
  const film = new Film(canvas, Object.fromEntries(await Promise.all(Object.entries(PICTURES).map(async ([name, src]) => [name, await picture(src)] as const))), scale);
  await film.prepare();
  return film;
}
