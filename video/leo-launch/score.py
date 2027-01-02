"""The score and every sound in "One Address", made from nothing but numpy and scipy, so there is nothing to license.

    pip install numpy scipy
    python video/leo-launch/score.py score.wav [voice.wav]

With a voice (see voice.py), the music steps back whenever somebody speaks.

112.5 beats a minute, so that a beat is 32 frames. The film is about typing a question and getting an answer, so the keyboard is the first drum and the cursor the first
clock. Four notes run through it: G, C, D and E. The questions only ever get the first three. The E is the answer: it comes when the doors
open, when "yes" lands, when the button is pressed, and last of all when the address has been read.
Every time below is in beats and matches film.ts: if a hit moves there, move it here.
"""
import sys
import wave
from functools import lru_cache

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 48000
BEAT = 32 / 60
LENGTH = 128 * BEAT
N = round(SR * LENGTH)
rng = np.random.default_rng(436)

dry = np.zeros((2, N + SR * 5))    # drums and effects
music = np.zeros((2, N + SR * 5))  # everything that ducks under the kick
send = np.zeros((2, N + SR * 5))   # into the hall
echo = np.zeros((2, N + SR * 5))   # into the echo, three quarters of a beat

NOTE = {n: i for i, n in enumerate(['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'])}


def hz(name):
    return 261.6256 * 2 ** ((NOTE[name[:-1]] + 12 * (int(name[-1]) - 4)) / 12)


def T(seconds):
    return np.arange(int(seconds * SR)) / SR


def put(bus, sound, beat, gain=1.0, pan=0.0, wet=0.0, wait=0.0):
    """Mix a sound in at a beat. Pan is -1 to 1, equal power; a pan array moves it as it plays."""
    start = max(0, int(round(beat * BEAT * SR)))
    if sound.ndim == 1:
        angle = (np.asarray(pan) + 1) * np.pi / 4
        sound = np.stack([sound * np.cos(angle), sound * np.sin(angle)]) * 1.2
    end = min(start + sound.shape[1], bus.shape[1])
    piece = sound[:, : end - start] * gain
    bus[:, start:end] += piece
    if wet:
        send[:, start:end] += piece * wet
    if wait:
        echo[:, start:end] += piece * wait


def noise(seconds):
    return rng.standard_normal(int(seconds * SR))


def filt(x, kind, freq, order=2):
    return sosfilt(butter(order, freq, kind, fs=SR, output='sos'), x)


def fade(x, a=0.002, r=0.01):
    n, m = (max(1, min(int(v * SR), x.shape[-1] // 2)) for v in (a, r))
    x = x.copy()
    x[..., :n] *= np.linspace(0, 1, n)
    x[..., -m:] *= np.linspace(1, 0, m)
    return x


def every(a, b, step):
    return [float(v) for v in np.arange(a, b - 0.001, step)]



# ------------------------------------------------------------------ drums

kicks = []


@lru_cache(maxsize=None)
def kick_sound(low, long):
    t = T(long)
    body = np.sin(2 * np.pi * np.cumsum(low + 190 * np.exp(-t / 0.011) + 55 * np.exp(-t / 0.05)) / SR) * np.exp(-t / (long * 0.33))
    click = filt(noise(long), 'highpass', 2500) * np.exp(-t / 0.003) * 0.25
    return fade(np.tanh((body + click) * 2.0) * 0.85, 0.0008, 0.03)


def kick(b, gain=1.0, low=46, long=0.42):
    kicks.append((b * BEAT, gain))
    put(dry, kick_sound(low, long), b, 0.60 * gain)


def clap(b, gain=1.0):
    t = T(0.32)
    x = filt(noise(0.32), 'bandpass', (900, 5200))
    env = sum(np.where(t >= d, np.exp(-(t - d) / 0.007), 0) for d in (0, 0.011, 0.023)) * 0.6 + np.where(t >= 0.03, np.exp(-(t - 0.03) / 0.075), 0)
    tone = np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.05) * 0.7
    for side in (-0.35, 0.35):
        put(dry, fade(x * env * 0.5 + tone * 0.5), b + (0.004 if side > 0 else 0), 0.46 * gain, side, 0.35)
        x = np.roll(x, 311)


def hat(b, gain=1.0, open_=False, pan=0.25):
    long = 0.26 if open_ else 0.06
    put(dry, fade(filt(noise(long), 'highpass', 7600) * np.exp(-T(long) / (long * 0.32)), 0.0005), b, 0.22 * gain, pan, 0.06)


def tom(b, f=92, gain=1.0, pan=0.0, long=0.7):
    t = T(long)
    body = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.55 * np.exp(-t / 0.028))) / SR) * np.exp(-t / (long * 0.28))
    skin = filt(noise(long), 'bandpass', (f * 3, f * 14)) * np.exp(-t / 0.018) * 0.5
    put(dry, fade(np.tanh((body + skin) * 1.6) * 0.7), b, 0.42 * gain, pan, 0.30)


def wood(b, f=880, gain=1.0, pan=0.0):
    t = T(0.12)
    put(dry, fade((np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 2.42 * t)) * np.exp(-t / 0.014), 0.0004), b, 0.20 * gain, pan, 0.25)


def boom(b, gain=1.0, f=34, long=2.6):
    """The hit you feel more than hear."""
    t = T(long)
    low = np.sin(2 * np.pi * np.cumsum(f + 60 * np.exp(-t / 0.045)) / SR) * np.exp(-t / (long * 0.27))
    air = filt(noise(long), 'lowpass', 1300) * np.exp(-t / 0.16) * 0.42
    put(dry, fade(np.tanh((low * 1.2 + air) * 1.5) * 0.8, 0.001, 0.2), b, 0.46 * gain, 0, 0.30)


def crash(b, gain=1.0, long=2.6):
    t = T(long)
    for side in (-0.7, 0.7):
        put(dry, fade(filt(noise(long), 'highpass', 4200) * (np.exp(-t / 0.10) * 0.5 + np.exp(-t / 0.75) * 0.5), 0.001, 0.2), b, 0.21 * gain, side, 0.25)


def whoosh(b, long=0.9, gain=1.0, low=500, high=5200, peak=0.6, to=0.0, from_=0.0):
    """Air moving past. It is loudest `peak` of the way in, and that moment falls on the beat."""
    n = int(long * SR)
    p = np.arange(n) / n
    swell = np.where(p < peak, (p / peak) ** 2.4, np.exp(-(p - peak) / (1 - peak) * 4.5))
    x = noise(long)
    a, c = filt(x, 'bandpass', (low, low * 3)), filt(x, 'bandpass', (high * 0.4, high))
    put(dry, fade((a * (1 - swell) + c * swell) * swell, 0.01, 0.05), b - long * peak / BEAT, 0.30 * gain, np.linspace(from_, to, n), 0.25)


def riser(a, b, gain=1.0):
    long = (b - a) * BEAT
    p = np.linspace(0, 1, int(long * SR))
    out = np.zeros_like(p)
    x = noise(long)
    for k, f in enumerate(np.geomspace(300, 9000, 9)):
        out += filt(x, 'bandpass', (f * 0.75, min(f * 1.33, 20000))) * np.exp(-((p * 8.6 - k) / 1.5) ** 2)
    put(dry, fade(out * p ** 1.7, 0.02, 0.004), a, 0.30 * gain, 0, 0.2)


