// Run from the repository root with node tests/draft-refinement.cjs
const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict');
const noop=()=>{}, storage=new Map();
const ctx=vm.createContext({console,location:{hash:''},document:{
  getElementById:()=>({style:{},setAttribute:noop}),querySelectorAll:()=>[]},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
  goToStep:n=>vm.runInContext('state.step='+n,ctx),lastDwellUiKey:'',noop});
for(const name of ['dsp','state','sessions','learning','test-engine','reliability','save-session']){
  vm.runInContext(fs.readFileSync('js/'+name+'.js','utf8'),ctx,{filename:name});
}
for(const key of ['applyCurrentEQ','setActiveSide','updateRoundUI','updateDwellUI','updateAutoClipUI',
 'stopAutoSwitch','startAudio','stopAudio','accumulateDwell','setAutoLevelBtn','showToast'])ctx[key]=noop;
const run=vm.runInContext(`scenario=>{
          let seed=31;
          Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
          canSubmitChoice=()=>true;
          state.source='pink';
          const s={id:'demo',name:'Pudding',deltas:zeros(),deltaCurve:LOG_FREQS.map(()=>0),
            confidence:{quality:scenario==='ordinary'?85:48,sd:1},review:{flags:['lama'],refined:true},
            testEngine:'guided-6b1',posteriorDistributions:zeros().map(()=>Array.from(makePrior(0,.3,0))),
            bandTrialCounts:zeros().map(()=>4)};
          if(scenario==='focused'){
            s.review={flags:[],validation:'target',valid:2,passed:2,failures:0};
            s.bandTrialCounts[0]=1;
          }
          const before=JSON.stringify(s);
          state.sessions=[s];state.lastSavedSessionId=s.id;
          state.runPeak=[];state.runPeakChecks=[];
          startBlindTest(true,true,scenario==='focused'?0:'all');
          const budget=getBlindBudget(), phases=[];
          while(state.testActive&&phases.length<30){
            const r=state.currentTrial;
            phases.push(r.phase);
            let answer;
            if(r.phase==='control'){
              const k=state.controls.length;
              answer=scenario==='control'?'A':scenario==='skip'?'SKIP':
                scenario==='oneMiss'&&k===0?'B':scenario==='oneSkip'&&k===0?'SKIP':
                scenario==='twoMiss'&&k<2?'A':scenario==='threeMiss'&&k<3?'B':'TIE';
            }
            else if(r.phase==='catch')answer=scenario==='contradiction'?(r.expectedChoice==='A'?'B':'A'):scenario==='repeat'?'TIE':r.expectedChoice;
            else if(r.phase==='validate'){
              if(scenario==='context')state.trialContext='changed';
              answer=scenario==='stock'?(r.targetSide==='A'?'B':'A'):scenario==='tie'?'TIE':r.targetSide;
            }else{
              const dir=r.bandIdx%2===0?1:-1;
              answer=scenario==='biased'?'A':(r.gA-r.gB)*dir>0?'A':'B';
            }
            if(scenario==='missing'&&phases.length===1)answer='SKIP';
            submitChoice(answer);
          }
          return {budget,phases,changed:before!==JSON.stringify(s),draft:isDraft(s),score:s.confidence.quality,
            archive:state.sessions.length,done:!state.testActive,checks:s.review.passed,selected:state.selectedSessionIds.length};
}`,ctx);
for(const scenario of ['success','oneMiss','oneSkip','twoMiss','threeMiss','control','skip','missing','contradiction','stock','repeat','tie','biased','context','ordinary','focused']){
 const result=run(scenario);
 console.log(scenario,result.score,result.phases.length,result.changed);
 assert(result.done&&result.phases.length<=result.budget);
 if(['ordinary','focused'].includes(scenario)){
   assert.equal(result.budget,scenario==='focused'?6:11);
   assert(result.changed&&!result.draft);
 }else if(['oneMiss','oneSkip','twoMiss'].includes(scenario)){
   const double=scenario==='twoMiss';
   assert(result.changed&&!result.draft&&result.archive===2);
   assert.equal(result.phases.length,double?20:19);
   assert.equal(result.checks,3);
   assert.equal(result.phases.filter(p=>p==='control').length,double?4:3);
   if(double)assert(result.score<=64);
 }else if(scenario==='success'){
   assert.equal(result.budget,20);assert.equal(result.phases.length,17);
   assert.equal(result.checks,2);
   assert.equal(result.phases.filter(p=>p==='control').length,2);
   assert(result.score>=55&&result.score<=74&&result.archive===2&&result.selected===1);
   assert(vm.runInContext('loadSessions();state.sessions.some(s=>s.review?.rechecked&&!isDraft(s))',ctx));
 }else assert(!result.changed&&result.draft&&result.archive===1&&!result.selected);
}

// Full runs exercise the primary modes, including blind control placement.
const full=vm.runInContext(`(mode, misses, seed=31, random=false)=>{
 Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
 document.getElementById=id=>({value:'',style:{},setAttribute:noop,
   checked:id==='learnMode'?mode==='learn':id==='manualMix'&&mode==='slider'});
 state.sessions=[];state.source='pink';state.runPeak=[];state.runPeakChecks=[];
 startBlindTest(false,true);
 const budget=getBlindBudget();
 while(state.testActive&&state.roundCount<=budget){
   const r=state.currentTrial;
   if(r.phase==='mix'){
     state.mix={positions:r.positions,gains:state.profileA,touched:r.touched};
     if(state.learning)startLearning();
     state.phase=state.learning?'band':'validate';state.roundCount++;prepareRound();continue;
   }
   if(r.phase==='control'&&state.profileA.some((x,i)=>x!==state.profileB[i]))throw Error('unequal control');
   const choice=random?['A','B','TIE'][Math.floor(Math.random()*3)]:
     r.phase==='macro'?'TIE':r.phase==='control'?(state.controls.length<misses?'B':'TIE'):
     r.phase==='catch'?r.expectedChoice:r.phase==='validate'?r.targetSide:
     (r.gA-r.gB)*(r.bandIdx%2?1:-1)>0?'A':'B';
   submitChoice(choice);
 }
 if(state.testActive)throw Error('budget exceeded');
 const s=state.sessions[0];
 return [s.confidence.quality,s.review.controls.length,s.review.passed,s.review.valid];
}`,ctx);
for(const mode of ['learn','quick','slider']){
 for(const misses of [0,1,2,4]){
   const [score,n,passed,valid]=full(mode,misses);
   console.log(mode,misses,score,n,passed);
   assert.equal(n,Math.min(misses+2,4));
   assert.equal(passed,misses>0?3:2);
   assert.equal(valid,passed);
   if(misses===4)assert(score<55);
   if(misses===2)assert(score<=64);
 }
}

// Optional negative control. Measures only the frequency of non-draft random runs.
if(process.env.DELTATUNE_SIMULATE==='1'){
 let accepted=0;
 for(let i=501;i<=1500;i++)accepted+=full('learn',0,7919*i,true)[0]>=55;
 console.log('Uniform A/B/TIE responses, non-draft:',accepted,'/ 1000');
}
