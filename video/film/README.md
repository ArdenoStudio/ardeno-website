# Dot

The studio's twenty-second film: 1920 x 1080, 60 frames a second, one continuous take. A single Signal dot bounces out a sentence, divides into a halftone screen, draws what the studio makes, becomes the handle between the thinking and the making, swallows the portfolio, knocks out the statement, dives into the glass A and lands as the last full stop.

- `film.ts` is the whole timeline. Every movement is a function of time, so any frame can be drawn on its own. The timing and copy sit in the constants at the top.
- `shaders.ts` holds the halftone, the dividing dot, the ring of screens and the ray-marched glass A.
- `score.py` writes the score and every sound with numpy and scipy (no samples, nothing to license). It runs at 120 beats a minute on the same times as `film.ts`.
- `assets/` has captures of the client sites and the site's own stickers.

```
npm run video:studio     # scrub it (choose ArdenoFilm)
npm run video:film       # render output/film/ardeno-film.mp4
npm run video:film -- --scale=2   # the same in 4K
```

To change the sound, then render again:

```
pip install numpy scipy
python video/film/score.py score.wav
ffmpeg -y -i score.wav -b:a 320k video/film/assets/score.mp3
```
