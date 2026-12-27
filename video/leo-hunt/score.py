"""The score and every sound in "And to All, a Good Hunt", made from nothing but numpy and scipy. "Jingle Bells" (1857) is in the public domain and
everything else was written for this film, so there is nothing to license.

    pip install numpy scipy
    python video/leo-hunt/score.py score.wav [voice.wav]

With a voice (see voice.py), the music steps back whenever somebody speaks.

120 beats a minute, swung, so the short beats come late. Presents tiptoe on plucked strings in D minor for as long as they are hiding, and
the same tune is in F major once the hunt is on. The coal gets a trombone. The end is the tune again, slowly, on a music box.
Every time below is in beats and matches film.ts: if a hit moves there, move it here.
"""
import sys
import wave
from functools import lru_cache

import numpy as np
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

SR = 48000
BEAT = 0.5
LENGTH = 120 * BEAT
N = int(SR * LENGTH)
rng = np.random.default_rng(639)

dry = np.zeros((2, N + SR * 5))    # drums and effects
music = np.zeros((2, N + SR * 5))
send = np.zeros((2, N + SR * 5))   # into the hall

NOTE = {n: i for i, n in enumerate(['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'])}


def hz(name):
    return 261.6256 * 2 ** ((NOTE[name[:-1]] + 12 * (int(name[-1]) - 4)) / 12)


def T(seconds):
    return np.arange(int(seconds * SR)) / SR


def put(bus, sound, beat, gain=1.0, pan=0.0, wet=0.0):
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


def swing(b):
    """The second half of a beat comes late, as if it had been skipped to."""
    whole = np.floor(b + 1e-6)
    d = b - whole
    return whole + (d / 0.5 * 0.64 if d <= 0.5 else 0.64 + (d - 0.5) / 0.5 * 0.36)


# ------------------------------------------------------------------ the players

@lru_cache(maxsize=None)
def pizz_(f, ring):
    """A plucked string: it starts bright and closes at once."""
    t = T(ring * 2.6)
    x = sum(np.sin(2 * np.pi * f * k * np.sqrt(1 + 0.0002 * k * k) * t + k) / k ** 0.8 * np.exp(-t * (1 + 0.65 * k) / ring) for k in range(1, 15) if f * k < 14000)
    knock = filt(np.random.default_rng(int(f)).standard_normal(len(t)), 'bandpass', (180, 1400)) * np.exp(-t / 0.009) * 0.6
    return fade(np.tanh((x + knock) * 0.8), 0.0008, 0.05)


def pizz(b, names, gain=1.0, pan=0.0, ring=0.30, wet=0.35):
    for n in names.split():
        put(music, pizz_(hz(n), ring), b, 0.25 * gain, pan, wet)


@lru_cache(maxsize=None)
def box_(f):
    """A music box: a steel tooth and the little click before it."""
    t = T(2.6)
    parts = ((1, 1, 0.85), (2.0, 0.30, 0.45), (3.0, 0.16, 0.28), (6.27, 0.20, 0.07), (11.4, 0.08, 0.02))
    tick = filt(np.random.default_rng(int(f)).standard_normal(len(t)), 'highpass', 4500) * np.exp(-t / 0.0012) * 0.35
    return fade(sum(g * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t / d) for k, g, d in parts if f * k < 17000) + tick, 0.0006, 0.3)


def tooth(b, names, gain=1.0, pan=0.0, wet=0.55):
    for n in names.split():
        put(music, box_(hz(n)), b, 0.115 * gain, pan, wet)


@lru_cache(maxsize=None)
def glock_(f, ring):
    t = T(ring * 3)
    parts = ((1, 1, 1), (2.76, 0.42, 0.40), (5.40, 0.22, 0.18), (8.93, 0.10, 0.08))
    return fade(sum(g * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t / (ring * d)) for k, g, d in parts if f * k < 17500), 0.0008, 0.1)


def glock(b, names, gain=1.0, pan=0.0, ring=0.55, wet=0.45):
    for n in names.split():
        put(music, glock_(hz(n), ring), b, 0.095 * gain, pan, wet)


@lru_cache(maxsize=None)
def bass_(f, seconds):
    t = T(seconds)
    x = sum(np.sin(2 * np.pi * f * k * t + 0.4 * k) / k ** 1.25 * np.exp(-t * (0.8 + 0.55 * k) / 0.42) for k in range(1, 12))
    thumb = filt(np.random.default_rng(int(f * 7)).standard_normal(len(t)), 'bandpass', (120, 900)) * np.exp(-t / 0.012) * 0.5
    return fade(np.tanh((x + thumb) * 1.1) * 0.85, 0.003, 0.05)


def bass(b, name, beats=0.9, gain=1.0):
    put(music, bass_(hz(name), beats * BEAT), b, 0.34 * gain, 0, 0.08)


@lru_cache(maxsize=None)
def horn_(f, seconds, wah, slide):
    """Brass: the harder it is blown the brighter it gets. `wah` closes a hand over it, `slide` is where the note comes from, in semitones."""
    t = T(seconds)
    bend = 2 ** (slide / 12 * np.exp(-t / 0.05)) * (1 + 0.006 * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - 0.22) / 0.3, 0, 1))
    p = 2 * np.pi * np.cumsum(f * bend) / SR
    blow = np.minimum(1, t / 0.035) * (0.72 + 0.28 * np.exp(-t / 0.12)) * np.where(t > seconds - 0.10, np.clip((seconds - t) / 0.10, 0, 1), 1)
    x = np.zeros_like(t)
    for k in range(1, max(2, int(min(26, 9500 / f)))):
        x += np.sin(k * p + 0.3 * k) / k ** 0.75 * blow ** (1 + 0.16 * k)
    if wah:
        hand = 0.5 - 0.5 * np.cos(2 * np.pi * np.clip(t / seconds, 0, 1) ** 0.6)
        x = filt(x, 'lowpass', 520) * (1 - hand) + filt(x, 'bandpass', (420, 1900)) * hand * 1.5
    return fade(np.tanh(x * 0.55), 0.004, 0.02)


def brass(b, names, beats=0.4, gain=1.0, wah=False, slide=0.0, wet=0.4):
    for i, n in enumerate(names.split()):
        put(music, horn_(hz(n), beats * BEAT, wah, slide), b, 0.13 * gain, -0.3 + 0.2 * i, wet)


def saw(f, t, phase=0.0):
    out = np.zeros_like(t)
    for k in range(1, max(2, int(min(40, 11000 / f)))):
        out += np.sin(2 * np.pi * k * f * t + phase * k) / k
    return out * 0.6


@lru_cache(maxsize=None)
def strings_(f, seconds, bright, a, r, shake):
    t = T(seconds)
    out = []
    for side in (0, 1):
        x = sum(saw(f * 2 ** (c / 1200), t, 1.7 * k + side) for k, c in enumerate((-9 + side * 3, 1 + side, 10 - side * 2))) / 3
        if shake:
            x = x * (0.62 + 0.38 * np.sin(2 * np.pi * (11.5 + side) * t))
        out.append(fade(filt(x, 'lowpass', bright), a, r))
    return np.stack(out)


