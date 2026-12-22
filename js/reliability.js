// A skip is missing evidence. A mismatch is an observed preference on equal EQ.
function controlPlan(controls){
 return controls.length<2?0:2-controls.slice(0,2).filter(x=>x===true).length;
}
function requiredRepeats(controls){return controlPlan(controls)>0?3:2}
function verifiedChecks(d){
 return d.controls.filter(x=>x===true).length>=2&&d.valid>=requiredRepeats(d.controls)&&d.passed===d.valid;
}
function recordControl(value){
 state.controls.push(value);
 const valid=state.controls.filter(x=>typeof x==='boolean');
 state.control=valid.length>=2?valid.filter(Boolean).length>=2:null;
 updateLapse();
}
function isDraft(s){
 return !!s && (s.confidence?.quality<55 || s.draft===true);
}
function needsReview(s){
 return !!s && (isDraft(s)||s.confidence?.quality<75||!!s.review?.flags?.length);
}
function reviewSession(){
 const n=state.trialLog.length,a=state.trialLog.filter(x=>x.choice==='A').length,b=state.trialLog.filter(x=>x.choice==='B').length;
 const evidence=state.trialLog.filter(x=>!x.cancelled);
 const decisive=evidence.filter(x=>x.choice==='A'||x.choice==='B').length;
 const valid=(state.checks||[]).filter(x=>x.valid),passed=valid.filter(x=>x.passed).length;
 const probes=state.sensitivityV5.filter(x=>!x.weak&&!x.skip && x.gain===3);
 const hits=probes.filter(x=>x.correct).length;
 const weak=state.weakTrials.reduce((s,x)=>s+x,0);
 // Compare sequential predictions against uniform A/B/TIE responses.
 // This is a heuristic with adaptive trials, not a significance test.
 const predicted=evidence.filter(x=>x.prediction>0&&Number.isFinite(x.prediction));
 const logFit=(!state.refining||state.recheckingDraft)&&predicted.length>=NB*2
   ? predicted.reduce((sum,x)=>sum+Math.log(3*x.prediction),0):null;
 const poorFit=logFit!==null&&logFit < -Math.log(10);
 const belowChance=logFit!==null&&logFit<0;
 const flags=[];
 if(poorFit)flags.push('Corak pilihan sukar diramal');
 if(state.overlap9)flags.push('Semakan akhir berkongsi sebahagian petikan ujian');
 if(state.skips7)flags.push('Dilangkau · '+state.skips7+' pusingan A/B');
 if(state.uncertainV5>=4)flags.push('Banyak ulangan dengar. Rehat jika penat');
 const controls=state.controls||[],failures=controls.filter(x=>x===false).length;
 if(failures)flags.push(failures+' kawalan EQ sama tidak sepadan');
 if(controls.includes(null))flags.push('Kawalan dilangkau');
 if(controlPlan(controls)&&controls.filter(x=>x===true).length<2)flags.push('Belum cukup dua kawalan sepadan');
 if(state.detailAccepted && state.fineTested.length && state.source==='file'&&weakBand(5))flags.push('Treble perlu disemak');
 if(state.finalVote==='unknown')flags.push('EQ akhir belum disahkan');
 if(!state.finalVote)flags.push('Sesi tamat awal');
 if(!state.refining&&state.bandTrialCounts.slice(state.hybrid?2:0).some(n=>n<2))flags.push('Liputan belum lengkap');
 if(n && decisive<=evidence.length*.25)flags.push('Terlalu banyak jawapan setara untuk membezakan pilihan');
 if(a+b>=6 && Math.max(a,b)/(a+b)>=.9)flags.push('Pilihan berat sebelah A atau B');
 if((!state.refining||state.recheckingDraft) && valid.length<requiredRepeats(controls))flags.push('Semakan ulangan terhad');
 if(valid.length>passed)flags.push('Pilihan berubah semasa ulangan');
 if(weak)flags.push('Bukti terhad pada sesetengah jalur');
 const contextChanged=state.trialContext!==stimulusKey()||state.trialLog.some(x=>x.context!==stimulusKey());
 if(contextChanged)flags.push('Keadaan ujian berubah');
 if(state.finalVote==='stock')flags.push('Bunyi asal lebih disukai');
 if(state.finalVote==='tie')flags.push('Tiada kelebihan jelas berbanding bunyi asal');
 return {contextChanged,poorFit,belowChance,decisive,controls:[...controls],failures,biased:a+b>=6&&Math.max(a,b)/(a+b)>=.9,indeterminate:!!evidence.length&&decisive<=evidence.length*.25,evidenceCount:evidence.length,control:state.control,detail:state.detailAccepted,detailCount:state.fineTested.length,flags,n,valid:valid.length,passed,hits,probes:probes.length,weak,weakBands:[...state.weakTrials],skippedBands:[...state.omitted8],conflicts:BANDS.map((_,i)=>valid.filter(c=>c.band===i&&!c.passed).length),validation:state.finalVote,replayed:state.uncertainV5||0,refined:!!state.refining};
}
function calcConfidenceScore(counts=state.bandTrialCounts){
 if(!state.posteriorStats?.length)return null;
 const stats=state.posteriorStats.slice(state.hybrid?2:0);
 const avg=stats.reduce((v,x)=>v+x.sd,0)/stats.length,max=Math.max(...stats.map(x=>x.sd)),d=reviewSession();
 if(state.hybrid)counts=counts.slice(2);
 const coverage=counts.filter(n=>n>=2).length/counts.length;
 const estimate=100*(.65*Math.max(0,1-avg/3)+.35*coverage);
 // Heuristic evidence score, independent of the final preference and UI wording.
 // Reversing a preference outright is stronger evidence than choosing a tie.
 const screened=!state.refining||state.recheckingDraft;
 const verified=verifiedChecks(d);
 const contradictions=state.checks.filter(c=>c.valid&&c.contradiction).length;
 let reliability=screened?Math.max(0,1-.22*(d.valid-d.passed)-.12*contradictions-.11*Math.max(0,requiredRepeats(d.controls)-d.valid)):1;
 // Heuristic weights, not calibrated probabilities. Keep unresolved failures conservative.
 reliability*=d.failures>=2&&!verified ? .45 :Math.pow(.94,d.failures);
 reliability*=Math.pow(.96,d.controls.filter(x=>x===null).length);
 if(d.biased)reliability *= (d.passed>=2 && d.passed===d.valid && !d.failures) ? .90 : .35;
 let quality=Math.round(estimate*reliability);
 const repeatIssue=d.valid<requiredRepeats(d.controls)||d.passed<d.valid;
 if(screened){
   const extra=controlPlan(d.controls);
   if(d.controls.filter(x=>x===true).length<2||extra&&!verified)quality=Math.min(54,quality);
   if(extra){
     if(d.biased||d.contextChanged||d.belowChance)quality=Math.min(54,quality);
     if(extra===2){
       quality=Math.min(64,quality);
       if(d.weak||coverage<1||d.validation!=='target')quality=Math.min(54,quality);
     }
   }
 }
 if(!state.refining&&[d.belowChance,repeatIssue,d.failures>0].filter(Boolean).length>=2)quality=Math.min(quality,52);
 const focused=state.focusBand!=null;
 if(!d.validation||(!state.detailOnly&&(d.indeterminate||d.evidenceCount<(focused?2:3)))||(!state.refining&&coverage<.66))quality=Math.min(49,quality);
 if(!state.refining&&d.valid>=2&&!d.passed)quality=Math.min(50,quality);
 return {sd:+avg.toFixed(2),maxSd:+max.toFixed(2),quality,coverage,estimate:Math.round(estimate),reliability:Math.round(100*reliability),method:'evidence-6b2'};
}

