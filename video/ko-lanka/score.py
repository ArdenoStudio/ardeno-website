"""The score and every sound in "Six Metres", made from nothing but numpy and scipy, so there is nothing to license.

    pip install numpy scipy
    python video/ko-lanka/score.py score.wav

100 beats a minute, counted in threes. The loom is the drum kit: the shuttle knocks into its box, then the reed beats the pick home. The
strings begin in a kimono's scale and open into the island's major one when the colours arrive. Every time below is in beats and matches
film.ts: if a hit moves there, move it here.
"""
import sys
import wave
from functools import lru_cache

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 48000
BEAT = 0.6
LENGTH = 52 * BEAT
N = int(SR * LENGTH)
rng = np.random.default_rng(1989)

dry = np.zeros((2, N + SR * 5))    # drums and effects
music = np.zeros((2, N + SR * 5))  # everything that ducks under the low drum
send = np.zeros((2, N + SR * 5))   # into the room

NOTE = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}


def hz(name):
    return 440 * 2 ** ((NOTE[name[:-1]] + 12 * (int(name[-1]) + 1) - 69) / 12)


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
    n, m = max(1, int(a * SR)), max(1, int(r * SR))
    x = x.copy()
    x[..., :n] *= np.linspace(0, 1, n)
    x[..., -m:] *= np.linspace(1, 0, m)
    return x


def every(a, b, step):
    return [float(v) for v in np.arange(a, b - 0.01, step)]


# ------------------------------------------------------------------ strings

@lru_cache(maxsize=None)
def string(f, seconds=2.2, damp=0.18, hold=0.9965, pick=0.13, bite=5200):
    """A plucked silk string: a burst of noise going round a loop as long as the note, losing a little brightness each time."""
    damp = float(np.clip(damp * (330 / f) ** 0.8, 0.015, 0.5))
    period = SR / f - 1
    whole = int(np.floor(period - 0.3))
    s = period - whole
    c = (1 - s) / (1 + s)  # an all-pass takes up the part of a sample left over, so high notes ring as long as low ones
    n = int(seconds * SR)
    burst = np.zeros(n)
    m = int(SR / f)
    burst[:m] = np.random.default_rng(int(f * 10)).uniform(-1, 1, m)
    burst = filt(burst, 'lowpass', min(bite, 20000), 1)
    comb = max(1, int(m * pick))
    burst[comb:] -= 0.9 * burst[:-comb].copy()
    taps = np.convolve([c, 1], [damp / 2, 1 - damp, damp / 2]) * hold ** (330 / f)
    a = np.zeros(whole + len(taps))
    a[0], a[1] = 1, c
    a[whole:whole + len(taps)] -= taps
    y = lfilter([1, c], a, burst)
    y = filt(y, 'highpass', max(40, f * 0.6))
    y = y + 0.9 * filt(y, 'bandpass', [170, 460]) + 0.5 * filt(y, 'bandpass', [500, 1100])
    y /= np.abs(y).max()
    return fade(y, 0.0008, 0.25)


def koto(name, seconds=2.2, bright=1.0):
    return string(hz(name), seconds, 0.16, 0.9962, 0.11, 6500 * bright)


def low(name, seconds=1.4):
    """The bass: a thick string with a steady note under it."""
    f, t = hz(name), T(seconds)
    y = 0.55 * string(f, seconds, 0.5, 0.997, 0.2, 1400) + 0.75 * np.sin(2 * np.pi * f * t) * np.exp(-t / seconds * 2.6) * (1 - np.exp(-t / 0.004))
    return 0.60 * fade(np.tanh(y * 1.5) / 1.3, 0.001, 0.08)


@lru_cache(maxsize=None)
def pad(names, seconds, cut=1500, rise=0.5, fall=0.8, seed=0):
    """Bowed strings, far off."""
    t, g = T(seconds), np.random.default_rng(seed + 5)
    out = np.zeros((2, len(t)))
    for name in names.split():
        f = hz(name)
        for v in range(5):
            detune = 2 ** (g.uniform(-9, 9) / 1200)
            wob = 0.0016 * np.sin(2 * np.pi * g.uniform(4.2, 5.6) * t + g.uniform(0, 6))
            ph = 2 * np.pi * (f * detune * t + f * detune * np.cumsum(wob) / SR) + g.uniform(0, 6)
            y = sum(np.sin(k * ph) / k ** 1.25 for k in range(1, min(14, int(9000 / f)) + 1))
            p = g.uniform(-0.9, 0.9)
            out += np.stack([y * np.cos((p + 1) * np.pi / 4), y * np.sin((p + 1) * np.pi / 4)])
    out = np.stack([filt(ch, 'lowpass', cut) for ch in out])
    env = np.minimum(1, t / rise) ** 1.5 * np.minimum(1, (seconds - t) / fall) ** 1.2
    return 1.7 * out * env / np.abs(out).max()