def strings(b, beats, names, gain=1.0, bright=1500, a=0.25, r=0.5, wet=0.6, shake=False):
    for n in names.split():
        put(music, strings_(hz(n), beats * BEAT + r, bright, a, r, shake), b, 0.125 * gain * min(1.35, (300 / hz(n)) ** 0.25), 0, wet)


@lru_cache(maxsize=None)
def choir_(f, seconds, a, r, small):
    """A few voices singing "la". The small ones have small heads, so their vowels sit higher."""
    t = T(seconds)
    up = 1.35 if small else 1.0
    out = []
    for side in (0, 1):
        x = np.zeros_like(t)
        for k in range(4):
            wander = f * (1 + 0.0045 * np.sin(2 * np.pi * (5.0 + 0.37 * k + 0.2 * side) * t + k * 2 + side) + 0.0018 * (k - 1.5)) * 2 ** (-0.8 / 12 * np.exp(-t / 0.03))
            phase = 2 * np.pi * np.cumsum(wander) / SR
            for m in range(1, max(2, int(min(24, 6000 / f)))):
                x += np.sin(m * phase + k * m) / m
        y = filt(x, 'bandpass', (620 * up, 1050 * up)) + filt(x, 'bandpass', (1150 * up, 1650 * up)) * 0.8 + filt(x, 'bandpass', (2600 * up, 3300 * up)) * 0.4 + x * 0.10
        out.append(fade(y / 4, a, r))
    return np.stack(out)


def choir(b, beats, names, gain=1.0, a=0.2, r=0.45, wet=0.7, small=False):
    for n in names.split():
        put(music, choir_(hz(n), beats * BEAT + r, a, r, small), b, 0.165 * gain, 0, wet)


# ------------------------------------------------------------------ drums

def kick(b, gain=1.0):
    t = T(0.35)
    put(dry, fade(np.tanh((np.sin(2 * np.pi * np.cumsum(50 + 120 * np.exp(-t / 0.014)) / SR) * np.exp(-t / 0.11) + filt(noise(0.35), 'lowpass', 900) * np.exp(-t / 0.006) * 0.4) * 1.5) * 0.8, 0.001, 0.03), b, 0.42 * gain, 0, 0.06)


def brush(b, gain=1.0, long=0.16, pan=0.2):
    """Wire brushes: more of a stroke than a hit."""
    t = T(long)
    put(dry, fade(filt(noise(long), 'bandpass', (2200, 9500)) * (1 - np.exp(-t / 0.006)) * np.exp(-t / (long * 0.36)), 0.002, 0.02), b, 0.20 * gain, pan, 0.10)


def snare(b, gain=1.0, pan=0.0):
    t = T(0.20)
    put(dry, fade(filt(noise(0.20), 'bandpass', (1400, 8500)) * np.exp(-t / 0.045) + np.sin(2 * np.pi * 198 * t) * np.exp(-t / 0.035) * 0.7, 0.0006, 0.02), b, 0.26 * gain, pan, 0.18)


def roll(a, b, from_=0.2, to=1.0):
    """A drum roll. Both sticks bounce, neither quite evenly."""
    beat, i = a, 0
    while beat < b:
        p = (beat - a) / (b - a)
        snare(beat, (from_ + (to - from_) * p ** 1.6) * (0.75 + 0.25 * rng.random()), -0.12 if i % 2 else 0.12)
        beat += 0.0615 * (0.93 + 0.14 * rng.random())
        i += 1


SLEIGH = []
for _ in range(5):
    t = T(0.30)
    x = np.zeros_like(t)
    for _ in range(26):
        at, f = rng.exponential(0.011), rng.uniform(5200, 12500)
        x += np.where(t >= at, np.sin(2 * np.pi * f * (t - at)) * np.exp(-(t - at) / rng.uniform(0.025, 0.08)), 0) * rng.uniform(0.3, 1)
    SLEIGH.append(fade(x / 6, 0.0005, 0.03))


def sleigh(b, gain=1.0, pan=-0.25):
    put(dry, SLEIGH[int(rng.integers(0, 5))], b, 0.135 * gain, pan, 0.22)


def timpani(b, name='F2', gain=1.0, long=1.8):
    f, t = hz(name), T(long)
    x = sum(g * np.sin(2 * np.pi * f * k * t * (1 + 0.02 * np.exp(-t / 0.05))) * np.exp(-t / (long * d)) for k, g, d in ((1, 1, 0.34), (1.5, 0.55, 0.22), (1.98, 0.35, 0.16), (2.44, 0.2, 0.10)))
    put(dry, fade(np.tanh((x + filt(noise(long), 'lowpass', 700) * np.exp(-t / 0.012) * 0.7) * 1.2) * 0.8, 0.001, 0.1), b, 0.36 * gain, 0.1, 0.40)


def boom(b, gain=1.0, f=36, long=2.2):
    t = T(long)
    low = np.sin(2 * np.pi * np.cumsum(f + 60 * np.exp(-t / 0.045)) / SR) * np.exp(-t / (long * 0.27))
    put(dry, fade(np.tanh((low * 1.2 + filt(noise(long), 'lowpass', 1300) * np.exp(-t / 0.16) * 0.42) * 1.5) * 0.8, 0.001, 0.2), b, 0.44 * gain, 0, 0.30)


def crash(b, gain=1.0, long=2.6):
    t = T(long)
    for side in (-0.7, 0.7):
        put(dry, fade(filt(noise(long), 'highpass', 4200) * (np.exp(-t / 0.10) * 0.5 + np.exp(-t / 0.75) * 0.5), 0.001, 0.2), b, 0.19 * gain, side, 0.25)


def wood(b, f=880, gain=1.0, pan=0.0):
    t = T(0.12)
    put(dry, fade((np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 2.42 * t)) * np.exp(-t / 0.014), 0.0004), b, 0.20 * gain, pan, 0.25)


def whoosh(b, long=0.9, gain=1.0, low=500, high=5200, peak=0.6, from_=0.0, to=0.0):
    """Air moving past. It is loudest `peak` of the way in, and that moment falls on the beat."""
    n = int(long * SR)
    p = np.arange(n) / n
    swell = np.where(p < peak, (p / peak) ** 2.4, np.exp(-(p - peak) / (1 - peak) * 4.5))
    x = noise(long)
    put(dry, fade((filt(x, 'bandpass', (low, low * 3))[:n] * (1 - swell) + filt(x, 'bandpass', (high * 0.4, high))[:n] * swell) * swell, 0.01, 0.05), b - long * peak / BEAT, 0.28 * gain, np.linspace(from_, to, n), 0.25)


# ------------------------------------------------------------------ this film's own sounds