// Always let the listener opt into preview after hearing the original.
function initialCompareMode(){return 'flat'}

// A failed control is never forgiven solely because the session is near 55.
function draftCheckFailure(d,confidence,counts){
 if(d.contextChanged)return 'Keadaan ujian berubah';
 if(d.controls.filter(x=>x===true).length<2)return 'Perlu dua kawalan EQ sama yang sepadan';
 if(!verifiedChecks(d))return 'Perlu '+requiredRepeats(d.controls)+' ulangan yang sah dan sepadan';
 if(d.weak||counts.length!==NB||!counts.every(n=>n>=2))return 'Perlu dua perbandingan yang jelas bagi setiap jalur';
 if(d.biased||d.indeterminate||d.belowChance)return 'Corak pilihan belum cukup meyakinkan';
 if(d.validation!=='target')return 'EQ belum dipilih dalam semakan akhir';
 if(!(confidence?.quality>=55))return 'Skor kualiti masih di bawah 55';
 return '';
}
function recoveryBand(s){
 const d=s?.review;
 if(s?.archived||!isDraft(s)||!(s.confidence?.quality>=45)||!d||d.refined||d.validation!=='target'||
    d.valid!==2||d.passed!==2||d.failures>1||d.biased||d.poorFit||d.belowChance||d.indeterminate||
    !['guided-v11','guided-6b1'].includes(s.testEngine)||!finiteArr(s.deltas,NB)||
    !validDistributions(s.posteriorDistributions)||!finiteArr(s.bandTrialCounts,NB)||
    s.bandTrialCounts.filter(v=>v<2).length!==1)return -1;
 return s.bandTrialCounts.findIndex(v=>v<2);
}
function outputGains(){
 if(state.hybrid&&state.mix)return [...state.mix.gains];
 // Keep the raw posterior for subsequent inference. Only shrink playback/export.
 return state.deltas.map((v,i)=>{
   if(state.detailOnly||(state.focusBand!=null&&state.focusBand!==i))return v;
   const strength=state.trialLog.reduce((n,o)=>n+(!o.cancelled&&o.bandIdx===i?o.strength:0),state.inheritedCounts?.[i]||0);
   if(!strength)return 0;
   return state.posteriorStats[i].mean*Math.min(1,strength/2);
 });
}
function comparisonHistory(s){
 if(!s.name||!s.deltas||!s.bandTrialCounts||!s.posteriorDistributions||isDraft(s)||s.review?.refined||s.archived)return null;
 const other=state.sessions.filter(t=>t.id!==s.id&&t.name===s.name&&!t.archived&&!isDraft(t)&&
   !t.review?.refined&&t.posteriorDistributions&&t.bandTrialCounts&&t.deltas&&
   t.measurementRig===s.measurementRig&&sessionBands(t)===sessionBands(s)&&
   JSON.stringify(t.frCurve||null)===JSON.stringify(s.frCurve||null)&&
   JSON.stringify(t.peakHz||[])===JSON.stringify(s.peakHz||[])&&t.fitNote===s.fitNote);
 if(!other.length)return null;
 const stable=[],variable=[];
 BANDS.forEach((b,i)=>{
  const a=[s,...other].filter(x=>x.bandTrialCounts[i]>=2).map(x=>x.deltas[i]);
  if(a.length>=2)(Math.max(...a)-Math.min(...a)<=1.5?stable:variable).push(b.name);
 });
 return stable.length+variable.length?'Perbandingan sesi · '+stable.length+' jalur dalam julat 1.5 dB.'+
   (variable.length?' Berubah lebih banyak pada '+variable.join(', ')+'.':''):'';
}