# ------------------------------------------------------------------ what plays the notes

def saw(f, t, phase=0.0):
    out = np.zeros_like(t)
    for k in range(1, max(2, int(min(40, 11000 / f)))):
        out += np.sin(2 * np.pi * k * f * t + phase * k) / k
    return out * 0.6


@lru_cache(maxsize=None)
def pad(f, seconds, bright=1400, a=0.25, r=0.5):
    """Slow strings: five saws, slightly apart, a different set in each ear."""
    t = T(seconds)
    out = []
    for side in (0, 1):
        x = sum(saw(f * 2 ** (c / 1200), t, 1.7 * k + side) for k, c in enumerate((-11 + side * 3, -5, 1 + side, 7, 12 - side * 2))) / 4
        out.append(fade(filt(x, 'lowpass', min(bright, 18000)), a, r))
    return np.stack(out)


def chord(b, beats, names, gain=1.0, bright=1400, a=0.25, r=0.5, wet=0.5, bus=None):
    for n in names.split():
        put(music if bus is None else bus, pad(hz(n), beats * BEAT + r, bright, a, r), b, 0.150 * gain * min(1.35, (300 / hz(n)) ** 0.25), 0, wet)


@lru_cache(maxsize=None)
def voice(f, seconds, a=0.2, r=0.4, open_=1.0):
    """Air's instrument: a breathing choir singing "ah"."""
    t = T(seconds)
    out = []
    for side in (0, 1):
        x = np.zeros_like(t)
        for k in range(4):
            wander = f * (1 + 0.0035 * np.sin(2 * np.pi * (4.6 + 0.37 * k + 0.2 * side) * t + k * 2 + side) + 0.0016 * (k - 1.5))
            phase = 2 * np.pi * np.cumsum(wander) / SR
            for m in range(1, max(2, int(min(24, 5200 / f)))):
                x += np.sin(m * phase + k * m) / m ** 1.1
        y = filt(x, 'bandpass', (560, 960)) * 1.0 + filt(x, 'bandpass', (1050, 1500)) * 0.8 * open_ + filt(x, 'bandpass', (2500, 3100)) * 0.35 * open_ + x * 0.10
        y += filt(noise(seconds), 'bandpass', (1800, 6500)) * 0.10
        out.append(fade(y / 4, a, r))
    return np.stack(out)


def sing(b, beats, names, gain=1.0, a=0.2, r=0.45, wet=0.8):
    for n in names.split():
        put(music, voice(hz(n), beats * BEAT + r, a, r), b, 0.170 * gain, 0, wet)


@lru_cache(maxsize=None)
def growl(f, seconds, grit=3.2):
    """Fire's instrument: a bass with its teeth out."""
    t = T(seconds)
    env = np.exp(-t / (seconds * 0.8))
    x = saw(f, t) + saw(f * 1.006, t, 1.0) + 0.8 * np.sin(2 * np.pi * f * t)
    wah = filt(x, 'lowpass', 900) * 0.7 + filt(x, 'bandpass', (500, 1900)) * np.exp(-t / 0.09) * 1.3
    y = np.tanh(wah * grit * env) * 0.75 + np.sin(2 * np.pi * f * t) * env * 0.34
    y = y + 0.55 * filt(y, 'bandpass', (700, 3200))
    return fade(filt(y, 'lowpass', 6500), 0.002, 0.02)


def bite(b, name, beats=0.24, gain=1.0, grit=3.2):
    put(music, growl(hz(name), beats * BEAT + 0.02, grit), b, 0.36 * gain, 0, 0.04)


@lru_cache(maxsize=None)
def sub_(f, seconds):
    t = T(seconds)
    return fade(np.tanh((np.sin(2 * np.pi * f * t) + 0.22 * np.sin(4 * np.pi * f * t)) * 1.2) * 0.8, 0.012, 0.06)


def sub(b, beats, name, gain=1.0):
    put(music, sub_(hz(name), beats * BEAT), b, 0.24 * gain)


@lru_cache(maxsize=None)
def drop_(f, ring=0.5):
    """Water's instrument: a marimba bar, with the small upward bend of a drop."""
    t = T(ring * 2.4)
    bend = f * (1 - 0.10 * np.exp(-t / 0.012))
    p = 2 * np.pi * np.cumsum(bend) / SR
    return fade(np.sin(p) * np.exp(-t / (ring * 0.42)) + 0.30 * np.sin(p * 3.93) * np.exp(-t / 0.045) + 0.10 * np.sin(p * 9.2) * np.exp(-t / 0.012), 0.0008, 0.05)


def pluck(b, name, gain=1.0, pan=0.0, ring=0.5, wet=0.45, wait=0.35):
    put(music, drop_(hz(name), ring), b, 0.165 * gain, pan, wet, wait)


@lru_cache(maxsize=None)
def tine(f):
    """Earth's instrument: a thumb piano on a wooden box."""
    t = T(1.3)
    knock = filt(noise(1.3), 'bandpass', (240, 900)) * np.exp(-t / 0.012) * 0.6
    return fade(np.sin(2 * np.pi * f * t) * np.exp(-t / 0.34) + 0.35 * np.sin(2 * np.pi * f * 5.42 * t) * np.exp(-t / 0.035) + 0.22 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t / 0.16) + knock, 0.0006, 0.08)


def thumb(b, name, gain=1.0, pan=0.0, wet=0.3):
    put(music, tine(hz(name)), b, 0.19 * gain, pan, wet, 0.12)


@lru_cache(maxsize=None)
def bell_(f, ring):
    t = T(ring * 3)
    parts = ((1, 1, 1), (2.0, 0.55, 0.62), (3.01, 0.28, 0.40), (4.2, 0.20, 0.22), (5.43, 0.12, 0.14), (8.1, 0.06, 0.07))
    return fade(sum(g * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t / (ring * d)) for k, g, d in parts if f * k < 16000), 0.0012, 0.1)


def bell(b, name, gain=1.0, pan=0.0, ring=0.9, wet=0.6, wait=0.0):
    put(music, bell_(hz(name), ring), b, 0.085 * gain, pan, wet, wait)


@lru_cache(maxsize=None)
def lead_(f, seconds):
    t = T(seconds)
    wob = 1 + 0.004 * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - 0.12) / 0.2, 0, 1)
    p = 2 * np.pi * np.cumsum(f * wob) / SR
    x = sum(np.sin(k * p) / k * (1.0 if k % 2 else 0.6) for k in range(1, max(2, int(min(18, 9000 / f)))))
    x2 = sum(np.sin(k * p * 1.0045 + k) / k for k in range(1, max(2, int(min(18, 9000 / f)))))
    return np.stack([fade(filt(np.tanh((x + x2 * s) * 0.8), 'lowpass', 4600), 0.012, 0.09) for s in (0.8, -0.8)])