# ------------------------------------------------------------------ the loom, and drums

def modes(freqs, decays, gains, seconds):
    t = T(seconds)
    return sum(g * np.sin(2 * np.pi * f * t + i) * np.exp(-t / d) for i, (f, d, g) in enumerate(zip(freqs, decays, gains)))


def reed(weight=1.0):
    """The beater coming home: a heavy timber frame landing on cloth."""
    j = rng.uniform(0.97, 1.03)
    t = T(0.5)
    y = 0.62 * np.sin(2 * np.pi * (62 * t + 34 * 0.035 * (1 - np.exp(-t / 0.035)))) * np.exp(-t / 0.12) * weight
    y += modes([148 * j, 231 * j, 372 * j, 588 * j, 961 * j], [0.07, 0.05, 0.035, 0.022, 0.012], [0.5, 0.34, 0.3, 0.24, 0.2], 0.5)
    y += filt(noise(0.5), 'bandpass', [700, 5200]) * np.exp(-t / 0.012) * 0.32
    return fade(np.tanh(y * 1.2), 0.0006, 0.05)


def knock(bright=1.0):
    """The shuttle stopping dead in its box."""
    j = rng.uniform(0.94, 1.06)
    t = T(0.16)
    y = modes([842 * j, 1310 * j, 2145 * j, 3320 * j], [0.022, 0.017, 0.010, 0.006], [0.6, 0.55, 0.4 * bright, 0.3 * bright], 0.16)
    y += filt(noise(0.16), 'highpass', 2600) * np.exp(-t / 0.003) * 0.25
    return fade(y, 0.0004, 0.02)


def flight(seconds, way):
    """The shuttle running across the warp, from one ear to the other."""
    t = T(seconds)
    u = t / seconds
    y = filt(noise(seconds), 'bandpass', [900, 3800]) * (0.6 + 0.4 * np.sin(2 * np.pi * 47 * t)) + 0.5 * filt(noise(seconds), 'bandpass', [260, 620])
    return fade(y * np.sin(np.pi * u) ** 1.4, 0.004, 0.02), way * (u * 2 - 1) * 0.85


def bera(tone='low', weight=1.0):
    """A Kandyan drum: one skin deep, one skin that cracks."""
    t = T(0.7)
    if tone == 'low':
        y = np.sin(2 * np.pi * (84 * t + 46 * 0.03 * (1 - np.exp(-t / 0.03)))) * np.exp(-t / 0.17)
        y += modes([171, 246, 318], [0.11, 0.08, 0.05], [0.55, 0.36, 0.26], 0.7) + filt(noise(0.7), 'bandpass', [300, 2400]) * np.exp(-t / 0.010) * 0.22
    else:
        y = modes([392, 618, 846, 1160, 1720], [0.075, 0.055, 0.04, 0.026, 0.016], [0.6, 0.42, 0.3, 0.26, 0.2], 0.7)
        y += filt(noise(0.7), 'highpass', 1500) * np.exp(-t / 0.016) * 0.34
    return fade(np.tanh(y * 1.3) * weight, 0.0006, 0.08)


def boom(seconds=1.6, f=41):
    t = T(seconds)
    return 0.75 * fade(np.tanh(1.5 * np.sin(2 * np.pi * (f * t + 90 * 0.05 * (1 - np.exp(-t / 0.05)))) * np.exp(-t / seconds * 3.2)), 0.001, 0.2)


def bells(gain=1.0, seconds=0.9):
    """Small hand cymbals."""
    j = rng.uniform(0.99, 1.01)
    y = modes([3140 * j, 4710 * j, 6260 * j, 7930 * j, 9480 * j], [0.30, 0.22, 0.15, 0.10, 0.07], [0.3, 0.3, 0.26, 0.2, 0.16], seconds)
    return fade(y * gain, 0.0006, 0.1)


