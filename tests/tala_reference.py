"""Verify Listener defaults, additive controls, old drafts and offline rig selection."""
import os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

with ThreadingHTTPServer(('127.0.0.1',0),Quiet) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
    errors=[]
    p.on('pageerror',lambda e:errors.append(e.stack))
    p.on('dialog',lambda d:d.accept())
    p.set_default_timeout(6000)
    p.goto(f'http://127.0.0.1:{server.server_port}/tala.html')
    p.wait_for_selector('#list button')
    assert '∆ JM-1 DF' in p.inner_text('#base') and p.is_enabled('#rig')
    p.evaluate("""async()=>{
     const {fresh,upgradeEmptyDemo,switchReference,valid}=await import('./js/tala-store.js')
     const {grid,macros,align,normalize}=await import('./js/tala-core.js')
     const check=(ok,msg)=>{if(!ok)throw Error(msg)}
     const anchors={iec_711_clone:[2.75328564,-.26006238,-4.06264965,4.22292583,-12.53811091],
                    bk_5128:[-.46095139,-3.6947148,-3.96976915,4.90461687,-13.22965726]}
     for(const [rig,expected] of Object.entries(anchors)){
      const w=fresh(rig),i=w.iems[0]
      check(valid(w)&&w.base.length===240&&[0,56,135,180,239].every((j,k)=>Math.abs(w.base[j]-expected[k])<1e-7),'wrong rig')
      check(w.settings.normalization_mode==='range_4oct'&&w.settings.normalization_center_hz===1000,'range')
      check(w.settings.default_tilt_db_oct===0&&macros(i.draft.sliders).every(f=>!f.gain),'double compensation')
      i.fr_curve.raw_db=w.base.slice()
      check(align(i,w.base,w.settings,48000).every(f=>Math.abs(f.gain)<1e-6),'matching IEM')
      const adjusted=fresh(rig)
      adjusted.iems[0].draft.sliders.tilt=-.8
      switchReference(adjusted,'custom',w.base.slice())
      check(adjusted.iems[0].draft.sliders.tilt===-.8,'manual tilt lost')
      const old=fresh(rig)
      old.base_target_id='DEMO';old.base=grid.map(()=>0);old.settings.default_tilt_db_oct=-.8
      old.iems.forEach(x=>x.draft.sliders.tilt=-.8)
      const used=structuredClone(old)
      used.iems[0].draft.question={axis:'tilt'}
      const before=JSON.stringify(used)
      upgradeEmptyDemo(used);check(JSON.stringify(used)===before,'changed quiz')
      upgradeEmptyDemo(old)
      check(old.base_target_id===w.base_target_id&&old.iems.every(x=>x.draft.sliders.tilt===0),'empty demo')
      const saved=structuredClone(used)
      saved.iems[0].sessions.push({base:used.base.slice(),sliders:{tilt:-.8}})
      const archive=JSON.stringify(saved.iems[0].sessions)
      switchReference(saved,w.base_target_id,w.base)
      check(JSON.stringify(saved.iems[0].sessions)===archive,'session mutated')
      const custom=structuredClone(used)
      custom.base_target_id='custom'
      const original=JSON.stringify(custom)
      upgradeEmptyDemo(custom);check(JSON.stringify(custom)===original,'changed custom')
     }
    }""")
    p.wait_for_function('!!navigator.serviceWorker.controller')
    p.context.set_offline(True)
    p.reload();p.wait_for_selector('#list button')
    p.select_option('#rig','bk_5128')
    assert '5128' in p.inner_text('#base') and '∆' not in p.inner_text('#base')
    p.set_input_files('#reference',dict(name='custom.txt',mimeType='text/plain',buffer=b'20 1\n20000 0'))
    p.wait_for_selector('#builtin')
    p.click('#builtin')
    assert 'Listener' in p.inner_text('#base')
    p.click('#start')
    p.click('#sliders button:nth-of-type(2)')
    p.click('#zeroTone')
    assert p.eval_on_selector_all('#sliders input','els=>els.every(el=>+el.value===0)')
    assert not errors,errors
    print('PASS Listener 711/5128, zero extra EQ, legacy, custom and offline')
