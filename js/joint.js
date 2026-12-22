// Self-normalized importance sampling. Share only the fixed particle bank;
// each vote produces fresh masses so undo and catch replay remain exact.
const Joint6=(()=>{
  const N=6000;
  const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
  const snap=x=>Math.max(-9,Math.min(9,Math.round(x*4)/4));
  const params=[.55,.95,1.35].flatMap((tau,i)=>[.3,.65,1].map((tie,j)=>
    ({tau,tie,prior:[.12,.76,.12][i]*[.12,.76,.12][j]})));
  const estimate=weights=>({
    tau:dot(weights,params.map(p=>p.tau)),tie:dot(weights,params.map(p=>p.tie))
  });
  let bank;
  function buildBank(sr,bands){
    const freqs=LOG_FREQS.filter(f=>f<sr/2),n=freqs.length;
    const samples=new Float64Array(N*NB),curves=new Float64Array(N*n);
    const norm=new Float64Array(N),filters=new Map();
    // An EQ cascade adds in dB. Center each component so their sum is
    // exactly the mean-removed full response on this logarithmic grid.
    function filter(i,gain){
      const key=i*73+Math.round(4*gain)+36;
      if(!filters.has(key)){
        const cfg={...bands[i],gain};
        const curve=Float64Array.from(freqs,f=>PEQEngine.biquadMagDb(f,cfg,sr));
        const avg=curve.reduce((a,b)=>a+b,0)/n;
        for(let j=0;j<n;j++)curve[j]-=avg;
        filters.set(key,{curve});
      }
      return filters.get(key);
    }
    // Deterministic antithetic draws, independent of A/B randomisation.
    let seed=62026;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let k=0;k<N;k+=2){
      let x=0;
      for(let i=0;i<NB;i++){
        const z=Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand());
        x=i ? .38*x+Math.sqrt(1-.38**2)*z:z;
        const g=snap(2.4*x);
        samples[k*NB+i]=g;samples[(k+1)*NB+i]=-g;
        const c=filter(i,g).curve;
        for(let j=0;j<n;j++)curves[k*n+j]+=c[j];
      }
      // Inverting all RBJ gains negates the cascaded response in dB.
      let v=0;
      for(let j=0;j<n;j++){
        const y=curves[k*n+j];
        curves[(k+1)*n+j]=-y;
        v+=y*y;
      }
      norm[k]=norm[k+1]=v/n;
    }
    // Lazy dot products avoid rendering 6000 x 240 points per candidate.
    function component(i,g){
      const part=filter(i,g);
      if(!part.cross){
        const cross=new Float64Array(N),c=part.curve;
        for(let k=0;k<N;k+=2){
          let v=0;
          for(let j=0;j<n;j++)v+=curves[k*n+j]*c[j];
          cross[k]=-2*v/n;cross[k+1]=-cross[k];
        }
        part.cross=cross;
      }
      return part;
    }
    function distances(profile){
      const out=norm.slice(),curve=new Float64Array(n);
      for(let i=0;i<NB;i++){
        const {cross,curve:c}=component(i,profile[i]);
        for(let k=0;k<N;k++)out[k]+=cross[k];
        for(let j=0;j<n;j++)curve[j]+=c[j];
      }
      const v=dot(curve,curve)/n;
      for(let k=0;k<N;k++)out[k]=Math.sqrt(Math.max(0,out[k]+v));
      return out;
    }
    return {sr,bands,samples,distances};
  }
  function summarize(mass,weights){
    const mean=zeros(),cov=BANDS.map(()=>zeros()),{samples}=bank;
    for(let k=0;k<N;k++){
      for(let i=0;i<NB;i++)mean[i]+=samples[k*NB+i]*mass[k];
    }
    for(let k=0;k<N;k++){
      for(let i=0;i<NB;i++){
        const v=(samples[k*NB+i]-mean[i])*mass[k];
        for(let j=0;j<=i;j++)cov[i][j]+=v*(samples[k*NB+j]-mean[j]);
      }
    }
    for(let i=0;i<NB;i++)for(let j=0;j<i;j++)cov[j][i]=cov[i][j];
    return {mass,weights,mean,cov};
  }
  function initial(){
    const sr=audioCtx?.sampleRate||48000,bands=trialBands();
    if(bank?.sr!==sr||bank.bands!==bands)bank=buildBank(sr,bands);
    return summarize(new Float64Array(N).fill(1/N),params.map(p=>p.prior));
  }
  // tau and tie priors are expressed in preference units. The conversion
  // from broadband RMS dB is a heuristic, not a measured listener threshold.
  const unit=.15;
  function likelihood(delta,lapse,p){
    return choiceLikelihoods(0,Math.max(0,-delta)/unit,Math.max(0,delta)/unit,lapse,p.tau,p.tie);
  }
  function contrast(a,b){
    let count=0;
    for(let i=0;i<NB;i++){
      if(snap(a[i])!==a[i]||snap(b[i])!==b[i])throw Error('Off-grid joint profile');
      if(a[i]!==b[i])count++;
    }
    if(count!==1)throw Error('Expected a single-band A/B contrast');
    const da=bank.distances(a),db=bank.distances(b);
    for(let k=0;k<N;k++)db[k]-=da[k];
    return db;
  }
  function update(model,a,b,choice,strength,lapse){
    const diff=contrast(a,b),mass=new Float64Array(N),evidence=params.map(()=>0);
    let sum=0;
    for(let k=0;k<N;k++){
      let prob=0;
      for(let j=0;j<params.length;j++){
        const l=likelihood(diff[k],lapse,params[j])[choice];
        evidence[j]+=model.mass[k]*l;
        prob+=model.weights[j]*l;
      }
      mass[k]=model.mass[k]*prob**strength;
      sum+=mass[k];
    }
    if(!(sum>0&&Number.isFinite(sum)))throw Error('Invalid joint evidence');
    for(let k=0;k<N;k++)mass[k]/=sum;
    const next=model.weights.map((v,i)=>v*Math.max(evidence[i],1e-12)**(.5*strength));
    const z=next.reduce((a,b)=>a+b,0);
    return {model:summarize(mass,next.map(v=>v/z)),prediction:strength===1?sum:null};
  }
  function apply(model){
    state.joint=model;
    state.deltas=[...model.mean];
    state.posteriorStats=model.mean.map((mean,i)=>({mean,sd:Math.sqrt(model.cov[i][i])}));
  }
  function observe(a,b,choice,strength,lapse){
    const result=update(state.joint,a,b,choice,strength,lapse);
    apply(result.model);
    return result.prediction;
  }
  function replay(pos){
    apply(state.trialLog[pos].prior);
    for(let j=pos+1;j<state.trialLog.length;j++){
      const o=state.trialLog[j];
      if(o.cancelled)continue;
      const prior=state.joint;
      const prediction=observe(o.profileA,o.profileB,o.choice,o.strength,o.lapse);
      state.trialLog[j]={...o,prior,prediction};
    }
  }
  // Cache the three response probabilities and entropy by signed RMS
  // difference (0.001 dB bins) for question design only. Updates are exact.
  const designs=new WeakMap();
  function design(model,lapse){
    let d=designs.get(model);
    if(d?.lapse===lapse)return d;
    d={lapse,cache:new Map(),pairs:new Map()};
    designs.set(model,d);
    return d;
  }
  function information(model,a,b,lapse){
    const diff=contrast(a,b),cache=design(model,lapse).cache;
    let A=0,B=0,T=0,conditional=0;
    for(let k=0;k<N;k++){
      const bin=Math.round(Math.abs(diff[k])*1000);
      let row=cache.get(bin);
      if(!row){
        let a=0,b=0,t=0;
        for(let j=0;j<params.length;j++){
          const l=likelihood(bin/1000,lapse,params[j]),w=model.weights[j];
          a+=w*l.A;b+=w*l.B;t+=w*l.TIE;
        }
        row={a,b,t,h:h3(a,b,t)};cache.set(bin,row);
      }
      const w=model.mass[k];
      A+=w*(diff[k]>=0?row.a:row.b);B+=w*(diff[k]>=0?row.b:row.a);
      T+=w*row.t;conditional+=w*row.h;
    }
    return Math.max(0,h3(A,B,T)-conditional);
  }
  function propose(i,retry=null){
    const model=state.joint,lapse=lapseRate(),pairs=design(model,lapse).pairs;
    const min=Math.max(weakBand(i)||difficultBand(i)?2.5:0,retry?.minSpread||0);
    const key=i+'/'+min;
    if(pairs.has(key))return pairs.get(key);
    const base=model.mean.map(snap);
    let best;
    for(const spread of [1.25,2.5,3.5,4.5]){
      if(spread<min)continue;
      const offset=zeros();offset[i]=spread;
      const [a,b]=clampProfilePair(base,offset);
      const bits=information(model,a,b,lapse);
      if(!best||bits>best.bits)best={a,b,spread,bits,score:bits};
    }
    pairs.set(key,best);
    return best;
  }
  return {information,propose,estimate,initial,apply,observe,replay,update,contrast,
    sample:k=>Array.from(bank.samples.subarray(k*NB,(k+1)*NB))};
})();
