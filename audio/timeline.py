# War of the Stray Dog picture/sound timeline. DUR is measured voice.wav.
import json, os, wave
FPS=30
_HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(_HERE)
VOICE=os.path.join(ROOT,"voice","voice.wav")
def _voice_dur():
    with wave.open(VOICE,"rb") as w: return w.getnframes()/w.getframerate()
DUR=_voice_dur(); TOTAL=int(round(DUR*FPS)); fr=lambda f:f/FPS
WORDS=json.load(open(os.path.join(ROOT,"voice","words.json"),encoding="utf-8"))
def word_start(word,occurrence=0):
    return float([w for w in WORDS if w["word"]==word][occurrence]["start"])
def word_end(word,occurrence=0):
    return float([w for w in WORDS if w["word"]==word][occurrence]["end"])
SENT={0: 0.0, 1: 3.956, 2: 9.417, 3: 14.604, 4: 16.562, 5: 19.122, 6: 22.394, 7: 26.459, 8: 28.609, 9: 31.553, 10: 35.262, 11: 39.081, 12: 44.104, 13: 46.446, 14: 48.595, 15: 52.414, 16: 55.549, 17: 58.794, 18: 60.177}
HOOK_END=SENT[1]; SETTING_END=SENT[2]; HOOP=SENT[2]; SLIP=15.499
BURST=SENT[7]; BURST_SENT=SENT[8]; BLAST=SENT[10]; WALL=SENT[14]
GALLONS=SENT[8]; WAVE=SENT[9]; TEA=SENT[5]; WAKE=SENT[18]; SNAP=SENT[11]
DIED2=SENT[18]; LUCKILY=SENT[7]; UNLUCKY=SENT[8]; VAT=SENT[12]; HOOPS=SENT[12]
STRAIN=47.0; BALLOON=SENT[16]; POP=SENT[17]; AFTER=51.961; CENTURY=SENT[18]
THEATRE=SENT[18]; STILL=SENT[18]; END=DUR
QUAKE=SENT[11]  # deaths sentence: music dead stop, respectful silence
DROPOUT_START=QUAKE; RETURN=SENT[12]; CRASH=SNAP; BOWL_ANALOGY=SENT[14]; LAKE=SENT[18]
SECTIONS=[("hook",0.0,HOOK_END),("setting",HOOK_END,SETTING_END),("action",SETTING_END,QUAKE),("dropout",QUAKE,RETURN),("return",RETURN,BOWL_ANALOGY),("bowl",BOWL_ANALOGY,AFTER),("consequence",AFTER,LAKE),("callback",LAKE,DUR)]
def words(path): return json.load(open(path,encoding="utf-8"))
