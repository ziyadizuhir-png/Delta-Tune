"""Seeded, model-level regression. Playback timing is tested separately."""
import os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page()
 p.on('pageerror',lambda e:print(e))
 p.goto(Path('index.html').resolve().as_uri()+'#'+os.getenv('SEED','109'))
 result=p.evaluate("""n=>{
 let seed=Number(location.hash.slice(1))||109;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 selectSource('pink');ensureAudio();
 startAudio=stopAudio=applyCurrentEQ=updateRoundUI=updateDwellUI=renderResults=persistSessions=()=>{};
 goToStep=i=>state.step=i;
 const results={};
 for(const mode of ['A','B','tie','skip','flat','consistent','noisy','random']){
 let active=0,high=0,drafts=0,maxRounds=0,err=0,controls=0;
 const runs=mode==='random'?n:4;
 for(let j=0;j<runs;j++){
 state.sessions=[];startBlindTest(false,true);
 let target=mode==='flat'?zeros():[3,2,-2,1,-3,2];
 for(let i=0;i<46&&state.step===2;i++){
 const r=state.currentTrial;
 let vote;
 if(r.phase==='control')controls++;
 if(mode==='random')vote=(isSensitivityTrial()?['A','B','C']:['A','B','TIE'])[Math.floor(Math.random()*3)];
 else if(mode==='skip')vote='SKIP';
 else if(isSensitivityTrial())vote=r.odd;
 else if(['A','B','tie'].includes(mode))vote=mode==='tie'?'TIE':mode;
 else {
 const loss=a=>a.reduce((v,x,k)=>v+Math.abs(x-target[k]),0);
 const diff=loss(state.profileA)-loss(state.profileB)+(mode==='noisy'?(Math.random()-.5)*2:0);
 vote=Math.abs(diff)<.45?'TIE':diff<0?'A':'B';
 }
 state.isPlaying=true;state.passOrder=[];state.heardMsA=state.heardMsB=state.heardMsC=9000;submitChoice(vote);
 }
 const s=state.sessions[0];if(!s||!s.deltas.every(Number.isFinite))throw Error(mode);
 maxRounds=Math.max(maxRounds,state.roundCount);
 active+=+(state.compareMode==="target");high+=+(s.confidence.quality>=75);drafts+=+(s.confidence.quality<55);
 err+=s.deltas.reduce((v,x,k)=>v+Math.abs(x-target[k]),0)/6;
 }
 results[mode]=[drafts,runs,maxRounds,controls/runs,+(err/runs).toFixed(3),high,active];
 }
 return results;
 }""",int(sys.argv[1]) if len(sys.argv)>1 else 20)
 print(result,flush=True)
 if '--baseline' in sys.argv:sys.exit()
 assert all(x[2]<=28 for x in result.values())
 assert result['consistent'][4]<1 and result['flat'][4]<1
 assert result['consistent'][3]==2 and result['consistent'][0]==0
 assert all(result[x][0]==4 for x in ['A','B','skip','tie'])
 assert result['random'][0]>=.9*result['random'][1]
 assert result['random'][6]==0
