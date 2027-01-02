"""The score and every sound in "Dot", made from nothing but numpy and scipy, so there is nothing to license.

    pip install numpy scipy
    python video/film/score.py video/film/assets/score.wav

120 beats a minute. The times below are the ones in film.ts: if a hit moves there, move it here.
"""
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt, sosfilt_zi

SR = 48000
LENGTH = 20.0
N = int(SR * LENGTH)
rng = np.random.default_rng(7)

dry = np.zeros((2, N + SR * 4))    # drums and effects
music = np.zeros((2, N + SR * 4))  # everything that ducks under the kick
send = np.zeros((2, N + SR * 4))   # into the reverb

NOTE = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}


def hz(name):
    return 440 * 2 ** ((NOTE[name[:-1]] + 12 * (int(name[-1]) + 1) - 69) / 12)


def T(seconds):
    return np.arange(int(seconds * SR)) / SR


def put(bus, sound, at, gain=1.0, pan=0.0, wet=0.0):
    """Mix a sound in. Pan is -1 to 1, equal power; a pan array moves it as it plays."""
    start = int(round(at * SR))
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


def sweep(x, kind, freqs, width=None, order=2, block=240):
    """A filter whose cutoff follows `freqs` (one value per sample)."""
    out, zi = np.empty_like(x), None
    for i in range(0, len(x), block):
        f = float(np.clip(freqs[min(i, len(freqs) - 1)], 30, 20000))
        cut = [f / width, min(f * width, 22000)] if kind == 'bandpass' else f
        sos = butter(order, cut, kind, fs=SR, output='sos')
        if zi is None:
            zi = sosfilt_zi(sos) * 0
        out[i:i + block], zi = sosfilt(sos, x[i:i + block], zi=zi)
    return out


def fade(x, a=0.002, r=0.01):
    n, m = max(1, int(a * SR)), max(1, int(r * SR))
    x = x.copy()
    x[..., :n] *= np.linspace(0, 1, n)
    x[..., -m:] *= np.linspace(1, 0, m)
    return x


def saw(freq, seconds, phase=0.0):
    """A band-limited saw (polyBLEP)."""
    dt = freq / SR
    p = (np.arange(int(seconds * SR)) * dt + phase) % 1
    y = 2 * p - 1
    low, high = p < dt, p > 1 - dt
    q = p[low] / dt
    y[low] -= q + q - q * q - 1
    q = (p[high] - 1) / dt
    y[high] -= q * q + q + q + 1
    return y


# ------------------------------------------------------------------ instruments

def mallet(f, decay=0.5, bright=1.0):
    """The dot's own voice: a warm wooden key."""
    t = T(decay * 3)
    y = np.sin(2 * np.pi * f * t) * np.exp(-t / decay * 2.2)
    y += 0.42 * bright * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t / 0.055)
    y += 0.16 * bright * np.sin(2 * np.pi * f * 9.2 * t) * np.exp(-t / 0.018)
    y += 0.10 * filt(noise(len(t) / SR), 'highpass', 3000)[: len(t)] * np.exp(-t / 0.004)
    return fade(y, 0.0008, 0.02)


def glass(f, decay=1.6):
    t = T(decay * 2.2)
    y = sum(a * np.sin(2 * np.pi * f * k * t + a) * np.exp(-t / (decay * d)) for k, a, d in [(1, 1, 1), (2.76, 0.45, 0.5), (5.4, 0.22, 0.28), (8.93, 0.10, 0.14)])
    return fade(y, 0.003, 0.05)


def bubble(f, seconds=0.09, up=2.1):
    t = T(seconds)
    curve = f * (1 + (up - 1) * (t / seconds) ** 1.6)
    return fade(np.sin(2 * np.pi * np.cumsum(curve) / SR) * np.exp(-t / seconds * 2.6), 0.002, 0.01)


def kick(weight=1.0, long=0.30):
    t = T(0.5)
    f = 47 + 135 * np.exp(-t / 0.028) + 420 * np.exp(-t / 0.004)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / long * 1.6)
    y += 0.25 * filt(noise(0.5), 'highpass', 2500) * np.exp(-t / 0.003)
    return fade(np.tanh(y * 1.9 * weight) * 0.85, 0.0005, 0.03)


