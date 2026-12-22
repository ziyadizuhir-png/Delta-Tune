"""Target math, worker and mobile flows. No external audio/player dependency."""
from support.blind31 import fixed_pairs, validate
import os, json
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

with ThreadingHTTPServer(('127.0.0.1',0),Quiet) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
    p.set_default_timeout(7000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(e.stack))
    p.on('console',lambda e:print(e.text) if e.type=='error' else None)
    fixed_pairs(p)
    p.goto(f'http://127.0.0.1:{server.server_port}/tala.html')
    p.wait_for_selector('#list button')
    click=lambda id:p.click('#'+id)
    p.locator('#verify').evaluate('e=>e.parentElement.open=true')
    click('verify')
    p.wait_for_function("document.querySelector('#checks').textContent.includes('Sasaran 5/5')")
    metrics=p.evaluate("""async()=>{
      const {fresh,device}=await import('./js/tala-store.js')
      const {grid,pair,initial}=await import('./js/tala-core.js')
      const {aggregate,selected}=await import('./js/tala-model.js')
      const ex=await import('./js/tala-export.js')
      const {plan}=await import('./js/tala-validation.js')
      const validation={version:'3.1',rows:plan(false).map(r=>({...r,seconds:[1,1],answer:r.label==='control'?2:r.order.indexOf(0)}))}
      const w=fresh()
      const check=(x,msg)=>{if(!x)throw Error(msg)}
      function create(n,y){
        const i=device(n,pair(grid.map(f=>f<100?y:0)),w.rig_type)
        i.sessions.push({validation,session_id:n,include_in_target:true,branch_name:'utama',alignment:[],sliders:{...initial,tilt:0},local_offsets:{}})
        w.iems.push(i)
        return i
      }
      const a=create('A',8)
      check(!aggregate(w).bounds_low_db,'one')
      for(let n=0;n<3;n++)a.sessions.push({...a.sessions[0],session_id:'A'+n})
      const b=create('B',0)
      const t=aggregate(w)
      check(t.target_db[0]===4&&t.bounds_low_db[0]===0&&t.bounds_high_db[0]===8,'equal IEM weights')
      a.sessions.at(-1).sliders={...initial,bass:-6}
      check(aggregate(w).target_db[0]===4,'median')
      a.aggregation_mode='latest'
      check(selected(a)[0].session_id==='A2','latest')
      a.aggregation_mode='pinned';a.sessions[1].pinned=true
      check(selected(a)[0].session_id==='A0','pin')
      create('C',4);create('D',4);create('E',4);create('F',4)
      create('G',100).role='apply'
      check(aggregate(w).iem_count===6&&aggregate(w).target_db[0]===4,'6+')
      const worker=new Worker('./js/tala-fit.js')
      function run(data){return new Promise((resolve,reject)=>{
       worker.onmessage=e=>resolve(e.data);worker.onerror=e=>reject(Error(e.message));worker.postMessage(data)
      })}
      const {widths,loss}=await run({check:true})
      check(widths.every((v,i)=>Math.abs(v-[1/48,1/6,1/3][i])<1e-9)&&loss[0]===.5&&loss[1]===3.375,'width/loss')
      const input={error:grid.map((f,j)=>4*Math.cos(Math.log2(f/250))+(j===180?14:0)),mode:'variable',count:8,cap:6,shelves:true,delta:1.5,sr:48000}
      const r=await run(input)
      check(r.after<r.before&&r.filters.length<=8&&r.filters.every(f=>Math.abs(f.gain)<=6&&f.q>=.5&&f.q<=6&&(f.freq<=10000||f.type==='highshelf')),'fit')
      check(JSON.stringify(r)===JSON.stringify(await run(input)),'deterministic')
      const off=await run({...input,mode:'off'})
      worker.terminate()
      const bank=ex.rounded(r.filters),pre=ex.preamp(bank,48000)
      check(pre<=-Math.max(0,...grid.map(f=>PEQEngine.evalFiltersDb(f,bank,48000)))-.5,'headroom')
      const split=[...bank,{type:'peaking',channel:'L',freq:6000,q:3,gain:-3}]
      check(ex.apo(split,48000).includes('Channel: L')&&ex.apo(split,48000).includes('Channel: R'),'APO')
      for(const fn of [()=>ex.extract('GraphicEQ: 20 0; 19871 0'),()=>ex.sampleCodes('{}'),()=>ex.poweramp(bank,48000,'x',{},null)]){
        let blocked=false;try{fn()}catch{blocked=true}check(blocked,'block guessed format')
      }
      return {before:r.before,off:off.after,variable:r.after,filters:r.filters.length,pre}
    }""")
    print(metrics,flush=True)
    def add(name,db,role):
        p.locator('#add').evaluate('e=>e.open=true')
        p.fill('#name',name)
        p.select_option('#purpose',role)
        text=f'20 {db}\n100 {db}\n300 0\n1000 0\n3000 8\n8000 3\n20000 -4'
        p.set_input_files('#left',dict(name=name+'.txt',mimeType='text/plain',buffer=text.encode()))
        click('import')
        p.wait_for_function("name=>document.querySelector('#list').innerText.includes(name)",arg=name)
    add('Real A',5,'learn');click('start');validate(p);p.wait_for_selector('#gear')
    click('targetTab')
    assert 'v0.1' in p.inner_text('#targetStatus') and p.is_hidden('#usable')
    click('home');add('Real B',1,'learn');click('start');validate(p)
    p.wait_for_selector("#diffSheet[open]")
    assert '2 IEM' in p.inner_text('#diffSummary')
    click('mergeTake');p.wait_for_selector('#gear')
    click('start');click('sliders button:nth-of-type(2)');validate(p)
    click('diffSheet button[value=only]');p.wait_for_selector('#gear')
    click('targetTab')
    assert 'v1.0' in p.inner_text('#targetStatus')
    csv=p.inner_text('#preview')
    assert csv.startswith('frequency,raw') and len(csv.splitlines())==241
    click('home');add('Real C',-5,'apply');click('targetTab')
    assert p.inner_text('#preview')==csv
    click('fit');p.wait_for_selector('#fitted')
    assert p.inner_text('#preview').startswith('Preamp:') and 'Filter 1: ON' in p.inner_text('#preview')
    assert p.is_disabled('#format option[value=wave]') and p.is_disabled('#format option[value=power]')
    click('wet');click('dry');click('halt')
    with p.expect_download() as dl:click('download')
    assert 'Preamp:' in dl.value.path().read_text()
    for width in [360,390,412,430]:
        p.set_viewport_size(dict(width=width,height=780))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.select_option('#version','v0.1')
    assert p.is_hidden('#usable')
    p.select_option('#version','v1.0')
    assert p.inner_text('#preview')==csv
    click('home')
    p.locator('#list button').filter(has_text='Real A').click()
    click('sliders button:nth-of-type(2)');validate(p);click('mergeTake')
    p.wait_for_selector('#gear')
    click('targetTab')
    assert 'v1.1' in p.inner_text('#targetStatus') and p.inner_text('#preview')!=csv
    p.select_option('#version','v1.0')
    assert p.inner_text('#preview')==csv
    click('home')
    p.locator('#backup').evaluate('e=>e.parentElement.open=true')
    with p.expect_download() as dl:click('backup')
    data=json.loads(dl.value.path().read_text())
    assert len(data['target_versions'])==3
    p.on('dialog',lambda dialog:dialog.accept())
    p.set_input_files('#restore',dict(name='backup.json',mimeType='application/json',buffer=json.dumps(data).encode()))
    p.wait_for_function("document.querySelector('#notice').innerText.includes('dipulihkan')")
    data['target_versions'][-1]['target_db']=[]
    p.set_input_files('#restore',dict(name='bad.json',mimeType='application/json',buffer=json.dumps(data).encode()))
    p.wait_for_function("document.querySelector('#notice').innerText.includes('tidak sah')")
    p.wait_for_function('!!navigator.serviceWorker.controller')
    p.context.set_offline(True);p.reload();p.wait_for_selector('#list button')
    click('targetTab');assert p.inner_text('#preview')==csv
    click('fit');p.wait_for_selector('#fitted')
    assert not errors,errors
    print('PASS Tala 3: 2+ IEM, median, version, branch only, apply, worker, export, offline')