def lead(b, name, beats, gain=1.0, wet=0.4, wait=0.25):
    put(music, lead_(hz(name), beats * BEAT + 0.08), b, 0.200 * gain, 0, wet, wait)



# ------------------------------------------------------------------ this film's own sounds

@lru_cache(maxsize=None)
def key_(kind):
    """A key going down: the click, then the wood of the desk."""
    t = T(0.09)
    r = np.random.default_rng(kind)
    x = r.standard_normal(len(t))
    click = filt(x, 'bandpass', (2300 + 260 * (kind % 5), 7200)) * np.exp(-t / 0.0022) * 1.2
    desk = np.sin(2 * np.pi * (205 + 17 * (kind % 7)) * t) * np.exp(-t / 0.013) * 0.85 + filt(x, 'bandpass', (420, 1300)) * np.exp(-t / 0.007) * 0.9
    return fade(click + desk, 0.0002, 0.02)


def key(b, gain=1.0, pan=0.0, kind=None):
    put(dry, key_(int(rng.integers(0, 24)) if kind is None else kind), b, 0.17 * gain, pan, 0.10)


def typing(count, first, last, gain=1.0, pan=0.0):
    for i in range(count):
        key(first + (last - first) * i / count, gain * (0.82 + 0.36 * rng.random()), pan + 0.12 * np.sin(i * 1.9))


def enter(b, gain=1.0):
    """The big one, on the right of the keyboard."""
    t = T(0.30)
    body = np.sin(2 * np.pi * np.cumsum(96 + 80 * np.exp(-t / 0.01)) / SR) * np.exp(-t / 0.05)
    put(dry, fade(body + filt(noise(0.30), 'bandpass', (700, 5000)) * np.exp(-t / 0.006) * 1.3, 0.0003, 0.05), b, 0.42 * gain, 0.12, 0.35)
    key(b + 0.17, 0.75 * gain, 0.12, 3)


@lru_cache(maxsize=None)
def stab_(f, seconds, bright):
    t = T(seconds)
    out = []
    for side in (0, 1):
        x = sum(saw(f * 2 ** (c / 1200), t, 1.3 * k + side) for k, c in enumerate((-9 + side * 2, 0, 8 - side * 2))) / 3
        open_ = np.exp(-t / 0.055)
        out.append(fade((filt(x, 'lowpass', bright) * open_ + filt(x, 'lowpass', bright * 0.28) * (1 - open_)) * np.exp(-t / (seconds * 0.5)), 0.002, 0.04))
    return np.stack(out)


def stab(b, names, gain=1.0, beats=0.42, bright=5200, wet=0.35, wait=0.18):
    for n in names.split():
        put(music, stab_(hz(n), beats * BEAT + 0.05, bright), b, 0.150 * gain, 0, wet, wait)


@lru_cache(maxsize=None)
def bass_(f, seconds):
    """Round and quick: it opens on the note and shuts straight after."""
    t = T(seconds)
    x = saw(f, t) + 0.5 * saw(f * 1.004, t, 0.7)
    y = filt(x, 'lowpass', 1500) * np.exp(-t / 0.045) * 0.9 + filt(x, 'lowpass', 330) * np.exp(-t / (seconds * 1.2)) + 0.75 * np.sin(2 * np.pi * f * t) * np.exp(-t / (seconds * 1.6))
    return fade(np.tanh(y * 1.25) * 0.8, 0.002, 0.025)


def bass(b, name, beats=0.3, gain=1.0):
    put(music, bass_(hz(name), beats * BEAT), b, 0.30 * gain, 0, 0.03)


@lru_cache(maxsize=None)
def glass_(f):
    t = T(1.8)
    parts = ((1, 1, 0.55), (2.32, 0.5, 0.30), (4.25, 0.35, 0.16), (6.63, 0.22, 0.09), (9.4, 0.12, 0.05))
    tap = filt(np.random.default_rng(int(f)).standard_normal(len(t)), 'highpass', 3000) * np.exp(-t / 0.0016) * 0.8
    return fade(sum(g * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t / d) for k, g, d in parts if f * k < 17000) + tap, 0.0004, 0.2)


def glass(b, name, gain=1.0, pan=0.0, wet=0.5, wait=0.25):
    put(music, glass_(hz(name)), b, 0.115 * gain, pan, wet, wait)