def shaker(soft=1.0):
    t = T(0.09)
    return fade(filt(noise(0.09), 'highpass', 6200) * np.sin(np.pi * np.minimum(1, t / 0.05)) * soft, 0.002, 0.02)


def cloth(seconds, bright=2600, peak=0.35):
    """Fabric moving through air."""
    t = T(seconds)
    u = t / seconds
    env = np.where(u < peak, (u / peak) ** 2, ((1 - u) / (1 - peak)) ** 1.8)
    y = filt(noise(seconds), 'bandpass', [260, bright]) + 0.35 * filt(noise(seconds), 'highpass', 5200) * (0.5 + 0.5 * np.sin(2 * np.pi * 21 * t + 3 * np.sin(9 * t)))
    return fade(y * env, 0.004, 0.03)


def rise(seconds, a=220, b=1400):
    """Thread being twisted tight."""
    t = T(seconds)
    u = t / seconds
    f = a * (b / a) ** (u ** 1.6)
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = 0.4 * np.sin(ph) * (0.6 + 0.4 * np.sin(2 * np.pi * (12 + 26 * u) * t)) + 0.8 * filt(noise(seconds), 'bandpass', [900, 6500]) * u
    return fade(y * u ** 2, 0.01, 0.006)


kicks = []


def deep(beat, gain=1.0, sound=None):
    put(dry, bera('low') if sound is None else sound, beat, 0.58 * gain, wet=0.14)
    kicks.append((beat * BEAT, gain))


def strum(names, beat, gain=0.3, gap=0.03, pans=(-0.4, 0.4), wet=0.4, seconds=3.0):
    names = names.split()
    for i, name in enumerate(names):
        put(music, koto(name, seconds), beat + i * gap, gain, np.interp(i, [0, max(1, len(names) - 1)], pans), wet)


# ------------------------------------------------------------------ 0-4: a thread

put(music, pad('D2 A2 D3', 3.0, 620, 0.9, 0.5), 0, 0.17, wet=0.4)
whip = cloth(0.62, 5200, 0.62)
put(dry, whip, 0.0, 0.30, np.linspace(-0.9, 0.9, len(whip)), wet=0.35)
put(dry, rise(0.42, 140, 520), 0.30, 0.10, wet=0.2)
put(dry, string(hz('D2'), 2.6, 0.30, 0.9975, 0.2, 3200), 1.0, 0.62, 0.0, 0.5)
put(dry, koto('D3', 2.6), 1.0, 0.42, 0.15, 0.5)
put(dry, boom(1.5, 37), 1.0, 0.42)
strum('D4 E4 F4 A4 A#4 D5 E5 F5 A5', 1.97, 0.15, 0.045, (-0.6, 0.0), 0.5)
strum('A3 D4 E4 A4 D5 E5 A5 D6', 2.22, 0.12, 0.045, (0.0, 0.6), 0.5)
put(music, koto('A3', 2.4), 2.667, 0.40, -0.2, 0.5)
put(music, koto('D4', 2.0), 3.333, 0.36, 0.2, 0.5)
put(dry, rise(0.42, 260, 1900), 3.28, 0.30, wet=0.25)

# ------------------------------------------------------------------ 4-11: eighteen colours, one on every third of a beat

hang = [4.0] + [4.667 + n / 3 for n in range(17)]
tune = 'D4 D4 E4 G4 A4 G4 B4 D5 B4 A4 E5 D5 B4 G5 E5 D5 A5 D6'.split()
for i, (at, name) in enumerate(zip(hang, tune)):
    side = -0.45 if i % 2 else 0.45
    put(music, koto(name, 2.0, 1.2), at, 0.40 if i else 0.5, side, 0.28)
    put(music, koto(name[:-1] + str(int(name[-1]) - 1), 1.6), at, 0.20, -side, 0.15)
    put(dry, knock(), at, 0.20 + 0.10 * (i % 3 == 1), side * 0.7, 0.12)
    drop = cloth(0.20, 7000, 0.2)
    put(dry, drop, at - 0.04, 0.10, side, 0.1)
    if i % 3 != 1:
        put(dry, shaker(), at, 0.10, -side)
put(dry, reed(1.2), 4.0, 0.85, wet=0.25)
put(dry, boom(1.3, 37), 4.0, 0.42)
for at in (4.0, 6.0, 8.0, 10.0):
    deep(at, 0.85)
