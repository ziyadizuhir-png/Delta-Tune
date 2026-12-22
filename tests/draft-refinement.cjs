// Run from the repository root with node tests/draft-refinement.cjs
const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict');
const noop=()=>{}, storage=new Map();
const ctx=vm.createContext({console,location:{hash:''},document:{
  getElementById:()=>({style:{},setAttribute:noop}),querySelectorAll:()=>[]},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
  goToStep:n=>vm.runInContext('state.step='+n,ctx),lastDwellUiKey:'',noop});
for(const name of ['dsp','state','sessions','test-engine','reliability','save-session']){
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
            if(r.phase==='control')answer=scenario==='control'?'A':scenario==='skip'?'SKIP':'TIE';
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
for(const scenario of ['success','control','skip','missing','contradiction','stock','repeat','tie','biased','context','ordinary','focused']){
 const result=run(scenario);
 console.log(scenario,result.score,result.phases.length,result.changed);
 assert(result.done&&result.phases.length<=result.budget);
 if(['ordinary','focused'].includes(scenario)){
   assert.equal(result.budget,scenario==='focused'?6:11);
   assert(result.changed&&!result.draft);
 }else if(scenario==='success'){
   assert.equal(result.budget,17);
   assert.equal(result.checks,2);
   assert.equal(result.phases.filter(p=>p==='control').length,2);
   assert(result.score>=55&&result.score<=74&&result.archive===2&&result.selected===1);
   assert(vm.runInContext('loadSessions();state.sessions.some(s=>s.review?.rechecked&&!isDraft(s))',ctx));
 }else assert(!result.changed&&result.draft&&result.archive===1&&!result.selected);
}
