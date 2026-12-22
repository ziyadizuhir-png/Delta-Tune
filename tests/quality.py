from pathlib import Path
import os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page(viewport={'width':360,'height':780})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path('index.html').resolve().as_uri())
 E=p.evaluate
 E("""()=>{
 const check=(x,label)=>{if(!x)throw Error(label)};
 selectSource('pink');initChecks();state.sensitivityV5=[];initPosteriors();
 state.posteriorStats=BANDS.map(()=>({sd:.6,mean:0}));
 state.bandTrialCounts=BANDS.map(()=>3);
 state.trialLog=Array.from({length:18},(_,i)=>({choice:i%2?'A':'B',context:stimulusKey()}));
 state.checks=[{valid:true,passed:true},{valid:true,passed:true}];
 state.finalVote='target';recordControl(true);recordControl(false);
 const score=()=>calcConfidenceScore().quality;
 check(score()<=54,'unresolved mismatch must remain a draft');
 recordControl(true);
 check(score()<=54,'extra repeat still pending');
 state.checks.push({valid:true,passed:true});
 const q=score();
 check(q>=75,'single control');
 state.sensitivityV5=BANDS.map((_,band)=>({gain:3,correct:false,band}));
 check(score()===q&&observationStrength(0,false)===1,'ABC isolated from preference');
 check(bestPair(0).spread>=2.5,'weak probe spread');
 state.finalVote='stock';state.uncertainV5=6;check(score()===q,'preference/replays');
 state.trialLog.forEach(x=>x.prediction=.2);
 state.controls=[true,true];check(reviewSession().poorFit&&score()>=75,'poor fit alone');
 state.controls=[true,false];check(score()<55,'poor fit with control mismatch');
 state.trialLog.forEach(x=>x.prediction=.32);
 check(!reviewSession().poorFit&&reviewSession().belowChance&&score()<55,'below uniform plus control');
 state.controls=[true,true];check(score()>=75,'no penalty from prediction alone');
 state.trialLog.forEach(x=>delete x.prediction);
 state.controls=[false,false];check(score()<55,'double failure');
 state.controls=[null,true];check(score()<=54,'unresolved skip must remain a draft');
 recordControl(true);check(score()>=75,'skip');
 state.controls=[false,false];state.deltas=[3,-2,1,2,-3,2];state.runName='Draft';state.runPeak=[];state.runRig='5128';
 state.runFr=LOG_FREQS.map(()=>0);finishTest();
 check(!getSelectedSessions().length&&!transferSources().length&&buildExportText()===''&&getActiveEqFilters().length===0,'draft gate');
 check(!noSession.hidden&&noSession.innerText.includes('Bukti'),'draft UI');
 }""")
 p.reload()
 E('goToStep(3);showPane(1)')
 assert E('!getSelectedSessions().length')
 p.once('dialog',lambda d:d.dismiss())
 p.click('[data-session-check]')
 assert E('!getSelectedSessions().length')
 p.once('dialog',lambda d:d.accept())
 p.click('[data-session-check]')
 E("""()=>{
 if(!getSelectedSessions().length||!signature.firstElementChild.hidden)throw Error('consent');
 const fit=getMultiIemFit(48000);
 if(!(fit.rmse10k<1&&fit.filters.length<=10))throw Error('PEQ');
 state.exportTab='apo';const apo=buildExportText();
 if(!apo.includes('Filter 1: ON')||!apo.includes('Preamp:')||/NaN|Infinity/.test(apo))throw Error('APO');
 state.exportTab='wavelet';const wave=buildExportText();
 const pairs=wave.replace('GraphicEQ: ','').split('; ').map(x=>x.split(' ').map(Number));
 if(pairs.length!==127||!pairs.every(([f,g],i)=>Number.isFinite(g)&&g<=0&&(!i||f>pairs[i-1][0])))throw Error('Wavelet');
 }""")
 p.reload()
 assert E('!getSelectedSessions().length')
 assert not errors,errors
 print('quality, draft, reload, PEQ, APO, Wavelet passed')
