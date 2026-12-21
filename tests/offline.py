"""Verify first install, offline reload and local storage in a mobile viewport."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
import os
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
with ThreadingHTTPServer(('127.0.0.1',0),Quiet) as server,sync_playwright() as w:
 Thread(target=server.serve_forever,daemon=True).start()
 browser=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 context=browser.new_context(viewport={'width':360,'height':760},is_mobile=True)
 url=f'http://127.0.0.1:{server.server_port}/'
 page=context.new_page()
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url)
 page.wait_for_function("navigator.serviceWorker.controller && document.querySelector('#pwaPanel').innerText.includes('Sedia')")
 page.evaluate("localStorage.setItem(STORAGE_KEY,JSON.stringify([{id:'old',name:'Legacy',deltas:[1,0,0,0,0,0]}]))")
 context.set_offline(True)
 page.reload()
 assert page.evaluate("getSelectedSessions()[0].name==='Legacy' && typeof calcConfidenceScore==='function'")
 for width in [320,360,412,768,1280]:
  page.set_viewport_size({'width':width,'height':800})
  assert page.evaluate("""()=>{for(const step of [1,3]){
   goToStep(step);
   if(document.documentElement.scrollWidth>innerWidth)return false;
   if(step===3)for(let i=0;i<4;i++){showPane(i);if(document.documentElement.scrollWidth>innerWidth)return false}
  }return true}"""),width
 assert not errors,errors
 print('offline, legacy session and responsive layouts passed')
 server.shutdown()