def paper(b, gain=1.0, long=0.55, from_=0.6, to=-0.6):
    """A page turning: it lifts, it rushes, it lands."""
    n = int(long * SR)
    p = np.arange(n) / n
    crackle = np.repeat(rng.random(n // 120 + 1), 120)[:n]
    x = filt(noise(long)[:n], 'bandpass', (900, 7500)) * (0.55 + 0.45 * crackle)
    env = np.sin(np.pi * np.clip(p / 0.85, 0, 1)) ** 1.6 * 0.75 + np.where(p > 0.80, np.exp(-(p - 0.80) * long / 0.012), 0) * 1.1
    put(dry, fade(x * env, 0.005, 0.01), b, 0.13 * gain, np.linspace(from_, to, n), 0.22)


def riffle(a, b, count, gain=1.0, from_=-0.8, to=0.8, up=True):
    """A deck of cards going past, one click each."""
    for i in range(count):
        p = i / max(1, count - 1)
        t = T(0.03)
        f = 1500 * 2 ** ((p if up else 1 - p) * 1.4)
        put(dry, fade(filt(noise(0.03), 'bandpass', (f, f * 2.6)) * np.exp(-t / 0.0035) + np.sin(2 * np.pi * f * 0.5 * t) * np.exp(-t / 0.004) * 0.6, 0.0003, 0.008), a + (b - a) * p, 0.20 * gain, from_ + (to - from_) * p, 0.2)


def sent(b, low='G5', high='C6'):
    """The question goes off, and is heard."""
    enter(b, 0.55)
    pluck(b, low, 0.8, 0.15, 0.22, 0.4, 0.2)
    pluck(b + 0.125, high, 1.0, 0.15, 0.30, 0.5, 0.3)


def opening(b, gain=1.0):
    """One room opening into the next."""
    whoosh(b + 0.42, 1.35, 1.05 * gain, 380, 6400, 0.62, 0.5, -0.5)
    boom(b, 0.50 * gain, 40, 1.4)


# ------------------------------------------------------------------ 0 to 16: a cursor, and everything people ask

t = T(9.5)
put(dry, fade(filt(noise(9.5), 'lowpass', 380) * (0.7 + 0.3 * np.sin(2 * np.pi * 0.17 * t)), 1.5, 2.0), 0, 0.040, 0, 0.5)
for b in range(4):
    wood(b, 1318, 0.60 if b % 2 == 0 else 0.42)
    tom(b, 54, 0.26, 0, 0.5)
chord(0, 4.0, 'C3 G3', 0.30, 500, 1.6, 1.0, 0.6)
for (text, first, last), note, names in zip((('what is a leo club?', 4, 5.8), ('what do you actually do?', 7, 8.6), ('who runs it?', 9.75, 10.6), ('can i join?', 11.6, 12.3)), ('G4', 'C5', 'D5', 'D5'), ('C3 G3 D4', 'A2 E3 C4 G4', 'F2 C3 A3 G4', 'G2 D3 C4 F4')):
    typing(len(text), first, last, 1.0)
    pluck(last, note, 1.15, 0, 0.5, 0.6, 0.45)
    bell(last, note, 0.7, 0.2, 0.8, 0.8)
    chord(first, 3.0 if first < 11 else 4.2, names, 0.50, 900, 0.35, 0.7, 0.6)
for k, b in enumerate(every(4, 15, 1)):
    kick(b, 0.34 + 0.035 * k, 48, 0.34)
    if b >= 7:
        hat(b + 0.5, 0.40 + 0.04 * k)
for b in every(6, 15, 2):
    wood(b + 1, 1318, 0.55, -0.35)
    wood(b + 1.75, 988, 0.36, 0.35)
for b, n in ((4, 'C2'), (7, 'A1'), (9.75, 'F1'), (11.6, 'G1'), (13, 'G1'), (14, 'G1')):
    bass(b, n, 0.9, 0.75)
RISE = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6', 'A6', 'C7', 'D7']
XS = (0, -8.6, 3.1, 8.4, -2.4, -9.5, 1.6, 9.6, -3.6, 10.5, -10.5, 3.4)
for i, (n, x) in enumerate(zip(RISE, XS)):                      # twelve more, all at once. No E among the first ones for long.
    b = 12.95 + i * 0.165
    pluck(b, n.replace('E', 'F'), 0.62 + 0.03 * i, x / 13, 0.18, 0.4, 0.2)
    key(b, 0.75, x / 13)
    key(b + 0.07, 0.45, x / 13)
long = 1.32 * BEAT
p = np.linspace(0, 1, int(long * SR))
gulp = np.sin(2 * np.pi * np.cumsum(90 * 2 ** (p ** 2 * 3.2)) / SR) * p ** 2.4 * 0.8 + filt(noise(long), 'bandpass', (500, 6500))[: len(p)] * p ** 3 * 0.9
put(dry, fade(gulp, 0.02, 0.004), 15.05, 0.34, 0, 0.25)

# ------------------------------------------------------------------ 16 to 24: one address, and enter

boom(16.4, 0.80, 38, 1.6)
kick(16.4, 0.9)
BURSTS = (('leo', 0, 'G4'), ('club', 0.5, 'C5'), ('of', 1, 'D5'), ('esoft', 1.35, 'G5'), ('uni', 2, 'D5'), ('colombo', 2.5, 'C5'), ('.esu', 3.3, 'D5'), ('.lk', 3.85, 'G5'))
for word, start, n in BURSTS:
    for i, _ in enumerate(word):
        key(16.6 + start + i * 0.095, 1.25 if i == 0 else 0.95, -0.35 + 0.7 * (start + i * 0.095) / 4.2)
    pluck(16.6 + start, n, 1.0, -0.3 + 0.6 * start / 4, 0.4, 0.5, 0.35)
    bass(16.6 + start, 'G1' if start < 2 else 'F1', 0.34, 0.8)
chord(16.6, 4.2, 'G2 D3 C4', 0.55, 1200, 0.5, 0.6, 0.6)
chord(20.6, 1.4, 'G2 D3 F3 C4', 0.80, 2600, 0.8, 0.02, 0.6)
for b in every(18, 22, 0.5):
    hat(b, 0.35 + 0.1 * (b - 18))
for b in (18, 19, 20, 21, 21.5):
    kick(b, 0.55)
pluck(20.75, 'C6', 0.8, 0.2, 0.3, 0.6)
riser(19.6, 21.98, 0.8)
enter(22, 1.5)
boom(22, 1.0, 36, 1.8)
kick(22, 1.1)
long = 0.95 * BEAT
p = np.linspace(0, 1, int(long * SR))
shoot = np.sin(2 * np.pi * np.cumsum(140 * 2 ** (p ** 1.7 * 4.4)) / SR) * p ** 1.5 * 0.35 + filt(noise(long), 'bandpass', (1200, 9000))[: len(p)] * p ** 2.4 * 0.75
put(dry, fade(shoot, 0.004, 0.004), 23.0, 0.42, 0, 0.25)
whoosh(22.95, 0.45, 0.5, 300, 2600, 0.85)

# ------------------------------------------------------------------ 24 to 46: hello

CHORDS = {'C': ('C3 G3 C4 E4 G4', 'C2'), 'Am': ('A2 E3 C4 E4 G4', 'A1'), 'F': ('F2 C3 A3 E4 G4', 'F1'), 'G': ('G2 D3 B3 D4 G4', 'G1'), 'Em': ('E2 B2 G3 D4 G4', 'E2'), 'Dm': ('D3 A3 C4 F4 A4', 'D2'), 'Gs': ('G2 D3 C4 D4 G4', 'G1')}
ARP = {'C': ('C5', 'E5', 'G5', 'C6', 'E6', 'G5', 'C6', 'D6'), 'Am': ('A4', 'C5', 'E5', 'A5', 'C6', 'E5', 'G5', 'E6'), 'F': ('A4', 'C5', 'F5', 'A5', 'C6', 'G5', 'E5', 'C6'), 'G': ('B4', 'D5', 'G5', 'B5', 'D6', 'G5', 'A5', 'D6'), 'Em': ('B4', 'E5', 'G5', 'B5', 'E6', 'G5', 'B5', 'D6'), 'Dm': ('A4', 'D5', 'F5', 'A5', 'C6', 'F5', 'A5', 'D6'), 'Gs': ('C5', 'D5', 'G5', 'C6', 'D6', 'G5', 'A5', 'D6')}


def groove(a, b, names, step=2, kicks_=1.0, claps=1.0, hats=1.0, low=1.0, chords_=1.0, notes=1.0, pads=0.5):
    """The band. Four on the floor, a bass that answers it, short chords, and glass running over the top."""
    line = names.split()
    for k, at in enumerate(every(a, b, step)):
        name = line[k % len(line)]
        voicing, root = CHORDS[name]
        size = min(step, b - at)
        up = root[:-1] + str(int(root[-1]) + 1)
        if low:
            for d, n, g, long in ((0, root, 1.0, 0.34), (0.5, root, 0.72, 0.2), (0.75, up, 0.80, 0.2), (1.25, root, 0.9, 0.3), (1.5, up, 0.62, 0.18), (1.75, root, 0.72, 0.18)):
                if d < size:
                    bass(at + d, n, long, low * g)
            sub(at, size - 0.05, root, 0.55 * low)
        if chords_:
            for d, g in ((0, 1.0), (0.75, 0.72), (1.5, 0.85)):
                if d < size:
                    stab(at + d, ' '.join(voicing.split()[1:]), chords_ * g)
        if pads:
            chord(at, size - 0.02, voicing, pads, 1900, 0.06, 0.25, 0.4)
        if notes:
            for j, d in enumerate(every(0, size, 0.25)):
                pluck(at + d, ARP[name][j % 8], notes * (0.72 if j % 3 == 0 else 0.45), 0.6 * np.sin(j * 1.9 + at), 0.28, 0.45, 0.3)
    for d in every(a, b, 1):
        if kicks_:
            kick(d, kicks_)
        if claps and int(round(d - a)) % 2 == 1:
            clap(d, claps)
        if hats:
            hat(d + 0.5, hats * 0.95, True, 0.2)
            for e in (0, 0.25, 0.75):
                hat(d + e, hats * (0.32 if e == 0 else 0.5), False, -0.25)


boom(24, 1.30)
crash(24, 1.15, 3.2)
whoosh(24.9, 1.5, 0.8, 300, 4200, 0.35)
groove(24, 32, 'C Am F G')
for i, n in enumerate(('G5', 'C6', 'D6', 'E6', 'G6', 'C7')):     # h e l l o .
    b = 25.35 + i * 0.25
    glass(b, n, 1.55 if i < 5 else 1.1, -0.6 + 0.24 * i)
    pluck(b, n[:-1] + str(int(n[-1]) - 1), 1.1, -0.6 + 0.24 * i, 0.4)
    wood(b, 700 + 90 * i, 0.5, -0.6 + 0.24 * i)
TUNE = ((0, 'G4', 0.65), (0.75, 'C5', 0.65), (1.5, 'D5', 0.42), (2, 'E5', 1.7))
REPLY = ((0, 'E5', 0.42), (0.5, 'G5', 0.65), (1.25, 'E5', 0.42), (1.75, 'D5', 0.95), (3, 'C5', 0.42), (3.5, 'D5', 0.42))


def tune(at, notes, gain=1.0, sparkle=0.4):
    for d, n, long in notes:
        lead(at + d, n, long, gain)
        if sparkle:
            glass(at + d, n[:-1] + str(int(n[-1]) + 1), sparkle)


tune(24, TUNE, 0.55)
tune(28, REPLY, 0.42, 0.25)
for b in (28, 30, 32):
    glass(b, 'G6', 0.45, -0.4)
    glass(b + 0.125, 'C7', 0.35, 0.4)

groove(32, 40, 'C Am F G', notes=0.8)
tune(36, TUNE, 0.58)
whoosh(33.9, 1.2, 0.95, 500, 6200, 0.5, -0.7, 0.7)
riffle(33.6, 35.75, 56, 0.85)
for i in range(18):                                              # the wall turning over, left to right
    glass(33.625 + i * 0.125, ('C5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6', 'A6')[i % 9 if i < 9 else 8 - i % 9], 0.40, -0.8 + 1.6 * i / 17)
whoosh(35.9, 1.5, 0.75, 350, 4200, 0.5)
boom(35.1, 0.42, 42, 1.0)


def scroll(a, b, gain=1.0):
    whoosh((a + b) / 2, (b - a) * BEAT * 1.3, 0.42 * gain, 600, 5200, 0.45)
    for k in range(14):
        p = k / 13
        put(dry, key_(k), a + (b - a) * (0.5 - 0.5 * np.cos(np.pi * p)), 0.05 * gain, 0.3, 0.05)


scroll(36.7, 38.0)
scroll(38.3, 39.6)
groove(40, 44, 'Am F', kicks_=0.62, claps=0, hats=0.7, low=0.72, chords_=0, notes=0.9, pads=0.75)
groove(44, 46, 'Gs', kicks_=0.7, claps=0, hats=0.8, low=0.8, chords_=0.35, notes=1.0, pads=0.9)
scroll(43.3, 44.4, 0.9)
glass(40.2, 'C6', 0.5, 0.6)
pluck(44.9, 'G5', 1.0, 0, 0.35)
pluck(45.0, 'D6', 0.9, 0, 0.35)
whoosh(44.95, 0.5, 0.5, 500, 3800, 0.8)
riser(44.2, 45.97, 0.75)
for k, b in enumerate(every(45, 45.99, 0.125)):
    clap(b, 0.14 + 0.055 * k)

# ------------------------------------------------------------------ 46 to 54: fire, air, water, earth, two beats each


def fire(b, gain=1.0, full=False):
    for d, n, long in ((0, 'F2', 0.24), (0.25, 'F2', 0.24), (0.5, 'A2', 0.24), (0.75, 'C3', 0.24)) + (((1.0, 'F2', 0.5), (1.5, 'C3', 0.24), (1.75, 'A2', 0.22)) if full else ()):
        bite(b + d, n, long, (1.0 if d < 1 else 0.78) * gain)
    put(dry, fade(np.tanh(filt(noise(0.9 if full else 0.5), 'bandpass', (90, 900)) * 1.6), 0.01, 0.35), b, 0.11 * gain, 0, 0.2)


def air(b, gain=1.0, full=False):
    sing(b, 1.85 if full else 0.92, 'B3 D4 G4 B4 D5', 1.45 * gain, 0.05, 0.3)
    whoosh(b + 0.3, 0.6, 0.7 * gain, 900, 8000, 0.45, 0.8, -0.8)
    if full:
        whoosh(b + 1.3, 0.9, 0.45 * gain, 700, 6000, 0.5, -0.8, 0.8)


def water(b, gain=1.0, full=False):
    for k, n in enumerate(('A4', 'C5', 'E5', 'G5', 'A5', 'C6', 'E6', 'G6') + (('E6', 'C6', 'A5', 'G5', 'E5', 'C5') if full else ())):
        pluck(b + k / (7.5 if full else 9), n, (1.15 if k < 8 else 0.85) * gain, 0.75 * np.sin(-1.2 + k * 0.45), 0.4, 0.6, 0.4)


def earth(b, gain=1.0, full=False):
    for d, f in ((0, 62), (0.5, 92), (0.75, 118), (0.875, 118)) + (((1.0, 62), (1.5, 92), (1.75, 104)) if full else ()):
        tom(b + d, f, 0.85 * gain, 0.3 - d * 0.3)
    for k, n in enumerate(('G4', 'D5', 'B4', 'D5') + (('G4', 'B4', 'D5', 'G5') if full else ())):
        thumb(b + k * 0.25, n, 1.2 * gain, 0.3 - k * 0.1)


for b, play, name in ((46, fire, 'F'), (48, air, 'G'), (50, water, 'Am'), (52, earth, 'G')):
    enter(b, 0.6)
    play(b, 0.8, True)
    voicing, root = CHORDS[name]
    chord(b, 1.92, voicing, 0.45, 1500, 0.01, 0.15, 0.3)
    sub(b, 1.9, root, 0.9)
    kick(b, 1.0)
    kick(b + 1, 0.72)
    clap(b + 1, 0.50)
    hat(b + 0.5, 0.5, True)
    hat(b + 1.5, 0.5, True)
    boom(b, 0.42, 42, 0.9)
    riffle(b + 0.05, b + 1.3, 32, 0.55)
riser(52.4, 53.97, 0.7)

# ------------------------------------------------------------------ 54 to 66: who runs it?

opening(54, 1.2)
crash(54, 0.9)
typing(12, 54.4, 55.4, 0.95, 0.1)
sent(55.75)
groove(54, 64, 'Am F C G F', notes=0, pads=0.6, chords_=0.95)
for a, names in ((54, 'A'), (56, 'F'), (58, 'C'), (60, 'G'), (62, 'F')):
    for d in every(0, 2, 0.5):
        bite(a + d + 0.25, names + ('1' if names in 'AFG' else '2'), 0.2, 0.42, 2.2)
    tom(a + 1.5, 96, 0.6, 0.35)
    tom(a + 1.75, 74, 0.7, -0.35)
whoosh(57.0, 1.3, 0.9, 400, 5200, 0.6, -0.8, 0.6)
whoosh(60.1, 1.7, 1.15, 420, 7000, 0.55, 0.9, -0.9)             # the ring goes round once
riffle(58.9, 61.3, 38, 0.60, 0.8, -0.8)
riffle(61.2, 62.5, 19, 1.10)                                     # and is dealt out flat
for k in range(19):
    pluck(61.2 + 1.3 * k / 18, ('C5', 'E5', 'G5', 'A5', 'C6', 'E6', 'G6')[k % 7], 0.46, -0.8 + 1.6 * k / 18, 0.2, 0.4, 0.2)
for k in range(12):
    glass(63 + k * 0.0833, ('A5', 'C6', 'E6', 'G6')[k % 4], 0.42 - 0.02 * k, -0.7 + 1.4 * k / 11)
tune(56, ((0, 'A4', 0.65), (0.75, 'C5', 0.65), (1.5, 'D5', 0.42), (2, 'E5', 1.7)), 0.55, 0.3)
tune(60, ((0, 'D5', 0.65), (0.75, 'G5', 0.65), (1.5, 'E5', 0.42), (2, 'D5', 0.9), (3, 'C5', 0.9)), 0.55, 0.3)
chord(64, 1.95, 'G2 D3 C4 G4', 0.8, 2600, 0.05, 0.1, 0.5)
sub(64, 1.9, 'G1', 0.8)
for b in (64, 65):
    kick(b, 0.7)
for k in range(8):
    key(64.9 + k * 0.09, 0.55, 0.1)
whoosh(65.5, 1.5, 1.1, 500, 7500, 0.75, -0.6, 0.8)
riser(64.4, 65.97, 0.6)

# ------------------------------------------------------------------ 66 to 78: what's new?

opening(66)
crash(66, 0.5, 3.2)
typing(11, 66.1, 67, 0.95, 0.1)
sent(67.35, 'A5', 'C6')
t = T(6.0)
put(dry, fade(filt(noise(6.0), 'bandpass', (500, 2400)) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.4 * t - 1.0)), 0.6, 1.0), 66, 0.036, np.sin(2 * np.pi * 0.25 * t) * 0.8, 0.4)
for a, name, choir in ((66, 'F', 'A3 C4 E4 G4'), (68, 'C', 'G3 C4 E4 G4'), (70, 'Dm', 'A3 D4 F4 A4'), (72, 'Am', 'A3 C4 E4 A4'), (74, 'F', 'A3 C4 F4 C5'), (76, 'Gs', 'G3 C4 D4 G4')):
    voicing, root = CHORDS[name]
    sing(a, 1.9, choir, 0.80, 0.14, 0.5)
    chord(a, 1.95, voicing, 0.50, 1700, 0.10, 0.4, 0.5)
    sub(a, 1.9, root, 0.85)
    for d, g in ((0, 0.9), (1.25, 0.6)):
        bass(a + d, root, 0.5, 0.75 * g)
    kick(a, 0.75)
    kick(a + 1.25, 0.45)
    clap(a + 1, 0.60)
    for k, d in enumerate(every(0, 2, 0.25)):
        bell(a + d, ARP[name][(k * 3) % 8], 0.52 if k % 4 == 0 else 0.34, 0.7 * np.sin(k * 1.7 + a), 0.3, 0.6, 0.35)
        hat(a + d, 0.50 if k % 4 == 2 else 0.26, False, 0.5 * np.sin(k))