def clap():
    t = T(0.32)
    env = sum(np.where(t >= d, np.exp(-(t - d) / 0.007), 0) for d in (0, 0.011, 0.021)) * 0.6 + np.where(t >= 0.028, np.exp(-(t - 0.028) / 0.075), 0)
    return fade(filt(filt(noise(0.32), 'bandpass', [900, 6500]), 'highpass', 700) * env, 0.0005, 0.02)


def hat(decay=0.03, tone=8200):
    t = T(decay * 6)
    return fade(filt(noise(len(t) / SR), 'highpass', tone, 4)[: len(t)] * np.exp(-t / decay), 0.0005, 0.005)


def tick(f=2600):
    t = T(0.04)
    return fade(np.sin(2 * np.pi * f * t) * np.exp(-t / 0.004) + 0.5 * filt(noise(0.04), 'highpass', 5000) * np.exp(-t / 0.002), 0.0003, 0.005)


def slap():
    """A sticker going down: a flat paper smack with a thud under it."""
    t = T(0.22)
    y = filt(noise(0.22), 'bandpass', [700, 5200]) * np.exp(-t / 0.014) * 1.3
    y += np.sin(2 * np.pi * np.cumsum(90 + 160 * np.exp(-t / 0.012)) / SR) * np.exp(-t / 0.05) * 0.9
    return fade(y, 0.0004, 0.02)


def chord(names, seconds, bright=(3200, 900), release=0.08, detune=0.11):
    """Five slightly mistuned saws a note, spread across the stereo field, closing down from bright to dark."""
    t = T(seconds)
    out = np.zeros((2, len(t)))
    for i, name in enumerate(names):
        for k, cents in enumerate(np.linspace(-1, 1, 5)):
            y = saw(hz(name) * 2 ** (cents * detune / 12), seconds, rng.random())
            pan = cents * (1 if i % 2 else -1) * 0.85
            out[0] += y * np.cos((pan + 1) * np.pi / 4)
            out[1] += y * np.sin((pan + 1) * np.pi / 4)
    cut = bright[1] + (bright[0] - bright[1]) * np.exp(-t / 0.16)
    out = np.stack([sweep(ch, 'lowpass', cut) for ch in out]) / (len(names) * 1.45)
    return fade(out, 0.004, release)


def pad(names, seconds, cut=(400, 2200), attack=0.4, release=0.6):
    out = np.zeros((2, int(seconds * SR)))
    curve = np.geomspace(cut[0], cut[1], out.shape[1])
    for name in names:
        for side in (0, 1):
            y = sum(saw(hz(name) * 2 ** (c / 1200), seconds, rng.random()) for c in (-9, 0, 8))
            out[side] += y
    out = np.stack([sweep(ch, 'lowpass', curve) for ch in out]) / (len(names) * 1.9)
    return fade(out, attack, release)


def bass(name, seconds, cut=650):
    f, t = hz(name), T(seconds)
    y = 0.6 * saw(f, seconds) + 0.35 * np.sign(np.sin(2 * np.pi * f * t)) * 0.7
    y = sweep(y, 'lowpass', 130 + cut * np.exp(-t / 0.09))
    y = 1.25 * y + 0.55 * np.sin(2 * np.pi * f * t)
    y = np.tanh(y * 1.3) * 0.56
    return fade(y * np.exp(-t / 0.7) if seconds > 0.5 else y, 0.004, 0.03 if seconds < 0.5 else 0.25)


def whoosh(seconds, f0, f1, peak=0.6, width=1.7, pan=(0, 0)):
    n = int(seconds * SR)
    u = np.linspace(0, 1, n)
    env = np.where(u < peak, (u / peak) ** 2.2, ((1 - u) / (1 - peak)) ** 1.6)
    y = sweep(noise(seconds)[:n], 'bandpass', f0 * (f1 / f0) ** u, width) * env
    angle = (np.linspace(pan[0], pan[1], n) + 1) * np.pi / 4
    return np.stack([y * np.cos(angle), y * np.sin(angle)]) * 1.6


