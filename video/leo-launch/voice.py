"""The voice in "One Address", one line at a time, spoken by Kokoro (an open speech model, Apache 2.0, so it can be used anywhere).

    pip install numpy scipy soundfile kokoro-onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
    python video/leo-launch/voice.py kokoro-v1.0.onnx voices-v1.0.bin voice.wav
    python video/leo-launch/score.py score.wav voice.wav

To use a person instead, record these lines, lay each at its beat (120 a minute, so beat 24 is 12 seconds in) in one 60 second file, and give
that to score.py as voice.wav. It makes room in the music by itself.
"""
import sys

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt

SR, BEAT, LENGTH = 48000, 0.5, 120 * 0.5
VOICE, SPEED = 'af_heart', 0.96

# (starts on beat, must be over by, what is said)
LINES = [
    (5.0, 9.2, 'Everyone asks us the same things.'),
    (12.2, 16.2, 'So we put every answer in one place.'),
    (24.9, 33.4, 'Say hello to the new home of the Leo Club of ESOFT Uni Colombo.'),
    (39.9, 45.7, 'Pick your element, and the whole place changes with you.'),
    (46.12, 47.15, 'Fire.'),
    (47.12, 48.12, 'Air.'),
    (48.12, 49.15, 'Water.'),
    (49.12, 50.2, 'Earth.'),
    (52.0, 55.2, 'Meet the people who run it.'),
    (55.5, 57.2, 'Every name.'),
    (57.5, 59.2, 'Every face.'),
    (64.6, 66.9, 'Read our magazine,'),
    (67.2, 69.4, 'cover to cover.'),
    (75.9, 77.9, "See what we've done."),
    (78.2, 80.6, 'Twelve projects.'),
    (81.3, 84.8, 'Forty-seven people supported.'),
    (85.0, 89.8, 'And four hundred and thirty-six photos.'),
    (91.5, 92.6, 'Yes.'),
    (92.9, 94.8, 'Any faculty.'),
    (94.9, 97.8, 'No experience needed.'),
    (98.0, 101.5, 'Three steps to becoming a Leo.'),
    (102.3, 104.4, 'Different strengths.'),
    (105.0, 106.8, 'One purpose.'),
    (107.4, 110.2, 'And now, one address.'),
    (113.0, 114.8, 'Come on in.'),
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
