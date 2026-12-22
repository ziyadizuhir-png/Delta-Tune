"""Run without personal data. Optional DT_PRIVATE_BACKUP is read only, never persisted."""
from pathlib import Path
import json,os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page(viewport={'width':360,'height':740})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path('index.html').resolve().as_uri())
 backup=os.getenv('DT_PRIVATE_BACKUP')
 data=json.loads(Path(backup).read_text()) if backup else []
 p.evaluate("""async data=>{
 const check=(x,m)=>{if(!x)throw Error(m)};
 selectSource('pink');ensureAudio();await audioCtx.resume();
 seal.click();await new Promise(r=>setTimeout(r,90));
 check(sealRun.nodes.length===6,'seal');stopAudio();check(!sealRun,'seal stopped');
 const prob=makePrior(2,2);
 for(const [x,y] of [[-9,9],[4,4],[3,-1.45],[.1,2.4]]){
   const sum=[0,0,0];let h=0;
   prob.forEach((v,i)=>{const l=Object.values(choiceLikelihoods(i/4-9,x,y));
     l.forEach((a,j)=>sum[j]+=a*v);h+=v*h3(...l)});
   check(Math.abs(h3(...sum)-h-expectedInformationGain(prob,x,y))<1e-12,'mutual information');
 }
 const fake={id:'synthetic',name:'Test',testEngine:'guided-6b1',confidence:{quality:52,sd:1.4},
   bandTrialCounts:[1,2,3,3,2,3],frCurve:LOG_FREQS.map(()=>0),measurementRig:'5128',
   review:{validation:'target',flags:['test'],valid:2,passed:2,failures:1,decisive:12},
   posteriorDistributions:BANDS.map((_,i)=>Array.from(makePrior(1,i===0?2:1,.005))),deltas:BANDS.map(()=>1)};
 const original=data.length?data:[fake];persistSessions=()=>true;
 for(const success of [false,true]){
   state.sessions=structuredClone(original).map(normalizeSession);
   const s=state.sessions[0];const before=JSON.stringify(s);
   check(recoveryBand(s)===0&&state.sessions.filter(x=>recoveryBand(x)>=0).length===1,'eligibility');
   selectSaved(s);goToStep(3);check(!recoveryAction.hidden,'recover action');recoveryAction.click();
   check(state.recovering&&state.runHz===45,'legacy shelf');
   let fit=null,ctrl=0;
   for(let n=0;state.step===2;n++){
     check(n<6,'budget');const r=state.currentTrial;
     let vote;
     if(r.phase==='control'){ctrl++;vote=success?'TIE':'A'}
     else if(r.phase==='validate'){vote=r.targetSide;fit=r.fit;
       check(fit.filters.length<=10,'fit');
       setActiveSide(vote,true);await new Promise(resolve=>setTimeout(resolve,100));
       check(busA.gain.value>.98&&busB.gain.value<.02,'blind routing');
     }else {check(r.bandIdx===0,'focus');vote=Math.abs(r.gA-1)<Math.abs(r.gB-1)?'A':'B'}
     state.isPlaying=true;state.passOrder=[];state.heardMsA=state.heardMsB=9000;submitChoice(vote);
   }
   check(ctrl===1,'control');
   if(!success){check(JSON.stringify(s)===before&&!getSelectedSessions().length,'failed recovery');continue}
   check(!isDraft(s)&&state.sessions.length===original.length+1&&state.sessions.at(-1).confidence.quality===original[0].confidence.quality,'preserve draft');
   check(s.subHz===45&&s.deltas.slice(1).every((g,i)=>g===original[0].deltas[i+1]),'other bands unchanged');
   const sr=audioCtx.sampleRate,active=getActiveEqFilters(sr);
   check(LOG_FREQS.every(f=>Math.abs(PEQEngine.evalFiltersDb(f,active,sr)-PEQEngine.evalFiltersDb(f,fit.filters,sr))<.01),'validation vs saved fit');
   state.combineMode='delta';check(getActiveEqFilters()[0].freq===45,'legacy export');
 }
 startBlindTest(false,true);check(state.runHz===60,'fresh shelf');
 state.deltas=BANDS.map(()=>4);initPosteriors();state.trialLog=[];
 check(outputGains().every(x=>x===0),'zero evidence');
 state.trialLog=[{bandIdx:0,strength:1}];check(Math.abs(outputGains()[0]-state.deltas[0]*.5)<1e-9,'limited evidence');
 state.trialLog[0].cancelled=true;check(outputGains()[0]===0,'rollback');
 }""",data)
 assert not errors,errors
 print('v6 passed', 'private replay fixture' if data else 'synthetic fixture')
