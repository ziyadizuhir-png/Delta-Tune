"""Exercise the sliders with an offline, worker-analyzed track."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
import os
with ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler) as server,sync_playwright() as w:
 Thread(target=server.serve_forever,daemon=True).start()
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page(viewport={'width':360,'height':760})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{server.server_port}/')
 p.wait_for_function("navigator.serviceWorker.controller")
 p.context.set_offline(True)
 p.reload()
 p.evaluate("""()=>{
   window.Worker=class extends Worker{
     constructor(...args){
       super(...args);
       this.addEventListener('message',e=>{
         if(e.data.type==='done')window.clipBackend=e.data.backend;
       });
     }
   };
 }""")
 p.evaluate("""async()=>{
 ensureAudio();await audioCtx.resume();
 const sr=audioCtx.sampleRate,buf=audioCtx.createBuffer(1,32*sr,sr);
 const data=buf.getChannelData(0);
 for(let i=0;i<data.length;i++){
   const w=2*Math.PI*i/sr;
   data[i]=.1*Math.sin((i<16*sr?50:110)*w)+.05*Math.sin(440*w)+.04*Math.sin(3500*w);
 }
 Object.assign(state,await analyzeSongClips(buf),{source:'file',customBuffer:buf,bandAltIdx:zeros(),autoClip:true});
 if(window.clipBackend!=='wasm')throw Error('missing offline WASM');
 manualMix.click();if(!manualMix.checked)throw Error('slider toggle');
 startBlindTest(false,true);
 window.answer=x=>{state.passOrder=[];state.heardMsA=state.heardMsB=state.heardMsC=9000;submitChoice(x)};
 for(let i=0;i<22&&state.phase!=='mix';i++){
 const r=state.currentTrial;
 if(r.bandIdx<2)throw Error('manual band in automatic trials');
 answer(r.phase==='control'?'TIE':r.phase==='catch'?r.expectedChoice:r.gA>r.gB?'A':'B');
 }
 if(state.phase!=='mix')throw Error('missing sliders');
 for(const btn of mixClips.children){
   btn.click();
   if(state.currentTrial.clipBand!==Number(btn.dataset.clip)||!srcNode)throw Error('clip switch');
 }
 const ref=srcNode;
 [70,25,80].forEach((v,i)=>{const el=document.getElementById('mix'+i);el.value=v;el.oninput()});
 if(srcNode!==ref||Math.abs(state.profileA[0]-2.6)>1e-6||Math.abs(state.profileA[1]+3.6)>1e-6)throw Error('live interpolation');
 }""")
 p.wait_for_timeout(500)
 if os.getenv('MIX_SCREEN'):p.screenshot(path=os.environ['MIX_SCREEN'])
 p.evaluate("""()=>{
 const gains=JSON.stringify(state.profileA);
 state.heardMsA=3000;updateDwellUI();mixDone.click();
 if(state.phase!=='validate'||JSON.stringify(state.deltas)!==gains)throw Error('validate');
 undoRound();if(state.phase!=='mix'||mix0.value!=='70')throw Error('undo');
 state.heardMsA=3000;updateDwellUI();mixDone.click();answer(state.currentTrial.targetSide);
 const s=state.sessions[0];
 if(JSON.stringify(s.deltas)!==gains||s.mix.positions[2]!==80||s.bandTrialCounts[0]||s.bandTrialCounts[1])throw Error('saved');
 }""")
 assert not errors,errors
 print('slider passed')