for at in (5.0, 5.667, 7.0, 7.667, 9.0, 9.667):
    put(dry, bera('high'), at, 0.30 if at % 1 == 0 else 0.18, 0.2, 0.15)
for at in (6.667, 8.667):
    deep(at, 0.5)
for at, name, length in ((4, 'D2', 1.1), (5.333, 'D2', 0.7), (6, 'G1', 1.1), (7.333, 'G1', 0.7), (8, 'B1', 1.1), (9.333, 'B1', 0.6), (10, 'A1', 1.2)):
    put(music, low(name, length), at, 0.52)
put(music, pad('D3 A3 E4', 1.4, 1700, 0.05, 0.5), 4, 0.09, wet=0.2)
put(music, pad('G2 D3 B3', 1.4, 1700, 0.15, 0.5), 6, 0.09, wet=0.2)
put(music, pad('B2 F#3 D4', 1.4, 1700, 0.15, 0.5), 8, 0.10, wet=0.2)
put(music, pad('A2 E3 D4', 1.3, 1500, 0.15, 0.7), 10, 0.11, wet=0.3)

# ------------------------------------------------------------------ 11-19.3: the loom starts

fall = cloth(0.75, 1500, 0.55)
put(dry, fall, 10.85, 0.36, np.linspace(0, 0.5, len(fall)), wet=0.4)
picks = [12, 13, 14] + every(14.5, 17, 0.5) + every(17, 19.3, 1 / 3) + every(19.333, 21.6, 1 / 3) + every(21.667, 23.9, 1 / 3) + every(24, 26.4, 1 / 6)
for i, at in enumerate(picks):
    before = picks[i - 1] if i else 11.35
    gap = at - before
    way = 1 if i % 2 == 0 else -1  # it starts from the left, then goes back and forth
    size = min(1.0, 0.42 + gap * 0.62)
    if gap > 0.3:
        run, pan = flight(gap * BEAT * 0.74, way)
        put(dry, run, before + gap * 0.14, 0.17 * size ** 0.5 * (1.5 if gap > 0.9 else 1), pan, 0.25)
    if gap > 0.2:
        put(dry, knock(1.2), at - gap * 0.12 - 0.01, 0.40 * size, way * 0.75, 0.22)
    put(dry, reed(size * 1.1), at, (0.95 if i < 3 else 0.72) * size, 0.0, 0.42 if i < 3 else 0.12)
    if gap > 0.2 or i % 2 == 0:
        kicks.append((at * BEAT, 0.6 * size))
put(music, pad('D2 A2 D3 E3', 4.4, 520, 0.8, 1.4), 11.6, 0.20, wet=0.5)
for at, name in ((12.0, 'D3'), (12.667, 'A3'), (13.0, 'E4'), (13.333, 'D4'), (13.667, 'A3'), (14.0, 'D3')):
    put(music, koto(name, 2.4), at, 0.32, 0.3 if at % 1 else -0.3, 0.6)
for i, at in enumerate(every(14, 19.3, 1 / 3)):
    put(dry, shaker(), at, 0.07 + 0.05 * (i % 3 == 0), 0.35)
for i, at in enumerate(every(15, 19.3, 1)):
    put(dry, bera('high'), at + 0.667, 0.24, 0.25, 0.15)
    put(dry, bera('high', 0.8), at + 0.333, 0.13, -0.25, 0.15)
    deep(at, 0.62)
for at, name in ((14, 'D2'), (14.667, 'D2'), (15, 'D2'), (15.667, 'A1'), (16, 'G1'), (16.667, 'G1'), (17, 'G1'), (17.667, 'A1'), (18, 'A1'), (18.667, 'A1'), (19, 'A1')):
    put(music, low(name, 0.75), at, 0.50)
line = [(14, 'D4'), (14.333, 'E4'), (14.667, 'A4'), (15, 'D5'), (15.667, 'B4'), (16, 'G4'), (16.333, 'A4'), (16.667, 'B4'), (17, 'D5'), (17.333, 'E5'), (17.667, 'D5'), (18, 'E5'), (18.333, 'D5'), (18.667, 'A4'), (19, 'E5')]
for i, (at, name) in enumerate(line):
    put(music, koto(name, 1.9, 1.2), at, 0.38, -0.3 + 0.6 * (i % 2), 0.3)
