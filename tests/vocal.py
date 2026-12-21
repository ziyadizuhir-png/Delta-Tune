"""Synthetic contrast test. No recorded singing or instruments."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os,sys
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 p=browser.new_page(viewport={'width':360,'height':740})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path(sys.argv[1] if len(sys.argv)>1 else 'index.html').resolve().as_uri())
 result=p.evaluate("""async()=>{
 ensureAudio();const sr=audioCtx.sampleRate,buf=audioCtx.createBuffer(2,46*sr,sr);
 for(let ch=0;ch<2;ch++){
 const x=buf.getChannelData(ch);
 for(let i=0;i<x.length;i++){
 const t=i/sr,w=2*Math.PI*t;
 x[i]=.045*Math.sin(105*w)+.025*Math.sin(315*w);
 if(t<23)x[i]+=.17*Math.tanh(4*Math.sin((ch?195:220)*w))+.1*Math.sin((ch?780:880)*w);
 else{
 const a=.5+.45*Math.sin(w*3.4),f=190*w+4*Math.sin(w*2);
 x[i]+=a*(.105*Math.sin(4*f)+.06*Math.sin(6*f)+.035*Math.sin(11*f))+.02*Math.sin(9*f);
 }
 }}
 const a=await analyzeSongClips(buf);
 Object.assign(state,a,{source:'file',customBuffer:buf,bandAltIdx:zeros(),autoClip:true});
 startBlindTest(false,true);state.phase='band';state.focusBand=3;prepareRound();
 const first=getDesiredFileClip().start,preview=state.bandClips[3].start;
 const btn=$('swapVocal');if(btn&&!btn.hidden)btn.click();
 const second=getDesiredFileClip().start;
 const out=[preview,first,second,state.activeSide,state.passOrder.join(''),state.roundCount];
 stopAudio();return out;
 }""")
 print(result,errors)
 if len(sys.argv)==1:
  assert not errors and result[0]==result[1] and result[1]>=23 and result[1]!=result[2] and result[3:]==['A','AB',0]