def riser(seconds, f0=180, f1=2400, power=2.0):
    n = int(seconds * SR)
    u = np.linspace(0, 1, n)
    air = sweep(noise(seconds)[:n], 'bandpass', 400 * (18 ** u), 1.8)
    tone = np.sin(2 * np.pi * np.cumsum(f0 * (f1 / f0) ** u) / SR)
    return fade((air * 1.1 + tone * 0.22) * u ** power, 0.01, 0.004)


def boom(seconds=1.8):
    t = T(seconds)
    f = 36 + 95 * np.exp(-t / 0.055)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.5)
    y += 0.5 * filt(noise(seconds), 'lowpass', 500) * np.exp(-t / 0.07)
    return fade(np.tanh(y * 1.6), 0.0008, 0.1)


def crash(seconds=2.4, decay=0.55):
    t = T(seconds)
    make = lambda: filt(noise(seconds), 'highpass', 3800) * np.exp(-t / decay)
    return fade(np.stack([make(), make()]) * 0.5, 0.001, 0.1)


kicks = []


def hit(at, gain=1.0, long=0.30, duck=True):
    put(dry, kick(1.0, long), at, 0.60 * gain)
    if duck:
        kicks.append((at, gain))


# ------------------------------------------------------------------ 0 to 3s: the dot bounces out a sentence

put(dry, whoosh(0.52, 320, 1500, 0.94), 0.0, 0.16, wet=0.2)  # the fall
put(music, pad(['A2', 'E3'], 3.0, (180, 700), 1.2, 0.25), 0.0, 0.16, wet=0.4)
for at, note, gain in [(0.5, 'A3', 1.0), (1.0, 'C4', 0.92), (1.5, 'E4', 0.85), (2.0, 'A4', 0.78)]:
    put(dry, mallet(hz(note), 0.55), at, 0.50 * gain, wet=0.30)
    put(dry, mallet(hz(note) / 2, 0.4, 0.3), at, 0.30 * gain)
    put(dry, kick(0.7, 0.16), at, 0.50 * gain)
for i, at in enumerate((0.5, 1.0, 1.5, 2.0)):  # letters springing up: a quick brush after each landing
    put(dry, whoosh(0.22, 900, 3800, 0.25), at + 0.01, 0.10)
put(dry, mallet(hz('E5'), 0.4), 2.5, 0.36, wet=0.45)
put(dry, tick(2100), 2.67, 0.18, wet=0.4)
put(dry, tick(2500), 2.77, 0.10, wet=0.4)
put(dry, whoosh(0.50, 250, 5200, 0.80), 2.56, 0.46, wet=0.15)
put(dry, boom(0.7), 3.0, 0.30)

# ------------------------------------------------------------------ 3 to 4s: one becomes thousands

