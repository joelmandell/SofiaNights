"""Generate offline PA clips with piper-tts 1.9.1 and ffmpeg. Pass a model directory."""
import io
import json
from pathlib import Path
import re
import subprocess
import sys
import wave
from piper_tts import PiperVoice

root = Path(__file__).resolve().parents[1]
src = (root/'game/js/ride.js').read_text()
labels = json.loads(src.split('const labels=new Map(')[1].split(');')[0])
out = root/'game/audio/stops'
out.mkdir(exist_ok=True)
for lang, model, intro, index in [('bg','bg_BG-dimitar-medium','Следваща спирка',0),
                                 ('en','en_US-ljspeech-medium','Next stop',1)]:
    voice = PiperVoice.load(Path(sys.argv[1])/(model+'.onnx'))
    for i, row in enumerate(labels):
        text = row[index]
        if lang == 'bg':
            for key, word in [('пл.', 'площад'),('бул.', 'булевард'),('ул.', 'улица'),
                              ('св.', 'свети'),('ген.', 'генерал'),('проф.', 'професор'),
                              ('6-ти','шести'),('ндк','ен де ка'),('су ','софийски университет '),
                              ('смг','софийска математическа гимназия'),('уасг','у а ес ге'),
                              (' i',' първи')]:
                text = text.replace(key,word)
        text = re.sub('[„“"]','',text)
        buf = io.BytesIO()
        with wave.open(buf,'wb') as f:
            voice.synthesize_wav(f'{intro}, {text}.',f)
        dest = out/f'{lang}-{i}.ogg'
        subprocess.run(['ffmpeg','-loglevel','error','-y','-i','pipe:0','-af',
                        'highpass=f=190,lowpass=f=6400,acompressor=threshold=0.1:ratio=3,loudnorm=I=-18:TP=-2:LRA=7',
                        '-ar','24000','-c:a','libvorbis','-q:a','4',str(dest)],
                       input=buf.getvalue(),check=True)