put(music, pad('G2 D3 B3 D4', 1.5, 1500, 0.3, 0.5), 16, 0.12, wet=0.3)
put(music, pad('A2 E3 A3 D4', 1.1, 1700, 0.3, 0.4), 18, 0.13, wet=0.3)

# ------------------------------------------------------------------ 19.3-24: kimono silk, then the island's colours

put(music, pad('A#2 F3 A3 D4', 1.5, 1300, 0.2, 0.5), 19.333, 0.14, wet=0.35)
for i, (at, name) in enumerate([(19.333, 'D5'), (19.667, 'E5'), (20, 'F5'), (20.667, 'E5'), (21, 'A#4'), (21.333, 'A4')]):
    put(music, koto(name, 2.6, 1.1), at, 0.44, -0.25 + 0.5 * (i % 2), 0.5)
    if name == 'F5':
        for n in range(4):  # a tremble on the long note
            put(music, koto('F5', 1.0), at + 0.12 * (n + 1), 0.20 * 0.8 ** n, 0.25, 0.5)
for at, name in ((19.333, 'A#1'), (20, 'A#1'), (20.667, 'A#1'), (21, 'A1')):
    put(music, low(name, 0.9), at, 0.50)
deep(20, 0.6)
deep(21, 0.6)
strum('A3 B3 D4 E4 F#4 A4 B4 D5 E5 F#5', 21.36, 0.15, 0.03, (-0.7, 0.7), 0.4, 1.6)
put(dry, bells(1, 1.4), 21.667, 0.16, 0.3, 0.6)
put(music, pad('G2 D3 B3 F#4', 1.0, 2300, 0.08, 0.35), 21.667, 0.17, wet=0.3)
put(music, pad('A2 E3 C#4 A4', 0.95, 2500, 0.08, 0.35), 23, 0.18, wet=0.3)
for i, (at, name) in enumerate([(21.667, 'A4'), (22, 'D5'), (22.333, 'F#5'), (22.667, 'A5'), (23, 'B5'), (23.333, 'A5'), (23.667, 'E5')]):
    put(music, koto(name, 2.0, 1.3), at, 0.44, -0.3 + 0.6 * (i % 2), 0.32)
    put(music, koto(name[:-1] + str(int(name[-1]) - 1), 1.6), at, 0.20, 0.3 - 0.6 * (i % 2), 0.2)
for at, name in ((21.667, 'G1'), (22, 'G1'), (22.667, 'G1'), (23, 'A1'), (23.667, 'A1')):
    put(music, low(name, 0.8), at, 0.54)
for at in (22, 23):
    deep(at, 0.8)
    put(dry, bera('high'), at + 0.333, 0.18, -0.25, 0.15)
    put(dry, bera('high'), at + 0.667, 0.30, 0.25, 0.15)

# ------------------------------------------------------------------ 24-28: the whole length, and down into one thread

put(dry, boom(1.8, 37), 24, 0.55)
put(dry, bells(1.2, 1.8), 24, 0.20, -0.2, 0.7)
put(music, pad('D2 A2 F#3 D4 A4', 1.4, 3000, 0.04, 0.4), 24, 0.24, wet=0.35)
put(music, pad('B1 F#3 B3 D4 A4', 1.0, 3000, 0.06, 0.35), 25, 0.24, wet=0.35)
put(music, pad('G1 D3 B3 E4 B4', 2.0, 3200, 0.06, 1.0), 26, 0.26, wet=0.45)
for at, name in ((24, 'D2'), (24.333, 'D2'), (24.667, 'D2'), (25, 'B1'), (25.333, 'B1'), (25.667, 'B1'), (26, 'G1')):
    put(music, low(name, 0.7 if at < 26 else 1.7), at, 0.56)
run = 'D5 A4 F#5 D5 A5 F#5 B5 F#5 D6 B5 A5 F#5 B5 G5 D6 B5'.split()
for i, name in enumerate(run):
    put(music, koto(name, 1.2, 1.4), 24 + i / 6, 0.21 + 0.08 * (i % 2 == 0), -0.6 + 1.2 * (i % 2), 0.3)
for i, (at, name) in enumerate([(24, 'D5'), (24.667, 'E5'), (25, 'F#5'), (25.667, 'A5'), (26, 'B5'), (26.667, 'A5')]):
    put(music, koto(name, 2.6, 1.2), at, 0.46, 0.0, 0.4)
