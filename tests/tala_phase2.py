"""Tala sweep, stereo graph routing, non-destructive fork, ABX, restore."""
from support.blind31 import fixed_pairs, validate
import os,json
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

with ThreadingHTTPServer(('127.0.0.1',0),Quiet) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(e.stack))
    p.add_init_script("""window.pans=[];window.notches=[];
      for(const [method,arr] of [['createStereoPanner',pans],['createBiquadFilter',notches]]){
       const orig=AudioContext.prototype[method];
       AudioContext.prototype[method]=function(...args){
        const n=orig.apply(this,args);arr.push(n);return n
       }
      }""")
    fixed_pairs(p)
    p.goto(f'http://127.0.0.1:{server.server_port}/tala.html')
    p.wait_for_selector('#list button')
    click=lambda id:p.click('#'+id)
    assert p.evaluate("""async()=>{
      const {chance}=await import('./js/tala-history.js')
      const {widthQ,classify}=await import('./js/tala-sweep.js')
      const peak={channel:'L',id:'L',fc_hz:6000,eartip:'M'}
      const match={...peak,id:'other',fc_hz:6200}
      const iem={sessions:[{sweep_peaks:[match]}]},w={iems:[iem]}
      if(!classify(w,iem,peak).startsWith('Tinggi')||
        classify(w,iem,{...peak,channel:'R'}).startsWith('Tinggi'))return false
      w.iems.push({...iem},{...iem})
      return classify(w,iem,peak).startsWith('Calon')&&
       Math.abs(widthQ(2000,4000)-Math.SQRT2)<1e-8&&chance(10,10)===1/1024&&chance(10,8)===56/1024
    }""")
    click('start');click('branchLabel');p.fill('#eartip','M')
    click('sweepTab')
    assert p.is_disabled('#scan') and p.input_value('#volume')=='-20'
    click('ready');click('ears button[value=L]');click('scan')
    p.wait_for_function("pans.length && pans.at(-1).pan.value===-1")
    click('ears button[value=R]')
    p.wait_for_function("pans.at(-1).pan.value>.99")
    click('quiet');click('ears button[value=L]')
    for n,f in enumerate([5000,6000,7100],1):
        p.eval_on_selector('#pitch','(el,hz)=>{el.value=Math.log(hz/500)/Math.log(28);el.oninput()}',f)
        click(f'marks button:nth-child({n})')
    click('less');p.wait_for_timeout(1700);click('more');click('chooseMore')
    click('acceptCut')
    assert 'Kiri' in p.inner_text('#cuts')
    click('musicCheck');click('play')
    p.wait_for_function("document.querySelector('#play').textContent==='Jeda'")
    click('polish');click('polish')
    validate(p)
    def export():
        p.wait_for_selector('#gear')
        p.locator('#backup').evaluate("e=>e.parentElement.open=true")
        with p.expect_download() as dl:click('backup')
        return json.loads(dl.value.path().read_text())
    before=export()
    root=before['iems'][0]['sessions'][0]
    assert root['sweep_peaks'][0]['channel']=='L' and root['sweep_peaks'][0]['gain_db']==-3
    click('historyTab');click('timeline button')
    p.fill('#branchName','Foam');click('forkSheet .go')
    click('sliders button:nth-of-type(2)');validate(p)
    click('diffSheet button[value=only]')
    next_data=export()
    parent,child=next_data['iems'][0]['sessions']
    assert root==parent and child['parent_session_id']==root['session_id'] and child['branch_name']=='Foam'
    assert not child['sweep_peaks'] and not child['include_in_target']
    click('historyTab')
    for width in [360,412,430]:
        p.set_viewport_size(dict(width=width,height=780))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    click('blind');click('refA');click('refB');click('blind')
    click('abxPanel summary');click('challenge')
    assert p.is_disabled('#guessA')
    for i in range(10):
        click('refA');click('refB');click('unknown');click('guessA')
    assert '/10 betul' in p.inner_text('#result')
    click('home')
    assert export()==next_data
    p.wait_for_function('!!navigator.serviceWorker.controller')
    p.context.set_offline(True);p.reload();p.wait_for_selector('#list button')
    click('historyTab')
    assert 'Foam' in p.inner_text('#timeline')
    assert not errors,errors
    print('PASS Tala 2: sweep gate, L/R pan, notch, branch, ABX isolation, offline')
    # Render the real music chain twice. A left notch must leave the right
    # sample stream intact (up to common preamp) and the reverse for right.
    for channel in ['L','R']:
        p.reload()
        p.wait_for_selector('#list button')
        ratio=p.evaluate("""async channel=>{
          let offline
          let seed=53
          Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223)>>>0)/4294967296
          window.AudioContext=function(){
           offline=new OfflineAudioContext(2,48000,48000)
           offline.resume=()=>Promise.resolve()
           return offline
          }
          const audio=await import('./js/tala-audio.js')
          await audio.play('pink')
          audio.listen([[{type:'peaking',freq:6000,gain:-6,q:1,channel}]],0)
          const out=await offline.startRendering()
          function power(c){
           const data=out.getChannelData(c)
           let re=0,im=0
           for(let i=12000;i<data.length;i++){
            re+=data[i]*Math.cos(i*Math.PI/4)
            im+=data[i]*Math.sin(i*Math.PI/4)
           }
           return re**2+im**2
          }
          return 10*Math.log10(power(0)/power(1))
        }""",channel)
        assert abs(ratio-(-6 if channel=='L' else 6))<.5,ratio
        print(channel,round(ratio,2),'dB left/right at 6 kHz')
