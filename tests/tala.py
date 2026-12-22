"""Exercise the actual module shell over HTTP, then offline."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
import os, json, wave, io, math, struct
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

with ThreadingHTTPServer(('127.0.0.1',0),Quiet) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
    p.set_default_timeout(5000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(e.stack))
    p.goto(f'http://127.0.0.1:{server.server_port}/')
    p.click('.talaLink')
    p.wait_for_timeout(350)
    print(p.inner_text('#notice'),errors,flush=True)
    assert not errors
    p.locator('#verify').evaluate('e=>e.parentElement.open=true')
    p.click('#verify')
    assert p.inner_text('#checks').startswith('6/6'),p.inner_text('#checks')
    p.click('#add summary')
    p.fill('#name','IEM Test')
    def sample(name,value):
        return dict(name=name+'.csv',mimeType='text/csv',buffer=f'* Header\n20;{value},5\n20000;{value},5'.encode())
    p.set_input_files('#left',[sample('Test_R',5),sample('Test_L',1)])
    p.click('#import')
    p.wait_for_selector('#list button:nth-child(4)')
    assert '3 dB' in p.inner_text('#list')
    p.click('#start')
    wav=io.BytesIO()
    with wave.open(wav,'wb') as file:
        file.setparams((1,2,44100,0,'NONE','NONE'))
        file.writeframes(b''.join(struct.pack('<h',int(800*math.sin(2*math.pi*440*i/44100))) for i in range(44100)))
    p.set_input_files('#song',dict(name='reference.wav',mimeType='audio/wav',buffer=wav.getvalue()))
    p.wait_for_function("document.querySelector('#kind').value==='song'")
    p.click('#play')
    p.wait_for_function("document.querySelector('#play').textContent==='Jeda'")
    assert 'NaN' not in p.text_content('#level')
    p.select_option('#kind','prog')
    p.click('#begin')
    for i in range(10):
        if i==2:
            p.reload()
            p.wait_for_selector('#list button:nth-child(4)')
            p.click('#start')
            assert '3 / 10' in p.inner_text('#progress'),p.inner_text('#progress')
        p.click('#a')
        p.wait_for_function("document.querySelector('#play').textContent==='Jeda'")
        assert p.is_disabled('#tie')
        p.wait_for_function("document.querySelector('#a').textContent.includes('✓')")
        p.click('#b')
        p.click('#tie' if i%2 else '#winA')
        p.wait_for_function("document.querySelector('#notice').textContent==='Pilihan disimpan.'")
    assert '10 pilihan kamu' in p.inner_text('#progress')
    p.click('#sliders button:nth-of-type(2)')
    for width in [360,390,412,430,768]:
        p.set_viewport_size(dict(width=width,height=800))
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.locator('#graph').scroll_into_view_if_needed()
    box=p.locator('#graph').bounding_box()
    p.mouse.move(box['x']+45,box['y']+50)
    p.mouse.down()
    p.wait_for_timeout(400)
    p.mouse.move(box['x']+200,box['y']+50,steps=5)
    p.mouse.up()
    p.click('#manual')
    assert p.is_visible('#region input')
    p.click('#save')
    p.wait_for_selector('#gear')
    p.wait_for_function('!!navigator.serviceWorker.controller')
    p.context.set_offline(True)
    p.reload()
    p.wait_for_selector('#list button:nth-child(4)')
    assert '1 ujian' in p.inner_text('#list')
    p.locator('#backup').evaluate('e=>e.parentElement.open=true')
    with p.expect_download() as dl:p.click('#backup')
    data=json.loads(dl.value.path().read_text())
    iem=data['iems'][-1]
    assert iem['fr_curve']['left_db'][0]==1.5 and iem['fr_curve']['raw_db'][0]==3.5
    assert len(iem['sessions'][0]['quiz_matches'])==10
    p.on('dialog', lambda dialog:dialog.accept())
    data['iems'][-1]['name']='Pulih'
    p.set_input_files('#restore',dict(name='copy.json',mimeType='application/json',buffer=json.dumps(data).encode()))
    p.wait_for_function("document.querySelector('#list').innerText.includes('Pulih')")
    p.reload()
    p.wait_for_function("document.querySelector('#list').innerText.includes('Pulih')")
    p.locator('#backup').evaluate('e=>e.parentElement.open=true')
    assert data['rig_type']=='bk_5128'
    data['iems'][-1]['source_rig']='iec_711_clone'
    p.set_input_files('#restore',dict(name='bad.json',mimeType='application/json',buffer=json.dumps(data).encode()))
    p.wait_for_function("document.querySelector('#notice').innerText.includes('tidak sah')")
    assert not errors,errors
    print('PASS Tala: DSP, LR, 10 pairs, layout, isolate, IndexedDB, offline, backup')
