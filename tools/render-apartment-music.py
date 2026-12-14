"""Original stereo arrangements for the apartment. Requires NumPy, SciPy and ffmpeg."""
from pathlib import Path
import subprocess
import numpy as np
from scipy import signal

RATE = 32000
TAU = np.pi*2
OUT = Path(__file__).resolve().parents[1] / 'game/audio/music'

# Each progression uses a bass root followed by a four-note upper voicing.
DESK = [
    (41,52,57,60,67), (40,50,55,59,64), (38,53,57,60,64), (43,53,57,59,64),
    (36,52,55,59,62), (45,52,55,61,65), (38,53,57,60,64), (43,53,56,59,63),
    (41,52,57,60,64), (46,53,56,62,67), (40,50,55,59,66), (45,52,55,60,64),
    (38,53,57,60,64), (43,53,57,59,64), (36,52,55,59,62), (36,52,55,58,62)]
CLUB = [
    (34,53,57,60,62), (43,53,56,59,62), (36,51,55,58,62), (41,51,55,57,62),
    (38,53,57,60,65), (43,53,56,59,62), (36,51,55,58,62), (41,51,54,57,62),
    (39,50,55,58,65), (44,54,58,60,65), (38,53,57,60,64), (43,53,56,59,62),
    (36,51,55,58,62), (41,51,55,57,62), (34,53,57,60,62), (41,51,54,57,62)]
STRINGS = [
    (43,50,55,59,64), (42,50,57,62,64), (40,52,55,59,62), (38,50,57,62,66),
    (36,52,55,59,64), (35,50,55,59,67), (45,52,55,60,64), (38,50,57,60,66),
    (36,52,55,59,67), (38,50,57,62,66), (35,50,57,62,66), (40,52,55,59,64),
    (45,52,55,60,64), (38,50,57,60,66), (43,50,55,59,67), (43,50,55,59,64)]

# Written phrases. Each pair is an eighth-note index and a MIDI key.
SOLOS = {
    'desk': [
        [(1,69),(3,72),(5,76),(7,79)],[(0,76),(4,71),(5,67)],
        [(0,69),(3,72),(4,76),(6,74)],[(3,71),(4,69),(7,67)],
        [(1,64),(3,67),(5,71),(6,74)],[(1,73),(3,76),(6,77)],
        [(0,76),(1,72),(4,69),(6,72)],[(0,71),(3,68),(5,67)]],
    'jazz': [
        [(0,74),(3,77),(4,79),(5,81),(6,82)],[(1,80),(2,79),(4,77),(5,74),(7,71)],
        [(0,72),(3,75),(5,79),(7,82)],[(0,81),(4,77),(6,74)],
        [(1,77),(2,81),(3,84),(4,81),(7,76)],[(0,77),(2,74),(3,71),(5,68)],
        [(0,67),(1,70),(3,74),(4,75),(6,79)],[(1,78),(2,77),(4,75),(7,72)]],
    'guitar': [
        [(0,71),(2,74),(4,76)],[(0,74),(3,69)],[(1,71),(3,67),(5,64)],
        [(0,66),(2,69),(5,74)],[(0,76),(4,79)],[(0,74),(3,71),(4,67)],
        [(1,69),(3,72),(5,76)],[(0,74),(2,72),(4,69)]]}


def band(wave, lo, hi):
    return signal.sosfilt(signal.butter(2,[lo,hi],fs=RATE,btype='bandpass',output='sos'),wave)


