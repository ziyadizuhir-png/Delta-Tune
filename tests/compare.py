"""Seeded preference simulation, optional Beta 9.3 checkout in BASELINE_DIR.

The ABC hit/skip assumptions are hypothetical. No audio quality is measured.
Timing includes a 20s sweep and 1.5s per answer, excluding optional reviews.
"""
import os
baseline=os.getenv('BASELINE_DIR')
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 for mode in (['baseline'] if baseline else [])+['short55','short83','none','axes']:
  p=b.new_page()
  p.goto((Path(baseline if mode=='baseline' else '.')/'index.html').resolve().as_uri())
  result=p.evaluate("""mode=>{
 selectSource('pink');ensureAudio();
 startAudio=stopAudio=applyCurrentEQ=updateRoundUI=updateDwellUI=renderResults=persistSessions=()=>{};
 goToStep=i=>state.step=i;
 if(mode==='axes')[[1,1,0,0,0,0],[0,0,0,.4,1,0],[0,0,0,0,.2,1]].forEach((v,i)=>MACRO_AXES[i].vec=v);
 let time=0,error=0,drafts=0,rounds=0;
 const runs=100;
 for(let j=1;j<=runs;j++){
 let seed=j*101;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const target=BANDS.map(()=>Math.random()*7-3.5);
 state.sessions=[];startBlindTest(false,true);
 if(mode==='none'){state.phase='macro';prepareRound()}
 for(let i=0;i<46&&state.step===2;i++){
 const r=state.currentTrial,abc=isSensitivityTrial();
 time+=minimumListeningMs()/1000*(abc?3:2)+(abc?2:1)*(mode==='baseline'?.18:.12)+1.5;
 rounds++;
 const loss=a=>a.reduce((v,x,k)=>v+Math.abs(x-target[k])**1.4,0);
 const diff=loss(state.profileA)-loss(state.profileB)+(Math.random()-.5)*.7;
 const vote=abc?(Math.random() < (['short55','baseline'].includes(mode)?.55:.83)?r.odd:'SKIP'):Math.abs(diff)<.55?'TIE':diff<0?'A':'B';
 state.isPlaying=true;state.passOrder=[];state.heardMsA=state.heardMsB=state.heardMsC=9000;submitChoice(vote);
 }
 const s=state.sessions[0];drafts+=+isDraft(s);
 error+=s.deltas.reduce((v,x,k)=>v+Math.abs(x-target[k]),0)/6;
 }
 return [time/runs+20,rounds/runs,error/runs,drafts]
 }""",mode)
  seconds,rounds,mae,drafts=result
  print(f"{mode}: {seconds:.1f}s, {rounds:.2f} rounds, {mae:.3f} dB MAE, {drafts} drafts/100",flush=True)
  if mode=='baseline':reference=result
  if mode=='short83':
   assert rounds<=30 and drafts<5 and mae<.6
   if baseline:assert seconds<.7*reference[0] and mae<=reference[2]+.25
  p.close()
