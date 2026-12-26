"""Render three original SofiaNights arrangements. Requires NumPy, SciPy and ffmpeg."""
import subprocess
from pathlib import Path
import numpy as np
from scipy import signal

RATE = 24000
OUT = Path(__file__).resolve().parents[1] / 'game/audio/music'
rng = np.random.default_rng(32823)
TAU = np.pi*2


def tone(voice, key, duration):
    t = np.arange(round(duration*RATE))/RATE
    freq = 440*2**((key-69)/12)
    phase = TAU*freq*t
    noise = rng.normal(size=len(t))
    attack = .004
    if voice == 'pick':
        # Detuned double course, with faster damping of upper partials.
        wave = sum((np.sin(phase*h)+.6*np.sin(phase*h*1.003)) *
                   np.exp(-t*(2.5+h*1.6))*v for h,v in enumerate([0,1,.48,.12,.19,.09,.04]) if h)
        wave += noise*.13*np.exp(-t*160)
    elif voice == 'flute':
        attack = .048
        p = phase+.21*np.sin(TAU*5.2*t)*np.minimum(1,t*4)-.6*(1-np.exp(-t*80))
        wave = (.83*np.sin(p)+.21*np.sin(2*p)+.09*np.sin(3*p)+.02*noise)*np.exp(-.6*t)
    elif voice == 'keys':
        attack = .009
        wave = (np.sin(phase+.85*np.sin(phase*2)*np.exp(-4*t))+
                .22*np.sin(phase*1.002)+.11*np.sin(phase*3.01)*np.exp(-t*4))*np.exp(-t*1.95)
    elif voice == 'bass':
        attack = .014
        wave = (np.sin(phase)+.35*np.sin(2*phase)+.09*np.sin(3*phase))*np.exp(-2*t)
    elif voice == 'kick':
        wave = np.sin(TAU*(54*t+2.6*(1-np.exp(-t*37))))*np.exp(-13*t)
    else:
        high = voice == 'hat'
        wave = signal.sosfilt(signal.butter(2,[4900,9200] if high else [900,5700],
                                           btype='bandpass',fs=RATE,output='sos'),noise)
        wave *= np.exp(-t*(48 if high else 19))
        if not high:
            wave += .38*np.sin(TAU*192*t)*np.exp(-29*t)
    release = min(duration*.35,.14)
    return wave*np.minimum(1,t/attack)*np.minimum(1,(duration-t)/release)


