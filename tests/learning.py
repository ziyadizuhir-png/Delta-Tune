"""Synthetic tests only. Run from repo root with Playwright."""
import os,io,wave,math,array
from pathlib import Path
from playwright.sync_api import sync_playwright
def track(hz):
 out=io.BytesIO()
 with wave.open(out,'wb') as w:
  w.setparams((1,2,22050,0,'NONE',''))
  w.writeframes(array.array('h',(int(9000*math.sin(2*math.pi*i*hz/22050)) for i in range(22050*9))).tobytes())
 return dict(name=str(hz)+'.wav',mimeType='audio/wav',buffer=out.getvalue())
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 p=b.new_page(viewport={'width':360,'height':740})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(Path('index.html').resolve().as_uri())
 print(p.evaluate("""()=>{
 window.check=(x,m)=>{if(!x)throw Error(m)};
 window.sample=(id,g)=>({id,name:id,measurementRig:'5128',testEngine:'guided-6b1',subHz:60,
   confidence:{quality:85,sd:1},review:{validation:'target',valid:2,passed:2,flags:[],failures:0,controls:[true,true]},
   bandTrialCounts:Array(6).fill(2),deltas:g,frCurve:LOG_FREQS.map(f=>-PEQEngine.evalBandsDb(f,g))});
 const source=sample('one',[3,1,0,-1,1,2]),fr=source.frCurve;
 const pred=ss=>learnFor(fr,'5128',ss);
 check(!pred([{...source,draft:true},{...source,archived:true},{...source,measurementRig:'711'},
   {...source,confidence:{quality:25}},{...source,review:{...source.review,validation:'stock'}}]),'exclude');
 check(!learnFor(fr,'unknown',[source]),'unknown rig');
 check(JSON.stringify(pred([source]))===JSON.stringify(pred([source,{...source,id:'two',peakHz:[{freq:6000,q:5,gain:-4}]}])),'duplicate/peak');
 const learned={...source,testEngine:'learn-1',learning:{fresh:source.deltas},deltas:zeros()};
 check(JSON.stringify(pred([source]))===JSON.stringify(pred([learned])),'fresh estimates');
 check(!pred([{...learned,learning:{fresh:Array(6).fill(99)}},{...source,review:{...source.review,controls:[null,null]}},
   {...source,confidence:{quality:101}}]),'reject corrupt or unchecked history');
 check(finiteArr(pred([{...source,posteriorStats:Array(6).fill(null),review:{...source.review,weakBands:['bad']}}]).gains,6),'finite weights');
 const data=[source,sample('two',[-3,2,-1,0,2,-2]),sample('three',[1,-2,2,1,-3,1])];
 let base=0,warm=0;
 for(const item of data){
   const x=learnFor(item.frCurve,'5128',data.filter(d=>d!==item));
   item.deltas.forEach((v,i)=>{base+=Math.abs(v);warm+=Math.abs(v-x.gains[i])});
 }
 check(warm<base,'matched target prediction');
 const result=predictionCheck(data,'5128');
 check(result.groups===3&&result.learned<result.flat,'holdout check');
 check(!pred([{...source,excludeLearning:true}]),'opt out');
 state.sessions=data;goToStep(3);showPane(1);
 masterOptions.lastChild.click();check(masterOptions.textContent.includes('Ralat purata'),'report');
 masterOptions.firstChild.click();
 check(getPersonalTargetSessions().length===3&&targetCsv().includes('frequency,raw'),'master export');
 showPane(1);document.querySelector('[data-learn-id]').click();
 check(learningPool(data,'5128').length===2,'switch');
 document.querySelector('[data-learn-id]').click();goToStep(1);
 state.sessions=[source];state.setupFrPoints=fr;setupFrRig.value='5128';
 learnMode.click();
 return {flat:base/18,predicted:warm/18};
 }"""))
 p.set_input_files('#fileInput',track(330))
 p.wait_for_function('state.customBuffer&&!state.analyzing')
 p.set_input_files('#extraFiles',[track(120),track(800)])
 p.wait_for_function('state.extraTracks?.length===2')
 p.evaluate("""()=>{
 startBlindTest(false,true);
 check(state.phase==='mix'&&state.prediction?.groups===1,'learn start');
 check(!mix4.closest('.mixRow').hidden&&document.documentElement.scrollWidth<=innerWidth,'mobile');
 mixClips.querySelector('[data-clip="-2"]').click();
 check(srcNode.buffer===state.runTracks[0].buf,'extra');
 check(state.profileA.every(x=>x===0)&&state.currentTrial.positions.every(x=>x===50),'neutral audition');
 state.heardMsA=3000;mix1.value=80;mix1.oninput();
 check(mixDone.disabled,'listen after change');
 const heard=JSON.stringify(state.profileA);
 window.done=()=>{state.heardMsA=3000;updateDwellUI();mixDone.click()};
 done();check(state.phase==='band'&&state.mix.positions[4]===50&&!state.mix.touched[4],'neutral');
 check(JSON.stringify(state.mix.gains)===heard,'saved slider matches audition');
 state.passOrder=[];state.heardMsA=state.heardMsB=0;updateDwellUI();
 check(!auditionCardB.disabled&&chooseBBtn.disabled,'manual listen before voting');
 undoRound();check(state.phase==='mix'&&mix1.value==='80','undo mix');done();
 window.answer=x=>{state.passOrder=[];state.heardMsA=state.heardMsB=state.heardMsC=9000;submitChoice(x)};
 for(let i=0;i<26&&state.phase!=='validate';i++){
   const r=state.currentTrial;
   answer(r.phase==='control'?'TIE':r.phase==='catch'?r.expectedChoice:r.gA>r.gB?'A':'B');
 }
 check(state.phase==='validate'&&srcNode.buffer===state.runHoldout.buf,'reserved');
 const track=srcNode.buffer;setActiveSide('B',true);startAudio();
 check(srcNode.buffer===track,'holdout B');
 setActiveSide('A',true);startAudio();check(srcNode.buffer===track,'holdout A');
 const fresh=JSON.stringify(freshLearning());state.prediction.gains.fill(-5);
 check(JSON.stringify(freshLearning())===fresh,'prior recycled');
 undoRound();check(srcNode.buffer!==state.runHoldout.buf,'undo holdout');
 const r=state.currentTrial;answer(r.phase==='catch'?r.expectedChoice:r.gA>r.gB?'A':'B');
 check(srcNode.buffer===state.runHoldout.buf,'holdout restore');
 answer(state.currentTrial.targetSide);
 const saved=state.sessions[0];
 check(saved.testEngine==='learn-1'&&saved.learning.independentTrack&&saved.mix.touched[1]&&finiteArr(saved.learning.fresh,6),'saved');
 useHistory.checked=false;startBlindTest(false,true);
 check(!state.prediction,'independent mode');
 }""")
 assert not errors,errors
 print('Learning passed')
