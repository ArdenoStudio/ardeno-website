# Three Hundred and You

The film for [leoclubofesoftunicolombo.esu.lk](https://leoclubofesoftunicolombo.esu.lk), the website of the Leo Club of ESOFT Uni Colombo: 41 seconds, 1920 x 1080, 60 frames a second. The site says the club has 300+ members, so there are exactly 300 lights in the film, one for each Leo. They double every beat, become fire, air, water and earth, run round the pages of the website, trace the club's emblem and write their own number. Then one more arrives, and draws the plus.

- `film.ts` is the timeline, counted in beats (120 a minute): the camera, the words, the photographs and the captions. Every movement is a function of time, so any frame can be drawn on its own.
- `swarm.ts` says where each light is at any moment. The times of the acts are in `AT` at the top. There are never more than 300 lights before beat 67.
- `lights.ts` draws it in WebGL 2: lights with their own long exposure, black water that reflects them, and panels that are lit by whatever passes.
- `score.py` writes the music and every sound with numpy and scipy (no samples, nothing to license), on the same beats. Each light that is lit is one sound; by beat 11 they come 256 times a second, which is the middle C the rest is tuned to.
- `voice.py` has the script of the voice-over, line by line with its beats, and speaks it with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), an open speech model under the Apache 2.0 licence. `score.py` turns the music down while it speaks.
- `prepare.py` makes everything in `assets/` from a copy of the club's website and captures of its pages.

The facts, captions, photographs and emblem are the club's own, from its website. "It starts with one.", "The plus is you." and the lines the voice says between the club's own were written for the film. The voice is computer-made; to use a member's instead, see the top of `voice.py`. It shows members, and leaves out the people the projects are for.

```
npm run video:studio        # scrub it (choose LeoClubFilm)
npm run video:leo-club      # render output/film/leo-club-film.mp4
npm run video:leo-club -- --scale=2   # the same in 4K
```

The render is about 103 MB, too much for GitHub to take comfortably. The file in
`output/film/` is that render compressed once more:

```sh
ffmpeg -i render.mp4 -c:v libx264 -preset slow -crf 20 -aq-mode 3 -pix_fmt yuv420p \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -c:a copy -movflags +faststart output/film/leo-club-film.mp4
```

To change the sound, then render again:

```
pip install numpy scipy soundfile kokoro-onnx
python video/leo-club/voice.py kokoro-v1.0.onnx voices-v1.0.bin voice.wav   # voice.py says where to get the two model files
python video/leo-club/score.py score.wav voice.wav                          # leave out voice.wav for music alone
ffmpeg -y -i score.wav -b:a 320k video/leo-club/assets/score.mp3
```
