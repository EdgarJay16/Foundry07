"""Two original squeeze-toy impacts. Mono 48 kHz, synchronized to the melee pose."""
from pathlib import Path
import wave
import numpy as np

RATE = 48000
OUT = Path(__file__).resolve().parents[1] / 'public/assets/field'


def take(index):
    rng = np.random.default_rng(707 + index)
    t = np.arange(round(.46 * RATE)) / RATE
    air = rng.normal(size=len(t))
    wind = np.convolve(air, np.hanning(43)/7, 'same')
    x = .085 * wind * np.exp(-((t-.065)/.039)**2)

    def pulse(start, rise, decay):
        s = np.maximum(t-start, 0.)
        return (1-np.exp(-s/rise))*np.exp(-s/decay)

    def phase(hz):
        return np.cumsum(hz)*(2*np.pi/RATE)

    # Elastic membrane, contact slap and a wavering two-stage reed.
    s = np.maximum(t-.095, 0.)
    x += .92*np.sin(phase(96+267*np.exp(-s/.019)))*pulse(.095,.0015,.043)
    x += (.12*air+.19*wind)*pulse(.094,.00045,.009)
    for start, low, high, duration, gain in (
            (.101, 530+index*80, 1200-index*210, .14, .76),
            (.233+index*.018, 785-index*270, 435+index*480, .123, .34)):
        u = np.clip((t-start)/duration, 0., 1.)
        tone = high+(low-high)*u**.62+145*np.sin(u*np.pi)+21*np.sin(u*17)
        a = phase(tone+4*wind)
        reed = np.sin(a)+.21*np.sin(2*a+.32)+.1*np.sin(3*a+.54)+.025*air
        x += gain*reed*np.sin(np.pi*u)**.54*np.exp(-1.86*u)
    x = np.tanh(x*1.26)*np.minimum(1,t/.005)*np.minimum(1,(.46-t)/.013)
    return x * .57 / np.max(np.abs(x))


def bake():
    OUT.mkdir(exist_ok=True, parents=True)
    for i in range(2):
        x = take(i)
        rms = np.sqrt(np.mean(x.reshape(-1,480)**2, axis=1))
        assert 9 <= np.argmax(rms) <= 15
        print('hammer', i, round(10*np.log10(np.mean(x*x)), 1), 'dB RMS', np.argmax(rms)*10, 'ms')
        with wave.open(str(OUT/f'hammer{i}.wav'), 'wb') as f:
            f.setparams((1,2,RATE,0,'NONE','NONE'))
            f.writeframes(np.rint(x*32767).astype('<i2').tobytes())


if __name__ == '__main__':
    bake()