for at in (24, 24.667, 25, 25.667, 26):
    deep(at, 0.85)
for at in (24.333, 25.333):
    put(dry, bera('high'), at, 0.34, 0.25, 0.2)
over = cloth(1.0, 1800, 0.6)
put(dry, over, 26.2, 0.34, np.linspace(-0.7, 0.6, len(over)), 0.4)
put(dry, rise(0.62, 180, 1500), 26.95, 0.34, wet=0.3)
down = cloth(0.42, 6500, 0.92)
put(dry, down, 27.28, 0.42, wet=0.1)

# ------------------------------------------------------------------ 28-33: the person, and what they made

put(dry, string(hz('D2'), 2.8, 0.30, 0.9975, 0.2, 2400), 28, 0.56, 0, 0.6)
put(dry, boom(1.6, 37), 28, 0.34)
put(music, pad('B2 F#3 A3 D4', 2.0, 900, 0.5, 0.9), 28, 0.20, wet=0.6)
for at, name in ((28.333, 'A4'), (28.667, 'F#4'), (29, 'B4'), (29.667, 'A4'), (30, 'E5'), (30.333, 'D5')):
    put(music, koto(name, 2.6, 0.8), at, 0.33, -0.2 if at % 1 else 0.2, 0.7)
for at in (29, 30):
    deep(at, 0.42)
throw, pan = flight(0.36, 1)
put(dry, throw, 30.25, 0.30, pan, 0.4)
put(dry, knock(1.2), 30.88, 0.42, 0.75, 0.3)
put(dry, reed(1.2), 31, 0.85, wet=0.35)
kicks.append((31 * BEAT, 0.8))
put(dry, boom(1.4, 37), 31, 0.40)
put(dry, bells(1, 1.6), 31, 0.13, 0.3, 0.7)
put(music, pad('D2 A2 F#3 E4 A4', 1.4, 2400, 0.12, 0.5), 31, 0.25, wet=0.45)
put(music, low('D2', 1.2), 31, 0.5)
for at, name in ((31, 'F#5'), (31.667, 'E5'), (32, 'D5'), (32.333, 'A4')):
    put(music, koto(name, 2.4), at, 0.44, 0.15, 0.5)
strum('D4 E4 F#4 A4 B4 D5 E5 F#5 A5 B5', 32.6, 0.15, 0.036, (-0.7, 0.7), 0.4, 1.4)
deep(32, 0.5)
deep(32.667, 0.5)

# ------------------------------------------------------------------ 33-37: six looks, six over four

looks = [33 + n * 2 / 3 for n in range(6)]
chords = [('D2', 'D3 A3 D4 F#4 A4', 'A5'), ('B1', 'B2 F#3 B3 D4 A4', 'F#5'), ('G1', 'G2 D3 B3 D4 F#4', 'B5'), ('A1', 'A2 E3 A3 C#4 E4', 'E5'), ('B1', 'B2 F#3 A3 D4 F#4', 'D6'), ('E2', 'E3 B3 D4 G4 B4', 'B5')]
for i, (at, (root, chord, top)) in enumerate(zip(looks, chords)):
    side = 0.35 if i % 2 else -0.35
    put(dry, reed(1.0), at, 0.66, wet=0.15)
    deep(at, 0.85)
    snap = cloth(0.24, 7500, 0.12)
    put(dry, snap, at - 0.03, 0.22, side, 0.15)
    strum(chord, at, 0.21, 0.014, (-0.5, 0.5), 0.25, 1.3)
    put(music, koto(top, 1.6, 1.4), at, 0.40, side, 0.35)
    put(music, low(root, 0.42), at, 0.58)
    put(music, pad(chord, 0.42, 2600, 0.02, 0.12, i), at, 0.12, wet=0.2)
    put(dry, bera('high'), at + 0.333, 0.30, -side, 0.15)
for i, at in enumerate(every(33, 37, 1 / 3)):
    put(dry, shaker(), at, 0.12, 0.3)
for i, at in enumerate((36.5, 36.583, 36.667, 36.75, 36.833, 36.917)):
    put(dry, bera('high'), at, 0.16 + 0.04 * i, -0.3 + 0.12 * i, 0.15)

