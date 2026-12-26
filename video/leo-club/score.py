"""The score and every sound in "Three Hundred and You", made from nothing but numpy and scipy, so there is nothing to license.

    pip install numpy scipy
    python video/leo-club/score.py score.wav [voice.wav]

With a voice (see voice.py), the music steps back whenever somebody speaks.

120 beats a minute. Each light that is lit is one short sound. They double every beat, so by beat 11 there are 128 of them in half a second,
and that is no longer a rhythm but a note: 256 Hz. The whole score is tuned so that this is its middle C. Four notes run through it, G C D and
E flat; in the hush only the first three are played, and the last light brings the fourth, an E, which turns the film from minor to major.
Every time below is in beats and matches swarm.ts and film.ts: if a hit moves there, move it here.
"""
import sys
import wave
from functools import lru_cache

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 48000
BEAT = 0.5
LENGTH = 82 * BEAT
N = int(SR * LENGTH)
rng = np.random.default_rng(300)

dry = np.zeros((2, N + SR * 5))    # drums and effects
music = np.zeros((2, N + SR * 5))  # everything that ducks under the kick
send = np.zeros((2, N + SR * 5))   # into the hall
echo = np.zeros((2, N + SR * 5))   # into the echo, three quarters of a beat

NOTE = {n: i for i, n in enumerate(['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'])}


def hz(name):
    return 256 * 2 ** ((NOTE[name[:-1]] + 12 * (int(name[-1]) - 4)) / 12)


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
    n, m = max(1, int(a * SR)), max(1, int(r * SR))
    x = x.copy()
    x[..., :n] *= np.linspace(0, 1, n)
    x[..., -m:] *= np.linspace(1, 0, m)
    return x


def every(a, b, step):
    return [float(v) for v in np.arange(a, b - 0.001, step)]


def fract(x):
    return x - np.floor(x)


def h(i, k):
    """The same dice the picture throws, so what is heard is what lands."""
    return fract(np.sin((i * 3.17 + k * 57.3) * 127.1 + 11.7) * 43758.5453)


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


# ------------------------------------------------------------------ 0 to 16: one, then every one it lights

t = T(9.0)
still = filt(noise(9.0), 'lowpass', 420) * (0.6 + 0.4 * np.sin(2 * np.pi * 0.21 * t))
put(dry, fade(still, 2.0, 2.0), 0, 0.045, 0, 0.6)
chord(0.4, 7.5, 'C2 G2', 0.62, 420, 1.4, 1.4, 0.5)
bell(0.8, 'C5', 1.35, 0, 1.5, 0.9)
bell(0.8, 'C4', 0.7, 0, 1.5, 0.7)