def torch(b, gain=1.0, pan=0.0):
    """The switch on the side of a torch: down, then the spring."""
    t = T(0.06)
    for wait, f, g in ((0, 2300, 1.0), (0.055, 3400, 0.55)):
        put(dry, fade(np.sin(2 * np.pi * f * t) * np.exp(-t / 0.0028) + np.sin(2 * np.pi * f * 0.31 * t) * np.exp(-t / 0.008) * 0.9 + filt(noise(0.06), 'highpass', 2500) * np.exp(-t / 0.0015), 0.0002, 0.01), b + wait, 0.36 * gain * g, pan, 0.45)


def glitter(a, b, count=26, gain=1.0, names=('A5', 'C6', 'D6', 'F6', 'G6', 'A6', 'C7', 'D7', 'F7')):
    for i in range(count):
        p = i / count
        glock(a + (b - a) * p + rng.uniform(-0.03, 0.03), names[int(np.clip(p * len(names) + rng.integers(-1, 2), 0, len(names) - 1))], gain * rng.uniform(0.25, 0.6), rng.uniform(-0.8, 0.8), 0.35, 0.7)


def boing(b, f=190, gain=1.0, pan=0.0, up=1.9, long=0.32):
    """Something small pushing off the floor."""
    t = T(long)
    p = 2 * np.pi * np.cumsum(f * up ** (t / long) * (1 + 0.05 * np.sin(2 * np.pi * 26 * t) * np.exp(-t / 0.1))) / SR
    put(dry, fade((np.sin(p) + 0.4 * np.sin(2 * p) + 0.15 * np.sin(3 * p)) * np.exp(-t / (long * 0.4)), 0.002, 0.03), b, 0.22 * gain, pan, 0.2)


def pat(b, gain=1.0, pan=0.0, f=130):
    """... and landing on it."""
    t = T(0.14)
    put(dry, fade(np.sin(2 * np.pi * np.cumsum(f + 90 * np.exp(-t / 0.008)) / SR) * np.exp(-t / 0.028) + filt(noise(0.14), 'bandpass', (300, 2400)) * np.exp(-t / 0.014) * 0.5, 0.0006, 0.02), b, 0.32 * gain, pan, 0.2)


def beep(b, names, gain=1.0):
    for i, n in enumerate(names.split()):
        t = T(0.13)
        x = np.sin(2 * np.pi * hz(n) * t) + 0.25 * np.sin(4 * np.pi * hz(n) * t)
        put(dry, fade(x * np.exp(-t / 0.07), 0.002, 0.03), b + i * 0.16, 0.19 * gain, 0, 0.25)


def coin(b, step, gain=1.0, pan=0.0):
    for wait, n in ((0, ('F5', 'G5', 'A5', 'C6', 'D6', 'F6', 'G6', 'A6')[step % 8]), (0.14, ('C6', 'D6', 'F6', 'G6', 'A6', 'C7', 'D7', 'F7')[step % 8])):
        glock(b + wait, n, 1.25 * gain, pan, 0.42 if wait else 0.14, 0.3)


CLAPS = [fade(filt(rng.standard_normal(int(0.05 * SR)), 'bandpass', (c * 0.6, c * 1.7)) * np.exp(-T(0.05) / 0.007), 0.0004, 0.01) for c in (900, 1200, 1500, 1900, 2400, 1050, 1350, 1700)]