def instrument(rng, voice, key, seconds):
    t = np.arange(round(seconds*RATE))/RATE
    phase = TAU*440*2**((key-69)/12)*t
    hiss = rng.normal(size=len(t))
    attack = .004
    if voice == 'nylon':
        # The pluck position determines which partials drop out. A slight
        # initial pitch bend and noisy fingertip release vary across strings.
        pos = rng.uniform(.14,.28)
        p = phase+.21*(1-np.exp(-t*40))
        wave = sum(np.sin(np.pi*pos*h)*np.sin(p*h*(1+.000018*h*h)) *
                   np.exp(-t*(1.36+.56*h))/h for h in range(1,13))
        wave += .145*band(hiss,720,4500)*np.exp(-90*t)
        wave += .18*band(wave,95,290)
    elif voice == 'reed':
        attack = .038
        p = phase+.29*np.sin(TAU*5.1*t)*np.minimum(1,t*3)-.45*(1-np.exp(-t*36))
        wave = np.sin(p)+.42*np.sin(3*p)+.14*np.sin(2*p)+.11*np.sin(5*p)
        wave = (wave+.095*band(hiss,540,2900))*np.exp(-.9*t)
    elif voice == 'rhodes':
        attack = .009
        p = phase+.18*np.sin(TAU*1.6*t)
        wave = (np.sin(p+np.exp(-4*t)*.72*np.sin(2*p))+.19*np.sin(1.002*p))
        wave *= (1+.075*np.sin(4.4*TAU*t))*np.exp(-1.59*t)
    elif voice == 'piano':
        wave = sum((np.sin(h*phase*(1+.000056*h*h))+.77*np.sin(h*phase*1.002)) *
                   np.exp(-t*(1.7+.55*h))/h for h in range(1,7))
        wave += .12*band(hiss,300,1500)*np.exp(-125*t)
    elif voice == 'vibes':
        wave = np.sin(phase)+.27*np.sin(phase*4.02)*np.exp(-3*t)
        wave *= np.exp(-1.96*t)*(1+.12*np.sin(4.98*TAU*t))
    elif voice == 'bass':
        p = phase+.13*(1-np.exp(-t*30))
        wave = (np.sin(p)+.45*np.sin(2*p)+.31*np.sin(3*p)*np.exp(-t*4))*np.exp(-2.2*t)
        wave += .19*band(hiss,130,1700)*np.exp(-50*t)
    elif voice == 'kick':
        wave = np.sin(TAU*(51*t+2.32*(1-np.exp(-t*41))))*np.exp(-11*t)
    elif voice == 'snare':
        wave = (band(hiss,780,5800)+.4*np.sin(TAU*174*t))*np.exp(-21*t)
    elif voice == 'sweep':
        attack = .055
        wave = band(hiss,2200,7950)*np.sin(np.pi*t/seconds)**2
    elif voice == 'hat':
        wave = band(hiss,6600,12000)*np.exp(-36*t)
    return wave*np.minimum(1,t/attack)*np.minimum(1,(seconds-t)/min(.115,seconds*.3))


