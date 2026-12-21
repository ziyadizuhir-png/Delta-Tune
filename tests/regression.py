import tempfile
tmp = tempfile.TemporaryDirectory()
intro = tmp.name + '/intro.wav'
from playwright.sync_api import sync_playwright
from pathlib import Path
import wave,math,array
with wave.open(intro,'wb') as f:
 f.setparams((1,2,44100,0,'NONE','not compressed'))
 f.writeframes(array.array('h',(0 if i<44100*7 else int(5000*math.sin(.15*i)) for i in range(44100*18))).tobytes())
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path('index.html').resolve().as_uri());E=p.evaluate
 p.set_input_files('#fileInput',intro);p.wait_for_function('state.bandClips&&!state.analyzing')
 run=E("""()=>{state.autoClip=false;$('iemNameInput').value='First';startBlindTest(false,true);state.phase="macro";prepareRound();const a=getDesiredFileClip();goToStep(1);$('iemNameInput').value='Second';navigate(2);const guard=state.step;$('iemNameInput').value='First';navigate(2);return [a,guard,state.step]}""")
 assert run[0]['start']>=6.8 and run[1:]==[1,2],run
 E("stopAudio();state.testActive=false;state.step=3;state.sessions=[{id:'a',name:'A',deltas:[6,0,0,0,0,0],confidence:{sd:.3,quality:95}},{id:'b',name:'B',deltas:[-6,0,0,0,0,0],confidence:{sd:3,quality:20}}];state.selectedSessionIds=['a','b'];state.combineMode='target';state.intensity=1;state.normalizePeak=false;state.exportTab='csv'")
 assert E("[getActiveCurveAt(20),PEQEngine.evalFiltersDb(20,getActiveEqFilters()),buildExportText().split('\\n')[1]]")==[0,0,'20.0,0.00']
 assert not errors,errors