whoosh(68.3, 1.4, 0.8, 380, 4200, 0.6)
boom(69, 0.34, 46, 0.7)
for b in (69.0, 70.2, 71.3, 72.4, 73.6):
    paper(b, 1.25)
tune(72, ((0, 'E5', 0.9), (1, 'G5', 0.9), (2, 'A5', 1.4), (3.5, 'G5', 0.42), (4, 'D5', 1.6)), 0.45, 0.35)
for k in range(16):
    paper(76.25 + k * 0.10, 0.45 + 0.02 * k, 0.30, rng.uniform(-0.9, 0.9), rng.uniform(-0.9, 0.9))
whoosh(77.4, 1.4, 1.05, 500, 7500, 0.75, 0.7, -0.7)
riser(76.4, 77.97, 0.7)

# ------------------------------------------------------------------ 78 to 98: what do you actually do?

opening(78)
crash(78, 0.7)
typing(24, 78.1, 79.5, 0.95, 0.1)
sent(79.8)
groove(78, 96, 'C G Am C G F Am G F', notes=1.05, chords_=0.55, pads=0.6)
SMALL = [fade(filt(noise(0.03), 'bandpass', (2500 + 500 * k, 9000)) * np.exp(-T(0.03) / 0.003), 0.0003, 0.008) for k in range(6)]
for i in range(220):                                             # the sea
    b = 79 + 17 * rng.random()
    put(dry, SMALL[i % 6], b, 0.030 + 0.03 * rng.random(), rng.uniform(-0.9, 0.9), 0.35)