def render(name,title,pulse,beats,chords,melodies,blocks):
    bar = beats*pulse
    audio = np.zeros(round((len(blocks)*8*bar+3)*RATE))
    folk = beats == 7
    night = name == 'last-tram'
    for section,mode in enumerate(blocks):
        for i in range(8):
            start = (8*section+i)*bar
            chord = chords[(i+(4 if mode=='B' else 0))%8]
            def play(pos,voice,key,length,velocity):
                offset = .07 if night and pos%2==1 else 0
                j = round((start+(pos+offset)*pulse+.02+rng.uniform(-.009,.009))*RATE)
                wave = tone(voice,key,length*pulse)
                audio[j:j+len(wave)] += wave*velocity*rng.uniform(.91,1.08)
            accents = [0,2,4] if folk else [0,3] if beats==6 else [0,3,5]
            if mode!='I' or i>=4:
                for k,pos in enumerate(accents):
                    play(pos,'bass',chord[0]-12+(7 if k==1 else 0),1.85,.56 if not k else .34)
            for pos in range(beats):
                idx = ([0,2,1,3,2,1,2] if folk else [0,2,3,1,2,3,2,1])[pos]
                if not night:
                    play(pos,'pick',chord[idx],2.65,.24 if pos in accents else .16)
                elif pos in (0,3,6):
                    for k,n in enumerate(chord[1:]):
                        play(pos+.04*k,'keys',n,3.8,.22 if pos==0 else .13)
                if mode not in ('I','C') and (night or folk):
                    play(pos,'hat',0,.6,.072 if pos%2 else .035)
                    if pos in ([0,4] if folk else [0,5]):
                        play(pos,'kick',0,1.4,.69)
                    if pos in ([2,6] if folk else [2,6]):
                        play(pos,'brush',0,1,.18 if night else .125)
            if mode=='I' and i<4:
                continue
            phrase = melodies[mode=='B'][i%4]
            for j,(pos,n) in enumerate(phrase):
                end = phrase[j+1][0] if j+1<len(phrase) else beats
                if mode=='C' and j%2:
                    continue
                if folk and mode=='A' and j==0 and i%2:
                    play(pos,'flute',n+2,.28,.22)
                    pos+=.22
                lead = 'keys' if mode=='C' else 'flute' if folk else 'pick' if night else 'keys'
                play(pos,lead,n,(end-pos)*.98 if lead=='flute' else min(3.2,end-pos+1.25),.42 if lead=='pick' else .34)
                if mode=='B' and j==0:
                    play(pos+.05,'keys',n-12,2.4,.16)
    # Early reflections and a diffuse room tail, mixed before limiting.
    t=np.arange(RATE*2)/RATE
    impulse=rng.normal(size=len(t))*np.exp(-t*4)
    impulse=signal.sosfilt(signal.butter(2,4500,fs=RATE,output='sos'),impulse)
    impulse[:600]=0
    audio+=signal.oaconvolve(audio,impulse/np.linalg.norm(impulse))[:len(audio)]*.19
    audio=signal.sosfilt(signal.butter(2,[36,7200 if night else 9600],fs=RATE,btype='bandpass',output='sos'),audio)
    audio=np.tanh(audio*.93)
    audio[:RATE]*=np.linspace(0,1,RATE)
    audio[-4*RATE:]*=np.linspace(1,0,4*RATE)
    audio*=10**(-19/20)/np.sqrt(np.mean(audio**2))
    print(name,len(audio)/RATE,np.max(np.abs(audio)))
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','1','-i','-',
                    '-metadata','title='+title,'-metadata','artist=SofiaNights','-c:a','libvorbis','-q:a','4',
                    str(OUT/(name+'.ogg'))],input=audio.astype('<f4').tobytes(),check=True)


dm=[50,57,62,65]
g=[43,55,59,62]
c=[48,55,60,64]
a=[45,57,61,64]
f=[41,53,57,60]
am=[45,52,60,64]
em=[40,55,59,64]
bb=[46,53,58,62]
render('market-horo','Market Horo',.218,7,[dm,g,c,a,dm,bb,a,dm],[
    [[(0,74),(2,77),(3,76),(4,74),(6,72)],[(0,71),(2,74),(4,79),(5,77),(6,76)],
     [(0,76),(1,74),(2,72),(4,76),(6,74)],[(0,73),(2,69),(4,73),(5,76),(6,73)]],
    [[(0,69),(1,72),(2,74),(4,77)],[(0,77),(2,74),(4,70),(6,69)],
     [(0,69),(2,73),(4,76),(5,74),(6,73)],[(0,74),(2,69),(4,74)]]], 'IAABACBAAC')
render('garden-steps','Garden Steps',.305,6,[c,g,am,f,c,em,f,g],[
    [[(0,76),(3,79),(5,76)],[(0,74),(2,71),(3,74)],[(0,72),(3,76),(4,79)],[(0,77),(3,76),(5,72)]],
    [[(0,67),(2,72),(3,76)],[(0,71),(3,67),(5,69)],[(0,69),(2,72),(3,77)],[(0,74),(3,71)]]], 'IABACBABC')
render('last-tram','Last Tram Home',.36,8,[am,em,f,g,am,c,f,em],[
    [[(1,72),(3,76),(6,79)],[(0,71),(3,67),(5,71)],[(1,69),(4,72),(6,76)],[(0,74),(3,71),(7,67)]],
    [[(0,76),(2,72),(5,69)],[(1,67),(4,72),(7,71)],[(0,69),(3,65),(6,67)],[(1,64),(5,67)]]], 'IABACBC')
