"""Synthetic tests only. Run from repo root with Playwright."""
import os,io,wave,math,array
from pathlib import Path
from playwright.sync_api import sync_playwright
def track(hz):
 out=io.BytesIO()
 with wave.open(out,'wb') as w:
  w.setparams((1,2,22050,0,'NONE',''))
  w.writeframes(array.array('h',(int(9000*math.sin(2*math.pi*i*hz/22050)) for i in range(22050*9))).tobytes())
 return dict(name=str(hz)+'.wav',mimeType='audio/wav',buffer=out.getvalue())
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page(viewport={'width':412,'height':820},is_mobile=True,has_touch=True)
 p.set_default_timeout(7000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path('index.html').resolve().as_uri())
 p.tap('#learnMode')
 p.set_input_files('#fileInput',track(330))
 p.wait_for_function('state.customBuffer&&!state.analyzing')
 def choose(selector,files):
  with p.expect_file_chooser() as chooser:
   p.tap(selector)
  chooser.value.set_files(files)
  p.wait_for_function('!state.loadingExtra')
 def names():
  return p.evaluate('state.extraTracks.map(t=>t.name)')
 def add(files):
  choose('#addTrack',files)
 add(track(120))
 add(track(800))
 assert names()==['120.wav','800.wav']
 assert p.inner_text('#extraCount')=='2/3'
 p.tap('.extraTrack:first-child label')
 add(dict(track(120),name='copy.wav'))
 add(track(330))
 assert len(names())==2
 add([track(500),track(600)])
 assert len(names())==2
 bad=dict(name='broken.wav',mimeType='audio/wav',buffer=b'broken')
 add(bad)
 assert len(names())==2
 add(dict(track(600),name='song'*12+'.wav'))
 assert p.inner_text('#extraCount')=='3/3' and p.is_hidden('#addTrack')
 assert p.is_checked('.extraTrack:first-child input')
 replace='.extraTrack:first-child button:first-of-type'
 choose(replace,bad)
 assert names()[0]=='120.wav'
 choose(replace,track(440))
 assert names()[0]=='440.wav' and p.is_checked('.extraTrack:first-child input')
 for width in [320,360,412]:
  p.set_viewport_size(dict(width=width,height=820))
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert p.evaluate("Array.from(extraList.querySelectorAll('button,label')).every(el=>el.offsetHeight>=48&&el.offsetWidth>=48)")
 if os.getenv('EXTRA_SCREEN'):p.locator('#extraBox').screenshot(path=os.environ['EXTRA_SCREEN'])
 p.tap('.extraTrack:last-child button:last-child')
 assert names()==['440.wav','800.wav']
 p.evaluate("""()=>{
   const raw=track=>new Promise(resolve=>window.release=()=>resolve(track));
   loadExtraTracks([{name:'slow',arrayBuffer:()=>raw(new ArrayBuffer(1))}]);
   cancelTracks.click();release();
 }""")
 assert names()==['440.wav','800.wav']
 p.evaluate("startBlindTest(false,true)")
 assert p.evaluate("state.runHoldout.name==='440.wav'&&state.runTracks.length===1&&state.runTracks[0].name==='800.wav'")
 p.evaluate("stopAudio();state.testActive=false;goToStep(1)")
 p.tap('.extraTrack:first-child button:last-child')
 assert p.is_checked('.extraTrack:first-child input')
 p.tap('#clearTracks')
 assert names()==[] and p.inner_text('#extraCount')=='0/3'
 add([track(120),track(440)])
 assert names()==['120.wav','440.wav']
 p.set_input_files('#fileInput',track(440))
 p.wait_for_function('state.customBuffer&&!state.analyzing')
 assert names()==['120.wav']
 assert not errors,errors
 print('Extra tracks passed')
