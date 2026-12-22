// Experimental assumed-density filter. Each update creates a new model so that
// history and catch-trial rollback can share old versions without mutation.
const Joint6=(()=>{
  const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
  const clamp=x=>Math.max(-9,Math.min(9,x));
  const grid=Array.from({length:49},(_,i)=>(i-24)/5);
  const total=grid.reduce((v,z)=>v+Math.exp(-z*z/2),0);
  const nodes=grid.map(z=>[z,Math.exp(-z*z/2)/total]);
  // Independent three-point priors centred on the legacy parameters. Temper
  // predictive evidence because there are few votes and uncertain preferences.
  const params=[.55,.95,1.35].flatMap((tau,i)=>[.3,.65,1].map((tie,j)=>
    ({tau,tie,prior:[.12,.76,.12][i]*[.12,.76,.12][j]})));
  const estimate=weights=>({
    tau:dot(weights,params.map(p=>p.tau)),tie:dot(weights,params.map(p=>p.tie))
  });
  function initial(center){
    // AR(1) prior over ordered bands, 2.4 dB marginal standard deviation.
    return {weights:params.map(p=>p.prior),mean:[...center],cov:center.map((_,i)=>center.map((_,j)=>5.76*.38**Math.abs(i-j)))};
  }
  function project(model,a,b){
    const delta=a.map((x,i)=>x-b[i]),length=Math.hypot(...delta);
    if(!length)throw Error('Empty joint contrast');
    const u=delta.map(x=>x/length),cu=model.cov.map(row=>dot(row,u));
    const sd=Math.sqrt(Math.max(1e-10,dot(u,cu)));
    return {sd,axis:cu.map(x=>x/sd),mean:dot(model.mean,u),a:dot(a,u),b:dot(b,u)};
  }
  function update(model,a,b,choice,strength,lapse){
    const p=project(model,a,b);
    const evidence=params.map(()=>0);
    let mass=0,m1=0,m2=0;
    for(const [z,w] of nodes){
      const theta=p.mean+p.sd*z;
      let prob=0;
      for(let i=0;i<params.length;i++){
        const {tau,tie}=params[i];
        const l=choiceLikelihoods(theta,p.a,p.b,lapse,tau,tie)[choice];
        evidence[i]+=w*l;
        prob+=model.weights[i]*l;
      }
      const v=w*prob**strength;
      mass+=v;m1+=z*v;m2+=z*z*v;
    }
    const shift=m1/mass,variance=Math.max(.01,m2/mass-shift*shift);
    // Gaussian conditional moments projected back onto all six coordinates.
    const mean=model.mean.map((x,i)=>clamp(x+p.axis[i]*shift));
    const cov=model.cov.map((row,i)=>row.map((x,j)=>x+(variance-1)*p.axis[i]*p.axis[j]));
    const next=model.weights.map((v,i)=>v*Math.max(evidence[i],1e-12)**(.5*strength));
    const sum=next.reduce((a,b)=>a+b,0);
    const weights=next.map(x=>x/sum);
    return {model:{mean,cov,weights},prediction:strength===1?mass:null};
  }
  function apply(model){
    state.joint=model;
    state.deltas=[...model.mean];
    state.posteriorStats=model.mean.map((mean,i)=>({mean,sd:Math.sqrt(model.cov[i][i])}));
    // Compatibility view for the original single-axis proposal policy.
    state.posteriors=state.posteriorStats.map(s=>makePrior(s.mean,s.sd,0));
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
  return {estimate,initial,apply,observe,replay,update};
})();