# ------------------------------------------------------------------ 37-45: the rail, then the site

put(dry, boom(1.2, 37), 37, 0.42)
for bar, at in enumerate(range(37, 45)):
    deep(at, 0.88)
    put(dry, reed(0.5), at, 0.40, wet=0.1)
    put(dry, bera('high'), at + 0.667, 0.34, 0.25, 0.15)
    if bar % 2:
        put(dry, bera('high'), at + 0.333, 0.18, -0.3, 0.15)
        deep(at + 0.833, 0.35)
    for n in range(3):
        put(dry, shaker(), at + n / 3, 0.14 if n == 0 else 0.09, 0.35)
        if at > 40:
            put(dry, knock(), at + n / 3 + 1 / 6, 0.09, -0.4)
for i, at in enumerate((37, 38, 39, 40)):  # hangers on brass
    for n in range(5):
        put(dry, bells(0.6, 0.35), at + 0.05 + n * 0.055 + rng.uniform(0, 0.02), 0.075, 0.8 - 0.35 * n, 0.25)
    slide = cloth(0.40, 4200, 0.25)
    put(dry, slide, at, 0.22, np.linspace(0.8, -0.6, len(slide)), 0.15)
put(dry, cloth(0.34, 5200, 0.7), 40.5, 0.24, -0.4, 0.2)
walk = [(37, 'D2'), (37.667, 'D2'), (38, 'E2'), (38.667, 'F#2'), (39, 'G1'), (39.667, 'G1'), (40, 'A1'), (40.667, 'A1'), (41, 'G1'), (41.667, 'G1'), (42, 'A1'), (42.667, 'A1'), (43, 'B1'), (43.667, 'B1'), (44, 'A1'), (44.667, 'A1')]
for at, name in walk:
    put(music, low(name, 0.62), at, 0.58)
song = [(37, 'F#5'), (37.667, 'A5'), (38, 'B5'), (38.333, 'A5'), (38.667, 'F#5'), (39, 'E5'), (39.333, 'D5'), (39.667, 'E5'), (40, 'A5'), (40.667, 'E5'),
        (41, 'D5'), (41.333, 'F#5'), (41.667, 'B5'), (42, 'A5'), (42.333, 'E5'), (42.667, 'A5'), (43, 'D6'), (43.333, 'B5'), (43.667, 'F#5'), (44, 'E6'), (44.333, 'D6'), (44.667, 'A5')]
for i, (at, name) in enumerate(song):
    put(music, koto(name, 1.8, 1.3), at, 0.44, -0.2 + 0.4 * (i % 2), 0.3)
    put(music, koto(name[:-1] + str(int(name[-1]) - 1), 1.3), at, 0.24, 0.3 - 0.6 * (i % 2), 0.2)
for at, chord in ((37, 'D3 A3 F#4'), (39, 'G2 D3 B3'), (40, 'A2 E3 C#4'), (41, 'G2 D3 B3 F#4'), (42, 'A2 E3 C#4 A4'), (43, 'B2 F#3 D4 A4'), (44, 'A2 E3 D4 A4')):
    put(music, pad(chord, 1.1 if at == 37 else 0.66, 2300 if at < 41 else 3000, 0.05, 0.2), at, 0.13 if at < 41 else 0.18, wet=0.25)
put(dry, boom(1.4, 37), 41, 0.46)
put(dry, bells(1.2, 1.6), 41, 0.17, 0.2, 0.6)
for at in (41, 42, 43, 44):
    pull = cloth(0.50, 2600, 0.25)
    put(dry, pull, at, 0.26, np.linspace(0.8, -0.8, len(pull)), 0.25)
away = cloth(0.8, 2200, 0.3)
put(dry, away, 45, 0.40, np.linspace(0.6, -0.9, len(away)), 0.4)
put(dry, reed(1.0), 45, 0.7, wet=0.4)
deep(45, 0.8)

# ------------------------------------------------------------------ 45-52: signed

