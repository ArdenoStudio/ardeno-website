# One Address

The launch film for [leoclubofesoftunicolombo.esu.lk](https://leoclubofesoftunicolombo.esu.lk), the website of the Leo Club of ESOFT Uni Colombo: 68 seconds, 1920 x 1080, 60 frames a second. Everyone asks the club the same things. A cursor types the questions, swallows them, types one address instead and presses enter. Behind it is the site: its glass wall says hello, turns over into the home page, and changes with each of the four elements, two beats to each. Then the four questions are asked again, and each is answered by a real page: the team, the magazine, the numbers, and how to join.

- `film.ts` is the timeline, counted in beats (112.5 a minute, 32 frames each): every scene, camera move and line. Every movement is a function of time, so any frame can be drawn on its own.
- `stage.ts` draws it in WebGL 2: glass that is clear in the middle, bends what is behind it, and holds its shape with a thin line of light on the edge and a shade just inside it, slabs with polished edges, pages that turn, and the six rooms. Each frame is 8 to 14 moments added together, which is what makes the motion blur and the clean edges.
- `letters.ts` turns the site's typeface, Cal Sans, into distances (for sharp type at any size) and, for the glass words, into inflated shapes.
- `load.ts` loads the type and the pictures.
- `score.py` writes the music and every sound with numpy and scipy (no samples, nothing to license), on the same beats. The keyboard is the first drum. Four notes run through it, G C D E, and the questions only get the first three: the E comes with "yes", with the button, and at the very end.
- `voice.py` has the script of the voice-over, line by line with its beats. [Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base), an open speech model under the Apache 2.0 licence, makes a voice from a written description, so it copies nobody, and says a few lines in one breath. `voice.py` then listens to the takes with a speech recogniser, keeps the clearest, and lays each line on its beat. `voice.flac` is the recording in the film. `score.py` turns the music down while it speaks.
- `prepare.py` makes everything in `assets/` from a copy of the club's website and captures of its pages.

The pages, team cards, project cards, magazine pages, photographs, emblem and numbers (12 projects completed, 47 people supported, 436 photos shared) are the club's own, taken from its website in December 2026. The questions and what the voice says were written for the film. The voice says "as of now" before them, because the site keeps counting; if they change, change them in `film.ts` and `voice.py`. The voice is computer-made; to use a member's instead, see the top of `voice.py`. The photographs show members and events, and leave out the people the projects are for.

```
npm run video:studio          # scrub it (choose LeoLaunchFilm)
npm run video:leo-launch      # render output/film/leo-launch-film.mp4
```

The file in `output/film/` is the render compressed once more, so that GitHub takes it:

```sh
ffmpeg -i render.mp4 -c:v libx264 -preset slow -crf 20 -aq-mode 3 -pix_fmt yuv420p \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -c:a copy -movflags +faststart output/film/leo-launch-film.mp4
```

To change the sound, then render again:

```
pip install numpy scipy soundfile
python video/leo-launch/score.py score.wav video/leo-launch/voice.flac    # leave out the voice for music alone; voice.py says how to record another
ffmpeg -y -i score.wav -b:a 320k video/leo-launch/assets/score.mp3
```
