"""The voice in "One Address". It belongs to nobody: Qwen3-TTS (an open speech model, Apache 2.0) makes it from the description below, and then
says the script in it, a few lines in one breath, so that it flows the way somebody talking does.

    pip install numpy scipy soundfile torch qwen-tts faster-whisper
    python video/leo-launch/voice.py record takes             # three takes of everything, about ten minutes on four cores
    python video/leo-launch/voice.py place takes voice.wav    # listens to them, keeps the clearest, and lays each line on its beat
    python video/leo-launch/score.py score.wav voice.wav

No two recordings come out the same, so the one in the film is kept as voice.flac, and score.py takes that too.

To use a person instead, record these lines, lay each at its beat (112.5 a minute, so beat 24 is 12.8 seconds in) in one 68.27 second file, and
give that to score.py as voice.wav. It makes room in the music by itself.
"""
import glob
import os
import re
import sys

import numpy as np
import soundfile as sf
from scipy.signal import butter, resample_poly, sosfilt

SR, BEAT, LENGTH = 48000, 32 / 60, 128 * 32 / 60

WHO = ('A warm, expressive young woman in her mid twenties with a rich, medium-low pitched voice and a clear, neutral international English accent. She truly '
       'loves her club and it shows: smiling, lively and heartfelt, emphasising the words that matter, with natural rises and falls and little bursts of '
       'excitement. Conversational and caring. Never shrill, never bored.')
SAMPLE = ("Oh, you have to see this! Everyone asks us the same things. What do you do? Who runs it? Can I join? Yes! Of course you can! So, we put every answer "
          "in one place. Come on in, we can't wait to meet you!")

# One breath to a group: (starts on beat, must be over by, what is said).
SCRIPT = {
    'a': [(5.0, 11.4, 'Everyone asks us the same things!'), (12.2, 16.4, 'So, we put every answer in one place!')],
    'b': [(24.9, 35.0, 'Say hello to the new home, of the Leo Club, of E-soft, Yoo-nee, Colombo!')],     # spelled the way it is said
    'c': [(39.7, 45.7, 'Pick your element, and the whole place changes with you!')],
    'd': [(46.15, 47.9, 'Fire!'), (48.15, 49.9, 'Air!'), (50.15, 51.85, 'Water!'), (51.95, 53.9, 'And earth!')],
    'e': [(56.0, 59.4, 'Meet the people who run it!'), (59.8, 61.8, 'Every name!'), (62.1, 64.6, 'Every face!')],
    'f': [(68.9, 74.5, 'Read our magazine, cover to cover!')],
    'g': [(79.6, 82.0, "See what we've done!"), (82.1, 87.6, "As of now, that's twelve projects,"), (88.35, 91.8, 'forty-seven people supported,'),
          (92.4, 97.6, 'and four hundred and thirty-six photos!')],
    'h': [(99.5, 101.2, 'Yes, you can!'), (101.25, 103.0, 'Any faculty!'), (103.1, 105.7, 'No experience needed!'), (105.9, 109.6, 'Three steps, to becoming a Leo!')],
    'i': [(110.3, 112.6, 'Different strengths.'), (113.0, 115.0, 'One purpose.'), (115.4, 119.4, 'And now, one address!')],
    'j': [(121.2, 124.0, 'Come on in!')],
}
TOGETHER = ['ab', 'cd', 'ef', 'g', 'hi', 'j']   # how many to say at once: more is quicker and needs more memory
KEEP = {}                                        # a take to use whatever the listening says, such as {'b': 1}


def record(folder, takes=3):
    import torch
    from qwen_tts import Qwen3TTSModel

    os.makedirs(folder, exist_ok=True)
    sample = os.path.join(folder, 'sample.wav')
    if not os.path.exists(sample):
        torch.manual_seed(7)
        model = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', device_map='cpu', dtype=torch.bfloat16)
        sound, rate = model.generate_voice_design(text=SAMPLE, language='English', instruct=WHO, max_new_tokens=240)
        sf.write(sample, sound[0], rate)
        del model
    model = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-Base', device_map='cpu', dtype=torch.bfloat16)
    her = model.create_voice_clone_prompt(ref_audio=sample, ref_text=SAMPLE)
    for take in range(1, takes + 1):
        for some in TOGETHER:
            torch.manual_seed(take)
            text = [' '.join(line for _, _, line in SCRIPT[k]) for k in some]
            most = int(12.5 * max(len(t.split()) * 0.55 + 2.5 for t in text))       # it can lose its way and talk for minutes
            sound, rate = model.generate_voice_clone(text=text, language=['English'] * len(some), voice_clone_prompt=her * len(some), max_new_tokens=most)
            for k, x in zip(some, sound):
                sf.write(os.path.join(folder, f'{k}{take}.wav'), x, rate)


