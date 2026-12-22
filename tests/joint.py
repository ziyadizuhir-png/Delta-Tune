"""Model invariants, real round state transitions and rollback."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
    b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    p=b.new_page()
    p.goto(Path('index.html').resolve().as_uri()+'#joint6')
    p.evaluate("""async()=>{
      const check=(ok,msg)=>{if(!ok)throw Error(msg)};
      selectSource('pink');ensureAudio();await audioCtx.resume();
      startBlindTest(false,true);
      const vote=x=>{state.passOrder=[];state.heardMsA=state.heardMsB=9000;submitChoice(x)};

      const initial=state.joint;
      check(initial&&state.phase==='band','opt in');
      const pair=Joint6.propose(0);
      check(initial.mass.length===6000&&initial.cov[0][1]>0,'particle count and correlation');
      check(pair.bits>0&&pair.bits<Math.log2(3),'information');
      for(let i=0;i<NB;i++){
        const q=Joint6.propose(i);
        check(q.a.every((v,j)=>(v!==q.b[j])===(i===j)),'one gain only');
      }
      const a=[1,2,-3,4,-1,.5],b=[1,2,2,4,-1,.5],diff=Joint6.contrast(a,b);
      for(const k of [0,1,42,777,5999]){
        const target=Joint6.sample(k);
        function rms(g){
          const d=LOG_FREQS.filter(f=>f<audioCtx.sampleRate/2).map(f=>
            PEQEngine.evalBandsDb(f,g,audioCtx.sampleRate)-PEQEngine.evalBandsDb(f,target,audioCtx.sampleRate));
          const m=d.reduce((x,y)=>x+y)/d.length;
          return Math.sqrt(d.reduce((v,x)=>v+(x-m)**2,0)/d.length);
        }
        check(Math.abs(diff[k]-(rms(b)-rms(a)))<1e-7,'centered full response');
      }
      let rejected=false;
      try{Joint6.contrast(zeros(),[1,1,0,0,0,0])}catch{rejected=true}
      check(rejected,'reject multi-band trial');
      check(Math.abs(pair.bits-Joint6.information(initial,pair.b,pair.a,lapseRate()))<1e-10,'symmetry');
      const single=Joint6.propose(0,{minSpread:3.5});
      check(single.a.slice(1).every((x,i)=>x===single.b[i+1])&&single.spread>=3.5&&pair.bits>=single.bits,'retry and utility');
      const prior=Joint6.estimate(initial.weights);
      check(Math.abs(prior.tau-.95)<1e-10&&Math.abs(prior.tie-.65)<1e-10,'prior');
      const tied=Joint6.update(initial,[3,0,0,0,0,0],[-3,0,0,0,0,0],'TIE',1,.04).model;
      const fit=Joint6.estimate(tied.weights);
      check(fit.tie>.65&&fit.tie<.8&&fit.tau!==prior.tau,'regularized adaptation');
      vote('A');check(state.joint.mean.every(x=>Math.abs(x)>1e-8),'coupling');
      undoRound();check(JSON.stringify(state.joint)===JSON.stringify(initial),'undo');
      while(state.phase!=='catch'&&state.roundCount<14)vote(state.phase==='control'?'TIE':'A');
      check(state.phase==='catch','catch');
      const saved=JSON.stringify(state.joint);
      vote(state.currentTrial.expectedChoice==='A'?'B':'A');
      check(state.trialLog.some(x=>x.cancelled),'cancel');
      let model=initial;
      for(const o of state.trialLog)if(!o.cancelled)
        model=Joint6.update(model,o.profileA,o.profileB,o.choice,o.strength,o.lapse).model;
      check(JSON.stringify(model)===JSON.stringify(state.joint),'full replay');
      undoRound();check(JSON.stringify(state.joint)===saved,'undo rollback');
      for(let k=0;k<160;k++){
        const a=zeros(),b=zeros();a[k%6]=3;b[k%6]=-3;
        model=Joint6.update(model,a,b,['A','B','TIE'][k%3],.8,.04).model;
        check(Math.abs(model.mass.reduce((v,x)=>v+x,0)-1)<1e-10,'normalized');
        const L=model.cov.map(row=>row.slice());
        for(let i=0;i<6;i++)for(let j=0;j<=i;j++){
          let v=L[i][j];for(let t=0;t<j;t++)v-=L[i][t]*L[j][t];
          L[i][j]=i===j?Math.sqrt(v):v/L[j][j];
          check(Number.isFinite(L[i][j])&&(i!==j||L[i][j]>0),'positive definite');
        }
      }
    }""")
    print('Joint passed')
