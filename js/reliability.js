function recordControl(value){
 state.controls.push(value);
 const valid=state.controls.filter(x=>typeof x==='boolean');
 state.control=valid.length===2?valid.some(Boolean):null;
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
 const flags=[];
 if(state.overlap9)flags.push('Semakan akhir berkongsi sebahagian petikan ujian');
 if(state.skips7)flags.push('Tak dapat bezakan · '+state.skips7+' pusingan A/B');
 if(state.uncertainV5>=4)flags.push('Banyak ulangan dengar. Rehat jika penat');
 const controls=state.controls||[],failures=controls.filter(x=>x===false).length;
 if(failures)flags.push(failures===2?'Kedua-dua kawalan tidak sepadan':'Satu kawalan tidak sepadan');
 if(controls.includes(null))flags.push('Kawalan dilangkau');
 if(state.detailAccepted && state.fineTested.length && state.source==='file'&&weakBand(5))flags.push('Treble perlu disemak');
 if(!state.finalVote)flags.push('Sesi tamat awal');
 if(!state.refining&&state.bandTrialCounts.some(n=>n<2))flags.push('Liputan belum lengkap');
 if(n && decisive<=evidence.length*.25)flags.push('Terlalu banyak jawapan setara untuk membezakan pilihan');
 if(a+b>=6 && Math.max(a,b)/(a+b)>=.9)flags.push('Pilihan berat sebelah A atau B');
 if(!state.refining && valid.length<2)flags.push('Semakan ulangan terhad');
 if(valid.length>passed)flags.push('Pilihan berubah semasa ulangan');
 if(probes.length>=5 && hits*2<=probes.length)flags.push('Saringan kurang jelas');
 if(weak)flags.push('Bukti terhad pada sesetengah jalur');
 if(state.trialContext!==stimulusKey()||state.trialLog.some(x=>x.context!==stimulusKey()))flags.push('Keadaan ujian berubah');
 if(state.finalVote==='stock')flags.push('Bunyi asal lebih disukai');
 if(state.finalVote==='tie')flags.push('Tiada kelebihan jelas berbanding bunyi asal');
 return {controls:[...controls],failures,biased:a+b>=6&&Math.max(a,b)/(a+b)>=.9,indeterminate:decisive<=evidence.length*.25,evidenceCount:evidence.length,control:state.control,detail:state.detailAccepted,detailCount:state.fineTested.length,flags,n,valid:valid.length,passed,hits,probes:probes.length,weak,weakBands:[...state.weakTrials],validation:state.finalVote,replayed:state.uncertainV5||0,refined:!!state.refining};
}
function calcConfidenceScore(counts=state.bandTrialCounts){
 if(!state.posteriorStats?.length)return null;
 const {avg,max}=getPosteriorSummary(),d=reviewSession();
 const coverage=counts.filter(n=>n>=2).length/NB;
 const estimate=100*(.65*Math.max(0,1-avg/3)+.35*coverage);
 // Heuristic evidence score, independent of the final preference and UI wording.
 let reliability=state.refining?1:1-.22*(d.valid-d.passed)-.11*Math.max(0,2-d.valid);
 reliability*=d.failures===2 ? .45 : d.failures===1 ? .94 : 1;
 if(d.controls.includes(null))reliability*=.96;
 if(d.probes>=5&&d.hits<=2)reliability*=.75;
 if(d.biased)reliability *= (d.passed===2 && !d.failures) ? .90 : .35;
 let quality=Math.round(estimate*reliability);
 const weakScreen=d.probes>=5&&d.hits<=2;
 const repeatIssue=d.valid<2||d.passed<d.valid;
 if(!state.refining&&[weakScreen,repeatIssue,d.failures>0].filter(Boolean).length>=2)quality=Math.min(quality,52);
 if(!d.validation||d.indeterminate||(!state.refining&&coverage<.66)||d.evidenceCount<3)quality=Math.min(49,quality);
 if(!state.refining&&d.valid===2&&!d.passed)quality=Math.min(50,quality);
 return {sd:+avg.toFixed(2),maxSd:+max.toFixed(2),quality,coverage,estimate:Math.round(estimate),reliability:Math.round(100*reliability),method:'evidence-93'};
}

// Preview only. This never changes the fitted EQ or its score.
function initialCompareMode(session){
  const review=session?.review;
  return review?.validation==='target' && !needsReview(session) &&
    review.hits>=5 ? 'target' : 'flat';
}
