"""Check FFT, offline worker parity, cancellation and both fallback paths."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
import os
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def do_GET(self):
  if self.path=='/js/fft-binary.js' and getattr(self.server,'block',False):
   return self.send_error(404)
  return super().do_GET()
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
 context.set_offline(True)
 page.reload()
 page.on('console',lambda m:print(m.text[:220]) if m.type=='warning' else None)
 page.evaluate("""()=>{
 const n=8192,k=197;
 const re=Float32Array.from({length:n},(_,i)=>Math.cos(2*Math.PI*k*i/n));
 const im=Float32Array.from({length:n},(_,i)=>Math.sin(2*Math.PI*k*i/n));
 const original=re.slice();
 fftRadix2(re,im);
 if(re.some((x,i)=>Math.abs(x-(i===k?n:0))>.003||Math.abs(im[i])>.003))throw Error('complex tone');
 ifftRadix2(re,im);
 if(re.some((x,i)=>Math.abs(x-original[i])>1e-5))throw Error('inverse');
 const pink=PEQEngine.generateFftPinkNoiseSamples(48000),q=new Float32Array(pink.length);
 fftRadix2(pink,q);
 const energy=i=>pink[i]**2+q[i]**2;
 for(const i of [250,1000,5000,20000]){
   if(Math.abs(energy(i)/energy(i*2)-2)>.001)throw Error('pink octave');
 }
 window.backends=[];
 window.Worker=class extends Worker{
   constructor(...args){super(...args);this.addEventListener('message',e=>{
     if(e.data.type==='done')backends.push(e.data.backend);
   })}
 };
 window.fixture=(sr,ch,seconds)=>{
   const buf=new AudioBuffer({length:sr*seconds,sampleRate:sr,numberOfChannels:ch});
   for(let c=0;c<ch;c++){
     const x=buf.getChannelData(c);
     for(let i=0;i<x.length;i++){
       const t=i/sr;
       x[i]=.1*Math.sin(2*Math.PI*(90+c*30)*t)+.2*Math.sin(2*Math.PI*(450+t*75)*t);
     }
   }
   return buf;
 };
 }""")
 for sr,ch,seconds in [(44100,2,30),(48000,1,9),(96000,2,9),(192000,1,9)]:
  print(sr,page.evaluate("""async args=>{
    const b=fixture(...args),t=performance.now();
    const expected=await analyzeClipsLocal(b),t1=performance.now();
    let beats=0;const timer=setInterval(()=>beats++,10);
    const result=await analyzeSongClips(b),t2=performance.now();
    clearInterval(timer);
    if(backends.pop()!=='wasm'||!beats||!result||JSON.stringify(result)!==JSON.stringify(expected))
      throw Error('offline worker parity');
    return {local:t1-t,worker:t2-t1,beats};
  }""",[sr,ch,seconds]))
 page.evaluate("""async()=>{
   const b=fixture(44100,1,12);
   const job=analyzeSongClips(b,()=>cancelClipAnalysis());
   if(await job!==null||cancelClipAnalysis)throw Error('abort');
   window.Worker=undefined;
   if(!(await analyzeSongClips(b))?.bandClips)throw Error('fallback');
 }""")
 server.block=True
 alt=browser.new_page(service_workers='block')
 alt.goto(url)
 alt.evaluate("""async()=>{
   const worker=new Worker('js/clip-worker.js');
   try{
     const reply=await new Promise((resolve,reject)=>{
       worker.onmessage=e=>{
         const m=e.data;
         if(m.type==='read')worker.postMessage([new Float32Array(m.count)]);
         if(m.type==='done')resolve(m);
         if(m.type==='error')reject(Error(m.message));
       };
       worker.onerror=reject;
       worker.postMessage({duration:8,length:384000,sampleRate:48000,numberOfChannels:1});
     });
     if(reply.backend!=='worker-js'||!reply.result.bandClips)throw Error('worker JS');
   }finally{worker.terminate()}
 }""")
 assert not errors,errors
