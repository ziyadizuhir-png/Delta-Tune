"""Peak repeatability, manual delay, and visual reference isolation."""
from pathlib import Path
import json,os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page(viewport={'width':360,'height':740})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path('index.html').resolve().as_uri())
 p.evaluate("""async()=>{
 const check=(x,m)=>{if(!x)throw Error(m)};
 selectSource('pink');ensureAudio();await audioCtx.resume();
 check(sweepPosition(4000,12000,20,10.2,.2)===6928,'delay');
 check(sweepPosition(6600,5400,3,0,.2)===6600,'before');
 check(sweepPosition(6600,5400,3,4,.2)===5400,'after');
 checkPeak(()=>{});
 pkDelay.value=200;pkDelay.oninput();check(pkDelay.labels[0].textContent.includes('200 ms'),'manual');
 pkAutoDelay.click();check(pkDelay.labels[0].textContent.includes('Auto'),'reset');
 pkDelay.value=0;pkDelay.oninput();
 const s=pkPanel.querySelector('input');
 s.value=Math.round(100000*Math.log(6)/Math.log(12));s.oninput();
 pkT.click();pkReview.click();pkContinue.click();
 check(document.querySelectorAll('#pkLess').length===1,'unique less');
 pkReverse.click();
 }""")
 p.wait_for_function("pkFreq.textContent.includes('↓') && parseInt(pkFreq.textContent)<6500")
 p.evaluate("""()=>{
 pkReverse.click();pkPlay.click();
 if(!pkPrompt.textContent.includes('Tanda berbeza')||!pkAccept.disabled)throw Error('mismatch');
 pkReverse.click();window.dispatchEvent(new Event('pagehide'));
 if(pkPlay.disabled||pkFreq.textContent.includes('↓'))throw Error('pause');
 pkReverse.click();
 }""")
 p.wait_for_function("pkFreq.textContent.includes('↓') && parseInt(pkFreq.textContent)<=6050")
 p.evaluate("""()=>{
 pkReverse.click();
 if(!pkPrompt.textContent.includes('berdekatan'))throw Error('repeat');
 pkPlay.click();
 }""")
 p.wait_for_function("!pkYes.disabled")
 p.evaluate('pkYes.click()')
 p.wait_for_function("!pkAccept.disabled")
 p.evaluate("""()=>{
 pkAccept.click();
 const c=state.runPeakChecks[0];
 if(c.first!==6000||c.frequency!==state.runPeak[0].freq||Math.abs(c.second-c.first)>170)throw Error('saved');
 const s={id:'t',name:'Tone',deltas:zeros(),measurementRig:'5128',frCurve:LOG_FREQS.map(()=>0)};
 state.sessions=[s];state.selectedSessionIds=['t'];state.combineMode='target';
 goToStep(3);showPane(0);renderResults();
 window.beforeRef=LOG_FREQS.map(f=>getActiveCurveAt(f));
 refRig.value='5128';
 }""")
 p.set_input_files('#refInput',{'name':'test.txt','mimeType':'text/plain','buffer':b'20 8\n1000 0\n20000 -4'})
 p.wait_for_function("refNote.textContent.includes('1 kHz')")
 p.evaluate("""()=>{
 if(LOG_FREQS.some((f,i)=>getActiveCurveAt(f)!==beforeRef[i]))throw Error('audio changed');
 state.sessions[0].measurementRig='711';drawTargetGraph();
 if(!refNote.textContent.includes('Disembunyikan'))throw Error('rig');
 refClear.click();if(state.overlay)throw Error('clear');
 }""")
 assert not errors,errors
 print('Beta 3 passed')