put(music, pad('G2 D3 A3 B3', 1.3, 1300, 0.3, 0.5), 45, 0.20, wet=0.6)
put(music, pad('A2 E3 A3 D4', 0.9, 1600, 0.3, 0.2), 47, 0.20, wet=0.6)
put(music, low('G1', 1.2), 45, 0.46)
put(music, low('A1', 0.6), 47, 0.46)
steps = 'D E F# A B'.split()
for i in range(16):  # sixteen stitches out, sixteen back
    up, back = f'{steps[i % 5]}{4 + i // 5}', f'{steps[(15 - i) % 5]}{4 + (15 - i) // 5}'
    a, b = 45.667 + i * 1.083 / 16, 47 + i / 16
    put(music, koto(up, 0.9, 0.9), a, 0.19, -0.6 + 1.2 * i / 15, 0.45)
    put(music, koto(back, 0.9, 0.9), b, 0.19, 0.6 - 1.2 * i / 15, 0.45)
    for at, side in ((a, -0.6 + 1.2 * i / 15), (b, 0.6 - 1.2 * i / 15)):
        put(dry, knock(1.4)[: int(0.03 * SR)], at, 0.09, side, 0.2)
put(dry, bells(1, 1.2), 46, 0.15, -0.5, 0.6)
turn = cloth(0.16, 8000, 0.5)
put(dry, turn, 46.74, 0.12, 0.7, 0.3)

put(dry, reed(1.2), 48, 0.85, wet=0.5)
put(dry, boom(2.4, 37), 48, 0.62)
kicks.append((48 * BEAT, 0.5))
put(dry, bells(1.3, 2.2), 48, 0.17, 0.2, 0.8)
put(music, pad('D2 A2 F#3 A3 E4 A4', 2.4, 2500, 0.10, 1.7), 48, 0.30, wet=0.6)
put(music, low('D2', 2.2), 48, 0.54)
strum('D3 A3 D4 F#4 A4 B4 D5 E5 F#5 A5 D6', 48, 0.24, 0.028, (-0.6, 0.6), 0.6, 3.0)
for at, name in ((49, 'F#5'), (49.333, 'E5'), (49.667, 'A5'), (50, 'D5')):
    put(music, koto(name, 2.6), at, 0.34, 0.1, 0.7)
put(music, koto('D3', 2.4), 50, 0.30, 0, 0.6)
put(music, koto('D6', 1.4, 0.8), 50.667, 0.12, 0.3, 0.8)

# ------------------------------------------------------------------ mix

full = np.arange(dry.shape[1]) / SR
duck = np.ones_like(full)
for at, gain in kicks:
    since = full - at
    duck = np.minimum(duck, np.where(since < -0.004, 1, np.where(since < 0, 1 - 0.45 * gain * (since + 0.004) / 0.004, 1 - 0.45 * min(gain, 1) * np.exp(-np.maximum(since, 0) / 0.07))))
music = np.stack([filt(ch, 'highpass', 34) for ch in music]) * duck

t = T(2.8)
room = np.stack([filt(filt(noise(2.8), 'lowpass', 5600), 'highpass', 240) * np.exp(-t / 0.52) for _ in range(2)])
room[:, : int(0.018 * SR)] = 0
room /= np.sqrt((room ** 2).sum(axis=1, keepdims=True))
wet = np.stack([fftconvolve(send[i], room[i])[: send.shape[1]] for i in range(2)]) * (0.5 + 0.5 * duck)

mix = dry + music + 0.62 * wet
# Breaths: before the colours land, before the thread fills the picture, before the looks.
for a, b, floor in ((3.93, 3.995, 0.10), (27.92, 27.995, 0.08), (32.95, 32.997, 0.3)):
    mix = mix * np.interp(full, [a * BEAT - 0.012, a * BEAT, b * BEAT - 0.002, b * BEAT], [1, floor, floor, 1])
# The person at the loom is heard more quietly than the machine around them.
mix = mix * np.interp(full / BEAT, [27.99, 28.0, 30.9, 31.0], [1, 0.9, 0.9, 1])

mix = np.stack([filt(ch, 'highpass', 28) for ch in mix[:, :N]])
drive = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
mix = np.tanh(mix * drive) / np.tanh(drive * 1.1)
mix[:, -int(0.6 * SR):] *= np.cos(np.linspace(0, np.pi / 2, int(0.6 * SR))) ** 1.2
mix *= 10 ** (-1.8 / 20) / np.abs(mix).max()

with wave.open(sys.argv[1], 'wb') as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes((np.clip(mix.T, -1, 1) * 32767).astype('<i2').tobytes())
print('peak', 20 * np.log10(np.abs(mix).max()), 'rms', 20 * np.log10(np.sqrt((mix ** 2).mean())))
