"""The poem in "And to All, a Good Hunt", a line at a time, spoken by Kokoro (an open speech model, Apache 2.0, so it can be used anywhere).

    pip install numpy scipy soundfile kokoro-onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
    python video/leo-hunt/voice.py kokoro-v1.0.onnx voices-v1.0.bin voice.wav
    python video/leo-hunt/score.py score.wav voice.wav

It works the way the launch film's voice does, with that film's tools; only the reader and the lines are different. To use a person instead,
record these lines, lay each at its beat (120 a minute) in one 60 second file, and give that to score.py as voice.wav.
"""
import importlib.util
import os
import sys

import numpy as np
import soundfile as sf

spec = importlib.util.spec_from_file_location('launch_voice', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'leo-launch', 'voice.py'))
tools = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tools)
SR, BEAT, LENGTH = tools.SR, tools.BEAT, tools.LENGTH
VOICE, SPEED = 'bm_george', 0.95

# (starts on beat, must be over by, what is said). poem.ts has the same lines, as they are written under the picture.
# (The dots in "You... scan it." are only there to make it say "scan" clearly.)
LINES = [
    (2.4, 9.7, "'Twas the night of Noctelle, and all through the hall,"),
    (10.0, 16.6, 'there were presents in hiding, some big, and some small.'),
    (17.5, 24.4, 'The elves sorted everyone into four teams,'),
    (25.3, 32.6, 'all smiling, and fuzzy, and stitched at the seams.'),
    (33.5, 40.7, 'Then the clock started ticking. The hunting began.'),
    (41.0, 43.2, 'You find it.'),
    (43.2, 45.5, 'You... scan it.'),
    (46.1, 49.6, 'You run while you can!'),
    (54.6, 61.6, 'There was fifty in gold, if your team got there first,'),
    (62.2, 64.6, 'and some coal.'),
    (64.9, 67.3, 'Minus five.'),
    (67.3, 70.9, 'Which is surely the worst.'),
    (71.0, 78.1, 'Some made you sing carols, and some made you pose,'),
    (78.5, 85.6, 'till six thirty-nine, when the hunt had to close.'),
    (88.2, 90.1, 'The Reindeer.'),
    (90.2, 92.1, 'The Snowmen.'),
    (92.5, 95.4, 'The hall came alive,'),
    (96.7, 102.7, 'when the Elves took it all, with a hundred and five!'),
    (105.5, 109.4, 'Merry Christmas to all,'),
    (110.4, 114.4, 'and to all, a good hunt.'),
]

if __name__ == '__main__':
    from kokoro_onnx import Kokoro

    voice = sys.argv[4] if len(sys.argv) > 4 else VOICE
    engine = Kokoro(sys.argv[1], sys.argv[2])
    out = np.zeros(int(LENGTH * SR))
    for start, end, text in LINES:
        x, speed = tools.speak(engine, voice, text, SPEED, (end - start) * BEAT)
        x = tools.polish(x)
        at = int(start * BEAT * SR)
        out[at: at + len(x)] += x[: len(out) - at]
        print(f'{start:5.1f} to {start + len(x) / SR / BEAT:5.1f} (by {end:5.1f})  speed {speed:.2f}  {text}')
    sf.write(sys.argv[3], out, SR, subtype='PCM_24')
