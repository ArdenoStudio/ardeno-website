"""The voice in "One Address", one line at a time, spoken by Kokoro (an open speech model, Apache 2.0, so it can be used anywhere).

    pip install numpy scipy soundfile kokoro-onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
    python video/leo-launch/voice.py kokoro-v1.0.onnx voices-v1.0.bin voice.wav
    python video/leo-launch/score.py score.wav voice.wav

To use a person instead, record these lines, lay each at its beat (112.5 a minute, so beat 24 is 12.8 seconds in) in one 68.27 second file, and
give that to score.py as voice.wav. It makes room in the music by itself.
"""
import sys

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt

SR, BEAT, LENGTH = 48000, 32 / 60, 128 * 32 / 60
VOICE, SPEED = 'af_heart', 0.93

# The club's name in sounds, because from its spelling the voice says "ess-aft": ee-soft yoo-nee kuh-lum-bo, in one go, with no pause in it.
SOUNDS = {'ESOFT Uni Colombo': 'ˈiːsɔft juːni kəlˈʌmboʊ'}

# (starts on beat, must be over by, what is said)
LINES = [
    (5.0, 9.6, 'Everyone asks us the same things.'),
    (12.2, 16.3, 'So we put every answer in one place.'),
    (24.9, 34.0, 'Say hello to the new home of the Leo Club of ESOFT Uni Colombo.'),
    (39.8, 45.7, 'Pick your element, and the whole place changes with you.'),
    (46.15, 47.9, 'Fire.'),
    (48.15, 49.9, 'Air.'),
    (50.15, 51.9, 'Water.'),
    (52.15, 53.9, 'Earth.'),
    (56.0, 59.4, 'Meet the people who run it.'),
    (59.8, 61.7, 'Every name.'),
    (62.1, 64.4, 'Every face.'),
    (68.9, 74.5, 'Read our magazine, cover to cover.'),
    (79.9, 82.1, "See what we've done."),
    (82.6, 87.6, 'As of now, twelve projects.'),
    (88.35, 91.9, 'Forty-seven people supported.'),
    (92.4, 97.4, 'And four hundred and thirty-six photos.'),
    (99.5, 100.9, 'Yes.'),
    (101.1, 102.9, 'Any faculty.'),
    (103.0, 105.8, 'No experience needed.'),
    (106.0, 109.6, 'Three steps to becoming a Leo.'),
    (110.3, 112.7, 'Different strengths.'),
    (113.0, 115.0, 'One purpose.'),
    (115.4, 118.8, 'And now, one address.'),
    (121.1, 123.5, 'Come on in.'),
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
    x = x * np.minimum(6, (0.16 / np.maximum(level, 0.02)) ** 0.36)
    return x / np.sqrt((x[level > 0.03] ** 2).mean()) * 0.13


def speak(engine, voice, text, speed, room):
    """Say it, and if it runs over its place, say it again a little quicker."""
    lang = 'en-gb' if voice[0] == 'b' else 'en-us'
    sounds = engine.tokenizer.phonemize(text, lang)
    for name, said in SOUNDS.items():
        if name in text:
            sounds = engine.tokenizer.phonemize(text[: text.index(name)], lang).strip() + ' ' + said + text[text.index(name) + len(name):]
    for _ in range(4):
        x, sr = engine.create(sounds, voice=voice, speed=speed, lang=lang, is_phonemes=True)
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