def applause(a, b, gain=1.0, rise=0.8, fall=2.0, people=150):
    """A hall full of hands: a few hundred claps a second, no two alike."""
    n = int((b - a) * BEAT * SR)
    p = np.arange(n) / SR
    env = np.clip(p / (rise * BEAT), 0, 1) * np.clip((n / SR - p) / (fall * BEAT), 0, 1)
    out = np.zeros((2, n + SR // 10))
    for ch in range(2):
        for clap in CLAPS:
            hits = np.zeros(n)
            where = rng.integers(0, n, int(people * n / SR / 4))
            hits[where] = rng.uniform(0.3, 1.0, len(where)) * env[where]
            y = fftconvolve(hits, clap)
            out[ch, : len(y)] += y[: out.shape[1]]
    put(dry, out, a, 0.105 * gain, 0, 0.35)


def cheer(a, b, gain=1.0):
    n = int((b - a) * BEAT * SR)
    p = np.arange(n) / n
    env = np.sin(np.pi * p ** 0.45) ** 1.2
    for side in (-0.6, 0, 0.6):
        x = np.zeros(n)
        for _ in range(7):
            f = rng.uniform(260, 620)
            phase = 2 * np.pi * np.cumsum(f * (1 + 0.25 * np.sin(np.pi * np.clip(p * rng.uniform(1.0, 1.6), 0, 1))) * (1 + 0.012 * np.sin(2 * np.pi * rng.uniform(4, 7) * p * n / SR))) / SR
            x += sum(np.sin(k * phase) / k for k in range(1, 9))
        x = filt(x, 'bandpass', (700, 1300)) + 0.6 * filt(x, 'bandpass', (2200, 3200)) + 1.2 * filt(rng.standard_normal(n), 'bandpass', (700, 3000))
        put(dry, fade(x * env, 0.05, 0.1), a, 0.020 * gain, side, 0.7)


def bell_toll(b, gain=1.0, name='F3'):
    f, t = hz(name), T(5.0)
    parts = ((0.5, 0.45, 2.2), (1, 0.8, 1.5), (1.19, 0.5, 1.2), (1.5, 0.38, 0.9), (2.0, 0.75, 0.8), (2.52, 0.3, 0.5), (3.0, 0.22, 0.4), (4.1, 0.2, 0.25), (5.4, 0.12, 0.15))
    put(dry, fade(sum(g * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t / d) for k, g, d in parts) + filt(noise(5.0), 'bandpass', (800, 4000)) * np.exp(-t / 0.006) * 0.8, 0.0008, 1.0), b, 0.20 * gain, 0, 0.6)


# ------------------------------------------------------------------ the band

CHORDS = {'F': ('A3 C4 F4', 'F2', 'A2', 'C3', 'E2'), 'Dm': ('A3 D4 F4', 'D2', 'F2', 'A2', 'Ab2'), 'Gm': ('Bb3 D4 G4', 'G2', 'Bb2', 'D3', 'B2'), 'C7': ('Bb3 E4 G4', 'C2', 'E2', 'G2', 'E2'), 'Bb': ('Bb3 D4 F4', 'Bb1', 'D2', 'F2', 'B1'), 'A7': ('G3 Db4 E4', 'A1', 'Db2', 'E2', 'Db2')}
TUNE = ((0, 'A4', 0.4), (0.5, 'C5', 0.4), (1, 'F5', 0.4), (1.5, 'A5', 0.4), (2, 'A5', 0.9), (3, 'F5', 0.4), (3.5, 'D5', 0.4), (4, 'G5', 0.4), (4.5, 'F5', 0.4), (5, 'D5', 0.4), (5.5, 'Bb4', 0.4), (6, 'C5', 0.4), (6.5, 'E5', 0.4), (7, 'G5', 0.9),
        (8, 'A5', 0.9), (9, 'F5', 0.4), (9.5, 'C5', 0.4), (10, 'D5', 0.4), (10.5, 'F5', 0.4), (11, 'A5', 0.9), (12, 'Bb5', 0.4), (12.5, 'A5', 0.4), (13, 'G5', 0.4), (13.5, 'F5', 0.4), (14, 'G5', 0.4), (14.5, 'E5', 0.4), (15, 'C5', 0.9))


def band(a, b, names, low=1.0, chops=1.0, brushes=1.0, bells=1.0, kicks=0.0, step=2):
    """Two beats to a chord. The bass walks, the plucked strings answer it off the beat, and somebody shakes the sleigh bells."""
    line = names.split()
    for k, at in enumerate(every(a, b, step)):
        voicing, root, third, fifth, near = CHORDS[line[k % len(line)]]
        if low:
            bass(at, root, 0.95, low)
            if at + 1 < b:
                bass(at + 1, fifth if k % 2 else third, 0.85, low * 0.85)
            if at + 1.5 < b and k % 2:
                bass(swing(at + 1.5), near, 0.3, low * 0.6)
        if chops:
            for d in (0.5, 1.5):
                if at + d < b:
                    pizz(swing(at + d), voicing, chops * 0.62, 0.3 if d < 1 else -0.3, 0.16)
    for d in every(a, b, 1):
        odd = int(round(d - a)) % 2
        if brushes:
            brush(d, brushes * (0.95 if odd else 0.5), 0.20 if odd else 0.12)
            brush(swing(d + 0.5), brushes * 0.42, 0.08)
        if bells:
            sleigh(d, bells * (0.65 if odd else 1.0))
            sleigh(swing(d + 0.5), bells * 0.55)
        if kicks:
            kick(d, kicks * (0.7 if odd else 1.0))
            if odd:
                snare(d, kicks * 0.62)


def tune(a, play, from_=0.0, to=16.0, up=0, gain=1.0):
    for d, n, long in TUNE:
        if from_ <= d < to:
            play(swing(a + d - from_), n[:-1] + str(int(n[-1]) + up), gain * (1.0 if d % 1 == 0 else 0.78), 0.35 * np.sin(d * 2.1))


# ------------------------------------------------------------------ 0 to 17: tiptoe

t = T(9.0)
put(dry, fade(filt(noise(9.0), 'lowpass', 340) * (0.7 + 0.3 * np.sin(2 * np.pi * 0.13 * t)), 0.8, 2.0), 0, 0.045, 0, 0.5)
torch(1.5, 1.0, 0.3)
torch(1.62, 0.7, 0.3)
torch(1.74, 0.9, 0.3)
TIPTOE = ((2, 'D3'), (3, 'A3'), (4, 'D3'), (5, 'A3'), (6, 'Bb2'), (7, 'F3'), (8, 'A2'), (9, 'E3'), (10, 'D3'), (11, 'A3'), (12, 'G2'), (13, 'D3'), (14, 'A2'), (15, 'Db3'))
for b, n in TIPTOE:
    pizz(b, n, 1.15, -0.1, 0.42)
    brush(b, 0.30, 0.10)
for b, names in ((2.5, 'F4 A4'), (3.5, 'F4 A4'), (4.5, 'F4 A4'), (6.5, 'D4 F4'), (7.5, 'D4 F4'), (8.5, 'Db4 G4'), (10.5, 'F4 A4'), (12.5, 'D4 G4'), (14.5, 'Db4 G4')):
    pizz(swing(b), names, 0.50, 0.3, 0.14)
for b, n in ((4, 'D5'), (4.5, 'F5'), (5, 'A5'), (5.5, 'Ab5'), (6, 'A5'), (7, 'F5'), (7.5, 'D5'), (8, 'E5'), (8.5, 'Db5'), (9, 'A4'), (10, 'D5'), (10.5, 'F5'), (11, 'A5'), (12, 'Bb5'), (12.5, 'G5'), (13, 'D5')):
    tooth(swing(b), n, 0.75, 0.25)
strings(2, 7.8, 'D3 A3', 0.34, 700, 1.2, 0.8)
strings(10, 5.9, 'D3 A3', 0.34, 700, 0.6, 0.3)
glitter(4.9, 6.9, 30, 0.95)                                          # the sign lights up
choir(5.4, 2.2, 'D4 A4 F5', 0.42, 0.5, 0.9)
whoosh(3.2, 1.8, 0.35, 300, 1800, 0.5, -0.7, 0.4)
boing(2.5, 170, 0.45, -0.8)
pat(3.05, 0.4, -0.9)
for b, f, side in ((10.6, 175, -0.5), (12.25, 215, -0.1), (12.45, 250, 0.3)):  # each present jumps when the light finds it, and jumps again
    wood(b - 0.9, f * 6, 0.45, side)
    boing(b, f, 1.0, side)
    pat(b + 0.55, 0.9, side * 1.3)
    boing(b + 0.62, f * 1.2, 0.7, side * 1.4)
    pat(b + 1.1, 0.7, side * 1.8)
timpani(13.25, 'D2', 1.0)                                            # some big
brass(13.25, 'D2 A2 D3', 1.7, 0.95)
strings(13.25, 1.6, 'D2 A2 F3', 0.6, 900, 0.02, 0.4)
tooth(15.2, 'D7', 1.15, 0.1)                                          # some small
tooth(15.45, 'A6', 0.7, 0.1)
boing(16.05, 420, 0.7, 0.05, 2.4, 0.22)
glitter(16.1, 16.8, 18, 1.1)
whoosh(16.88, 0.8, 1.0, 500, 6500, 0.85)

# ------------------------------------------------------------------ 17 to 33: the elves decide

band(17, 21, 'F Dm Gm C7', 0.75, 0.7, 0.6, 0.55, step=1)
turns = 21.2 - 4.2 * (np.arange(0.5, 13) / 13) ** (1 / 2.1)           # the ornament passes edge-on, and is somebody else
for k, b in enumerate(sorted(turns)):
    f = 1500 - 70 * k
    wood(b, f, 0.60 + 0.02 * k, 0.4 * (-1) ** k)
    tooth(b, ('F5', 'A5', 'C6', 'D6', 'F6', 'A6', 'C7')[(6 - k) % 7], 0.55, 0.3 * (-1) ** k)
    whoosh(b, 0.16, 0.30, 700, 4200, 0.5)
strings(17, 4.2, 'C4 E4 G4 Bb4', 0.40, 1600, 1.4, 0.1, 0.6, True)
for i, (n, m) in enumerate((('F5', 'F2'), ('A5', 'A2'), ('C6', 'C3'), ('F6', 'F2'))):  # four teams
    b = 21.5 + i * 0.5
    side = -0.6 + 0.4 * i
    pat(b, 1.2, side, 95)
    glock(b, n, 1.5, side)
    pizz(b, ('F4 A4', 'A4 C5', 'C5 E5', 'F5 A5')[i], 1.0, side, 0.3)
    bass(b, m, 0.5, 1.0)
    tooth(b + 0.25, n, 0.7, side)
crash(23, 0.35, 1.4)
band(23.5, 25.5, 'F', 0.8, 0.8, 0.7, 0.7)
band(25.5, 33.5, 'Dm Gm C7 F', 1.0, 1.0, 1.0, 0.95, 0.45)
tune(25.5, glock, 2, 6, 0, 0.9)
tune(25.5, tooth, 2, 6, 1, 0.6)
whoosh(26.4, 0.7, 0.5, 300, 2200, 0.85, -0.8, -0.3)
for b, side in ((26.5, -0.4), (28.0, 0.4), (29.5, -0.4)):              # the cradle
    wood(b, 620, 1.7, side)
    pat(b, 1.3, side, 150)
    glock(b, 'C7', 0.9, side, 0.3)
    whoosh(b + 0.75, 0.6, 0.34, 300, 1800, 0.5, side, -side * 2)
for i in range(60):                                                  # sixty stitches
    b = 29.6 + i * 0.036
    x = T(0.03)
    f = 900 * 2 ** (i / 60 * 1.8)
    put(dry, fade(np.sin(2 * np.pi * f * x) * np.exp(-x / 0.005) + filt(noise(0.03), 'highpass', 3000) * np.exp(-x / 0.002) * 0.6, 0.0003, 0.008), b, 0.17, np.sin((i + 45) / 60 * 2 * np.pi) * 0.7, 0.25)
SCALE = ('F4', 'G4', 'A4', 'Bb4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'Bb5', 'C6')
for i, n in enumerate(SCALE):                                        # twelve presents round the clock
    b = 31.95 + i * 0.1
    side = 0.6 * np.sin(i / 12 * 2 * np.pi)
    glock(b, n, 0.95, side, 0.3)
    pat(b, 0.45, side, 180)

# ------------------------------------------------------------------ 33 to 41: the clock

for k in range(8):
    b = 33.5 + k * 0.5
    wood(b, 1250 if k % 2 == 0 else 930, 1.5, 0.15 * (-1) ** k)
    wood(b + 0.03, 3100, 0.4, 0.15 * (-1) ** k)
    pizz(b, 'D3' if k % 2 == 0 else 'A2', 0.95, 0, 0.18)
strings(33.5, 4.0, 'D3 A3', 0.45, 800, 0.4, 0.2)
strings(35.5, 4.0, 'F4 A4', 0.40, 1500, 0.8, 0.05, 0.6, True)
strings(37.4, 2.0, 'E3 Bb3 C4 G4', 0.75, 2400, 0.5, 0.02, 0.6, True)
last = 37.4
for k in range(400):                                                 # it runs away with itself
    p = (last - 37.4) / 2.0
    if p >= 1:
        break
    wood(last, 1000 + 1300 * p, 0.9 - 0.35 * p, 0.6 * np.sin(k))
    last += 0.5 * (1 - p) ** 1.6 + 0.045
roll(37.6, 39.4, 0.15, 0.9)
whoosh(39.42, 1.6, 0.9, 400, 7000, 0.95)
boom(39.45, 1.0, 38, 1.8)                                            # go!
crash(39.45, 1.1)
timpani(39.45, 'F2', 1.2)
brass(39.45, 'F3 A3 C4 F4', 0.7, 1.35)
brass(40.5, 'F3 A3 C4 F4', 0.25, 0.9)
for i in range(12):
    whoosh(39.6 + i * 0.06, 0.5, 0.30, 500, 5200, 0.4, 0, rng.uniform(-1, 1))
glitter(39.6, 40.9, 16, 0.8)
whoosh(41.0, 0.7, 0.6, 400, 4200, 0.8)

# ------------------------------------------------------------------ 41 to 46: find it, scan it

for b, n in ((41, 'D3'), (42, 'A2'), (43, 'Bb2'), (44, 'A2')):
    pizz(b, n, 1.1, 0, 0.4)
    sleigh(b, 0.35)
for b, names in ((41.5, 'F4 A4'), (42.5, 'E4 G4'), (43.5, 'D4 F4'), (44.5, 'Db4 G4')):
    pizz(swing(b), names, 0.55, 0.3, 0.15)
for b, side in ((41.2, -0.3), (42.7, 0.3)):                          # the string creaks
    x = T(0.5)
    p = 2 * np.pi * np.cumsum(330 + 60 * np.sin(2 * np.pi * 1.1 * x + b)) / SR
    put(dry, fade(np.sign(np.sin(p)) * (0.5 + 0.5 * np.sin(2 * np.pi * 37 * x)) * np.sin(np.pi * x / 0.5) ** 2, 0.02, 0.05), b, 0.020, side, 0.4)
glock(41.6, 'A6', 0.7, 0, 0.6)
tooth(41.7, 'D7', 0.5)
beep(43.45, 'A5', 0.35)
beep(43.7, 'A5', 0.35)
x = T(0.7)
put(dry, fade(np.sin(2 * np.pi * np.cumsum(520 + 260 * np.sin(2 * np.pi * 1.15 * x)) / SR), 0.08, 0.1), 43.6, 0.030, 0, 0.3)
beep(45, 'C6 F6', 1.2)
glock(45.05, 'F6 C7', 0.9, 0, 0.6)
whoosh(45.88, 1.0, 1.2, 350, 7500, 0.94)
strings(45, 0.95, 'C4 E4 G4 Bb4', 0.7, 2800, 0.3, 0.02, 0.5, True)

# ------------------------------------------------------------------ 46 to 54: run!

boom(46, 0.9, 40, 1.6)
crash(46, 0.9)
band(46, 52, 'F Dm Gm C7 F Bb', 1.1, 1.0, 1.1, 1.0, 0.85, 1)
tune(46, glock, 0, 6, 0, 1.15)
tune(46, pizz, 0, 6, 0, 0.8)
brass(46, 'F3 A3 C4', 0.35, 0.9)
for b, names in ((47.5, 'A3 C4 F4'), (48.5, 'Bb3 D4 G4'), (49.5, 'Bb3 E4 G4'), (50.5, 'A3 C4 F4'), (51.5, 'D4 F4 Bb4')):
    brass(swing(b), names, 0.22, 0.62)
for i in range(8):
    coin(46.8 + i * 0.5, i, 0.85, 0.5 * (-1) ** i)
    whoosh(47.7 + i * 0.5, 0.45, 0.42, 500, 4600, 0.5, 0.2 * (-1) ** i, 0.9 * (-1) ** i)
for i in range(40):                                                  # all of them hopping as we go by
    pat(46.4 + i * 0.13, 0.20 + 0.15 * rng.random(), rng.uniform(-0.9, 0.9), rng.uniform(110, 210))
whoosh(52.0, 1.6, 0.9, 260, 4200, 0.55)
for i, n in enumerate(('C4', 'E4', 'G4', 'Bb4', 'C5', 'E5', 'G5', 'Bb5', 'C6', 'E6', 'G6', 'Bb6', 'C7')):   # and up
    pizz(50.9 + i * 0.13, n, 0.75, -0.6 + i * 0.1, 0.4)
strings(51.0, 2.4, 'C3 G3 Bb3 E4', 0.65, 2000, 0.5, 0.1)
beep(52.55, 'A5', 0.45)
beep(52.8, 'A5', 0.45)
beep(53.5, 'C6 F6', 1.2)
glock(53.55, 'F6 A6 C7', 0.8, 0, 0.8)
strings(53.5, 0.9, 'F3 C4 F4 A4', 0.7, 2200, 0.02, 0.4)
bass(53.5, 'F2', 0.9)

# ------------------------------------------------------------------ 54 to 62: the golden one

whoosh(54.9, 1.4, 0.7, 260, 3200, 0.6)
choir(54.4, 3.0, 'F4 A4 C5', 0.55, 0.4, 0.5)
glitter(54.1, 55.6, 14, 0.8)
tooth(55.7, 'F6 A6', 1.0)
strings(54.2, 3.0, 'F3 C4 A4', 0.50, 1500, 0.6, 0.3)
for i, b in enumerate((56.0, 57.0, 58.0, 59.0)):                      # it knows
    pizz(b, ('D3', 'E3', 'F3', 'G3')[i], 0.9, 0, 0.3)
    pizz(b + 0.25, ('A2', 'Bb2', 'C3', 'D3')[i], 0.6, 0, 0.3)
for i in range(4):                                                   # four torches, running
    side = -0.9 + 0.6 * i
    for k in range(18):
        b = 57.3 + i * 0.055 + 3.3 * (k / 18) ** 0.85
        pat(b, 0.28 + 0.03 * k, side * (1 - k / 20), 100 + 18 * i)
strings(57.2, 3.5, 'G3 Bb3 E4 G4', 0.75, 2600, 1.4, 0.03, 0.6, True)
roll(57.6, 60.7, 0.08, 1.05)
for k in range(14):
    wood(59.0 + k * 0.12, 1700 + 60 * k, 0.30 + 0.02 * k, 0.2 * (-1) ** k)
whoosh(60.72, 1.8, 0.9, 300, 7000, 0.96)
boom(60.75, 1.15, 38, 2.0)
crash(60.75, 1.2, 2.6)
timpani(60.75, 'F2', 1.2)
for b, names, long in ((60.75, 'F3 A3 C4 F4', 0.22), (61.0, 'F3 A3 C4 F4', 0.22), (61.25, 'A3 C4 F4 A4', 1.0)):
    brass(b, names, long, 1.3)
glitter(60.8, 62.2, 34, 1.25)
applause(60.8, 62.7, 0.5, 0.2, 1.2)

# ------------------------------------------------------------------ 62 to 70.5: coal

for b in (62.95, 63.1, 63.25):
    wood(b, 300, 0.45, -0.3)
    pat(b, 0.3, -0.3, 160)
x = T(0.12)
put(dry, fade(np.sin(2 * np.pi * np.cumsum(260 + 900 * np.exp(-x / 0.02)) / SR) * np.exp(-x / 0.022) + filt(noise(0.12), 'bandpass', (500, 3500)) * np.exp(-x / 0.008), 0.0004, 0.02), 63.45, 0.24, -0.3, 0.3)      # not over the word
long = 0.9 * BEAT                                                    # up it goes, and down
x = T(long)
p = np.linspace(0, 1, len(x))
put(dry, fade(np.sin(2 * np.pi * np.cumsum(700 + 900 * np.sin(np.pi * p ** 0.8) - 350 * p) / SR), 0.02, 0.02), 63.47, 0.035, np.linspace(-0.3, 0.1, len(x)), 0.3)
pat(64.35, 2.0, 0.1, 58)
boom(64.35, 0.75, 44, 0.9)
x = T(0.3)
put(dry, fade(filt(noise(0.3), 'bandpass', (200, 1600)) * np.exp(-x / 0.05), 0.001, 0.05), 64.35, 0.30, 0.1, 0.3)
whoosh(64.95, 0.5, 0.4, 200, 1500, 0.9)
boom(65, 1.2, 33, 1.6)
timpani(65, 'D2', 0.8, 1.2)
pat(65, 1.6, 0.3, 70)
for b, n, long in ((65.6, 'D4', 0.42), (66.1, 'Db4', 0.42), (66.6, 'C4', 0.42), (67.1, 'B3', 1.9)):   # what a pity
    brass(b, n, long, 1.7, True, -0.8)
    pizz(b, n[:-1] + '2', 0.7, 0, 0.3)
x = T(0.75)
put(dry, fade(np.sign(np.sin(2 * np.pi * np.cumsum(95 + 60 * (x / 0.75) ** 2) / SR)) * (0.5 + 0.5 * np.sin(2 * np.pi * 23 * x)) * (x / 0.75), 0.02, 0.02), 67.85, 0.030, 0.3, 0.4)
boom(69.35, 1.0, 36, 1.4)
pat(69.35, 1.8, 0.3, 80)
x = T(0.6)
put(dry, fade(filt(noise(0.6), 'bandpass', (180, 1400)) * np.exp(-x / 0.14), 0.001, 0.1), 69.35, 0.30, 0.3, 0.4)
for k in range(5):                                                   # somebody coughs, far away
    x = T(0.05)
    put(dry, fade(np.sin(2 * np.pi * (4300 + 60 * (k % 2)) * x) * np.sin(np.pi * x / 0.05), 0.004, 0.01), 69.9 + k * 0.09, 0.022, 0.6, 0.5)

# ------------------------------------------------------------------ 70.5 to 77: a carol, and a pose

wood(70.6, 420, 0.9)                                                 # the microphone is on
put(dry, fade(np.sin(2 * np.pi * 2350 * T(0.22)) * np.linspace(0, 1, len(T(0.22))) ** 2, 0.02, 0.04), 70.55, 0.018, 0, 0.6)
band(71, 77, 'F F F', 0.95, 0.75, 0.9, 1.35, 0.4)
CAROL = ((71, 'A', 0.42, 'F'), (71.5, 'A', 0.42, 'F'), (72, 'A', 0.85, 'F'), (73, 'A', 0.42, 'F'), (73.5, 'A', 0.42, 'F'), (74, 'A', 0.85, 'F'), (75, 'A', 0.42, 'F'), (75.5, 'C', 0.42, 'A'), (76, 'F', 0.65, 'C'), (76.75, 'G', 0.22, 'Bb'))
for b, n, long, under in CAROL:                                      # in F, "jingle bells" is A, A, A
    hi = n + ('5' if n == 'C' else '4')
    choir(b, long, f'{hi} {under}4', 1.35, 0.015, 0.09, 0.35, True)
    choir(b, long, f"{under}3 {'C4' if n != 'C' else 'F4'}", 0.8, 0.015, 0.09, 0.35)
    glock(b, n + ('6' if n == 'C' else '5'), 0.85, 0.3)
    boing(b, 240, 0.16, rng.uniform(-0.6, 0.6))
x = T(0.9)
put(dry, fade(np.sin(2 * np.pi * np.cumsum(3200 + 5200 * (x / 0.9) ** 0.6) / SR) * (x / 0.9), 0.05, 0.004), 75.15, 0.016, 0.4, 0.3)     # the flash, charging
x = T(0.16)
for wait, g in ((0, 1.0), (0.11, 0.8)):                               # cheese
    put(dry, fade(filt(noise(0.16), 'bandpass', (1200, 9000)) * np.exp(-x / 0.008) + np.sin(2 * np.pi * 620 * x) * np.exp(-x / 0.006), 0.0004, 0.02), 77 + wait, 0.62 * g, 0, 0.3)
put(dry, fade(filt(noise(0.8), 'highpass', 5000) * np.exp(-T(0.8) / 0.16), 0.0006, 0.1), 77.02, 0.20, 0, 0.4)
choir(77, 0.8, 'A4 F4 C5', 1.0, 0.012, 0.5, 0.6, True)
glock(77, 'A6 F6', 1.0, 0, 0.8)
kick(77, 0.8)

# ------------------------------------------------------------------ 77 to 86: six thirty-nine

long = 0.95 * BEAT                                                   # the print winds out
x = T(long)
put(dry, fade(saw(118, x) * (0.6 + 0.4 * np.sign(np.sin(2 * np.pi * 34 * x))) + filt(noise(long), 'bandpass', (1500, 5000)) * 0.12, 0.02, 0.03), 77.35, 0.052, 0.1, 0.2)
whoosh(79.4, 1.0, 0.6, 350, 3600, 0.6, 0, -0.4)
strings(78.3, 2.7, 'D3 A3 D4 F4', 0.60, 1300, 0.7, 0.3)
timpani(79.1, 'D2', 1.0)
pat(79.1, 1.4, 0, 70)
for k in range(4):
    wood(79.5 + k * 0.5, 1250 if k % 2 == 0 else 930, 1.2, 0.2 * (-1) ** k)
whoosh(80.85, 0.4, 0.5, 400, 3000, 0.7, 0.4, 0.4)
wood(81.0, 330, 1.8, 0.4)
pat(81.0, 1.6, 0.4, 85)
bell_toll(81, 1.25, 'D3')
bell_toll(83, 1.0, 'D3')
strings(81, 4.0, 'Bb2 F3 Bb3 D4', 0.62, 1300, 0.2, 0.5)
strings(83, 2.1, 'G2 D3 Bb3 E4', 0.62, 1100, 0.3, 0.3)
for b, side in ((82.6, -0.7), (83.2, -0.25), (83.8, 0.25), (84.4, 0.7), (85.0, 0.1)):    # one by one
    torch(b, 1.25, side)
for b, n in ((82.6, 'A5'), (83.2, 'F5'), (83.8, 'E5'), (84.4, 'Db5')):
    tooth(b + 0.05, n, 0.9)

# ------------------------------------------------------------------ 86 to 104.6: the winners

roll(86, 88.7, 0.22, 0.8)
whoosh(88.2, 2.6, 0.8, 220, 2600, 0.5)
for i in range(26):                                                  # rings along the rail
    glock(87.25 + 2.0 * (i / 26) ** 0.9, ('D7', 'E7', 'F7', 'A6')[i % 4], 0.16, 0.8 * (-1) ** i, 0.06, 0.3)


def arrive(b, names, low, gain=1.0):
    boom(b, 0.8 * gain, 42, 1.2)
    pat(b, 1.6 * gain, 0, 75)
    crash(b, 0.6 * gain, 1.8)
    timpani(b, low, gain)
    brass(b, names, 0.55, 1.15 * gain)


arrive(88.75, 'F3 Bb3 D4', 'F2', 0.85)
glock(89.2, 'D6 F6', 1.0, 0.5)
applause(88.85, 91.0, 0.55, 0.3, 1.2)
roll(89.2, 90.7, 0.22, 0.75)
arrive(90.75, 'G3 C4 E4', 'C2', 1.0)
glock(91.2, 'E6 G6', 1.0, -0.5)
applause(90.85, 93.4, 0.65, 0.3, 1.6)
for i in range(26):                                                  # the lights come on
    glock(92.7 + i * 0.05, ('F5', 'A5', 'C6', 'D6', 'F6', 'A6', 'C7', 'D7')[min(7, i // 3)], 0.55, -0.8 + 1.6 * i / 25, 0.3)
for i, b in enumerate((92.7, 93.2, 93.7)):
    boing(b, 200 + 30 * i, 0.55, -0.9 + 0.1 * i)
    pat(b + 0.5, 0.6, -0.85 + 0.1 * i)
band(93, 97, 'Gm C7', 0.95, 0.9, 1.0, 1.0, 0.7)
tune(93, glock, 4, 8, 0, 0.9)
strings(93, 4.4, 'G3 Bb3 E4', 0.5, 1600, 1.2, 0.05, 0.5, True)
roll(95.4, 97.4, 0.15, 1.15)
whoosh(97.42, 1.7, 1.0, 350, 7500, 0.95)
arrive(97.5, 'F3 A3 C4 F4 A4', 'F2', 1.35)                            # the Elves
crash(97.5, 1.0, 3.0)
cheer(97.5, 103.5, 1.25)
applause(97.5, 105.4, 1.0, 0.3, 2.4, 230)
band(97.5, 103.5, 'F Dm Gm C7 F Bb', 1.1, 1.0, 1.1, 1.15, 0.95, 1)
tune(97.5, glock, 8, 14, 0, 1.2)
tune(97.5, pizz, 8, 14, 0, 0.75)
tune(97.5, lambda b, n, g, pan: brass(b, n, 0.42, 0.62 * g), 8, 14, -1)
glitter(97.55, 99.3, 24, 1.1)
for i in range(30):                                                  # one hundred and five
    b = 99.5 + 3.1 * (1 - (1 - i / 30) ** 0.625)
    wood(b, 1000 * 2 ** (i / 30 * 1.3), 0.55, 0.1)
boom(102.75, 1.0, 38, 2.0)
crash(102.75, 1.1, 3.0)
timpani(102.75, 'F2', 1.2)
for b, names, long in ((102.75, 'F3 A3 C4 F4', 0.2), (103.0, 'F3 A3 C4 F4', 0.2), (103.25, 'A3 C4 F4 A4', 1.2)):
    brass(b, names, long, 1.25)
glitter(102.8, 104.6, 28, 1.0)

# ------------------------------------------------------------------ 104.6 to 120: goodnight

t = T(8.0)
put(dry, fade(filt(noise(8.0), 'bandpass', (300, 1500)) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.11 * t)), 1.0, 2.0), 104.2, 0.016, 0.5 * np.sin(2 * np.pi * 0.07 * t), 0.5)
for a, long, names, low in ((104.75, 2.2, 'F3 C4 F4 A4', 'F2'), (107, 2, 'D3 A3 D4 F4', 'D2'), (109, 1.5, 'Bb2 F3 Bb3 D4', 'Bb1'), (110.5, 1.5, 'C3 G3 Bb3 E4', 'C2'), (112, 2, 'F3 C4 F4 A4', 'F2'), (114, 2, 'Bb2 F3 Bb3 D4', 'Bb1'), (116, 2.4, 'C3 G3 Bb3 E4', 'C2')):
    strings(a, long, names, 0.52, 1200, 0.4, 0.7, 0.7)
    choir(a, long, ' '.join(names.split()[1:]), 0.30, 0.5, 0.7, 0.9)
    bass(a, low, 1.8, 0.75)
LULLABY = ((105, 'A5'), (105.5, 'C6'), (106, 'F6'), (107, 'A6'), (108, 'F6'), (108.5, 'D6'), (109, 'G6'), (109.5, 'F6'), (110, 'D6'), (110.5, 'C6'), (111, 'E6'), (111.5, 'G6'), (112, 'A6'), (113, 'F6'), (113.5, 'C6'), (114, 'D6'), (114.5, 'F6'), (115, 'Bb6'), (115.5, 'A6'), (116, 'G6'), (117, 'E6'))
for b, n in LULLABY:
    tooth(swing(b), n, 1.05, 0.2 * np.sin(b))
    if b % 2 == 1:
        tooth(b, n[:-1] + '5', 0.45)
for b in every(105, 116, 1):
    sleigh(b, 0.34 if int(b) % 2 else 0.20)
whoosh(108.4, 1.2, 0.5, 350, 3600, 0.6, 0.5, 0.2)
glock(109.0, 'F6 C7', 0.7, 0.2, 0.9)
for i, (b, n) in enumerate(((116.4, 'A3'), (116.75, 'Bb3'), (117.0, 'B3'))):     # one of them was never found
    pizz(b, n, 1.0, 0.6, 0.2)
    pat(b, 0.45, 0.7, 150)
pizz(117.25, 'F5 C5', 1.0, 0.6, 0.15)
boing(117.75, 230, 1.0, 0.7)
pat(118.2, 0.8, 0.95)
torch(118.55, 1.3)
tooth(118.75, 'F6 A6 C7', 0.95)
strings(118.4, 0.7, 'F3 C4 F4 A4', 0.5, 1000, 0.1, 0.9)
bass(118.75, 'F2', 1.8, 0.7)

# ------------------------------------------------------------------ the hall, and the mix

t = T(2.8)
hall = np.stack([filt(filt(noise(2.8), 'lowpass', 6000), 'highpass', 200) * np.exp(-t / 0.55) for _ in range(2)])
hall[:, : int(0.018 * SR)] = 0
hall /= np.sqrt((hall ** 2).sum(axis=1, keepdims=True))
wet = np.stack([fftconvolve(send[i], hall[i])[: send.shape[1]] for i in range(2)])
mix = (dry + np.stack([filt(ch, 'highpass', 32) for ch in music]) + 0.62 * wet)[:, :N]
full = np.arange(N) / SR / BEAT
# Breaths before the big ones, and a quiet hall for the coal.
for a, b, floor in ((39.40, 39.445, 0.10), (45.93, 45.995, 0.05), (60.69, 60.745, 0.05), (62.75, 63.4, 0.45), (97.44, 97.495, 0.05)):
    mix = mix * np.interp(full, [a - 0.03, a, b - 0.006, b], [1, floor, floor, 1])
LOUD = ((0, 1.2), (16, 1.2), (17, 1.1), (32, 1.05), (33, 1.3), (39.4, 1.3), (39.5, 1.15), (41, 1.45), (45.9, 1.45), (46, 1.0), (49.5, 1.0), (50, 1.15), (54, 1.10), (54.5, 1.25), (60.7, 1.2), (60.8, 1.10), (62.5, 1.0), (63, 1.75), (70, 1.75), (71, 1.2), (77, 1.15),
        (79, 1.35), (85, 1.4), (86, 1.2), (97.4, 1.15), (97.5, 1.0), (98.5, 0.86), (102.2, 0.86), (102.7, 1.12), (104, 1.08), (105, 1.35), (110, 1.35), (110.8, 1.12), (114, 1.12), (115, 1.4), (118, 1.4), (120, 1.35))   # how loud each act is, next to the others
mix = mix * np.interp(full, *zip(*LOUD))
mix = np.stack([filt(ch, 'highpass', 28) for ch in mix])
mix += np.stack([0.40 * filt(ch, 'highpass', 2600, 1) for ch in mix])
if len(sys.argv) > 2:
    import soundfile
    voice, rate = soundfile.read(sys.argv[2], always_2d=True)
    assert rate == SR, f'the voice must be {SR} Hz'
    voice = np.pad(voice.mean(1), (0, N))[:N]
    voice = voice - 0.52 * filt(voice, 'bandpass', (100, 260), 1)      # a deep voice, close to the microphone: take out the boom
    # Where somebody is speaking: open a moment early, hold through the gaps between words, close slowly.
    step = SR // 100
    on = np.sqrt((voice[: N // step * step].reshape(-1, step) ** 2).mean(1)) > 0.006
    room = np.zeros(len(on))
    for k in np.flatnonzero(on):
        room[max(0, k - 10): k + 20] = 1
    shape = np.concatenate([np.linspace(0, 1, 14), np.linspace(1, 0, 34)])
    room = np.convolve(np.pad(room, 40, 'edge'), shape / shape.sum(), 'same')[40:-40]
    room = np.clip(np.interp(np.arange(N) / step, np.arange(len(room)), room), 0, 1)
    body = np.stack([filt(ch, 'bandpass', (280, 4200), 1) for ch in mix])
    mix = (mix - body * 0.66 * room) * (1 - 0.26 * room)
    near = fftconvolve(voice, hall.mean(0))[:N]
    mix = mix + 2.05 * voice + 0.06 * near / (np.abs(near).max() + 1e-9)
# Squeeze it at four times the rate, so that what happens between two samples is squeezed too.
fine = np.tanh(1.32 * resample_poly(mix, 4, 1, axis=1))
mix = resample_poly(fine, 1, 4, axis=1)[:, :N]
mix[:, -int(0.5 * SR):] *= np.cos(np.linspace(0, np.pi / 2, int(0.5 * SR))) ** 1.2
mix *= 10 ** (-2.0 / 20) / np.abs(resample_poly(mix, 4, 1, axis=1)).max()

with wave.open(sys.argv[1], 'wb') as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes((np.clip(mix.T, -1, 1) * 32767).astype('<i2').tobytes())
print('peak', 20 * np.log10(np.abs(mix).max()), 'rms', 20 * np.log10(np.sqrt((mix ** 2).mean())))