FIRST = ['G4', 'C5', 'D5', 'Eb5', 'G5', 'C6', 'D6', 'Eb6', 'G5', 'Bb5', 'C6', 'Eb6', 'D6', 'G6', 'Bb6', 'C7']
t = T(0.05)
grain = fade(np.sin(2 * np.pi * 512 * t) * np.exp(-t / 0.006) * 0.6 + np.sin(2 * np.pi * 1024 * t) * np.exp(-t / 0.004) * 0.6 + np.sin(2 * np.pi * 2048 * t) * np.exp(-t / 0.003) * 0.5 + np.sin(2 * np.pi * 4096 * t) * np.exp(-t / 0.0015) * 0.35, 0.0002, 0.01)
for i in range(1, 300):
    g = int(np.floor(np.log2(i)))
    n = 2 ** g
    b = 4 + g + (i - n) / n if g < 8 else 12 + (i - 256) / 44 * 0.5
    side = 0.75 * np.sin(i * 2.399963) * min(1, g / 5)
    if g < 5:
        bell(b, FIRST[(i - n) * (16 // n) % 16 if g > 1 else i], 1.0 * 0.78 ** g, side, 0.5, 0.7, 0.25)
    if g >= 3 and g < 8:
        put(dry, grain, b, [0, 0, 0, 0.16, 0.19, 0.20, 0.20, 0.21][g], side * (1 if g < 6 else 0.25), 0.25)
    if g == 8:
        put(dry, grain, b, 0.12, side, 0.4)
for k, b in enumerate(every(4, 12, 1)):
    tom(b, 58, 0.30 + 0.055 * k, 0, 0.6)
    if k > 3:
        kick(b, 0.30 + 0.10 * (k - 4), 50, 0.3)
for b in every(10, 12, 0.5):
    hat(b, 0.8)
chord(8, 4, 'C3 G3 Eb4', 0.45, 900, 1.6, 0.2)
riser(9.5, 12, 0.55)

boom(12, 0.95)
crash(12, 0.7)
kick(12, 1.0)
chord(12, 1.98, 'C2 G2 Eb3 Bb3 D4 G4', 1.0, 2100, 0.02, 0.25)
chord(14, 1.75, 'Ab1 Eb2 C3 G3 Bb3 Eb4', 1.05, 3400, 0.03, 0.05)
for b, n in zip((12, 13, 14, 15), ('G4', 'C5', 'D5', 'Eb5')):
    lead(b, n, 0.9 if b < 15 else 0.72, 1.0)
    bell(b, n, 0.7, 0, 0.7)
run = ['C5', 'Eb5', 'G5', 'Bb5', 'C6', 'Bb5', 'G5', 'Eb5']
for k, b in enumerate(every(12.5, 15.7, 0.125)):
    pluck(b, run[k % 8], 0.28 + 0.5 * k / 26, 0.8 * np.sin(b * 2.6), 0.2, 0.3, 0.2)
for b in every(13, 14.9, 0.5):
    kick(b, 0.7)
for k, b in enumerate(every(14.5, 15.7, 0.125)):
    clap(b, 0.18 + 0.05 * k)
riser(12.6, 15.8, 1.2)
whoosh(15.75, 1.0, 1.2, 400, 7000, 0.93)

# ------------------------------------------------------------------ 16 to 24: fire, which leads

boom(16, 1.35)
crash(16, 1.2)
t = T(4.6)
roar = np.tanh(filt(noise(4.6), 'bandpass', (90, 700)) * 1.6) * (0.75 + 0.25 * np.sin(2 * np.pi * 3.1 * t + np.sin(2 * np.pi * 1.3 * t) * 2))
put(dry, fade(roar, 0.05, 1.0), 16, 0.085, 0, 0.2)
for k in range(150):
    b = 16 + 8 * rng.random()
    put(dry, fade(filt(noise(0.02), 'highpass', 1800) * np.exp(-T(0.02) / 0.002), 0.0002, 0.004), b, 0.05 + 0.16 * rng.random() ** 3, rng.uniform(-0.8, 0.8), 0.15)

RIFF = [(0, 'C'), (0.75, 'C'), (1.25, 'C'), (1.5, 'Eb'), (2, 'C'), (2.75, 'Bb'), (3.25, 'C'), (3.5, 'G')]
for a, shift in ((16, 0), (20, 1)):
    for d, n in RIFF:
        low = {'C': 'C2', 'Eb': 'Eb2', 'Bb': 'Bb1', 'G': 'G1'}[n]
        if shift:
            low = ({'C': 'Ab1', 'Eb': 'C2', 'Bb': 'G1', 'G': 'Eb1'} if d < 2 else {'C': 'Bb1', 'Eb': 'D2', 'Bb': 'F1', 'G': 'G1'})[n]
        bite(a + d, low, 0.46 if d in (0, 2) else 0.24, 1.0)
    for d in (0, 0.75, 2, 2.5):
        kick(a + d, 1.05)
    for d in (1, 3):
        clap(a + d, 1.0)
        tom(a + d, 74, 0.7, -0.2)
    for d in every(0, 4, 0.25):
        hat(a + d, 0.9 if (d * 4) % 2 else 0.55, False, 0.3)
    for d in (3.5, 3.75):
        tom(a + d, 118 if d == 3.5 else 96, 0.75, 0.4)
for a, names in ((16, 'C3 G3 C4 Eb4'), (20, 'Ab2 Eb3 C4 Eb4'), (22, 'Bb2 F3 D4 F4')):
    chord(a, 1.9 if a > 16 else 3.8, names, 0.70, 2600, 0.01, 0.2, 0.3)
for b, n, d in ((16, 'G4', 0.7), (16.75, 'C5', 0.7), (17.5, 'D5', 0.45), (18, 'Eb5', 1.6), (20, 'G5', 0.7), (20.75, 'Eb5', 0.7), (21.5, 'D5', 0.45), (22, 'F5', 1.0), (23, 'D5', 0.8)):
    lead(b, n, d, 1.05)
for b in (20, 21.33, 22.67):
    whoosh(b - 0.04, 0.8, 0.95, 400, 5000, 0.62, 0.7, -0.7)
    boom(b, 0.35, 40, 0.8)
whoosh(24, 1.6, 1.15, 600, 9000, 0.8, 0.8, -0.8)

# ------------------------------------------------------------------ 24 to 32: air, which inspires

crash(24.4, 0.55, 3.2)
t = T(4.5)
wind = filt(noise(4.5), 'bandpass', (500, 2400)) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.45 * t - 1.0))
put(dry, fade(wind, 0.5, 0.8), 24, 0.050, np.sin(2 * np.pi * 0.3 * t) * 0.8, 0.4)
AIR = ((24, 'Eb3 Bb3 G4 D5', 'Eb2', ('Eb5', 'G5', 'Bb5', 'D6')), (26, 'D3 Bb3 F4 D5', 'Bb1', ('D5', 'F5', 'Bb5', 'D6')), (28, 'F3 C4 Ab4 Eb5', 'F2', ('F5', 'Ab5', 'C6', 'Eb6')), (30, 'G3 C4 G4 D5', 'G2', ('G5', 'C6', 'D6', 'G6')))
for a, names, low, arp in AIR:
    sing(a, 1.9, names, 1.0, 0.16 if a > 24 else 0.35)
    chord(a, 1.9, names, 0.42, 1800, 0.2, 0.4)
    sub(a, 1.85, low, 0.8)
    for k, d in enumerate(every(0, 2, 0.125)):
        bell(a + d, arp[(k * 3 + k // 4) % 4], 0.17 + 0.09 * (k % 4 == 0), 0.85 * np.sin(k * 0.9 + a), 0.22, 0.6, 0.3)
for b, n, d in ((24, 'G5', 0.95), (25, 'Bb5', 0.95), (26, 'F5', 1.8), (28, 'Ab5', 0.95), (29, 'C6', 0.95), (30, 'D6', 1.9)):
    sing(b, d, n, 0.95, 0.08, 0.3)
for b in every(24, 32, 1):
    kick(b, 0.55, 48, 0.3)
for b in every(24, 31.9, 0.25):
    hat(b, 0.30 + 0.35 * ((b * 4) % 4 == 2), False, 0.6 * np.sin(b * 1.7))
for b in (25, 27, 29, 31):
    clap(b, 0.45)
for k in range(4):
    whoosh(28 + k - 0.05, 0.8, 0.8, 700, 6500, 0.6, -0.8, 0.8)
riser(30, 32, 0.6)

# ------------------------------------------------------------------ 32 to 40: water, which adapts

boom(32, 0.8, 36, 2.0)
SCALE = {32: ('Ab4', 'C5', 'Eb5', 'G5', 'Bb5', 'C6', 'Eb6', 'G6'), 34: ('G4', 'Bb4', 'Eb5', 'F5', 'Bb5', 'D6', 'Eb6', 'F6'), 36: ('F4', 'C5', 'Eb5', 'Ab5', 'C6', 'Eb6', 'G6', 'Ab6'), 38: ('F4', 'Bb4', 'Eb5', 'F5', 'Bb5', 'C6', 'Eb6', 'F6')}
tick = [fade(filt(noise(0.03), 'bandpass', (2500 + 500 * k, 9000)) * np.exp(-T(0.03) / 0.003), 0.0003, 0.008) for k in range(6)]
for i in range(300):
    for n in range(5):
        b = 32 + h(i, 21) * 2 + n * 2
        if b < 32.3 or b > 40.1:
            continue
        side = 0.9 * np.sin(i * 12.9 + n)
        put(dry, tick[(i + n) % 6], b, 0.032 + 0.03 * h(i, 5), side, 0.35)
        if i % 9 == 0 and b < 39.9:
            notes = SCALE[32 + 2 * min(3, int((b - 32) // 2))]
            pluck(round(b * 4) / 4, notes[int(h(i, 6 + n) * 8) % 8], 0.36 + 0.3 * h(i, 9), side, 0.35, 0.6, 0.4)
for a, names, low in ((32, 'Ab2 Eb3 C4 G4', 'Ab1'), (34, 'G2 Eb3 Bb3 F4', 'G1'), (36, 'F2 C3 Ab3 Eb4 G4', 'F1'), (38, 'Bb2 F3 C4 Eb4', 'Bb1')):
    chord(a, 1.95, names, 0.85, 1000, 0.25, 0.5, 0.7)
    sub(a, 1.9, low, 1.0)
PATTERN = (0, 2, 4, 3, 5, 2, 4, 6)
for k, b in enumerate(every(32.5, 39.9, 0.25)):
    notes = SCALE[32 + 2 * min(3, int((b - 32) // 2))]
    pluck(b, notes[PATTERN[k % 8]], 0.85 if k % 4 == 2 else 0.6, 0.5 * np.sin(k * 1.3), 0.42)
for b in (33, 33.75, 35, 35.75, 36, 37, 37.75, 38, 39, 39.5):
    kick(b, 0.72, 46, 0.36)
for b in (34, 36, 38):
    clap(b, 0.55)
for b in every(33, 40, 0.5):
    hat(b + 0.25, 0.45, False, -0.3)
for b in (32.9, 36, 37, 38, 39):
    # Something opening under the surface.
    x = T(0.9)
    wob = np.sin(2 * np.pi * np.cumsum(90 + 260 * (x / 0.9) ** 2 + 30 * np.sin(2 * np.pi * 11 * x)) / SR) * np.sin(np.pi * np.clip(x / 0.9, 0, 1)) ** 1.5
    put(dry, fade(wob), b - 0.1, 0.13, 0, 0.6)
    whoosh(b + 0.2, 0.9, 0.55, 250, 2400, 0.4)
    boom(b, 0.34, 42, 0.8)
for b, n, d in ((33, 'G5', 0.9), (34, 'Bb5', 1.7), (36, 'Ab5', 0.9), (37, 'G5', 0.9), (38, 'F5', 1.7)):
    sing(b, d, n, 0.55, 0.12, 0.4)
whoosh(40, 1.8, 1.0, 300, 4200, 0.88)
riser(38.5, 39.9, 0.5)

# ------------------------------------------------------------------ 40 to 48: earth, which grows

boom(40, 1.2, 32, 2.8)
EARTH = ((40, 'C2 G2 Eb3 G3', 'C2', ('C4', 'G4', 'C5', 'Eb5')), (42, 'Ab1 Eb2 C3 Eb3', 'Ab1', ('Ab3', 'Eb4', 'C5', 'Eb5')), (44, 'Eb2 Bb2 G3 Bb3', 'Eb2', ('Bb3', 'G4', 'Bb4', 'Eb5')), (46, 'Bb1 F2 D3 F3 Bb3', 'Bb1', ('D4', 'F4', 'Bb4', 'D5')))
for k, (a, names, low, notes) in enumerate(EARTH):
    chord(a, 1.95, names, 0.62 + 0.14 * k, 650 + 500 * k, 0.2, 0.4, 0.45)
    sub(a, 1.9, low, 0.8)
    for j, d in enumerate((0, 0.75, 1.5)):
        tom(a + d, (62, 78, 70)[j], 0.95, (-0.1, 0.35, -0.35)[j])
    for d in (0.375, 1.125, 1.75, 1.875):
        tom(a + d, 128, 0.32, 0.5)
    for j, d in enumerate(every(0, 2, 0.25)):
        thumb(a + d, notes[(0, 2, 1, 3, 2, 0, 3, 1)[j]], 0.95 if j in (0, 3, 6) else 0.6, 0.45 * np.sin(j * 2.1 + a))
        wood(a + d, 1180 if j % 2 else 860, 0.55 if j in (2, 5) else 0.28, -0.5)
for b, n in ((42, 'G4'), (42.75, 'C5'), (43.5, 'D5'), (44, 'Eb5'), (45, 'G5'), (46, 'F5'), (47, 'D5')):
    thumb(b, n, 1.25, 0, 0.5)
    if b >= 44:
        lead(b, n, 0.9, 0.5)
for b in every(44, 48, 1):
    kick(b, 0.8)
for b in (45, 47):
    clap(b, 0.55)
for b in (44, 45.33, 46.67):
    whoosh(b - 0.05, 0.7, 0.7, 350, 3800, 0.6, 0.6, -0.6)
    boom(b, 0.30, 44, 0.7)
t = T(1.5)
creak = filt(noise(1.5), 'bandpass', (180, 900)) * np.repeat(rng.random(75), int(0.02 * SR))[: len(t)] ** 3
put(dry, fade(creak, 0.3, 0.3), 40.4, 0.12, 0, 0.3)
riser(46.5, 47.95, 0.7)
whoosh(47.95, 1.1, 0.8, 500, 7000, 0.9)

# ------------------------------------------------------------------ 48 to 56: the website, in all four

boom(48, 0.8)
crash(48, 0.7)
for d, n in ((0, 'C2'), (0.25, 'C2'), (0.5, 'Eb2'), (0.75, 'G2')):
    bite(48 + d, n, 0.24, 1.1)
put(dry, fade(filt(noise(0.5), 'bandpass', (90, 900)), 0.01, 0.3), 48, 0.10)
sing(49, 0.95, 'Bb3 F4 D5 F5', 1.5, 0.05, 0.3)
for k in range(8):
    pluck(50 + k / 8, ('Ab4', 'C5', 'Eb5', 'G5', 'Bb5', 'C6', 'Eb6', 'G6')[k], 1.0, -0.7 + k * 0.2, 0.4, 0.6, 0.4)
for d, f in ((0, 62), (0.25, 78), (0.5, 92), (0.75, 118), (0.875, 118)):
    tom(51 + d, f, 1.0, 0.3 - d * 0.6)
for k, n in enumerate(('G4', 'D5', 'Bb4', 'Eb5')):
    thumb(51 + k * 0.25, n, 1.1)
for b, low, names in ((48, 'C2', 'C3 G3 Eb4'), (49, 'Bb1', 'Bb2 F3 D4'), (50, 'Ab1', 'Ab2 Eb3 C4'), (51, 'G1', 'G2 D3 B3')):
    sub(b, 0.95, low, 0.9)
    chord(b, 0.95, names, 0.6, 2000, 0.01, 0.15, 0.3)
    kick(b, 1.0)
    kick(b + 0.5, 0.7)
    bell(b, ('Eb6', 'F6', 'G6', 'B6')[int(b) - 48], 0.6, 0, 0.8)
    whoosh(b + 0.12, 0.5, 0.6, 900, 8000, 0.4)
    clap(b + 0.5, 0.6)
for k, (a, low, names, arp) in enumerate(((52, 'Ab1', 'Ab2 Eb3 C4 Eb4', ('Ab4', 'C5', 'Eb5', 'Ab5')), (53, 'Bb1', 'Bb2 F3 D4 F4', ('Bb4', 'D5', 'F5', 'Bb5')), (54, 'C2', 'C3 G3 Eb4 G4', ('C5', 'Eb5', 'G5', 'C6')))):
    long = 1 if a < 54 else 1.9
    chord(a, long - 0.05, names, 0.95, 3200, 0.01, 0.2, 0.35)
    boom(a, 0.45, 38, 0.9)
    whoosh(a - 0.02, 0.8, 1.05, 500, 7000, 0.6, -0.9, 0.9)
    for j, d in enumerate(every(0, long, 0.25)):
        bite(a + d, low, 0.2, 0.75, 2.4)
        pluck(a + d, arp[j % 4], 0.8, 0.6 * np.sin(j * 2.0), 0.3)
        hat(a + d, 0.8 if j % 2 else 0.5)
    for d in every(0, long, 0.5):
        kick(a + d, 0.95)
    clap(a + 0.5, 0.75)
for b, n, d in ((52, 'Eb5', 0.9), (53, 'F5', 0.9), (54, 'G5', 1.6)):
    lead(b, n, d, 1.0)
whoosh(55.95, 1.2, 0.9, 400, 6000, 0.85)

# ------------------------------------------------------------------ 56 to 64: different strengths, one purpose

for b in (56, 57, 58, 59):
    boom(b, 0.42, 40, 0.9)
    kick(b, 0.9)
    chord(b, 0.97, ('Ab2 Eb3 C4', 'Ab2 Eb3 C4 Eb4', 'Bb2 F3 D4 F4', 'G2 D3 B3 D4 G4')[int(b) - 56], 0.7 + 0.1 * (b - 56), 1500 + 700 * (b - 56), 0.02, 0.1, 0.4)
ROOTS = {56: 'Ab1', 57: 'Ab1', 58: 'Bb1', 59: 'G1'}
for b in every(56, 59.9, 0.25):                       # fire, from 56
    bite(b, ROOTS[int(b)], 0.2, 0.62, 2.6)
for b, names in ((57, 'Eb4 C5 Eb5'), (58, 'F4 D5 F5'), (59, 'G4 D5 G5')):   # air, from 57
    sing(b, 0.97, names, 1.15, 0.05, 0.2)
for k, b in enumerate(every(58, 59.9, 0.125)):         # water, from 58
    pluck(b, (('Bb4', 'D5', 'F5', 'Bb5') if b < 59 else ('G4', 'B4', 'D5', 'G5'))[k % 4], 0.65, 0.6 * np.sin(k), 0.25)
for k, b in enumerate(every(59, 59.95, 0.125)):        # earth, from 59
    tom(b, 70 + 9 * k, 0.55 + 0.07 * k, 0.4 * np.sin(k))
for b, n in ((56, 'G4'), (57, 'C5'), (58, 'D5'), (59, 'Eb5')):
    lead(b, n, 0.92 if b < 59 else 0.7, 0.95)
    bell(b, n, 0.6)
riser(57.5, 59.9, 1.1)

boom(60, 1.3)
crash(60, 1.2)
FINE = ((60, 'C3 G3 E4 G4 C5', 'C2', ('C5', 'E5', 'G5', 'C6')), (61, 'B2 G3 D4 G4 B4', 'B1', ('B4', 'D5', 'G5', 'B5')), (62, 'A2 E3 C4 G4 C5', 'A1', ('A4', 'C5', 'E5', 'G5')), (63, 'F2 C3 A3 F4 C5', 'F1', ('A4', 'C5', 'F5', 'A5')))
for a, names, low, arp in FINE:
    chord(a, 0.99, names, 1.0, 4200, 0.01, 0.2, 0.4)
    sing(a, 0.97, ' '.join(names.split()[-3:]), 1.0, 0.04, 0.25)
    for d in (0, 0.25, 0.5, 0.75):
        bite(a + d, low, 0.21, 0.66, 2.4)
    for k, d in enumerate(every(0, 1, 0.125)):
        pluck(a + d, arp[(k * 3) % 4], 0.60, 0.7 * np.sin(k * 1.7), 0.25)
    kick(a, 1.05)
    kick(a + 0.5, 0.85)
    clap(a + 0.5, 0.85)
    for d, f in ((0, 64), (0.375, 82), (0.75, 74)):
        tom(a + d, f, 0.6, 0.4 - d)
    for d in every(0, 1, 0.25):
        hat(a + d, 0.8 if d in (0.25, 0.75) else 0.5)
for b, n, d in ((60, 'E5', 0.7), (60.75, 'G5', 0.24), (61, 'D5', 0.7), (61.75, 'G5', 0.24), (62, 'C5', 0.45), (62.5, 'D5', 0.45), (63, 'F5', 0.45), (63.5, 'A5', 0.45)):
    lead(b, n, d, 1.1)

# ------------------------------------------------------------------ 64 to 74: three hundred, and you

boom(64, 0.7)
crash(64, 0.5)
kick(64, 0.9)
whoosh(64.9, 1.4, 0.8, 500, 6000, 0.55, -0.6, 0.7)
chord(64, 2.9, 'F2 C3 A3 G4', 0.85, 1700, 0.02, 1.0, 0.6)
sing(64, 2.6, 'A4 C5', 0.75, 0.1, 1.0)
for i in range(300):
    # All of them again, finding their places in the figures.
    b = 64.2 + 2.0 * (i / 300) ** 0.8
    put(dry, grain, b, 0.055 * (1 - i / 420), 0.7 * np.sin(i * 0.7), 0.4)
for k in range(24):
    bell(64.25 + k / 12, ('F5', 'A5', 'C6', 'G6')[k % 4], 0.30 - 0.006 * k, 0.8 * np.sin(k * 1.1), 0.3, 0.7, 0.2)
# The hush. G, C, D, and then nobody plays the fourth.
chord(66.9, 3.2, 'G2 D3 C4', 0.38, 620, 0.5, 0.6, 0.9)
for b, n in ((67, 'G4'), (68, 'C5'), (69, 'D5')):
    bell(b, n, 1.0, 0, 1.1, 0.9)
for b in (67, 68, 69):
    tom(b, 52, 0.28)
    tom(b + 0.28, 48, 0.17)
long = 1.15
p = np.linspace(0, 1, int(long * SR))
flight = np.sin(2 * np.pi * np.cumsum(hz('E6') * (0.94 + 0.06 * p ** 0.5)) / SR) * p ** 2.2 * 0.35 + filt(noise(long), 'bandpass', (1500, 7000)) * p ** 2.6 * 0.30
put(dry, fade(flight, 0.02, 0.03), 70 - long / BEAT, 0.20, 0.9 - 0.55 * p, 0.7)

boom(70, 0.95, 32, 3.0)
bell(70, 'E5', 1.9, 0.3, 1.7, 0.9)
bell(70, 'E6', 0.8, 0.3, 1.2, 0.9)
bell(70, 'C5', 0.8, -0.2, 1.4, 0.8)
chord(70, 1.98, 'C2 G2 E3 C4 G4', 0.95, 2400, 0.05, 0.4, 0.6)
sing(70, 1.95, 'E4 G4 C5 E5', 1.05, 0.12, 0.5)
chord(72, 1.9, 'A1 E2 C3 G3 E4', 0.95, 2600, 0.1, 0.4, 0.6)
sing(72, 1.9, 'E4 G4 C5', 0.95, 0.12, 0.5)
sub(70, 1.95, 'C2', 0.9)
sub(72, 1.9, 'A1', 0.9)
for k, b in enumerate(every(70.5, 73.9, 0.25)):
    pluck(b, (('C5', 'E5', 'G5', 'C6', 'B5', 'G5') if b < 72 else ('A4', 'C5', 'E5', 'G5', 'A5', 'E5'))[k % 6], 0.35 + 0.03 * k, 0.6 * np.sin(k * 1.4), 0.4)
for k, b in enumerate(every(71, 74, 0.5)):
    kick(b, 0.35 + 0.08 * k, 48, 0.32)
for b, n, d in ((71, 'G5', 0.9), (72, 'E5', 0.9), (73, 'D5', 0.9)):
    lead(b, n, d, 0.6)
riser(72, 73.95, 0.85)
whoosh(73.95, 1.0, 0.8, 500, 7000, 0.9)

# ------------------------------------------------------------------ 74 to 82: the end card

boom(74, 1.25)
crash(74, 1.1, 3.4)
END = ((74, 1, 'F2 C3 A3 C4 G4', 'F1', ('F4', 'A4', 'C5', 'G5')), (75, 1, 'G2 D3 B3 D4 G4', 'G1', ('G4', 'B4', 'D5', 'G5')), (76, 1, 'A2 E3 C4 E4 G4', 'A1', ('A4', 'C5', 'E5', 'G5')), (77, 1, 'G2 D3 B3 D4 A4', 'G1', ('G4', 'B4', 'D5', 'A5')))
for a, d_, names, low, arp in END:
    chord(a, d_ - 0.02, names, 1.0, 3800, 0.01, 0.25, 0.45)
    sing(a, d_ - 0.02, ' '.join(names.split()[-3:]), 0.95, 0.05, 0.3)
    for d in (0, 0.25, 0.5, 0.75):
        bite(a + d, low, 0.21, 0.55, 2.2)
    for k, d in enumerate(every(0, 1, 0.125)):
        pluck(a + d, arp[(k * 3) % 4], 0.55, 0.7 * np.sin(k * 1.7), 0.25)
    kick(a, 1.0)
    kick(a + 0.5, 0.8)
    clap(a + 0.5, 0.8)
    for d, f in ((0, 64), (0.375, 82), (0.75, 74)):
        tom(a + d, f, 0.5, 0.4 - d)
    for d in every(0, 1, 0.25):
        hat(a + d, 0.7 if d in (0.25, 0.75) else 0.45)
for b, n, d in ((74, 'G4', 0.9), (75, 'B4', 0.9), (76, 'C5', 0.9), (77, 'D5', 0.9)):
    lead(b, n, d, 1.05)
boom(78, 1.1, 32, 3.2)
crash(78, 0.8, 3.4)
kick(78, 1.0)
lead(78, 'E5', 2.4, 0.85, 0.7)
bell(78, 'E5', 1.5, 0, 1.6, 0.9)
bell(78, 'C6', 0.7, 0.3, 1.4, 0.9)
chord(78, 3.0, 'C2 G2 E3 C4 G4', 1.0, 2600, 0.01, 1.4, 0.7)
sing(78, 2.8, 'E4 G4 C5', 0.85, 0.05, 1.4)
sub(78, 3.0, 'C2', 0.8)
for k, n in enumerate(('C5', 'E5', 'G5', 'C6', 'E6', 'G6')):
    bell(78.5 + k * 0.25, n, 0.45 - 0.05 * k, -0.6 + 0.24 * k, 0.6, 0.8, 0.3)
bell(80.5, 'C4', 0.7, 0, 1.5, 0.9)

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
# Breaths, before what matters: the drop, earth, one purpose, and the last light.
for a, b, floor in ((15.80, 15.995, 0.03), (39.9, 39.995, 0.25), (59.90, 59.995, 0.06), (69.90, 69.99, 0.25)):
    mix = mix * np.interp(full, [a * BEAT - 0.015, a * BEAT, b * BEAT - 0.003, b * BEAT], [1, floor, floor, 1])
# How loud each act is, next to the others.
mix = mix * np.interp(full / BEAT, [0, 11.9, 12, 15.9, 16, 23.9, 24.1, 31.9, 32.1, 39.9, 40, 47.9, 48, 63.9, 64, 66, 67, 69.9, 70, 73.9, 74, 82], [0.80, 1.15, 0.92, 0.92, 0.95, 0.95, 1.08, 1.08, 0.92, 0.92, 0.95, 0.95, 0.92, 0.92, 1.05, 1.0, 1.10, 1.10, 0.95, 0.95, 0.95, 0.95])

mix = np.stack([filt(ch, 'highpass', 26) for ch in mix[:, :N]])
mix += np.stack([0.55 * filt(ch, 'highpass', 2200, 1) for ch in mix])
if len(sys.argv) > 2:
    import soundfile
    voice, rate = soundfile.read(sys.argv[2], always_2d=True)
    assert rate == SR, f'the voice must be {SR} Hz'
    voice = np.pad(voice.mean(1), (0, N))[:N]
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
    mix = (mix - body * 0.72 * room) * (1 - 0.36 * room)
    near = fftconvolve(np.pad(voice, (0, 0)), hall.mean(0))[:N]
    mix = mix + 1.75 * voice + 0.05 * near / (np.abs(near).max() + 1e-9)
mix = np.tanh(mix) / np.tanh(1.1)
mix[:, -int(0.8 * SR):] *= np.cos(np.linspace(0, np.pi / 2, int(0.8 * SR))) ** 1.2
mix *= 10 ** (-3.7 / 20) / np.abs(mix).max()

with wave.open(sys.argv[1], 'wb') as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes((np.clip(mix.T, -1, 1) * 32767).astype('<i2').tobytes())
print('peak', 20 * np.log10(np.abs(mix).max()), 'rms', 20 * np.log10(np.sqrt((mix ** 2).mean())))
