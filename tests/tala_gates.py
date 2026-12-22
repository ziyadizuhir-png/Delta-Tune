"""No-audio, fixed-side votes, saved windows and independent transfer checks."""
import io,math,os,struct,wave
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
from support.blind31 import fixed_pairs

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

def wav_file():
    file=io.BytesIO()
    with wave.open(file,'wb') as wav:
        wav.setparams((1,2,44100,0,'NONE','NONE'))
        wav.writeframes(b''.join(struct.pack('<h',int(1000*math.sin(2*math.pi*440*i/44100)) if i>=88200 else 0) for i in range(176400)))
    return dict(name='two-seconds-quiet.wav',mimeType='audio/wav',buffer=file.getvalue())

with ThreadingHTTPServer(('127.0.0.1',0),Quiet) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':384,'height':824},is_mobile=True,has_touch=True)
    fixed_pairs(p)
    p.set_default_timeout(8000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(e.stack))
    p.goto(f'http://127.0.0.1:{server.server_port}/tala.html')
    p.wait_for_selector('#list button')
    for i in range(2):
        p.locator('#list button').nth(i).click()
        p.click('#save')
        p.wait_for_selector('#gear')
    p.click('#targetTab')
    assert p.is_hidden('#versions') and p.is_disabled('#mergeTarget')
    p.click('#start')
    p.set_input_files('#song',wav_file())
    p.wait_for_selector('#clipTools')
    p.click('#autoExcerpt');assert '4.0' in p.inner_text('#clipState')
    p.fill('#to','2');p.click('#useClip')
    assert 'senyap' in p.inner_text('#notice')
    p.fill('#from','2');p.fill('#to','4');p.click('#useClip')
    assert '2.0 – 4.0' in p.inner_text('#clipState')
    p.check('#restart')
    p.click('#confirmSound')
    p.click('#audition button:first-child')
    p.click('#audition button:last-child')
    assert p.is_disabled('#vote button:first-child')
    p.click('#exitBlind')
    p.click('#save');p.wait_for_selector('#gear')
    p.reload();p.wait_for_selector('#list button')
    p.click('#start');p.set_input_files('#song',wav_file())
    p.wait_for_selector('#clipTools')
    assert '2.0 – 4.0' in p.inner_text('#clipState') and p.is_checked('#restart')
    p.click('#confirmSound')
    for _ in range(6):
        for j in range(2):
            p.locator('#audition button').nth(j).click()
            p.wait_for_function("j=>document.querySelectorAll('#audition button')[j].textContent.startsWith('✓')",arg=j)
        p.click('#vote button:first-child')
    p.wait_for_function("document.querySelector('#evidence').textContent.includes('bercanggah')")
    p.click('#targetTab')
    assert p.is_hidden('#versions') and p.is_disabled('#mergeTarget')
    assert not errors,errors
    print('PASS empty saves, silent selection, dwell, saved clip, A-only rejection')
