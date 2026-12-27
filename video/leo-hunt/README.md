# And to All, a Good Hunt

A bedtime story about the Secret Santa Hunt, the game the Leo Club of ESOFT Uni Colombo played at NOCTELLE '26 on 13 December 2026: 60 seconds, 1920 x 1080, 60 frames a second. It is told by torchlight. A beam looks for presents that would rather not be found, the elves sort everyone into four teams, a clock starts, and the QR code on a gift tag turns out to be a town built of presents. There is gold, there is coal, there is singing, and the Elves win.

- `film.ts` is the timeline, counted in beats (120 a minute): every scene, camera move and joke. Every movement is a function of time, so any frame can be drawn on its own.
- `stage.ts` draws it in WebGL 2: up to six lamps, the first of which throws real shadows, beams that show in the dust, velvet, foil, ribbon, polished gold letters, and felt ornaments blown up from the pictures the game uses. Each frame is 6 to 10 moments added together, each drawn a fraction of a pixel to one side at three quarters of the size, which is what makes the motion blur and the clean edges.
- `letters.ts` turns the game's typefaces, Cormorant Garamond and Playfair Display, into solid shapes, and the ornaments into cushions.
- `code.ts` is the QR code, one character a square. It opens `leoclubofesoftunicolombo.esu.lk/hunt`. It is on both tags, and it is the town: all three can be scanned from the film.
- `poem.ts` is the poem as it is written under the picture, word by word.
- `load.ts` loads the type and the pictures.
- `score.py` writes the music and every sound with numpy and scipy (no samples, nothing to license), on the same beats. The presents tiptoe in D minor, and the same tune is in F major once the hunt is on. The carol is "Jingle Bells" (1857, public domain).
- `voice.py` has the poem line by line with its beats, and speaks it with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), an open speech model under the Apache 2.0 licence. `score.py` turns the music down while it speaks.
- `prepare.py` makes everything in `assets/`, and `code.ts`, from a copy of the club's website.

The ornaments, sign, garland, gift tag, microphone, coal and photographs are the club's own, taken from its website in December 2026. So are the facts: the four teams, what a present, a golden present, coal and a challenge are worth, the end at 6:39 PM, and the three published results (Elves 105, Snowmen 60, Reindeer 55). No result was published for the Gingerbread team, so the film gives none. The poem was written for the film, and `XMAS26` on the tag is made up. The voice is computer-made; to use a member's instead, see the top of `voice.py`.

```
npm run video:studio          # scrub it (choose LeoHuntFilm)
npm run video:leo-hunt        # render output/film/leo-hunt-film.mp4
```

The file in `output/film/` is the render compressed once more, so that GitHub takes it:

```sh
ffmpeg -i render.mp4 -c:v libx264 -preset slow -crf 20 -aq-mode 3 -pix_fmt yuv420p \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -c:a copy -movflags +faststart output/film/leo-hunt-film.mp4
```

To change the sound, then render again:

```
pip install numpy scipy soundfile kokoro-onnx
python video/leo-hunt/voice.py kokoro-v1.0.onnx voices-v1.0.bin voice.wav   # voice.py says where to get the two model files
python video/leo-hunt/score.py score.wav voice.wav                          # leave out voice.wav for music alone
ffmpeg -y -i score.wav -b:a 320k video/leo-hunt/assets/score.mp3
```

If a line of the poem moves, move its words in `poem.ts` too.
