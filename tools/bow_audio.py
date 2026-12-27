"""Original dry release, carbon limb resonance and seating click for the CB-40."""
from pathlib import Path
import wave
import numpy as np

root = Path(__file__).resolve().parents[1] / 'public' / 'assets' / 'field'
rate = 48000
t = np.arange(int(rate*.76))/rate
for take in range(2):
    rng = np.random.default_rng(74003 + take)
    freq = 151 + 8*take
    air = rng.normal(size=t.size)
    gust = np.convolve(air, np.hanning(27)/13, mode='same')
    tone = 0.
    for n, weight in enumerate([1, .71, .42, .25, .18, .14, .08, .06], 1):
        # Tension falls rapidly as the arrow leaves the string.
        phase = freq*n*(1+.00063*n*n)*(t + .0037*(1-np.exp(-91*t)))
        tone += weight*np.sin(2*np.pi*phase)*np.exp(-(18+4*n)*t)
    strike = 1.24*air*np.exp(-438*t) + .6*gust*np.exp(-61*t)
    hiss = (air - gust)*.077*(np.exp(-21*t)-np.exp(-168*t))
    tail = .79*gust*np.exp(-26*t)*np.sin(t*12)
    audio = .68*tone + strike + hiss + tail
    for onset, pitch, strength in [(.009,2510,.37),(.021,280,.42),(.458,1760,.14),(.466,1090,.11)]:
        u = np.maximum(0, t-onset)
        audio += strength*np.exp(-u*161)*(np.sin(2*np.pi*pitch*u)+air*(t>onset)*.41)
    audio *= np.minimum(t*3100,1)*np.minimum((.76-t)*60,1)
    audio = np.tanh(audio*1.1)
    with wave.open(str(root/f'bow{take}.wav'), 'wb') as out:
        out.setparams((1, 2, rate, 0, 'NONE', 'NONE'))
        out.writeframes((audio*29000).astype('<i2').tobytes())
