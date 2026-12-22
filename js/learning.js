// Local empirical Bayes model. Separate the starting prediction from fresh evidence.
function learningPool(sessions,rig){
 if(!knownRig(rig))return [];
 return sessions.filter(s=>s.measurementRig===rig&&!s.archived&&!s.excludeLearning&&!isDraft(s)&&
   validGridArr(s.frCurve)&&finiteArr(s.deltas,NB)&&finiteArr(s.bandTrialCounts,NB)&&
   s.deltas.every(x=>Math.abs(x)<=9)&&s.bandTrialCounts.every(n=>n>=2)&&Number.isFinite(s.confidence?.quality)&&s.confidence.quality>=65&&s.confidence.quality<=100&&
   s.review?.validation==='target'&&!s.review.biased&&!s.review.poorFit&&
   Array.isArray(s.review.controls)&&s.review.controls.includes(true)&&!s.review.belowChance&&
   !s.review.indeterminate&&s.review.valid>=1&&s.review.passed===s.review.valid&&
   !s.review.refined&&s.review.failures<2&&!s.review.contextChanged&&
   (s.testEngine==='guided-6b1'||(s.testEngine==='learn-1'&&finiteArr(s.learning?.fresh,NB)&&s.learning.fresh.every(x=>Math.abs(x)<=9))));
}
function learnFor(fr,rig,sessions){
 if(!validGridArr(fr)||!knownRig(rig))return null;
 const groups=frGroups(learningPool(sessions,rig));
 if(!groups.length)return null;
 // Fit broad gains to FR + independent EQ relative to 1 kHz. No peak notches.
 const freqs=LOG_FREQS.filter((f,i)=>i%3===0&&f>=30&&f<10000);
 const unit=BANDS.map((_,i)=>BANDS.map((_,j)=>+(i===j)));
 const basis=freqs.map(f=>unit.map(g=>PEQEngine.evalBandsDb(f,g)-PEQEngine.evalBandsDb(1000,g)));
 const A=BANDS.map((_,i)=>BANDS.map((_,j)=>basis.reduce((v,row)=>v+row[i]*row[j],i===j?1:0)));
 const dest=f=>PEQEngine.evalGridAt(fr,f);
 const predictions=groups.map(group=>{
   const rows=group.map(s=>{
     const g=s.testEngine==='learn-1'?s.learning.fresh:s.deltas;
     const at=f=>PEQEngine.evalGridAt(s.frCurve,f)+PEQEngine.evalBandsDb(f,g,48000,sessionBands(s))-dest(f);
     const ref=at(1000),diff=freqs.map(f=>at(f)-ref);
     const rhs=BANDS.map((_,i)=>diff.reduce((v,d,k)=>v+d*basis[k][i],0));
     return {s,g:PEQEngine.solveLinearSystem(A,rhs)};
   });
   return BANDS.map(({freq},i)=>{
     const weights=rows.map(({s})=>getApreSessionWeight(s,freq));
     const sum=weights.reduce((a,b)=>a+b,0);
     const mean=rows.reduce((v,r,j)=>v+r.g[i]*weights[j],0)/sum;
     const variance=rows.reduce((v,r,j)=>v+(r.g[i]-mean)**2*weights[j],0)/sum;
     return {mean,precision:sum/rows.length/(1+variance)};
   });
 });
 const estimate=BANDS.map((_,i)=>{
   const data=predictions.map(p=>p[i]);
   const sum=data.reduce((v,x)=>v+x.precision,0);
   const mean=data.reduce((v,x)=>v+x.mean*x.precision,0)/sum;
   const variance=data.reduce((v,x)=>v+x.precision*(x.mean-mean)**2,0)/sum;
   // Broad zero-centered regularization and extra treble uncertainty.
   const weight=Math.min(.8,sum/(sum+.25+variance*.15))*(i===5?.35:1);
   return {gain:Math.max(-5,Math.min(5,mean))*weight,weight};
 });
 return {groups:groups.length,gains:estimate.map(x=>x.gain),weights:estimate.map(x=>x.weight)};
}
function sliderGains(r,positions){
 const [tilt,bass,sub,upper=50,high=50]=positions.map((v,i)=>50+(v-50)*(r.signs?.[i]??1));
 return r.base.map((v,k)=>Math.max(-9,Math.min(9,v+(50-tilt)*.05*MACRO_AXES[0].vec[k]+
   (k===0?sub-50:k===1?bass-50:0)*.12+(k===4?upper-50:k===5?high-50:0)*.08)));
}
function learnPrior(i,history){
 const m=state.mix;
 const axis=[2,1,-1,-1,3,4][i];
 const touched=m.touched[axis]||m.touched[0];
 const h=history?state.prediction:null;
 const weight=h?.weights[i]||0;
 const center=touched?m.gains[i]*(1-.25*weight)+.25*(h?.gains[i]||0):(h?.gains[i]||0);
 return makePrior(center,touched?2.1:3-.6*weight,.12);
}
function startLearning(){
 state.posteriors=BANDS.map((_,i)=>learnPrior(i,true));
 state.posteriorStats=state.posteriors.map(posteriorMeanSd);
 state.deltas=state.posteriorStats.map(x=>x.mean);
}
// Replay responses without any cross-session prior. A skipped slider contributes nothing.
function freshLearning(){
 const fresh=BANDS.map((_,i)=>{
   const p=learnPrior(i,false);
   let strength=0;
   for(const o of state.trialLog){
     if(o.bandIdx!==i||o.cancelled)continue;
     strength+=o.strength;
     for(let j=0;j<p.length;j++)p[j]*=choiceLikelihoods(-9+j*.25,o.gA,o.gB,o.lapse)[o.choice]**o.strength;
     const z=p.reduce((a,b)=>a+b,0);
     for(let j=0;j<p.length;j++)p[j]/=z;
   }
   return posteriorMeanSd(p).mean*Math.min(1,strength/2);
 });
 return {fresh,groups:state.prediction?.groups||0,independentTrack:!!(state.runHoldout&&state.finalVote)};
}
function extraTrack(){
 if(state.step!==2||!state.learning||state.source!=='file'||state.cross)return null;
 const r=state.currentTrial;
 if(r?.phase==='validate')return state.runHoldout;
 if(r?.phase==='mix'&&r.clipBand<=-2)return state.runTracks[-r.clipBand-2];
 return null;
}

// Compare the prediction with an unseen FR group. Session responses may
// depend on earlier trials, so this is a diagnostic, not a blind listening test.
function predictionCheck(sessions,rig){
 const groups=frGroups(learningPool(sessions,rig));
 if(groups.length<2)return null;
 let flat=0,learned=0;
 for(const group of groups){
   const other=groups.filter(x=>x!==group).flat();
   const pred=learnFor(group[0].frCurve,rig,other);
   for(const s of group){
     const gains=s.testEngine==='learn-1'?s.learning.fresh:s.deltas;
     const diff=f=>PEQEngine.evalBandsDb(f,gains,48000,sessionBands(s));
     const estimate=f=>PEQEngine.evalBandsDb(f,pred.gains);
     const ref=diff(1000),anchor=estimate(1000);
     const grid=LOG_FREQS.filter((f,i)=>i%3===0&&f>=30&&f<10000);
     for(const f of grid){
       const goal=diff(f)-ref,den=grid.length*group.length*groups.length;
       flat+=Math.abs(goal)/den;
       learned+=Math.abs(goal-estimate(f)+anchor)/den;
     }
   }
 }
 return {flat,learned,groups:groups.length};
}
