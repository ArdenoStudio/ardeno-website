# Six Metres

The film for [kolanka.lk](https://kolanka.lk): 31 seconds, 1920 x 1080, 60 frames a second. One orange thread is dyed, warped, woven, worn and signed. Six metres is one weaver's day, so the count at the bottom runs from 0.0 to 6.0 and the length ends when it does. The words, the patterns and the photographs are all woven: every crossing of warp and weft is drawn.

- `film.ts` is the whole timeline, counted in beats (100 a minute). Every movement is a function of time, so any frame can be drawn on its own. The scene times, the picks of the loom, the camera path and the looks are in the constants at the top.
- `designs.ts` holds the house's eighteen dyes and the length that gets woven, thread by thread. Lines of type shrink to fit the cloth.
- `cloth.ts` is the loom itself: yarn, woven cloth, the shuttle, the camera and the motion blur, in WebGL 2.
- `score.py` writes the music and every sound with numpy and scipy (no samples, nothing to license), on the same beats as `film.ts`.
- `assets/` has photographs, garments, page captures and the wordmark from the live site, and `length.png`, the figured length from its home page (one pixel is one crossing).

The words and facts are the ones on kolanka.lk. The photographs and the KO LANKA mark belong to KO LANKA; Ardeno made the website and this film.

```
npm run video:studio        # scrub it (choose KoLankaFilm)
npm run video:ko-lanka      # render output/film/ko-lanka-film.mp4
npm run video:ko-lanka -- --scale=2   # the same in 4K
```

The render is about 123 MB, which is more than GitHub accepts. The file in
`output/film/` is that render compressed once more:

```sh
ffmpeg -i render.mp4 -c:v libx264 -preset slow -crf 21 -pix_fmt yuv420p \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -c:a copy -movflags +faststart output/film/ko-lanka-film.mp4
```

To change the sound, then render again:

```
pip install numpy scipy
python video/ko-lanka/score.py score.wav 0.85
ffmpeg -y -i score.wav -b:a 320k video/ko-lanka/assets/score.mp3
```