def trim(x, sr):
    """Cut the silence at both ends, so a line starts when it says it does."""
    size = int(sr * 0.01)
    loud = np.sqrt(np.convolve(x ** 2, np.ones(size) / size, 'same'))
    on = np.flatnonzero(loud > loud.max() * 0.02)
    x = x[max(0, on[0] - int(0.02 * sr)): on[-1] + int(0.12 * sr)].copy()
    n, m = int(0.008 * sr), int(0.08 * sr)
    x[:n] *= np.linspace(0, 1, n)
    x[-m:] *= np.linspace(1, 0, m)
    return x


def polish(x):
    """Up close: no rumble, a little warmth and air, and only as much evening out as it takes to be heard over music."""
    x = sosfilt(butter(2, 75, 'highpass', fs=SR, output='sos'), x)
    band = lambda order, f, kind: sosfilt(butter(order, f, kind, fs=SR, output='sos'), x)
    x = x + 0.10 * band(1, (110, 260), 'bandpass') + 0.35 * band(1, (2200, 5200), 'bandpass') + 1.10 * band(1, 5200, 'highpass')
    x = x / np.sqrt((x[np.abs(x) > np.abs(x).max() * 0.05] ** 2).mean()) * 0.13
    size = int(0.09 * SR)
    level = np.sqrt(np.convolve(x ** 2, np.hanning(size) / np.hanning(size).sum(), 'same')) + 1e-5
    x = x * np.minimum(3, (0.16 / np.maximum(level, 0.02)) ** 0.18)   # no more than this, or the feeling goes
    return x / np.sqrt((x[level > 0.03] ** 2).mean()) * 0.13


plain = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
AS_HEARD = {'fortyseven': ('47', 'forty', 'fortyseven')}


def listen(ears, x):
    """The words a stranger would hear, when each starts and ends, and how sure of it they would be."""
    lead = np.zeros(4000, 'f')
    y = np.concatenate([lead, resample_poly(x, 1, 3).astype('f'), lead])
    return [(plain(w.word), w.start - 0.25, w.end - 0.25, w.probability) for s in ears.transcribe(y, word_timestamps=True, beam_size=3)[0] for w in s.words]


def split(x, words, lines):
    """Cut one breath into its lines, in the middle of the longest silence around each line's first word. None if a line cannot be found."""
    size = int(0.02 * SR)
    loud = np.sqrt(np.convolve(x ** 2, np.ones(size) / size, 'same'))
    quiet = loud < loud.max() * 0.03
    cuts, i = [0], 1
    for _, _, line in lines[1:]:
        first = plain(line.split()[0])
        while i < len(words) and words[i][0] not in AS_HEARD.get(first, (first,)):
            i += 1
        if i >= len(words):
            return None
        a, b = int((words[i - 1][1] + words[i - 1][2]) / 2 * SR), int((words[i][1] + words[i][2]) / 2 * SR)
        edges = np.flatnonzero(np.diff(np.concatenate([[0], quiet[a:b].astype(int), [0]])))       # where each silence starts and ends
        gaps = [(q - p, a + (p + q) // 2) for p, q in zip(edges[::2], edges[1::2])]
        cuts.append(max(gaps)[1] if gaps else a + int(np.argmin(loud[a:b])))
        i += 1
    return [x[p:q] for p, q in zip(cuts, cuts[1:] + [len(x)])]


def place(folder, target):
    from faster_whisper import WhisperModel

    ears = WhisperModel('small.en', device='cpu', compute_type='int8')
    out = np.zeros(round(LENGTH * SR))
    for k, lines in SCRIPT.items():
        tries = []
        for path in sorted(glob.glob(os.path.join(folder, f'{k}[0-9]*.wav'))):
            take = int(re.search(r'(\d+)\.wav$', path).group(1))
            x, rate = sf.read(path)
            x = polish(resample_poly(x, SR, rate))
            words = listen(ears, x)
            parts = split(x, words, lines)
            if parts is None or (k in KEEP and KEEP[k] != take):
                continue
            parts = [trim(p, SR) for p in parts]
            over = sum(max(0, len(p) / SR / BEAT - (end - start)) for p, (start, end, _) in zip(parts, lines))
            sure = np.mean([w[3] for w in words]) + 0.5 * min(w[3] for w in words)
            tries.append((sure - over, take, over, parts, words))
        _, take, over, parts, words = max(tries, key=lambda t: t[0])
        print(f'{k}: take {take}, sure {np.mean([w[3] for w in words]):.2f}' + (f', {over:.1f} beats too long' if over else ''))
        for (start, end, line), p in zip(lines, parts):
            at = int(start * BEAT * SR)
            out[at: at + len(p)] += p[: len(out) - at]
            print(f'   {start:6.2f} to {start + len(p) / SR / BEAT:6.2f} (by {end:5.1f})  {line}')
    sf.write(target, out, SR, subtype='PCM_24')


if __name__ == '__main__':
    {'record': record, 'place': place}[sys.argv[1]](*sys.argv[2:])