at, scale = 3.0, ['A3', 'C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'E6']
for i, gap in enumerate([0.2, 0.16, 0.13, 0.1, 0.08, 0.065, 0.055, 0.045, 0.04, 0.035, 0.03, 0.03, 0.03]):
    f, side = hz(scale[i]), (-1) ** i * min(0.8, 0.12 * i)
    put(dry, bubble(f * 0.9, 0.10 if i < 4 else 0.06), at + 0.015, 0.40 - 0.012 * i, side, wet=0.35)
    put(dry, mallet(f, 0.3, 1.3), at + 0.03, 0.26, -side, wet=0.35)
    at += gap
put(dry, riser(0.93, 220, 1760, 2.4), 3.03, 0.30, wet=0.1)

# ------------------------------------------------------------------ 4 to 6s: we build

GROOVE = [(4.0, ['A3', 'C4', 'E4', 'G4', 'B4'], 'A1'), (4.5, ['F3', 'A3', 'C4', 'E4', 'G4'], 'F1'), (5.0, ['C4', 'E4', 'G4', 'B4', 'D5'], 'C2'), (5.5, ['G3', 'B3', 'D4', 'E4', 'A4'], 'G1')]
put(dry, crash(1.6, 0.35), 4.0, 0.34, wet=0.2)
for i, (at, names, root) in enumerate(GROOVE):
    hit(at)
    put(music, chord(names, 0.40, (4200, 900)), at, 0.62, wet=0.32)
    put(music, bass(root, 0.20), at, 0.50)
    put(music, bass(root, 0.11), at + 0.25, 0.42)
    put(music, bass(root.replace('1', '2').replace('C2', 'C3'), 0.09), at + 0.375, 0.34)
    # The screen of dots redrawing itself: a spray of tiny clicks.
    for k in range(26):
        put(dry, tick(2800 + 3600 * rng.random()), at + 0.01 + 0.24 * rng.random() ** 1.3, 0.035, rng.uniform(-0.2, 0.9), wet=0.2)
    put(dry, bubble(420 * (1 + 0.12 * i), 0.08), at + 0.01, 0.22, 0.4)
for at in (4.5, 5.5):
    put(dry, clap(), at, 0.42, wet=0.22)
for k in range(16):
    at = 4 + k * 0.125
    put(dry, hat(0.045 if k % 4 == 2 else 0.018), at, [0.05, 0.05, 0.20, 0.06][k % 4], 0.25 * (-1) ** k)

# ------------------------------------------------------------------ 6 to 8s: the thinking, the making

hit(6.0, 0.9)
put(music, pad(['F3', 'A3', 'C4', 'E4', 'G4'], 1.02, (500, 2600), 0.03, 0.05), 6.0, 0.42, wet=0.5)
put(music, bass('F1', 0.6, 300), 6.0, 0.46)
for k in range(90):  # dots halving, then finding the picture
    put(dry, tick(3200 + 4800 * rng.random()), 6.02 + 0.62 * rng.random() ** 1.1, 0.028, rng.uniform(-0.9, 0.9), wet=0.35)
for i in range(6):
    put(dry, mallet(hz(['F4', 'A4', 'C5', 'E5', 'G5', 'C6'][i]), 0.35), 6.30 + i * 0.0625, 0.15, -0.5 + 0.2 * i, wet=0.5)
put(dry, whoosh(0.46, 700, 3000, 0.45, pan=(0.95, 0.05)), 6.80, 0.42, wet=0.2)
hit(7.0)
put(dry, clap(), 7.0, 0.36, wet=0.25)
put(music, chord(['G3', 'B3', 'D4', 'G4', 'A4'], 0.46, (5200, 1300)), 7.0, 0.62, wet=0.35)
put(music, bass('G1', 0.36), 7.0, 0.50)
put(dry, bubble(300, 0.10), 6.99, 0.32)
hit(7.5, 0.85)
put(music, bass('G1', 0.12), 7.5, 0.42)
put(music, bass('G2', 0.10), 7.75, 0.36)
put(dry, whoosh(0.56, 900, 4200, 0.62, pan=(0.05, -0.95)), 7.42, 0.52, wet=0.2)
put(dry, riser(0.55, 200, 1600, 1.8), 7.43, 0.22)
for k in range(4):
    put(dry, hat(0.02), 7.5 + k * 0.125, 0.10 + 0.02 * k)

# ------------------------------------------------------------------ 8 to 11.5s: made real

put(dry, boom(1.4), 8.0, 0.42)
put(dry, crash(2.4, 0.6), 8.0, 0.40, wet=0.25)
put(dry, whoosh(0.8, 3200, 240, 0.12), 8.0, 0.34, wet=0.2)
BARS = [(8.0, ['A3', 'C4', 'E4', 'G4', 'B4'], 'A'), (9.0, ['F3', 'A3', 'C4', 'E4', 'G4'], 'F'), (10.0, ['C4', 'E4', 'G4', 'B4', 'D5'], 'C'), (10.5, ['G3', 'B3', 'D4', 'F#4', 'A4'], 'G')]
for i, (at, names, root) in enumerate(BARS):
    span = 1.0 if at < 10 else 0.5
    for offset, length, gain in [(0, 0.24, 1.0), (0.375, 0.13, 0.75), (0.75, 0.16, 0.8)]:
        if offset < span:
            put(music, chord(names, length + 0.06, (4600, 1100)), at + offset, 0.60 * gain, wet=0.28)
    for k in range(int(span * 8)):
        if [1, 0, 1, 1, 0, 1, 1, 0][k % 8]:
            put(music, bass(root + ('2' if k % 8 in (3, 6) or root == 'C' else '1'), 0.11), at + k * 0.125, 0.48)
for k in range(6):
    hit(8 + k * 0.5)
for at in (8.5, 9.5, 10.5):
    put(dry, clap(), at, 0.46, wet=0.25)
for k in range(24):
    at = 8 + k * 0.125
    put(dry, hat(0.05 if k % 4 == 2 else 0.018), at, [0.05, 0.06, 0.22, 0.07][k % 4], 0.3 * (-1) ** k)
RUN = ['A4', 'C5', 'E5', 'G5', 'A5', 'G5', 'E5', 'C5']
for k in range(24):  # an arpeggio going round with the ring
    put(music, mallet(hz(RUN[k % 8]), 0.22, 1.2), 8 + k * 0.125, 0.085, np.sin(k * 0.7) * 0.8, wet=0.45)
for i in range(8):  # the headline standing up
    put(dry, mallet(hz(['A3', 'C4', 'E4', 'G4', 'A4', 'C5', 'E5', 'G5'][i]), 0.3), 8.43 + i * 0.035, 0.15, -0.6 + 0.17 * i, wet=0.4)
put(dry, bubble(500, 0.09), 8.92, 0.26, 0.6, wet=0.3)
for i, at in enumerate((9, 9.5, 10, 10.25, 10.5, 10.75, 11)):  # each turn of the ring: air, then a latch
    put(dry, whoosh(0.20, 1400, 3400, 0.35, pan=(0.7, -0.7)), at - 0.05, 0.26)
    put(dry, tick(1500 + 120 * i), at + 0.11, 0.20, wet=0.15)

# Everything falls into the dot.
put(dry, riser(0.52, 160, 2900, 1.5), 11.0, 0.42, wet=0.12)
for k in range(12):
    at = 11.0 + 0.5 * (1 - (1 - k / 12) ** 1.7)
    put(dry, clap()[: int(0.06 * SR)], at, 0.10 + 0.018 * k, 0.5 * (-1) ** k)
put(music, pad(['G3', 'B3', 'D4', 'F#4', 'A4'], 0.5, (500, 7000), 0.05, 0.02), 11.0, 0.36, wet=0.15)
put(dry, bubble(620, 0.13, 0.28), 11.49, 0.50, wet=0.25)
t = T(0.42)
put(dry, fade(np.sin(2 * np.pi * np.cumsum(260 + 520 * np.sin(np.pi * np.minimum(t / 0.42, 1) * 0.62)) / SR) * np.sin(np.pi * t / 0.42) ** 1.2, 0.01, 0.03), 11.57, 0.13, wet=0.5)

# ------------------------------------------------------------------ 12 to 14s: small team, big ideas, all in on good work

put(dry, crash(2.2, 0.5), 12.0, 0.46, wet=0.25)
put(dry, boom(1.2), 12.0, 0.36)
SAY = [(12.0, ['A2', 'A3', 'C4', 'E4', 'A4'], 'A1'), (12.5, ['C3', 'G3', 'C4', 'E4', 'G4'], 'C2'), (13.0, ['D3', 'A3', 'D4', 'F#4', 'A4'], 'D2'), (13.5, ['E3', 'B3', 'E4', 'G#4', 'B4'], 'E2')]
for i, (at, names, root) in enumerate(SAY):
    hit(at, 1.1, 0.34)
    put(dry, clap(), at, 0.34, wet=0.25)
    put(music, chord(names, 0.30, (6400, 1500)), at, 0.80, wet=0.30)
    put(music, bass(root, 0.22, 900), at, 0.58)
    put(music, bass(root, 0.10, 900), at + 0.375, 0.44)
    put(dry, mallet(hz(['A3', 'C4', 'D4', 'E4'][i]), 0.4), at, 0.34, wet=0.2)
    for k in range(4):
        put(dry, hat(0.03), at + k * 0.125, [0.06, 0.09, 0.20, 0.10][k], 0.2 * (-1) ** k)
for at, side in ((12.75, 0.6), (13.25, -0.6), (13.75, 0.05)):
    put(dry, whoosh(0.13, 900, 2600, 0.9), at - 0.13, 0.22)
    put(dry, slap(), at, 0.66, side, wet=0.18)
    put(dry, kick(0.8, 0.12), at, 0.34)

# ------------------------------------------------------------------ 14 to 16s: glass

hit(14.0, 0.8, 0.4)
put(dry, mallet(hz('A4'), 0.6), 14.0, 0.40, 0.7, wet=0.5)
put(dry, tick(2200), 14.2, 0.20, 0.7, wet=0.4)
put(dry, tick(2600), 14.32, 0.11, 0.7, wet=0.4)
put(music, pad(['F2', 'C3', 'A3', 'E4', 'G4'], 2.0, (500, 3600), 0.08, 0.10), 14.0, 0.40, wet=0.7)
put(music, bass('F1', 0.9, 200), 14.0, 0.44)
put(dry, whoosh(0.9, 5200, 1500, 0.35, 1.4, pan=(0.95, -0.1)), 13.94, 0.26, wet=0.5)
for i, (at, note) in enumerate([(14.08, 'E6'), (14.25, 'C6'), (14.375, 'G5'), (14.5, 'A5'), (14.75, 'E6'), (14.875, 'C6'), (15.0, 'G6'), (15.25, 'E6'), (15.5, 'C6')]):
    put(dry, glass(hz(note)), at, 0.085, 0.8 - 0.17 * i, wet=0.8)
put(music, bass('G1', 0.7, 200), 15.0, 0.40)
hit(15.0, 0.6, 0.2)
put(dry, bubble(330, 0.16, 2.8), 15.0, 0.36, 0.6, wet=0.4)
for k in range(38):  # the sentence coming apart
    at = 15.2 + 0.66 * (k / 38) ** 0.85 + rng.uniform(-0.01, 0.01)
    f = 900 * 2 ** (-1.5 * k / 38 + rng.uniform(-0.3, 0.3))
    put(dry, mallet(f, 0.06, 0.8), at, 0.085, rng.uniform(-0.9, 0.9), wet=0.25)
put(dry, riser(0.92, 150, 2400, 2.6), 15.04, 0.40, wet=0.12)
back = crash(1.0, 0.25)[:, ::-1]
put(dry, back * np.linspace(0, 1, back.shape[1]) ** 1.5, 14.95, 0.55)

# ------------------------------------------------------------------ 16 to 20s: Ardeno

put(dry, bubble(240, 0.10, 2.4), 16.0, 0.60, wet=0.4)
put(dry, bubble(420, 0.08, 1.9), 16.045, 0.34, 0.2, wet=0.4)
hit(16.08, 1.15, 0.42)
put(dry, boom(2.4), 16.08, 0.56, wet=0.1)
put(dry, crash(3.0, 0.8), 16.08, 0.56, wet=0.35)
put(dry, whoosh(0.7, 2600, 220, 0.10), 16.08, 0.46, wet=0.3)
FINAL = [(16.08, 0.92, ['F3', 'A3', 'C4', 'E4', 'G4', 'C5'], 'F1'), (17.0, 1.0, ['G3', 'B3', 'D4', 'G4', 'A4', 'D5'], 'G1'), (18.0, 1.9, ['C3', 'G3', 'C4', 'E4', 'G4', 'D5'], 'C2')]
for at, span, names, root in FINAL:
    put(music, pad(names, span + 0.10, (5200 if at < 17 else 3400, 1500 if at < 18 else 500), 0.006, 0.12 if at < 18 else 1.2), at, 0.66, wet=0.55)
    put(music, bass(root, min(span, 1.4), 500), at, 0.52)
for at in (17.0, 18.0):
    hit(at, 0.95)
for at in (16.5, 17.5):
    put(dry, clap(), at, 0.36, wet=0.35)
for k in range(12):
    at = 16.5 + k * 0.125
    put(dry, hat(0.045 if k % 4 == 2 else 0.018), at, [0.05, 0.05, 0.16, 0.06][k % 4], 0.3 * (-1) ** k)
put(dry, whoosh(0.32, 700, 2600, 0.4, pan=(0.1, -0.5)), 16.40, 0.24)
for i, note in enumerate(['C5', 'E5', 'G5', 'A5', 'C6', 'E6']):  # a r d e n o
    put(dry, mallet(hz(note), 0.5), 16.56 + i * 0.05, 0.28, -0.4 + 0.16 * i, wet=0.45)
put(dry, bubble(700, 0.07), 17.02, 0.20, 0.7, wet=0.4)
for k in range(28):
    put(dry, tick(2600 + 900 * rng.random()), 17.02 + k * 0.0135, 0.030, -0.5 + k / 28, wet=0.25)
put(dry, mallet(hz('C5'), 0.9), 18.0, 0.50, 0.25, wet=0.6)   # the last landing
put(dry, mallet(hz('C4'), 0.9, 0.4), 18.0, 0.34, wet=0.4)
put(dry, crash(1.6, 0.4), 18.0, 0.16, wet=0.4)
put(dry, mallet(hz('G5'), 0.4), 18.28, 0.15, 0.25, wet=0.6)
put(dry, tick(2500), 18.44, 0.10, 0.25, wet=0.5)
for i, (at, note) in enumerate([(18.5, 'E5'), (18.75, 'G5'), (19.0, 'C6')]):
    put(dry, glass(hz(note), 1.2), at, 0.07 if i < 2 else 0.10, -0.3 + 0.3 * i, wet=0.8)

# ------------------------------------------------------------------ mix

full = np.arange(dry.shape[1]) / SR
duck = np.ones_like(full)
for at, gain in kicks:
    since = full - at
    duck = np.minimum(duck, np.where(since < -0.004, 1, np.where(since < 0, 1 - 0.7 * gain * (since + 0.004) / 0.004, 1 - 0.7 * min(gain, 1) * np.exp(-np.maximum(since, 0) / 0.085))))
music = np.stack([filt(ch, 'highpass', 32) for ch in music]) * duck

t = T(2.4)
room = np.stack([filt(filt(noise(2.4), 'lowpass', 6800), 'highpass', 260) * np.exp(-t / 0.42) for _ in range(2)])
room[:, : int(0.014 * SR)] = 0
room /= np.sqrt((room ** 2).sum(axis=1, keepdims=True))
wet = np.stack([fftconvolve(send[i], room[i])[: send.shape[1]] for i in range(2)]) * (0.45 + 0.55 * duck)

mix = dry + music + 0.62 * wet
# Holes the picture needs: the breath before the drop, before the statement and before the dive.
for a, b, floor in ((3.955, 3.998, 0.12), (7.955, 7.998, 0.25), (15.93, 15.998, 0.10)):
    ramp = np.interp(full, [a - 0.012, a, b - 0.002, b], [1, floor, floor, 1])
    mix = mix * ramp

mix = mix[:, :N]
mix = np.stack([filt(ch, 'highpass', 28) for ch in mix])
drive = float(sys.argv[2]) if len(sys.argv) > 2 else 0.8
mix = np.tanh(mix * drive) / np.tanh(drive * 1.1)
mix[:, -int(0.55 * SR):] *= np.cos(np.linspace(0, np.pi / 2, int(0.55 * SR))) ** 1.2
mix *= 10 ** (-1.8 / 20) / np.abs(mix).max()

with wave.open(sys.argv[1], 'wb') as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes((np.clip(mix.T, -1, 1) * 32767).astype('<i2').tobytes())
print('peak', 20 * np.log10(np.abs(mix).max()), 'rms', 20 * np.log10(np.sqrt((mix ** 2).mean())))
