"""Verify Listener defaults, additive controls, old drafts and offline rig selection."""
from support.blind31 import fixed_pairs, validate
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
    fixed_pairs(p)
    p.goto(f'http://127.0.0.1:{server.server_port}/tala.html')
    p.wait_for_selector('#list button')
    assert 'Headphones.com IEM DF' in p.inner_text('#base') and p.is_enabled('#rig')
    assert p.input_value('#rig')=='bk_5128'
    assert p.locator('#list button').all_text_contents()==[name+' · 0 ujian' for name in ['Truthear PURE','Moondrop Pudding','7Hz Zero 2']]
    p.select_option('#rig','iec_711_clone')
    assert '∆ Headphones.com IEM DF' in p.inner_text('#base')
    p.click('#jm1')
    assert '∆ JM-1 DF' in p.inner_text('#base') and p.is_enabled('#rig')
    p.click('#builtin')
    p.evaluate("""async()=>{
     const {fresh,upgradeEmptyDemo,switchReference,valid}=await import('./js/tala-store.js')
     const {grid,macros,align,normalize}=await import('./js/tala-core.js')
     const check=(ok,msg)=>{if(!ok)throw Error(msg)}
     const {reference}=await import('./js/tala-reference.js')
     const {prepareWorkspace,swapRig}=await import('./js/tala-store.js')
     const hp={iec_711_clone:[1.53891283,-1.50387952,-5.45805771,3.69992569,-11.15113447],
               bk_5128:[-.46169112,-3.57869062,-4.15141993,5.58257831,-10.0512869]}
     const anchors={iec_711_clone:[2.75328564,-.26006238,-4.06264965,4.22292583,-12.53811091],
                    bk_5128:[-.46095139,-3.6947148,-3.96976915,4.90461687,-13.22965726]}
     for(const [rig,expected] of Object.entries(anchors)){
      const w=fresh(rig),i=w.iems[0]
      const jm1=reference(rig,'jm1')
      check(valid(w)&&jm1.base.length===240&&[0,56,135,180,239].every((j,k)=>Math.abs(jm1.base[j]-expected[k])<1e-7),'wrong JM-1 rig')
      check(w.base.length===240&&[0,56,135,180,239].every((j,k)=>Math.abs(w.base[j]-hp[rig][k])<1e-7),'wrong Headphones.com rig')
      check(w.iems.every(x=>x.is_demo===(rig!=='bk_5128')),'mixed rigs')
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
     const active=fresh()
     const values=[[65.895197,60.03562978,44.628821],[4.783612,-.67511414,-10.283591],[68.078603,60.02337563,43.71179]]
     for(const [j,i] of active.iems.entries()){
      check([0,135,239].every((k,n)=>Math.abs(i.fr_curve.raw_db[k]-values[j][n])<1e-7),'wrong FR')
      check(align(i,active.base,active.settings,48000).every(f=>Number.isFinite(f.gain)),'fit')
     }
     const existing=active.iems.pop()
     delete existing.builtin
     existing.name='7HZ Zero2';existing.fr_curve.raw_db[0]=33
     active.iems=[existing];active.current=existing.id
     prepareWorkspace(active);prepareWorkspace(active)
     check(active.iems.length===3&&active.iems[2].fr_curve.raw_db[0]===33,'duplicate or overwrite')
     const old711=fresh('iec_711_clone')
     switchReference(old711,reference('iec_711_clone','jm1').id,reference('iec_711_clone','jm1').base)
     check(prepareWorkspace(old711,true).base_target_id===reference('iec_711_clone','jm1').id,'explicit JM-1 lost')
     delete old711.catalog_version
     check(prepareWorkspace(old711,true).rig_type==='bk_5128','upgrade empty')
     const oldReal=fresh('iec_711_clone')
     oldReal.iems[0].is_demo=false
     oldReal.iems[0].draft.sliders.tilt=-.3
     const other=swapRig(oldReal,'bk_5128')
     check(valid(other)&&other.iems.length===3&&swapRig(other,'iec_711_clone').iems[0].draft.sliders.tilt===-.3,'separate rig')
    }""")
    p.wait_for_function('!!navigator.serviceWorker.controller')
    p.context.set_offline(True)
    p.reload();p.wait_for_selector('#list button')
    p.select_option('#rig','bk_5128')
    assert '5128' in p.inner_text('#base') and '∆' not in p.inner_text('#base')
    p.set_input_files('#reference',dict(name='custom.txt',mimeType='text/plain',buffer=b'20 1\n20000 0'))
    p.wait_for_selector('#builtin')
    p.click('#builtin')
    assert 'Headphones.com' in p.inner_text('#base')
    p.click('#jm1')
    assert 'JM-1 DF' in p.inner_text('#base')
    p.click('#builtin')
    assert p.locator('#list button').count()==3
    p.click('#start')
    p.click('#sliders button:nth-of-type(2)')
    p.click('#zeroTone')
    assert p.eval_on_selector_all('#sliders input','els=>els.every(el=>+el.value===0)')
    # Offline, start with no file uploads for any of the three measurements.
    validate(p);p.wait_for_selector('#gear')
    p.locator('#list button').filter(has_text='Moondrop Pudding').click()
    validate(p);p.click('#mergeTake');p.wait_for_selector('#gear')
    p.click('#targetTab')
    assert 'v1.0' in p.inner_text('#targetStatus') and '2 IEM' in p.inner_text('#targetStatus')
    p.select_option('#destination',label='7Hz Zero 2')
    p.click('#fit');p.wait_for_selector('#fitted')
    assert 'Filter 1: ON' in p.inner_text('#preview')
    p.click('#transfer summary');p.click('#tryTransfer')
    for j in range(3):
        p.locator('#audition button').nth(j).click()
        p.wait_for_function("j=>document.querySelectorAll('#audition button')[j].textContent.startsWith('✓')",arg=j)
    p.click('#vote button:first-child')
    p.wait_for_function("document.querySelector('#transferResult').textContent.includes('Truthear PURE')")
    assert 'Moondrop Pudding' in p.inner_text('#transferResult') and '7Hz Zero 2' not in p.inner_text('#transferResult')
    p.click('#home');p.select_option('#rig','iec_711_clone')
    assert 'Moondrop Pudding' not in p.inner_text('#list')
    p.reload();p.wait_for_selector('#list button')
    p.select_option('#rig','bk_5128')
    assert p.locator('#list button').count()==3
    assert p.inner_text('#list').count('1 ujian')==2
    p.click('#targetTab')
    assert 'v1.0' in p.inner_text('#targetStatus')
    assert not errors,errors
    print('PASS Headphones.com, JM-1, 3 built-in IEMs, rig isolation, legacy, offline target and fit')