def record(mode, title, chords, pulse, sections):
    guitar, jazz = mode=='guitar', mode=='jazz'
    bar = 6 if guitar else 8
    rng = np.random.default_rng(32827)
    n = round(len(sections)*16*bar*pulse*RATE)
    stereo = np.zeros((2,n+RATE*4))
    def note(pos, voice, key, length, volume, pan=0):
        swing = (.255 if jazz else .106) if int(pos)%2 and not guitar else 0
        start = ((i*bar+pos+swing)*pulse+.024+rng.uniform(-.009,.009))
        first = round(start*RATE)
        sound = instrument(rng,voice,key,length*pulse)*volume*rng.uniform(.90,1.08)
        stereo[:,first:first+len(sound)] += np.sqrt([[1-pan],[1+pan]])*sound
    for i in range(len(sections)*16):
        section = sections[i//16]
        root,*keys = chords[i%16]
        if guitar:
            # Alternating thumb bass, finger-picked treble and occasional downstroke.
            for j,k in enumerate(([0,1,3,2,4,1] if i%2 else [0,2,4,1,3,2])):
                note(j,'nylon',([root]+keys)[k],3.7,.76 if not j else .43,-.24)
            if section=='B' or i%4==3:
                for j,k in enumerate(keys):
                    note(3+.054*j,'nylon',k,2.88,.18,.47)
            if section=='B':
                note(0,'bass',root,4.2,.25)
                for pos in (0,3):
                    note(pos,'sweep',0,2.5,.058,.24)
        else:
            keys_at = ([.92,4.97] if i%2 else [0,3,6.98]) if jazz else ([0,5] if i%2 else [0,3,6])
            for j,pos in enumerate(keys_at):
                for k,key in enumerate(keys):
                    note(pos+k*.036,'piano' if jazz else 'rhodes',key,
                         2.43 if jazz else 4.28,(.115 if jazz else .20)*(.75 if j else 1),-.29+.06*k)
            if jazz:
                approach = chords[(i+1)%16][0]+(-1 if i%2 else 1)
                for pos,key in enumerate([root,keys[0]-12,root+7,approach]):
                    note(2*pos,'bass',key,1.98,.43 if pos else .52)
                for j in (0,4):
                    note(j,'sweep',0,4,.074,.39)
                    note(j+2,'snare',0,.82,.16,.25)
                    note(j+3,'hat',0,1,.061,.41)
            else:
                for pos,k in [(0,root),(5,root+7),(7,root)]:
                    note(pos,'bass',k,4.78 if not pos else 1.68,.54 if not pos else .32)
                if i>=4:
                    for j in range(8):
                        note(j,'hat',0,.56,.052 if j%2 else .033,.45)
                    for j in (0,5) if i%2 else (0,3,5):
                        note(j,'kick',0,1.43,.68 if j==0 else .44)
                    for j in (2,6):
                        note(j+.035,'snare',0,1,.27,-.11)
        if i<2 or i>=len(sections)*16-2:
            continue
        lead = ('nylon' if guitar else 'reed' if jazz else 'vibes')
        if section=='B':
            lead = 'vibes' if jazz else 'rhodes'
        if i%16<8 and section!='B':
            phrase = SOLOS[mode][i%8]
        else:
            # Answer the head with chord tones, leaving space every fourth bar.
            times = ([0,2,3,5] if guitar else [1,2,4,5,7] if jazz else [0,3,5,7])
            order = ([3,1,2,0,1] if i%2 else [1,2,3,2,0]) if section=='B' else [2,3,1,0,2]
            phrase = [(t,keys[k]+12) for t,k in zip(times,order) if i%4!=3 or t<3]
        for j,(pos,key) in enumerate(phrase):
            duration = (phrase[j+1][0] if j+1<len(phrase) else bar)-pos
            length = min(3.9,duration+1.48) if lead!='reed' else duration*.97
            note(pos,lead,key,length,dict(nylon=.52,reed=.194,rhodes=.245,vibes=.324)[lead],.24)
    # Room reflections wrap around the loop point. Fold note tails too.
    stereo[:,:RATE*4] += stereo[:,n:]
    stereo = stereo[:,:n]
    center = stereo.mean(axis=0)
    t = np.arange(RATE*2)/RATE
    for channel in stereo:
        impulse = band(rng.normal(size=len(t)),140,4800)*np.exp(-4.3*t)
        impulse[:580]=0
        tail = signal.oaconvolve(center,impulse/np.linalg.norm(impulse))
        channel += .17*tail[:n]
        channel[:len(tail)-n] += .17*tail[n:]
        # Low-level surface noise and short needle clicks.
        channel += .002*band(rng.normal(size=n),370,5500)
        for j in rng.integers(0,n-128,size=int(n/RATE*2.7)):
            channel[j:j+128] += rng.normal(size=128)*.016*np.exp(-np.arange(128)/16)
        channel[:] = band(channel,37,6000 if mode=='desk' else 11200)
    stereo = np.tanh(stereo*.94)
    stereo *= 10**(-19/20)/np.sqrt(np.mean(stereo**2))
    stereo[:,:160] *= np.linspace(0,1,160)
    stereo[:,-160:] *= np.linspace(1,0,160)
    print(mode, n/RATE, np.max(np.abs(stereo)), flush=True)
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','2','-i','-',
                    '-metadata','title='+title,'-metadata','artist=SofiaNights','-c:a','libvorbis','-q:a','4',
                    str(OUT/('apartment-'+mode+'.ogg'))],input=stereo.T.astype('<f4').tobytes(),check=True)


if __name__ == '__main__':
    record('desk','Window Seat',DESK,30/74,'ABA')
    record('jazz','Under the Chestnuts',CLUB,30/105,'AABA')
    record('guitar','Balcony in May',STRINGS,20/59,'AABA')
