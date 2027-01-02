"""The voice in "Three Hundred and You", one line at a time, spoken by Kokoro (an open speech model, Apache 2.0, so it can be used anywhere).

    pip install numpy scipy soundfile kokoro-onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
    python video/leo-club/voice.py kokoro-v1.0.onnx voices-v1.0.bin voice.wav
    python video/leo-club/score.py score.wav voice.wav

To use a person instead, record these lines, lay each at its beat (120 a minute, so beat 24 is 12 seconds in) in one 41 second file, and give
that to score.py as voice.wav. It makes room in the music by itself.
"""
import sys

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt

SR, BEAT, LENGTH = 48000, 0.5, 82 * 0.5
VOICE, SPEED = 'af_heart', 0.94

# (starts on beat, must be over by, what is said)
LINES = [
    (1.2, 4.6, 'It starts with one.'),
    (5.2, 11.4, 'One Leo lights another. And another.'),
    (12.4, 15.7, 'Until there are three hundred.'),
    (17.0, 20.1, 'Fire teaches us to lead.'),
    (20.5, 24.2, 'To make a promise, and keep it.'),
    (24.8, 28.1, 'Air teaches us to inspire.'),
    (28.5, 32.0, 'To fill a room with friends.'),
    (32.9, 36.2, 'Water teaches us to adapt.'),
    (36.5, 40.0, 'To turn up wherever we are needed.'),
    (41.1, 44.2, 'Earth teaches us to grow.'),
    (44.5, 48.2, 'Side by side in every faith.'),
    (48.5, 51.8, 'Choose your element.'),
    (51.9, 56.3, 'Our projects, our magazine, our story.'),
    (56.5, 59.8, 'Different strengths,'),
    (60.2, 63.6, 'one purpose.'),
    (64.4, 67.0, 'Three hundred Leos.'),
    (67.3, 69.9, 'And room for one more.'),
    (71.0, 74.0, 'The plus is you.'),
    (75.1, 77.5, 'Bring your strength.'),
    (77.7, 81.2, "We'll find your purpose."),
]


def trim(x, sr):
    """Cut the silence at both ends, so a line starts when it says it does."""
    size = int(sr * 0.01)
    loud = np.sqrt(np.convolve(x ** 2, np.ones(size) / size, 'same'))
    on = np.flatnonzero(loud > loud.max() * 0.02)
    x = x[max(0, on[0] - int(0.02 * sr)): on[-1] + int(0.09 * sr)].copy()
    n, m = int(0.008 * sr), int(0.06 * sr)
    x[:n] *= np.linspace(0, 1, n)
    x[-m:] *= np.linspace(1, 0, m)
    return x


def polish(x):
    """Up close: no rumble, a little warmth and air, and an even level from word to word."""
    x = sosfilt(butter(2, 75, 'highpass', fs=SR, output='sos'), x)
    x = x + 0.18 * sosfilt(butter(1, (110, 260), 'bandpass', fs=SR, output='sos'), x) + 0.30 * sosfilt(butter(1, 5200, 'highpass', fs=SR, output='sos'), x)
    size = int(0.06 * SR)
    level = np.sqrt(np.convolve(x ** 2, np.hanning(size) / np.hanning(size).sum(), 'same')) + 1e-5
    x = x * np.minimum(6, (0.16 / np.maximum(level, 0.02)) ** 0.42)
    return x / np.sqrt((x[level > 0.03] ** 2).mean()) * 0.13


def speak(engine, voice, text, speed, room):
    """Say it, and if it runs over its place, say it again a little quicker."""
    for _ in range(4):
        x, sr = engine.create(text, voice=voice, speed=speed, lang='en-gb' if voice[0] == 'b' else 'en-us')
        x = trim(np.asarray(x, float), sr)
        if len(x) / sr <= room:
            break
        speed *= min(1.12, len(x) / sr / room * 1.02)
    return resample_poly(x, SR, sr), speed


if __name__ == '__main__':
    from kokoro_onnx import Kokoro

    voice = sys.argv[4] if len(sys.argv) > 4 else VOICE
    engine = Kokoro(sys.argv[1], sys.argv[2])
    out = np.zeros(int(LENGTH * SR))
    for start, end, text in LINES:
        x, speed = speak(engine, voice, text, SPEED, (end - start) * BEAT)
        x = polish(x)
        at = int(start * BEAT * SR)
        out[at: at + len(x)] += x[: len(out) - at]
        print(f'{start:5.1f} to {start + len(x) / SR / BEAT:5.1f} (by {end:4.1f})  speed {speed:.2f}  {text}')
    sf.write(sys.argv[3], out, SR, subtype='PCM_24')