for b, n, more in ((84.2, 'G5', 'G4 D5'), (88.2, 'C6', 'C5 G5'), (92.2, 'D6', 'D5 G5')):     # 12, 47, 436: G, C, D
    boom(b, 0.85, 36, 1.8)
    glass(b, n, 1.9, 0)
    glass(b + 0.125, n[:-1] + str(int(n[-1]) + 1), 0.7, 0.4)
    for m in more.split():
        lead(b, m, 1.5, 0.55)
        bell(b, m, 0.9, 0, 1.2)
    x = T(0.8)
    put(dry, fade(np.sin(2 * np.pi * np.cumsum(80 + 260 * (x / 0.8) ** 2 + 30 * np.sin(2 * np.pi * 11 * x)) / SR) * np.sin(np.pi * x / 0.8) ** 1.5), b + 0.05, 0.11, 0, 0.6)
for i in range(12):                                              # the twelve projects stand up, from the middle outwards
    wood(82.95 + abs(i - 5.5) * 0.13, 700 + 60 * i, 0.5, (i - 5.5) / 7)
for a, b in ((86.95, 88.2), (90.95, 92.2)):
    whoosh(b - 0.1, (b - a) * BEAT * 1.5, 1.0, 380, 5600, 0.72, -0.5, 0.5)
whoosh(95.1, 1.4, 0.95, 300, 5200, 0.7)
riffle(93.8, 95.9, 70, 0.75)
for k in range(24):
    pluck(93.8 + k / 12, ('C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6', 'A6', 'C7', 'D7')[k // 2], 0.36, -0.8 + 1.6 * k / 23, 0.2, 0.4, 0.2)
chord(96, 1.95, 'G2 D3 C4 F4', 0.85, 2400, 0.03, 0.1, 0.5)
sub(96, 1.9, 'G1', 0.9)
for b in (96, 96.75, 97.5):
    kick(b, 0.7)
clap(97, 0.6)
whoosh(97.7, 1.4, 1.05, 400, 5600, 0.7, 0, 0)
riffle(97.0, 98.1, 40, 0.6, 0.8, -0.8, False)
riser(96.4, 97.97, 0.65)

# ------------------------------------------------------------------ 98 to 110: can i join?

opening(98)
typing(11, 98.1, 98.95, 1.0, 0.1)
sent(99.25)
chord(98, 1.3, 'G2 D3 C4', 0.6, 1500, 0.03, 0.05, 0.5)
sub(98, 1.3, 'G1', 0.8)
for i, n in enumerate(('C6', 'D6', 'E6', 'E7')):                  # y e s .
    glass(99.35 + i * 0.16, n, 1.7 if i < 3 else 1.0, -0.4 + 0.25 * i)
    tom(99.35 + i * 0.16, 70 + 14 * i, 0.8, -0.4 + 0.25 * i)
boom(99.5, 1.0, 34, 2.2)
crash(99.5, 0.8)
lead(99.67, 'E5', 1.9, 0.9)
lead(99.67, 'G5', 1.9, 0.45)
for a, b, name in ((99.5, 101, 'C'), (101, 103, 'G'), (103, 105, 'Am'), (105, 107, 'F'), (107, 109, 'G')):
    voicing, root = CHORDS[name]
    chord(a, b - a - 0.03, voicing, 0.72, 2200, 0.02, 0.25, 0.4)
    sub(a, b - a - 0.05, root, 0.85)
    for k, d in enumerate(every(a, b, 0.25)):
        thumb(d, ARP[name][(0, 2, 1, 3, 2, 4, 3, 1)[k % 8]], 0.95 if k % 3 == 0 else 0.55, 0.5 * np.sin(k * 2.1 + a))
        wood(d, 1180 if k % 2 else 860, 0.50 if k % 8 in (2, 5) else 0.24, -0.5)
        hat(d, 0.55 if k % 2 else 0.30, False, 0.35)
    for d, g in ((0, 1.0), (0.75, 0.8), (1.25, 0.7), (1.5, 0.8)):
        if a + d < b:
            bass(a + d, root, 0.3, 0.9 * g)
for b in every(100, 109, 1):
    kick(b, 0.92)
    if int(b) % 2:
        clap(b, 0.85)
    tom(b + 0.375, 82, 0.45, 0.4)
    tom(b + 0.75, 70, 0.55, -0.4)
for b in (101.2, 103.0):
    pluck(b, 'G5', 1.0, 0, 0.3)
    pluck(b + 0.125, 'C6', 1.0, 0, 0.3)
    whoosh(b, 0.5, 0.45, 600, 4600, 0.7)
whoosh(105.9, 0.9, 0.6, 300, 2600, 0.9, 0.5, -0.4)
for k, (b, n) in enumerate(((106, 'G4'), (107, 'C5'), (108, 'D5'))):  # one step each
    tom(b, 88 + 16 * k, 1.1, -0.5 + 0.5 * k)
    boom(b, 0.45, 46 + 5 * k, 0.8)
    for o in (0, 1):
        pluck(b, n[:-1] + str(int(n[-1]) + o), 1.6 - 0.4 * o, -0.5 + 0.5 * k, 0.5, 0.5, 0.4)
    glass(b, n[:-1] + str(int(n[-1]) + 1), 1.0, -0.5 + 0.5 * k)
enter(109, 1.4)                                                    # and the button
boom(109, 0.95, 36, 1.8)
kick(109, 1.0)
crash(109, 0.6)
for n, g in (('E5', 1.5), ('E6', 1.3), ('G5', 0.8), ('C6', 0.8)):
    glass(109, n, g, 0.3)
lead(109, 'E5', 0.95, 0.8)
chord(109, 0.95, 'C2 G2 E3 C4 G4', 0.95, 3000, 0.01, 0.1, 0.5)
riser(108.4, 109.97, 0.6)

# ------------------------------------------------------------------ 110 to 116: different strengths, one purpose

for b, play in ((110, fire), (110.4, air), (110.8, water), (111.2, earth)):
    boom(b, 0.50, 40, 0.9)
    kick(b, 0.95)
    play(b, 0.80)
    whoosh(b, 0.5, 0.6, 500, 6000, 0.7)
chord(110, 1.98, 'F2 C3 A3 C4 G4', 0.7, 1700, 0.02, 0.05, 0.4)
chord(112, 0.86, 'G2 D3 C4 D4 G4', 0.9, 3200, 0.02, 0.02, 0.4)
sub(110, 1.95, 'F1', 0.85)
sub(112, 0.85, 'G1', 0.9)
for k, b in enumerate(every(112, 112.86, 0.125)):
    clap(b, 0.20 + 0.07 * k)
    tom(b, 70 + 10 * k, 0.6 + 0.05 * k, 0.4 * np.sin(k))
riser(111, 112.88, 1.1)
whoosh(112.92, 1.1, 1.1, 400, 7500, 0.94)

boom(113, 1.40)
crash(113, 1.3, 3.2)
groove(113, 115, 'C G', step=1, notes=0.8)
for b, play in ((113, air), (113, water), (114, earth), (114, air)):
    play(b, 0.55)
tune(113, ((0, 'E5', 0.45), (0.5, 'G5', 0.65), (1.25, 'E5', 0.2), (1.5, 'D5', 0.42)), 0.95, 0.5)
chord(115, 0.95, 'F2 C3 A3 C4 G4', 0.95, 2800, 0.01, 0.05, 0.4)
sub(115, 0.95, 'F1', 0.8)
lead(115, 'C5', 0.42, 0.8)
lead(115.5, 'D5', 0.42, 0.8)
kick(115, 0.9)
kick(115.5, 0.7)
whoosh(115.98, 1.3, 1.15, 350, 5200, 0.95)

# ------------------------------------------------------------------ 116 to 128: the address

boom(116, 1.15, 36, 2.6)
enter(116, 0.7)
t = T(5.5)
put(dry, fade(filt(noise(5.5), 'lowpass', 380), 0.5, 2.0), 116, 0.030, 0, 0.5)
chord(116, 4.8, 'F2 C3 G3 C4', 0.42, 900, 0.6, 0.6, 0.7)
for word, start, n in BURSTS:
    b = 117.3 + start * 0.62
    for i, _ in enumerate(word):
        key(b + i * 0.095 * 0.62, 1.15 if i == 0 else 0.85, -0.45 + 0.9 * (start + i * 0.095) / 4.2)
    pluck(b, n, 0.75, -0.3 + 0.6 * start / 4, 0.35, 0.5, 0.35)
whoosh(120.9, 0.8, 0.6, 500, 5200, 0.75)
for k in range(9):                                                 # the coin, spinning down
    b = 121.05 + (k / 8) ** 0.75 * 1.6
    glass(b, 'C7' if k % 2 else 'G6', 0.34 - 0.03 * k, 0.4 * (-1) ** k)
glass(121.05, 'C6', 1.3)
boom(121.05, 0.55, 40, 1.4)
pluck(121.6, 'G5', 0.9, -0.1, 0.3, 0.5)
pluck(121.72, 'C6', 0.9, 0.1, 0.3, 0.5)
key(122.1, 0.5)
for a, d, names, low in ((120.8, 2.15, 'F2 C3 A3 C4 G4', 'F1'), (123, 1, 'C3 G3 C4 E4', 'C2'), (124, 1, 'A2 E3 C4 E4 G4', 'A1'), (125, 1, 'G2 D3 B3 D4 G4', 'G1')):
    chord(a, d - 0.03, names, 0.62, 1800, 0.08, 0.4, 0.6)
    sub(a, d - 0.05, low, 0.7)
    for k, b in enumerate(every(a + (0.2 if a < 121 else 0), a + d, 0.25)):
        pluck(b, ARP['F' if a < 121 else 'C' if a == 123 else 'Am' if a == 124 else 'G'][k % 8], 0.36, 0.6 * np.sin(k * 1.9 + a), 0.28, 0.5, 0.3)
for b in every(122, 126, 1):
    kick(b, 0.55 + 0.06 * (b - 122))
    hat(b + 0.5, 0.6, True)
clap(123, 0.5)
clap(125, 0.6)
for b, n in ((123, 'G4'), (124, 'C5'), (125, 'D5')):                # G, C, D ...
    lead(b, n, 0.9, 0.72)
    glass(b, n[:-1] + '6', 0.8)
riser(124.6, 125.97, 0.5)
boom(126, 1.0, 33, 2.4)                                             # ... and the E
crash(126, 0.55, 2.4)
kick(126, 0.95)
lead(126, 'E5', 1.6, 0.75, 0.7)
for n, g, side in (('E6', 1.5, 0), ('G5', 0.9, -0.3), ('C6', 0.9, 0.3), ('G6', 0.5, 0.5)):
    glass(126, n, g, side)
chord(126, 1.7, 'C2 G2 E3 C4 G4', 0.95, 2800, 0.01, 0.5, 0.7)
sing(126, 1.5, 'E4 G4 C5', 0.7, 0.05, 0.6)
wood(127.5, 1318, 0.6)


# ------------------------------------------------------------------ the hall, the echo, and the mix

full = np.arange(music.shape[1]) / SR
duck = np.ones_like(full)
for at, gain in kicks:
    since = full - at
    dip = 0.50 * min(gain, 1.0)
    duck = np.minimum(duck, np.where(since < -0.004, 1, np.where(since < 0, 1 - dip * (since + 0.004) / 0.004, 1 - dip * np.exp(-np.maximum(since, 0) / 0.085))))
music = np.stack([filt(ch, 'highpass', 32) for ch in music]) * duck

gap = int(0.75 * BEAT * SR)
back = np.zeros_like(echo)
for k in range(1, 5):                                   # from side to side, a little darker each time
    x = np.stack([filt(ch, 'lowpass', 4200 / k ** 0.5) for ch in (echo if k % 2 else echo[::-1])])
    back[:, gap * k:] += x[:, : x.shape[1] - gap * k] * 0.50 ** k
send += back * 0.35

t = T(3.2)
hall = np.stack([filt(filt(noise(3.2), 'lowpass', 6500), 'highpass', 220) * np.exp(-t / 0.62) for _ in range(2)])
hall[:, : int(0.022 * SR)] = 0
hall /= np.sqrt((hall ** 2).sum(axis=1, keepdims=True))
wet = np.stack([fftconvolve(send[i], hall[i])[: send.shape[1]] for i in range(2)]) * (0.45 + 0.55 * duck)

mix = dry + music + back * 0.8 * duck + 0.60 * wet
# Breaths, before what matters: the thump, the doors, the four elements, one purpose, and the doors shutting.
for a, b, floor in ((16.34, 16.395, 0.05), (23.93, 23.995, 0.02), (45.95, 45.995, 0.25), (112.89, 112.995, 0.03), (115.95, 115.998, 0.20)):
    mix = mix * np.interp(full, [a * BEAT - 0.012, a * BEAT, b * BEAT - 0.003, b * BEAT], [1, floor, floor, 1])
# How loud each act is, next to the others.
mix = mix * np.interp(full / BEAT, [0, 11.9, 16, 23.9, 24, 39.9, 40, 45.9, 46, 65.9, 66, 77.9, 78, 109.9, 110, 115.9, 116, 122, 126, 128], [1.15, 1.15, 1.1, 1.0, 0.92, 0.92, 1.05, 1.05, 0.95, 0.95, 1.10, 1.10, 0.95, 0.95, 0.95, 0.95, 1.12, 1.12, 1.05, 1.05])

mix = np.stack([filt(ch, 'highpass', 26) for ch in mix[:, :N]])
mix += np.stack([0.55 * filt(ch, 'highpass', 2200, 1) for ch in mix])
if len(sys.argv) > 2:
    import soundfile
    voice, rate = soundfile.read(sys.argv[2], always_2d=True)
    assert rate == SR, f'the voice must be {SR} Hz'
    voice = np.pad(voice.mean(1), (0, N))[:N]
    voice = voice * np.interp(np.arange(N) / SR / BEAT, [45.9, 46, 54, 54.2], [1, 1.35, 1.35, 1])   # the four elements are one short word each
    # Where somebody is speaking: open a moment early, hold through the gaps between words, close slowly.
    step = SR // 100
    on = np.sqrt((voice[: N // step * step].reshape(-1, step) ** 2).mean(1)) > 0.006
    room = np.zeros(len(on))
    for k in np.flatnonzero(on):
        room[max(0, k - 10): k + 22] = 1
    shape = np.concatenate([np.linspace(0, 1, 14), np.linspace(1, 0, 34)])
    room = np.convolve(np.pad(room, 40, 'edge'), shape / shape.sum(), 'same')[40:-40]
    room = np.clip(np.interp(np.arange(N) / step, np.arange(len(room)), room), 0, 1)
    # Less of everything, and least of all where speech lives; the kick keeps its weight.
    body = np.stack([filt(ch, 'bandpass', (280, 4200), 1) for ch in mix])
    mix = (mix - body * 0.76 * room) * (1 - 0.40 * room)
    near = fftconvolve(np.pad(voice, (0, 0)), hall.mean(0))[:N]
    mix = mix + 2.15 * voice + 0.05 * near / (np.abs(near).max() + 1e-9)
mix = np.tanh(mix) / np.tanh(1.1)
mix[:, -int(0.7 * SR):] *= np.cos(np.linspace(0, np.pi / 2, int(0.7 * SR))) ** 1.2
mix *= 10 ** (-3.7 / 20) / np.abs(mix).max()

with wave.open(sys.argv[1], 'wb') as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes((np.clip(mix.T, -1, 1) * 32767).astype('<i2').tobytes())
print('peak', 20 * np.log10(np.abs(mix).max()), 'rms', 20 * np.log10(np.sqrt((mix ** 2).mean())))
