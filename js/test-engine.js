// ---------- Blind Test (Bayesian 1D Posterior) ----------
function makePrior(center, sigma, unifWeight = 0.12) {
  const p = new Float64Array(73);
  let gaussSum = 0;
  for (let i = 0; i < 73; i++) {
    const z = ((-9 + i * .25) - center) / sigma;
    p[i] = Math.exp(-.5 * z * z);
    gaussSum += p[i];
  }
  let sum = 0;
  for (let i = 0; i < 73; i++) {
    p[i] = (1 - unifWeight) * (p[i] / Math.max(1e-300, gaussSum)) + unifWeight / 73;
    sum += p[i];
  }
  for (let i = 0; i < 73; i++) p[i] /= sum;
  return p;
}
function posteriorMeanSd(p) {
  let mean = 0; for (let i = 0; i < 73; i++) mean += (-9 + i * .25) * p[i];
  let v = 0; for (let i = 0; i < 73; i++) { const d = (-9 + i * .25) - mean; v += d * d * p[i]; }
  return { mean, sd: Math.sqrt(Math.max(0, v)) };
}
function initPosteriors(extra = false) {
  if(state.useJoint&&!extra)return Joint6.apply(Joint6.initial());
  const sigma = extra ? 1.5 : 3.0, unifW = extra ? 0.04 : 0.12;
  state.posteriors = state.deltas.map(v => makePrior(v, sigma, unifW));
  state.posteriorStats = state.posteriors.map(posteriorMeanSd);
  state.deltas = state.posteriorStats.map(x => x.mean);
}
function getPosteriorSummary() {
  const a = state.posteriorStats || [];
  if (!a.length) return { avg:0, max:0 };
  return { avg: a.reduce((s, x) => s + x.sd, 0) / a.length, max: Math.max(...a.map(x => x.sd)) };
}
function getBlindBudget() { if(state.refining&&state.recheckingDraft&&!state.cross)return 20; return state.useJoint&&!state.cross?28:state.learning?29:state.hybrid?25: !state.refining ? 31 : state.focusBand!=null ? (state.recovering?6:5) : state.detailOnly ? state.fineTested.length+2 : 11; }
function isSensitivityTrial(){return state.step===2 && state.currentTrial?.phase==='sensitivity';}
function minimumListeningMs(){

 const r=state.currentTrial;
 if(r?.phase==='sensitivity')return 1100;
 if(['validate','transfer'].includes(r?.phase))return 6000;
 return [0,3,-1].includes(r?.bandIdx)?4000:3000;
}
function resetListening(){resetPass();state.activeSide='A';state.heardMsA=state.heardMsB=state.heardMsC=0;state.dwellStartedAt=0;lastDwellUiKey='';beginDwell();}
function probeEvidence(b){return (state.sensitivityV5||[]).filter(x=>x.band===b);}
// Only submitted observations may use the quality of a specific playback.
function weakBand(i,trial=null){
 if(trial?.phase==='sensitivity'||i<0||state.source!=='file'||!state.autoClip)return false;
 const q=trial?.bandIdx===i ? trial.clip9?.quality ?? trial.window7?.quality : undefined;
 const quality=q ?? state.bandClips?.[i]?.suitability;
 return !Number.isFinite(quality)||quality<.25;
}
function difficultBand(i){
 const a=probeEvidence(i).filter(x=>!x.weak && x.gain>=3);
 return a.length>0 && !a.some(x=>x.correct);
}
// Small regularised penalty for mismatches, not an estimate of individual JND.
function lapseRate(){return state.lapse6??.04}
function updateLapse(){
 const errors=state.checks.filter(c=>c.valid&&!c.passed).length+(state.control===false?1:0);
 state.lapse6=Math.min(.16,.04+.035*errors);
}
function detailQueue(session=null){
 const decisive=session ? session.review?.decisive??0 : state.trialLog.filter(x=>!x.cancelled&&x.choice!=='TIE').length;
 if(decisive<4)return [];
 if(weakBand(5))return [];

 const spec=state.source==='file'?(state.autoClip?state.clipSpec?.band?.[5]:state.songSpecWeights):null;
 return [0,1,2].filter(i=>{
   if(state.source==='synth'||(typeof audioCtx!=='undefined' && audioCtx?.sampleRate && DETAIL[i].freq>=.46*audioCtx.sampleRate))return false;
   if(state.source!=='file')return true;
   if(!spec)return false;
   let total=0,part=0;
   spec.forEach((p,k)=>{total+=p;if(Math.abs(Math.log2(LOG_FREQS[k]/DETAIL[i].freq))<.25)part+=p});
   return total>0&&part>total*.00025;
 });
}
function afterBands(){
 if(!shouldFinishBlind())return 'band';
 if(state.hybrid)return 'mix';
 return 'validate';
}
function detailRound(){
 const i=state.fineQueue[0],a=fineOf(state).slice(),b=a.slice();
 const sign=Math.random()<.5?1:-1;
 a[i]=sign*1.75;b[i]=-a[i];
 state.profileA=[...state.deltas];state.profileB=[...state.deltas];
 return {phase:'detail',index:i,bandIdx:5,fineA:a,fineB:b};
}
function checkDetail(){
 const targetSide=Math.random()<.5?'A':'B';
 state.profileA=[...state.deltas];state.profileB=[...state.deltas];
 return {phase:'detailCheck',bandIdx:5,targetSide,
   fineA:targetSide==='A'?state.candidate:state.fine,fineB:targetSide==='B'?state.candidate:state.fine};
}

function stimulusKey(){
 return [state.source,state.source==='file'?state.trackSerial:0,state.autoClip,state.autoLevel,state.volume].join('|');
}
function initChecks(){
 state.overlap9=false;state.used9=[];state.omitted8=zeros();state.skips7=0;state.control=null;state.controls=[];state.secondControl=6+2*Math.floor(Math.random()*2);state.lapse6=.04;state.fine=fine0();state.candidate=fine0();state.fineQueue=[];state.fineTested=[];state.controlAt=3+Math.floor(Math.random()*2);state.detailAccepted=null;state.extraBands=[];
 state.checks=[];state.finalVote=null;state.weakTrials=zeros();state.pendingRetry=null;
 state.passOrder=[];state.trialContext=stimulusKey();
}
function nextCheck(){
 const log=state.trialLog;
 const seen=new Set(state.checks.map(c=>c.band));
 const pool=log.slice(0,-3).filter(r=>!r.cancelled&&r.choice!=='TIE'&&!r.weak&&!seen.has(r.bandIdx)&&r.context===stimulusKey());
 return pool.sort((a,b)=>b.spread-a.spread)[0];
}
function proceedBand(){
 if(state.recovering&&state.indivTrials===2&&!state.controls.length&&state.omitted8[state.focusBand]<2){
   state.phase='control';return prepareRound();
 }
 const n=state.indivTrials;
 const verify=!state.refining||state.recheckingDraft;
 // Plan from the first two controls only. No retries until a desired answer.
 const extra=controlPlan(state.controls);
 const control=n===state.controlAt||n===state.secondControl||
   (extra>=1&&n===(state.hybrid?5:9))||(extra===2&&n===(state.hybrid?7:11));
 if(verify&&control){state.phase='control';return prepareRound()}
 const repeat=state.hybrid?(n===6||n===8):(n===7||n===12);
 if(verify&&(repeat||(extra>0&&n===(state.hybrid?9:10)))){
   const src=nextCheck();
   if(src){state.catchTrialState.sourceTrial=src;state.phase='catch';return prepareRound()}
 }
 state.phase=afterBands();
 prepareRound();
}
function resetPass(){
  state.gapUntil7=0;
  if(state.autoSwitch)stopAutoSwitch();
  state.passOrder=state.phase!=='mix'&&state.guided!==false && !state.autoSwitch?(isSensitivityTrial()?['A','B','C']:['A','B']):[];
}
function playPass(){
 if(!state.passOrder?.length || state.autoSwitch || !state.isPlaying || document.hidden)return;
 const t=minimumListeningMs();
 const next=state.passOrder.find(x=>state['heardMs'+x]<t);
 if(!next){state.passOrder=[];updateDwellUI();return}
 if(next===state.activeSide)return;
 if(!state.gapUntil7){
   state.gapUntil7=audioCtx.currentTime+.12;
   state.dwellStartedAt=0;
   sourceBus.gain.setTargetAtTime(0,audioCtx.currentTime,.008);
   return;
 }
 if(audioCtx.currentTime<state.gapUntil7)return;
 state.gapUntil7=0;
 setActiveSide(next,true);
 startAudio();
}
let peakA,peakB;
const PEAK_MIN=1000;
function peakReferences(f,limit){
 const step=2**(1/6);
 // Use distinct, inward references when the peak is at the edge of the sweep.
 if(f/step<PEAK_MIN)return [f*step,f,f*step*step];
 if(f*step>limit)return [f/step/step,f,f/step];
 return [f/step,f,f*step];
}
function sessionCuts(data){
 const list=Array.isArray(data)?data:typeof data==='number'?[{freq:data,gain:-2,q:5}]:[];
 return list.filter(x=>x&&Number.isFinite(x.freq)&&x.freq>=PEAK_MIN&&x.freq<=12000&&Number.isFinite(x.gain)&&x.gain>=-6&&x.gain<0&&Number.isFinite(x.q)&&x.q>=2&&x.q<=10).slice(0,2).map(x=>({type:'peaking',freq:x.freq,gain:x.gain,q:x.q,enabled:true}));
}
function rawSessionPeaks(){
 if(state.step!==3)return [];
 const sel=getSelectedSessions();
 return sessionCuts((hasMultiTargetIem()?getSelectedTargetSession():sel.length===1?sel[0]:null)?.peakHz);
}
function targetPeaks(sr=state.exportSr||48000){
 const raw=rawSessionPeaks();if(!raw.length||!hasMultiTargetIem())return raw;
 return remainingPeaks(raw,getActiveEqFilters(sr),sr);
}
function remainingPeaks(raw,filters,sr){
 return raw.map(p=>{
   const overlap=filters.filter(x=>x.type==='peaking'&&x.q>=2&&x.gain<0&&Math.abs(Math.log2(x.freq/p.freq))<.12);
   const gain=Math.min(0,p.gain-PEQEngine.evalFiltersDb(p.freq,overlap,sr));
   return {...p,gain};
 }).filter(p=>p.gain<-.05);
}
function peakChain(input,output){
 const nodes=[0,1].map(()=>{let b=audioCtx.createBiquadFilter();b.type='peaking';return b});
 input.connect(nodes[0]);nodes[0].connect(nodes[1]);nodes[1].connect(output);return nodes;
}
function peakLimit(sr){
 return Math.min(12000,Math.floor(.46*sr/2**(1/6)));
}
// Position on the log sweep at estimated audible time. Manual delay replaces
// the browser estimate. Neither compensates for human reaction time.
function sweepPosition(from,to,duration,elapsed,delay){
 const fraction=Math.max(0,Math.min(1,(elapsed-delay)/duration));
 return Math.round(from*(to/from)**fraction);
}
// Fit one shared tap delay in log-frequency. A stationary mark is an anchor.
// Never extrapolate before either ramp began or relax the residual tolerance.
function compareSweepMarks(first,second,up,down){
 const slope=(up?.rate||0)-(down?.rate||0);
 const delay=slope>0?Math.max(0,Math.min(.5,up?.elapsed??.5,down?.elapsed??.5,Math.log2(first/second)/slope)):0;
 const a=first*2**(-delay*(up?.rate||0)),b=second*2**(-delay*(down?.rate||0));
 return {delay,close:Math.abs(Math.log2(a/b))<=1/24,
   frequency:Math.round(!up&&down?first:up&&!down?second:Math.sqrt(a*b))};
}
function checkPeak(done,allowCut=true,previous=[],previousChecks=[]){
 if(!(state.volume>0))return showToast('Volum aplikasi dimatikan. Laraskan pada tahap selesa.','amber');
 const box=$('peakCheck');if(box.open)return;const controller=new AbortController();
 stopProbe();stopAudio();ensureAudio();
 const ctx=audioCtx, title=$('pkTitle'),msg=$('pkPrompt'),read=$('pkFreq'),panel=$('pkPanel'),bar=$('pkBar');
 const limit=peakLimit(ctx.sampleRate),old=sessionCuts(previous);
 const canCut=allowCut,checks=[];
 let manualDelay=null;
 function delaySeconds(){
   if(manualDelay!==null)return manualDelay;
   return Number.isFinite(ctx.outputLatency)?Math.max(0,Math.min(.5,ctx.outputLatency)):0;
 }
 function scan(from,to,duration,update,complete){
   const key=token,start=ctx.currentTime+.06,delay=delaySeconds();
   tone(from,start,duration,0,to);
   function tick(){
     if(key!==token||closed)return;
     const elapsed=ctx.currentTime-start;
     update(sweepPosition(from,to,duration,elapsed,delay),elapsed>=delay,elapsed>delay&&elapsed<duration+delay?{rate:Math.log2(to/from)/duration,elapsed:elapsed-delay}:null);
     if(elapsed>=duration+delay)return complete();
     frame=requestAnimationFrame(tick);
   }
   tick();
 }
 let marks=[],cuts=[],token=0,sources=[],frame,pauseScreen=stop,idx=0,closed=false;
 function cleanup(){
   if(closed)return;
   closed=true;controller.abort();stop();panel.replaceChildren();
 }
 function whenRunning(fn){
   if(closed||document.hidden||!state.volume)return;
   if(ctx.state==='running')return fn();
   const key=++token;
   ctx.resume().then(()=>{
     if(key===token&&!closed&&!document.hidden&&ctx.state==='running')fn();
   }).catch(()=>{if(key===token)msg.textContent='Audio dijeda. Tekan main semula.'});
 }
 const toneLevel=Math.min(.012,state.volume*.02);
 function stop(){
   token++;cancelAnimationFrame(frame);
   for(const s of sources){s.onended=null;try{s.stop()}catch{}}
   sources=[];
 }
 function page(t,m){
   stop();box.classList.remove('sweeping');pauseScreen=stop;title.textContent=t;msg.textContent=m;panel.replaceChildren();read.textContent='';bar.hidden=true;
 }
 function button(id,label,fn,primary=false){
   const b=uiElement('button',primary?'accent8':'',label);b.id=id;b.onclick=e=>{if(!closed&&panel.contains(b))fn(e)};panel.append(b);return b;
 }
 function finish(list){
   if(closed||document.hidden||!state.volume)return;
   cleanup();box.close();state.runPeak=sessionCuts(list);
   state.runPeakChecks=list===old?previousChecks:list===cuts?checks:[];
   done();
 }
 function tone(hz,t,duration,db=0,end=hz){
   const s=ctx.createOscillator(),g=ctx.createGain(),level=toneLevel*10**(db/20);
   s.frequency.setValueAtTime(hz,t);s.frequency.exponentialRampToValueAtTime(end,t+duration);
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+.03);
   g.gain.setValueAtTime(level,t+duration-.03);g.gain.linearRampToValueAtTime(0,t+duration);
   s.connect(g);g.connect(ctx.destination);sources.push(s);s.start(t);s.stop(t+duration);return s;
 }
 function decide(list){
   if(!old.length)return finish(list);
   page('Notch sesi asal',old.map(f=>f.freq+' Hz · '+f.gain+' dB · Q '+f.q).join(' / '));
   button('pkKeep','Kekalkan notch asal',()=>finish(old),!list.length);
   if(list.length)button('pkReplace','Ganti dengan pilihan baharu',()=>finish(list),true);
   button('pkRemove','Buang notch asal',()=>finish([]));
 }
 let widths=[],motions=[];
 function sweep(){
  if(limit<PEAK_MIN*2){
    page('Julat audio terhad','Kadar sampel terlalu rendah untuk saringan ini.');
    button('pkDone','Teruskan tanpa saringan',()=>decide([]));return;
  }
  page('Sine Sweep',canCut?'Seret skala. Tanda T di puncak. S dan E untuk lebar.':'Saringan sahaja. Tanda tidak disimpan untuk IEM luaran.');
  box.classList.add('sweeping');
  let f=PEAK_MIN,draft={},motion=null,topMotion=null;
  const pos=hz=>Math.log(hz/PEAK_MIN)/Math.log(limit/PEAK_MIN);
  const dial=uiElement('div','sweepDial'),grid=uiElement('div','sweepGrid');
  const cursor=uiElement('i','needle'),pins=uiElement('div','pins');
  const slider=document.createElement('input');
  slider.type='range';slider.id='pkScale';slider.min=0;slider.max=100000;slider.value=0;
  slider.setAttribute('aria-label','Frekuensi '+PEAK_MIN+' hingga '+limit+' Hz');
  const ticks=[1000,1500,2000,3000,4000,6000,8000,10000,limit].filter((v,i,a)=>v===limit?i===a.length-1:pos(v)<.9);
  for(const hz of ticks){
    const tick=uiElement('span','tick');
    tick.style.left=100*pos(hz)+'%';
    tick.append(uiElement('b','',+(hz/1000).toFixed(2)+'k'));
    grid.append(tick);
  }
  for(let hz=1100;hz<limit;hz+=hz<2000?100:hz<5000?200:500){
    const tick=uiElement('i','minor');tick.style.left=100*pos(hz)+'%';grid.append(tick);
  }
  grid.append(pins,cursor);dial.append(grid,slider);panel.append(dial);
  const number=uiElement('strong',''),count=uiElement('small','');
  read.append(number,' Hz',count);
  function display(){
   number.textContent=f;count.textContent=marks.length+'/2 peak';
   slider.value=Math.round(+slider.max*pos(f));
   slider.setAttribute('aria-valuetext',f+' Hz');
   cursor.style.left=100*pos(f)+'%';
   for(const k of ['S','T','E']){
     const b=$('pk'+k);
     b.lastChild.textContent=draft[k]?draft[k]+' Hz':({S:'Mula',T:'Puncak',E:'Akhir'})[k];
     b.setAttribute('aria-pressed',String(!!draft[k]));
     b.disabled=marks.length>=2;
   }
   pins.replaceChildren();
   for(const [key,hz] of [...Object.entries(draft),...marks.map((hz,i)=>[i+1,hz])]){
     const pin=uiElement('em','',key);pin.style.left=100*pos(hz)+'%';pins.append(pin);
   }
   save.disabled=!draft.T||marks.length>=2;
   $('pkUndo').disabled=!marks.length&&!Object.keys(draft).length;
   $('pkReview').disabled=!marks.length&&!draft.T;
  }
  function halt(){motion=null;stop();dial.classList.remove('playing');$('pkPlay').textContent='▶ Main'}
  pauseScreen=()=>{halt();display();msg.textContent='Dijeda. Tanda anda dikekalkan.'};
  function manual(hz){
   halt();f=Math.max(PEAK_MIN,Math.min(limit,Math.round(hz)));display();
   whenRunning(()=>tone(f,ctx.currentTime+.005,1.2));
  }
  slider.oninput=()=>manual(PEAK_MIN*(limit/PEAK_MIN)**(+slider.value/+slider.max));
  const row=(...nodes)=>{const el=uiElement('div','sweepRow');el.append(...nodes);panel.append(el)};
  row(...['S','T','E'].map((k,i)=>{
    const b=button('pk'+k,'',()=>{if(draft[k]===f)delete draft[k];else draft[k]=f;
      if(k==='T')topMotion=draft.T?motion:null;
      display()});
    b.innerHTML='<svg viewBox="0 0 60 22" aria-hidden="true"><path d="M2 19H12C20 19 21 4 30 4S40 19 48 19H58"/><circle cx="'+[16,30,44][i]+'" cy="'+[18,4,18][i]+'" r="3.2"/></svg><strong>'+k+'</strong> <span></span>';
    return b;
  }));
  row(button('pkMinus','« 50 Hz',()=>manual(f-50)),button('pkPlay','▶ Main',()=>{
   if(dial.classList.contains('playing'))return halt();
   halt();whenRunning(()=>{if(f>=limit-10)f=PEAK_MIN;
   dial.classList.add('playing');$('pkPlay').textContent='Ⅱ Jeda';
   const dur=Math.max(.07,20*(1-pos(f)));
   scan(f,limit,dur,(hz,ready,moving)=>{
     motion=moving;
     f=hz;number.textContent=f;cursor.style.left=100*pos(f)+'%';
     slider.value=Math.round(+slider.max*pos(f));slider.setAttribute('aria-valuetext',f+' Hz');
   },()=>{
     halt();msg.textContent='Sweep selesai. Simpan tanda atau teruskan.';
   });
   });
  },true),button('pkPlus','50 Hz »',()=>manual(f+50)));
  const delay=uiElement('input','');
  delay.type='range';delay.min=0;delay.max=500;delay.step=5;delay.id='pkDelay';
  const delayText=uiElement('label','');delayText.htmlFor=delay.id;
  function delayLabel(){
    const ms=Math.round(delaySeconds()*1000);
    delay.value=ms;
    delayText.textContent=(manualDelay===null?'Auto':'Manual')+' · '+ms+' ms';
  }
  delay.oninput=()=>{halt();manualDelay=+delay.value/1000;delayLabel()};
  delayLabel();
  const latency=fold('Kelewatan audio',delayText,delay,
    uiElement('small','','Selaraskan paparan sweep jika bunyi Bluetooth lambat. Auto menggunakan anggaran pelayar atau 0 ms.'),
    button('pkAutoDelay','Guna auto',()=>{halt();manualDelay=null;delayLabel()}));

  function commit(){
   const {S,T,E}=draft;
   if(!T||marks.length>=2||((S||E)&&!(S<T&&T<E))||marks.some(x=>Math.abs(Math.log2(x/T))<.08)){
    msg.textContent='Tanda T sahaja atau S < T < E. Elakkan puncak bertindih.';return false}
   const q=S?Math.max(2,Math.min(10,Math.round(T/(E-S)*100)/100)):5;
   marks.push(T);motions.push(topMotion);widths.push(q);draft={};display();msg.textContent=marks.map((x,i)=>x+' Hz · Q '+widths[i]).join(' / ');return true;
  }
  const save=button('pkMark','Simpan tanda',commit);
  const undo=button('pkUndo','↶ Buang',()=>{if(!Object.keys(draft).length){marks.pop();motions.pop();widths.pop()}draft={};display();msg.textContent=marks.join(' / ')||'Tanda dikosongkan.'});
  row(undo,save,button('pkStop','■ Henti',halt));
  button('pkReview','Semak tanda',()=>{
   if(Object.keys(draft).length&&!commit())return;
   if(!marks.length){msg.textContent='Tandakan T dahulu.';return}
   halt();if(!canCut)return decide([]);
   page('Semak kedudukan IEM','Pasang semula IEM dengan kedap yang sama.');button('pkContinue','Dengar semula',review,true)
  },true);
  const next=button('pkNext',old.length?'Semak notch asal':canCut?'Tiada peak · Teruskan':'Teruskan',()=>{
    if(marks.length||Object.keys(draft).length){
      halt();
      if(!confirm('Buang semua tanda baharu dan teruskan tanpa menyemaknya?'))return;
    }
    decide([]);
  });
  panel.append(latency);next.disabled=true;
  for(const id of ['pkPlay','pkMinus','pkPlus'])$(id).addEventListener('click',()=>next.disabled=false);
  slider.addEventListener('input',()=>next.disabled=false);display();
 }
 function review(){
   if(idx>=marks.length)return decide(cuts);
   page('2 · Semak '+(idx+1)+' / '+marks.length,'Bandingkan nada tengah dengan dua nada rujukan. Jika ragu, ulang. Pilih hanya jika nada tengah jelas lebih kuat.');
   const baseQ=widths[idx]||5,options=[baseQ,...[3,5,8].filter(v=>Math.abs(v-baseQ)>.05)];
   let f=marks[idx],db=0,q=baseQ,heard=false;
   const slider=document.createElement('input');slider.type='range';slider.min=Math.max(PEAK_MIN,Math.round(f*.91));slider.max=Math.min(limit,Math.round(f*1.09));slider.value=f;slider.setAttribute('aria-label','Frekuensi peak');panel.append(slider);
   function label(){read.textContent=f+' Hz · '+db+' dB · Q '+q+(f>10000?' · Kurang pasti':'')}
   label();
   const original=marks[idx];
   let descending=null,scanning=false,second=null,position=null,needsCheck=false;
   const reverse=button('pkReverse','↘ Semak dari atas',()=>{
     if(scanning){
       if(position===null)return;
       stop();second=position;resetScan();
       const {close,frequency}=compareSweepMarks(original,second,motions[idx],descending);
       needsCheck=!close;
       f=close?frequency:original;
       slider.value=f;db=0;label();
       yes.textContent='Tengah lebih kuat';
       msg.textContent=original+' → '+second+' Hz. '+(close?
         'Tanda berdekatan. Semak tiga nada pada frekuensi pilihan.':
         'Tanda berbeza. Ulang sweep atau laras secara manual sebelum menyimpan.');
       return;
     }
     whenRunning(()=>{
       stop();scanning=true;position=null;heard=false;
       yes.disabled=accept.disabled=slider.disabled=width.disabled=play.disabled=true;
       msg.textContent='Ketik Tanda apabila nada paling kuat. Jika terlepas, ulang.';
       reverse.textContent='Tanda puncak';
       scan(+slider.max,+slider.min,3,(hz,ready,moving)=>{
         descending=moving;
         position=ready?hz:null;slider.value=hz;read.textContent=hz+' Hz ↓';
       },()=>{resetScan();msg.textContent='Tiada tanda baharu. Ulang atau dengar tiga nada.'});
     });
   });
   function resetScan(){
     scanning=false;position=null;slider.value=f;label();
     reverse.textContent='↘ Semak dari atas';
     play.disabled=slider.disabled=width.disabled=false;
   }
   const play=button('pkPlay','▶ Dengar tiga nada',()=>whenRunning(()=>{
     if(needsCheck){msg.textContent='Tanda berbeza. Ulang dari atas atau gerakkan slider untuk memilih frekuensi.';return}
     stop();const key=token,t=ctx.currentTime+.05;
     heard=false;yes.disabled=accept.disabled=slider.disabled=width.disabled=true;
     const refs=peakReferences(f,limit);
     msg.textContent='Nada kedua ialah peak · '+refs.map(Math.round).join(' → ')+' Hz. Bandingkan kelantangannya.';
     for(let i=-1;i<=1;i++){
       const s=tone(refs[i+1],t+(i+1)*.55,.39,i===0?db:0);
       if(i===1)s.onended=()=>{if(key===token){heard=true;yes.disabled=db<=-4;accept.disabled=!db;slider.disabled=width.disabled=false}};
     }
   }),true);
   const yes=button('pkYes','Tengah lebih kuat',()=>{
     if(!heard)return;
     db-=db===0?2:.5;label();yes.textContent='Masih kuat · kurangkan lagi';
     msg.textContent='Hanya nada tengah direndahkan. Jika ketiga-tiga nada kedengaran sama kuat, simpan potongan ke graf. Q ialah anggaran lebar.';
     play.click();
   });
   button('pkLess','Kurangkan potongan 0.5 dB',()=>{
     if(!heard||db>=0)return;
     db+=.5;label();play.click();
   });
   const width=button('pkWidth','Lebar · Q '+q,()=>{
     q=options[(options.indexOf(q)+1)%options.length];
     width.textContent=(q===baseQ?'Asal':({3:'Lebar',5:'Lebar sederhana',8:'Sempit'})[q])+' · Q '+q;label();
   });
   const accept=button('pkAccept','Sama kuat · Simpan ke graf',()=>{
     if(!heard||!db)return;
     if(cuts.some(x=>Math.abs(Math.log2(x.freq/f))<.08)){
       msg.textContent='Terlalu dekat dengan puncak pertama. Laraskan frekuensi atau pilih Tiada peak.';return;
     }
     if(second!==null)checks.push({first:original,second,frequency:f});
     cuts.push({freq:f,gain:db,q});
     idx++;review();
   });
   yes.disabled=accept.disabled=true;
   pauseScreen=()=>{
     stop();resetScan();heard=false;yes.disabled=accept.disabled=true;
     label();msg.textContent='Dijeda. Dengar semula untuk mengesahkan.';
   };
   slider.oninput=()=>{needsCheck=false;heard=false;f=+slider.value;db=0;label();yes.disabled=accept.disabled=true;yes.textContent='Tengah lebih kuat'};

   button('pkNo','Tiada peak / tak pasti',()=>{idx++;review()});
 }
 const events={signal:controller.signal};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseScreen()},events);
 window.addEventListener('pagehide',()=>pauseScreen(),events);
 ctx.addEventListener('statechange',()=>{if(ctx.state!=='running')pauseScreen()},events);
 box.addEventListener('cancel',cleanup,events);
 box.addEventListener('close',()=>{if(!box.open)cleanup()},events);
 $('pkCancel').addEventListener('click',()=>{cleanup();box.close()},events);
 sweep();box.showModal();
}
function startBlindTest(extra=false,checked=false,mode='all'){
 const focus=extra&&Number.isInteger(mode)&&mode>=0&&mode<NB;
 const detail=extra&&mode==='detail';
 const priorSession=extra&&state.sessions.find(x=>x.id===state.lastSavedSessionId);
 if(focus||detail){
   if(!priorSession?.deltas||(isDraft(priorSession)&&(!focus||recoveryBand(priorSession)!==mode))||!validDistributions(priorSession.posteriorDistributions)||!priorSession.bandTrialCounts)
     return showToast('Gunakan ujian penuh untuk sesi ini.','amber');
   if(state.source==='file'&&(!state.customBuffer||state.analyzing))return showToast('Sediakan lagu dahulu.','amber');
   if(detail&&!detailQueue(priorSession).length)return showToast('Treble kurang jelas. Cuba lagu lain.','amber');
   // Continue the screened session without changing its notch or baseline.
   state.runPeak=sessionCuts(priorSession.peakHz);state.runPeakChecks=priorSession.peakChecks||[];
   checked=true;
 }
 if(!checked){
  if(state.source==='file'&&(state.analyzing||state.loadingExtra))return showToast('Tunggu Auto-Clip siap.','amber');
  const previous=extra?state.sessions.find(x=>x.id===state.lastSavedSessionId)?.peakHz:[];
  return checkPeak(()=>startBlindTest(extra,true),true,previous,priorSession?.peakChecks||[]);
 }

  if(state.source==='file' && (state.analyzing||state.loadingExtra)){showToast('Tunggu sebentar sehingga Auto-Clip siap.','amber');return}
  if(state.step===3 && state.probe.playing)stopProbe();
  if(state.isPlaying)stopAudio();
  state.learning=!extra&&$('learnMode').checked;
  state.hybrid=!state.learning&&!extra&&$('manualMix').checked;
  state.useJoint=location.hash==='#joint6'&&!extra&&!state.hybrid&&!state.learning;
  state.joint=null;
  state.prediction=null;
  state.runTracks=state.learning&&state.source==='file'?[...(state.extraTracks||[])]:[];
  const finalIndex=state.runTracks.findIndex(t=>t.key===state.finalTrackKey);
  state.runHoldout=finalIndex<0?state.runTracks.pop()||null:state.runTracks.splice(finalIndex,1)[0];
  state.mix=null;
  state.runHz=extra?sessionBands(priorSession)[0].freq:60;
  state.recheckingDraft=!!(extra&&!focus&&!detail&&isDraft(priorSession));
  state.recovering=!!(focus&&isDraft(priorSession));
  state.focusBand=focus?mode:null;state.detailOnly=detail;
  state.autoLevel=true;setAutoLevelBtn();
  state.testActive = true;
  state.intensity=1;$('intensitySlider').value=100;$('intensityVal').textContent='100%';
  state.hasUnsavedTestRun = true;
  state.sensitivityV5 = extra ? [...(state.sessions.find(x=>x.id===state.lastSavedSessionId)?.sensitivityV5||[])] : [];
  state.heardMsC=0; state.uncertainV5=0;initChecks();
  if (!extra) {
    state.fitNote=$('fitNote')?.value.trim()||'';state.runName=$('iemNameInput').value.trim();state.runFr=state.setupFrPoints;state.runRig=$('setupFrRig').value;state.runFrName=state.setupFrName;
    state.deltas = zeros(); state.history = [];
    state.refining = false; state.lastSavedSessionId = null;
    state.phase = state.learning?'mix':(state.hybrid||state.useJoint)?'band':'macro';
    if(state.learning&&$('useHistory').checked)state.prediction=learnFor(state.runFr,state.runRig,state.sessions);
    state.macroIdx = 0;
    if(state.hybrid){state.controlAt=2;state.secondControl=4}
  } else {
    state.refining = true; state.history = [];
    state.phase = 'band'; state.macroIdx = 3;
  }
  state.inheritedCounts=zeros();state.indivTrials = 0; state.roundCount = 0; state.lastBandIdx = -1;
  state.trialLog = []; state.catchTrialState = { done:false, passed:null, scheduled:false, sourceTrial:null };
  state.catchPassed = null; state.currentTrial = null; state.posteriors = []; state.posteriorStats = []; state.bandTrialCounts = zeros();
  state.heardMsA = 0; state.heardMsB = 0; state.dwellStartedAt = 0; lastDwellUiKey = '';
  if (extra) {
    const old=state.sessions.find(x=>x.id===state.lastSavedSessionId);state.runName=old?.name||'';
    if(old)state.deltas=old.deltas?[...old.deltas]:sessionBands(old).map(b=>PEQEngine.evalGridAt(old.deltaCurve,b.freq));
    state.runFr=old?.frCurve||null;state.runRig=old?.measurementRig||'unknown';state.runFrName=old?.frName||'';
    state.fine=[...fineOf(old)];
    const samePeaks=JSON.stringify(sessionCuts(old?.peakHz))===JSON.stringify(sessionCuts(state.runPeak));
    // Keep the draft as a starting point, without inheriting its certainty or counts.
    if(!state.recheckingDraft&&samePeaks&&validDistributions(old?.posteriorDistributions)){
      state.inheritedCounts=[...(old.bandTrialCounts||zeros())];
      state.posteriors=old.posteriorDistributions.map(p=>{const z=p.reduce((a,b)=>a+b,0);return Float64Array.from(p,v=>v/z);});
      state.posteriorStats=state.posteriors.map(posteriorMeanSd);state.deltas=state.posteriorStats.map(x=>x.mean);
    }else {
      if(!samePeaks)state.sensitivityV5=[];
      initPosteriors(true);
    }
  }
  if(detail){
    state.fineQueue=detailQueue(priorSession);state.fineTested=[...state.fineQueue];
    state.candidate=[...state.fine];state.phase='detail';
  }
  if(focus||detail)state.deltas=[...priorSession.deltas];
  goToStep(2); prepareRound();
  if (!state.isPlaying) startAudio();
}

function clampProfilePair(base, offset) {
  const a = [], b = [];
  for (let i = 0; i < NB; i++) {
    const d = Math.abs(offset[i] || 0), center = Math.max(-9 + d, Math.min(9 - d, base[i] || 0));
    const sign = (offset[i] || 0) >= 0 ? 1 : -1;
    a[i] = Math.max(-9, Math.min(9, center + sign * d));
    b[i] = Math.max(-9, Math.min(9, center - sign * d));
  }
  return [a, b];
}
const MACRO_AXES = [
  { name:'Tilt',      amp:2.5, vec:[1, .6, .2, -.2, -.6, -1] },
  { name:'Bass',      amp:2.5, vec:[1, 1, 0, 0, 0, 0] },
  { name:'Mids vs V', amp:2.0, vec:[-.5, -.5, 1, 1, -.2, -.5] }
];
// Categorical A/B/TIE psychometric likelihood. A small lapse mixture avoids
// treating every response as perfectly reliable; the lapse allowance changes with control errors.
function choiceLikelihoods(theta,gA,gB,lapse=lapseRate(),tau=.95,tie=.65){
  const diff=Math.abs(gB-theta)-Math.abs(gA-theta), logistic=x=>1/(1+Math.exp(-Math.max(-40,Math.min(40,x))));
  const a=logistic((diff-tie)/tau), b=logistic((-diff-tie)/tau);
  return {A:(1-lapse)*a+lapse/3,B:(1-lapse)*b+lapse/3,TIE:(1-lapse)*Math.max(0,1-a-b)+lapse/3};
}
// I(theta; response) = H(response) - E[H(response | theta)].
// A posterior is updated in place, so its cached pair is invalidated on every vote.
const pairCache=new WeakMap();
function h3(a,b,c){
 return -(a? a*Math.log2(a):0)-(b? b*Math.log2(b):0)-(c? c*Math.log2(c):0);
}
function expectedInformationGain(p,gA,gB){
 // Outside the two gains the distance difference is constant.
 const lo=Math.min(gA,gB),hi=Math.max(gA,gB);
 let a=0,b=0,c=0,h=0,j=0,w=0;
 const add=(theta,mass)=>{
   const l=choiceLikelihoods(theta,gA,gB);
   a+=mass*l.A;b+=mass*l.B;c+=mass*l.TIE;h+=mass*h3(l.A,l.B,l.TIE);
 };
 while(j<p.length&&-9+j*.25<=lo)w+=p[j++];
 if(w)add(lo,w);
 while(j<p.length&&-9+j*.25<hi){add(-9+j*.25,p[j]);j++}
 w=0;while(j<p.length)w+=p[j++];
 if(w)add(hi,w);
 return Math.max(0,h3(a,b,c)-h);
}
function bestPair(i){
 if(state.joint)return Joint6.propose(i);
 const st=state.posteriorStats[i],p=state.posteriors[i];
 const hard=difficultBand(i)||weakBand(i)||probeEvidence(i).some(x=>x.gain===1.5&&!x.correct&&!x.weak);
 const old=pairCache.get(p);if(old && old.hard===hard && old.lapse===state.lapse6)return old;
 let best=null;
 for(const spread of [.75,1.25,1.75,2.5,3.5,4.5]){
   if(hard&&spread<2.5)continue;
   if(!hard&&!state.bandTrialCounts[i]&&probeEvidence(i).some(x=>x.correct&&!x.weak&&x.gain<=1.5)&&spread>2.5)continue;
   for(const shift of [-.5,0,.5]){
    const center=Math.max(-9+spread,Math.min(9-spread,st.mean+shift*st.sd));
    const score=expectedInformationGain(p,center-spread,center+spread)/(1+.025*spread);
    if(!best||score>best.score)best={center,spread,score,hard};
   }
 }
 best.lapse=state.lapse6;pairCache.set(p,best);return best;
}
// After minimum coverage, favour audible information per second. A change to
// neighbouring filters since a band's last vote can justify a new comparison.
function bandUtility(i){
 const pair=bestPair(i);
 if(state.source!=='file'||!state.autoClip)return pair.score;
 const last=state.trialLog.findLast(o=>o.bandIdx===i&&!o.cancelled);
 const q=last?.clip9?.quality??state.bandClips?.[i]?.suitability??.25;
 const contrast=last?.window7?.contrastDb;
 const audible=Number.isFinite(contrast) ? .65+.35*Math.min(1,contrast/3) : 1;
 const seconds=i===0||i===3?4:3;
 let drift=0;
 if(last?.profileA){
   const bands=trialBands(),f=bands[i].freq;
   const neighbours=v=>PEQEngine.evalBandsDb(f,v.map((x,k)=>k===i?0:x),48000,bands);
   drift=Math.min(2,Math.abs(neighbours(state.deltas)-neighbours(last.profileA)));
 }
 return pair.score*(.5+.5*Math.min(1,q))*audible*(1+.12*drift)*3/seconds;
}
function chooseNextBand() {
  if(state.focusBand!=null)return state.focusBand;
  const counts=state.bandTrialCounts;
  const eligible=counts.map((_,i)=>i).filter(i=>(!state.hybrid||i>=2)&&state.omitted8[i]<2);
  if(!state.refining&&state.indivTrials>=(state.hybrid?8:12)){
    while(state.extraBands.length){const i=state.extraBands.shift();if(eligible.includes(i))return i}
  }
  const under=eligible.filter(i=>counts[i]<2);
  const candidates=under.length?under:eligible;
  let best=candidates[0] ?? 0, bestScore=-Infinity;
  for (const i of candidates) {
    const score=(under.length?bestPair(i).score:bandUtility(i)) * (weakBand(i) && !under.length ? .45 : 1)
      * (i===state.lastBandIdx ? .94 : 1) / (1+(state.weakTrials[i]||0)*.5) / (1 + Math.max(0,counts[i]-2)*.025);
    if(score>bestScore){bestScore=score;best=i;}
  }
  return best;
}
function setPairForBand(bandIdx,retry=null) {
  if(state.joint){
    const {a,b,spread,bits}=Joint6.propose(bandIdx,retry);
    const flip=Math.random()<.5?1:-1;
    [state.profileA,state.profileB]=flip===1?[a,b]:[b,a];
    return {spread,flip,bits,gA:state.profileA[bandIdx],gB:state.profileB[bandIdx]};
  }
  const pair=bestPair(bandIdx);
  const spread=Math.max(pair.spread,retry?.minSpread||0);
  const center=Math.max(-9+spread,Math.min(9-spread,pair.center));
  const flip = Math.random() < .5 ? 1 : -1;
  const a = [...state.deltas], b = [...state.deltas];
  a[bandIdx] = center + flip * spread; b[bandIdx] = center - flip * spread;
  state.profileA = a.map(v => Math.max(-9, Math.min(9, v)));
  state.profileB = b.map(v => Math.max(-9, Math.min(9, v)));
  return { spread, flip, gA: state.profileA[bandIdx], gB: state.profileB[bandIdx] };
}
// A skip supplies no preference. Reserve one more band slot, never a second retry.
function planRetry(r){
  const band=r.bandIdx;
  if(state.refining||state.indivTrials>=(state.hybrid?12:16)||state.omitted8[band]>=2)return;
  const weak=weakBand(band,r);
  const alternate=alternateExcerpt(r);
  const probe=!weak && state.sensitivityV5.length<4;
  state.pendingRetry={band,alternate,probe,spread:r.spread,
    minSpread:!probe&&!alternate?Math.min(4.5,r.spread+1):0};
}
function prepareRound() {
  // Pending work survives an intervening control or reversed comparison.
  const retry=state.pendingRetry;
  if(state.phase==='band'&&retry?.probe)state.phase='sensitivity';
  if (state.phase === 'band' && !state.joint && !state.posteriors.length) initPosteriors(false);
  let r;
  if(state.phase==='mix'){
    const base=state.learning?zeros():outputGains();
    r={phase:'mix',bandIdx:-1,base,positions:[50,50,50],clipBand:-1};
    if(state.learning){
      r.signs=Array.from({length:5},()=>Math.random()<.5?-1:1);
      r.positions=r.signs.map(()=>50);
      r.touched=r.signs.map(()=>false);
    }
    state.profileA=sliderGains(r,r.positions);state.profileB=[...state.profileA];
  }else if(state.phase==='detail')r=detailRound();
  else if(state.phase==='detailCheck')r=checkDetail();
  else if(state.phase==='control'){
    state.profileA=[...state.deltas];state.profileB=[...state.deltas];
    r={phase:'control',bandIdx:state.hybrid?2+Math.floor(Math.random()*4):Math.floor(Math.random()*NB)};
  }else if(state.phase==='validate'){
    state.deltas=outputGains();
    const targetSide=Math.random()<.5?'A':'B';
    state.profileA=targetSide==='A'?[...state.deltas]:zeros();
    state.profileB=targetSide==='B'?[...state.deltas]:zeros();
    r={phase:'validate',bandIdx:-1,targetSide,fit:validationFit(),fineA:targetSide==='A'?state.fine:fine0(),fineB:targetSide==='B'?state.fine:fine0()};
  }else if (state.phase === 'macro') {
    const axis = MACRO_AXES[state.macroIdx], flip = Math.random() < .5 ? 1 : -1, offset = axis.vec.map(v => axis.amp * v * flip);
    const pair = clampProfilePair(state.deltas, offset);
    state.profileA = pair[0]; state.profileB = pair[1];
    r = { phase:'macro', macroIdx:state.macroIdx, axis:axis.name, amp:axis.amp, vec:[...axis.vec], flip, bandIdx:-1, spread:axis.amp };
  } else if(state.phase==='sensitivity'){
    const bandIdx=retry.band, gain=3;
    const odd=['A','B','C'][Math.floor(Math.random()*3)],sign=Math.random()<.5?-1:1;
    state.autoLevel=true;setAutoLevelBtn();
    state.profileA=zeros();state.profileB=zeros();state.profileB[bandIdx]=sign*gain;
    r={phase:'sensitivity',bandIdx,odd,gain,sign};
  } else if (state.phase === 'catch') {
    const src = state.catchTrialState.sourceTrial;
    if (!src) { state.catchTrialState.done = true; state.catchTrialState.scheduled = false; state.phase = 'band'; return prepareRound(); }
    state.profileA = [...src.profileB]; state.profileB = [...src.profileA];
    r = { phase:'catch', bandIdx:src.bandIdx, spread:src.spread, gA:src.gB, gB:src.gA, expectedChoice:src.choice === 'A' ? 'B' : 'A', sourceTrialId:src.id };
  } else {
    const bandIdx=retry?.band??chooseNextBand(),pair=setPairForBand(bandIdx,retry);
    state.pendingRetry=null;
    const reason=retry?'retry':state.focusBand!=null?'focus':state.bandTrialCounts[bandIdx]<2?'coverage':'adaptive';
    r = { phase:'band', bandIdx, reason, ...pair, alternate:retry?.alternate, retrying:!!retry }; state.lastBandIdx = bandIdx;
  }
  r.fineA??=state.fine;r.fineB??=state.fine;
  r.id = 'trial_' + state.roundCount + '_' + Math.floor(Math.random() * 1e6);
  if(r.bandIdx===3&&state.bandAltIdx)r.vocalIndex=r.alternate?.index??state.bandAltIdx[3]??0;
  state.currentTrial = r;
  resetPass();state.activeSide=state.passOrder[0]||state.activeSide;$('unsureV5').textContent=r.phase==='sensitivity'?'↻ Ulang A/B/C':'↻ Ulang A/B';
  state.heardMsC=0;
  state.heardMsA = 0; state.heardMsB = 0; state.dwellStartedAt = 0; lastDwellUiKey = '';
  if(state.isPlaying)startAudio();
  applyCurrentEQ(); setActiveSide(state.passOrder[0] || (Math.random() < .5 ? 'A' : 'B'), true);
  updateRoundUI(); updateDwellUI(); updateAutoClipUI();
}
function snapshotBlindState() {
  return {
    joint:state.joint,mix:state.mix,used9:state.used9.map(x=>({...x})),overlap9:state.overlap9,bandAltIdx:[...state.bandAltIdx],
    enrich:{controls:[...state.controls],omitted8:[...state.omitted8],skips7:state.skips7,fine:[...state.fine],candidate:[...state.candidate],extraBands:[...state.extraBands],fineQueue:[...state.fineQueue],fineTested:[...state.fineTested],detailAccepted:state.detailAccepted,control:state.control,lapse6:state.lapse6},
    pendingRetry:state.pendingRetry,checks:[...state.checks],weakTrials:[...state.weakTrials],finalVote:state.finalVote,uncertain:state.uncertainV5,
    deltas:[...state.deltas], posteriors:state.posteriors.map(p => new Float64Array(p)), posteriorStats:state.posteriorStats.map(x => ({...x})),
    phase:state.phase, macroIdx:state.macroIdx, indivTrials:state.indivTrials,  lastBandIdx:state.lastBandIdx, bandTrialCounts:[...(state.bandTrialCounts || zeros())],
    catchTrialState:{ ...state.catchTrialState, sourceTrial:state.catchTrialState.sourceTrial ? { ...state.catchTrialState.sourceTrial, profileA:[...state.catchTrialState.sourceTrial.profileA], profileB:[...state.catchTrialState.sourceTrial.profileB] } : null },
    catchPassed:state.catchPassed, roundCount:state.roundCount,
    profileA:[...state.profileA], profileB:[...state.profileB],
    currentTrial:state.currentTrial ? { ...state.currentTrial, vec:state.currentTrial.vec ? [...state.currentTrial.vec] : undefined } : null,
    trialLog:state.trialLog.map(x => ({ ...x, profileA:x.profileA ? [...x.profileA] : undefined, profileB:x.profileB ? [...x.profileB] : undefined })),
    sensitivityV5:[...(state.sensitivityV5||[])],heardMsC:state.heardMsC,
    activeSide:state.activeSide, heardMsA:state.heardMsA, heardMsB:state.heardMsB
  };
}
function restoreBlindState(x) {
  state.joint=x.joint;state.mix=x.mix;state.used9=x.used9.map(v=>({...v}));state.overlap9=x.overlap9;
  state.bandAltIdx=[...x.bandAltIdx];
  if(state.source==='file'&&state.bandClipAlts&&state.bandClips){
    state.bandAltIdx.forEach((index,i)=>{
      const clip=state.bandClipAlts[i]?.[index];
      if(!clip)return;
      state.bandClips[i]=clip;
      if(state.clipSpec?.band)state.clipSpec.band[i]=clip.spec;
    });
  }
  Object.assign(state,x.enrich);state.pendingRetry=x.pendingRetry;state.checks=[...x.checks];state.weakTrials=[...x.weakTrials];state.finalVote=x.finalVote;state.uncertainV5=x.uncertain;
  state.deltas = [...x.deltas]; state.posteriors = x.posteriors.map(p => new Float64Array(p)); state.posteriorStats = x.posteriorStats.map(v => ({...v}));
  state.phase = x.phase; state.macroIdx = x.macroIdx; state.indivTrials = x.indivTrials; state.lastBandIdx = x.lastBandIdx; state.bandTrialCounts = [...(x.bandTrialCounts || zeros())];
  state.catchTrialState = {...x.catchTrialState}; state.catchPassed = x.catchPassed; state.roundCount = x.roundCount;
  state.profileA = [...x.profileA]; state.profileB = [...x.profileB];
  state.currentTrial = x.currentTrial ? { ...x.currentTrial, vec:x.currentTrial.vec ? [...x.currentTrial.vec] : undefined } : null;
  state.trialLog = x.trialLog.map(v => ({ ...v, profileA:v.profileA ? [...v.profileA] : undefined, profileB:v.profileB ? [...v.profileB] : undefined }));
  state.sensitivityV5=[...(x.sensitivityV5||[])];state.heardMsC=0;
  state.heardMsA = 0; state.heardMsB = 0; state.dwellStartedAt = 0; lastDwellUiKey = ''; resetPass();state.activeSide=state.passOrder[0]||x.activeSide;
  if(state.isPlaying)startAudio();
  applyCurrentEQ(); setActiveSide(state.activeSide, true); updateRoundUI(); updateDwellUI(); updateAutoClipUI();
  if(state.source==='file'&&state.bandClips)renderClipPreview();
}
function observationStrength(i,weak){
  if(weak)return .32;
  const q=state.currentTrial?.clip9?.quality;
  return Number.isFinite(q)?Math.max(.32,Math.min(1,.32+(q-.25)*1.7)):1;
}
function updatePosterior(bandIdx,gA,gB,choice,
  strength=observationStrength(bandIdx,weakBand(bandIdx,state.currentTrial)),lapse=lapseRate()) {
  const p = state.posteriors[bandIdx];pairCache.delete(p);let sum=0;

  for (let i=0;i<73;i++) {
    const theta=-9+i*.25, likelihood=choiceLikelihoods(theta,gA,gB,lapse)[choice] || 1e-12;
    p[i] *= Math.pow(Math.max(1e-12, likelihood),strength); sum += p[i];
  }
  if (!(sum>0) || !Number.isFinite(sum)) state.posteriors[bandIdx]=makePrior(state.deltas[bandIdx],1.5,.04);
  else for(let i=0;i<73;i++) p[i]/=sum;
  state.posteriorStats[bandIdx]=posteriorMeanSd(state.posteriors[bandIdx]);
  state.deltas[bandIdx]=state.posteriorStats[bandIdx].mean;
  // Normalization is predictive probability only for untempered observations.
  return strength===1&&sum>0&&Number.isFinite(sum)?sum:null;
}
// Replace the entry instead of mutating snapshots or the reverse-check source.
function cancelObservation(pos){
  const src=state.trialLog[pos];
  if(!src||src.cancelled||!src.prior)return false;
  const i=src.bandIdx;
  state.trialLog[pos]={...src,cancelled:true};
  state.bandTrialCounts=zeros();
  for(const obs of state.trialLog)if(!obs.cancelled)state.bandTrialCounts[obs.bandIdx]++;
  if(state.joint){Joint6.replay(pos);return true}
  state.posteriors[i]=Float64Array.from(src.prior);
  state.posteriorStats[i]=posteriorMeanSd(state.posteriors[i]);
  state.deltas[i]=state.posteriorStats[i].mean;
  for(let j=pos+1;j<state.trialLog.length;j++){
    const obs=state.trialLog[j];
    if(obs.cancelled||obs.bandIdx!==i)continue;
    const prior=Array.from(state.posteriors[i]);
    const prediction=updatePosterior(i,obs.gA,obs.gB,obs.choice,obs.strength,obs.lapse);
    state.trialLog[j]={...obs,prior,prediction};
  }
  return true;
}
function submitChoice(choice) {
  if (state.step !== 2 || !state.currentTrial || state.phase==='mix') return;
  accumulateDwell();
  if(!canSubmitChoice()){showToast(state.volume>0?'Dengar semua pilihan secukupnya dahulu.':'Volum aplikasi dimatikan.', 'amber');return}
  if(!(isSensitivityTrial()?['A','B','C','SKIP']:['A','B','TIE','SKIP']).includes(choice))return;
  if(state.cross&&choice==='SKIP')return;
  const r = state.currentTrial;
  if(state.cross)return crossVote(choice);
  const snapshot=snapshotBlindState();
  snapshot.answer=choice;
  state.history.push(snapshot);
  if(state.source==='file'&&r.clip9){
    const heard=Math.max(state.heardMsA,state.heardMsB,state.heardMsC)/1000;
    const interval=heardInterval(r.clip9,heard);
    if(r.phase==='validate')state.overlap9=!r.clip9.extra&&overlapSeconds(interval)>0;
    else state.used9.push(interval);
  }
  if(r.phase==='sensitivity'){
    const skip=choice==='SKIP',correct=choice===r.odd,weak=weakBand(r.bandIdx,r);
    state.sensitivityV5.push({band:r.bandIdx,gain:r.gain,sign:r.sign,correct,skip,source:'pink',weak});
    const retry=state.pendingRetry;
    state.pendingRetry={...retry,probe:false,minSpread:correct?0:Math.min(4.5,retry.spread+1)};
    state.roundCount++;state.phase='band';prepareRound();return;
  }
  if(choice==='SKIP'){
    state.skips7++;
    if(r.phase==='band'){
      state.indivTrials++;state.roundCount++;
      state.omitted8[r.bandIdx]++;planRetry(r);proceedBand();return;
    }
    if(r.phase==='catch'||r.phase==='control'){
      if(r.phase==='control')recordControl(null);
      state.roundCount++;state.phase=afterBands();prepareRound();return;
    }
    if(r.phase==='validate'){state.finalVote='unknown';state.roundCount++;finishTest();return}
    // Macro and detail abstentions leave all filter gains unchanged.
    choice='TIE';
  }
  if (r.phase === 'macro') {
    if (choice !== 'TIE' && choice !== 'A' && choice !== 'B') return;
    if (choice !== 'TIE') {
      const dir = (choice === 'A' ? 1 : -1) * r.flip;
      state.deltas = state.deltas.map((v, i) => Math.max(-4.5, Math.min(4.5, v + dir * .6 * r.amp * r.vec[i])));
    }
    state.macroIdx++; state.roundCount++;
    if (state.macroIdx >= 3) { state.phase = 'band';initPosteriors(false); }
    prepareRound(); return;
  }
  if(r.phase==='control'){
    recordControl(choice==='TIE');state.roundCount++;state.phase=state.recovering?afterBands():'band';prepareRound();return;
  }
  if(r.phase==='detail'){
    if(choice!=='TIE')state.candidate[r.index]=(choice==='A'?r.fineA:r.fineB)[r.index]*.75;
    state.fineQueue.shift();state.roundCount++;
    if(!state.fineQueue.length)state.phase=state.candidate.some((v,i)=>v!==state.fine[i])?'detailCheck':'validate';
    prepareRound();return;
  }
  if(r.phase==='detailCheck'){
    state.detailAccepted=choice===r.targetSide;
    if(state.detailAccepted)state.fine=[...state.candidate];
    state.roundCount++;state.phase='validate';prepareRound();return;
  }
  if(r.phase==='validate'){
    state.finalVote=choice==='TIE'?'tie':choice===r.targetSide?'target':'stock';
    state.roundCount++;finishTest();return;
  }
  if(r.phase==='catch'){
    const pos=state.trialLog.findIndex(x=>x.id===r.sourceTrialId);
    const src=state.trialLog[pos];
    const valid=!!src?.prior&&!src.cancelled&&src.id===state.catchTrialState.sourceTrial?.id&&
      src.bandIdx===r.bandIdx&&src.context===stimulusKey()&&!weakBand(r.bandIdx,r)&&
      (!src.clip9||(src.clip9.start===r.clip9?.start&&src.clip9.end===r.clip9?.end));
    const passed=choice===r.expectedChoice;
    state.checks.push({band:r.bandIdx,valid,passed,contradiction:!passed&&choice!=='TIE'});updateLapse();
    if(valid&&!passed)state.extraBands.push(r.bandIdx);
    const usable=state.checks.filter(x=>x.valid);
    state.catchPassed=usable.length?usable.every(x=>x.passed):null;
    // Contradictory repeats cancel the first observation rather than confirming it twice.
    if(valid&&!passed&&choice!=='TIE')cancelObservation(pos);
    state.roundCount++;
    state.phase=afterBands();prepareRound();return;
  }
  const bandIdx = r.bandIdx;
  const prior=state.joint||Array.from(state.posteriors[bandIdx]),weak=weakBand(bandIdx,r);
  const strength=observationStrength(bandIdx,weak),lapse=lapseRate();
  if(weak)state.weakTrials[bandIdx]++;
  const prediction=state.joint?Joint6.observe(state.profileA,state.profileB,choice,strength,lapse):updatePosterior(bandIdx,r.gA,r.gB,choice,strength,lapse);
  state.trialLog.push({ heardMs:[state.heardMsA,state.heardMsB], ...r, choice,prior,prediction,weak,strength,lapse,cancelled:false,context:stimulusKey(), profileA:[...state.profileA], profileB:[...state.profileB] });
  state.indivTrials++;  state.roundCount++;
  state.bandTrialCounts[bandIdx] = (state.bandTrialCounts[bandIdx] || 0) + 1;
  state.deltas[bandIdx] = state.posteriorStats[bandIdx].mean;
  proceedBand();
}
function shouldFinishBlind(){
 const stats=getPosteriorSummary(),counts=state.bandTrialCounts;
 if(state.focusBand!=null){
   const i=state.focusBand;
   return state.indivTrials>=4||state.omitted8[i]>=2||(counts[i]>=2&&state.posteriorStats[i].sd<=1);
 }
 if(state.pendingRetry)return false;
 if(state.hybrid){
   if(controlPlan(state.controls)>0&&state.indivTrials<9&&!state.omitted8.slice(2).every(x=>x>=2))return false;
   const live=[2,3,4,5].filter(i=>state.omitted8[i]<2);
   return !live.length||state.indivTrials>=12||(state.indivTrials>=8&&!state.extraBands.length&&
      live.every(i=>counts[i]>=2&&(weakBand(i)||state.posteriorStats[i].sd<=1.2)));
 }
 if(state.omitted8.every(x=>x>=2))return true;
 if(state.refining&&state.recheckingDraft)return state.indivTrials>=12;
 if(state.refining)return (state.indivTrials>=6&&stats.avg<=.50)||state.indivTrials>=10;
 if(!state.refining && state.extraBands.length && state.indivTrials<16)return false;
 if(state.source==='file'&&state.autoClip&&state.indivTrials>=12&&state.catchPassed===true&&
    counts.every(n=>n>=2)&&stats.max<=1.65&&counts.every((_,i)=>bandUtility(i)<.07))return true;
 const useful=state.posteriorStats.some((v,i)=>state.omitted8[i]<2&&counts[i]>=2&&!weakBand(i)&&v.sd>1.2);
 return state.indivTrials>=16 || (state.indivTrials>=12&&counts.every((n,i)=>n>=2||state.omitted8[i]>=2)&&!useful) || (state.indivTrials>=12 && counts.every(n=>n>=2) &&
   stats.avg<=1.05 && stats.max<=1.65 && state.catchPassed===true);
}
function undoRound() {
  if(state.cross){if(state.cross.votes.length){state.cross.votes.pop();crossNext()}return}
  if (state.step !== 2 || !state.history.length) return;
  restoreBlindState(state.history.pop());
  showToast('Pusingan dipulihkan sepenuhnya.', 'indigo');
}

// For a single measured IEM, target minus its own FR equals the personal delta.
// Mirror the saved 48 kHz grid and the direct evaluator at other sample rates.
function validationFit(){
 if(!state.runFr)return null;
 const sr=audioCtx?.sampleRate||48000;
 const at=f=>PEQEngine.evalBandsDb(f,state.deltas,sr,trialBands())+fineAt(f,state.fine,sr);
 const grid=sr===48000?LOG_FREQS.map(f=>Math.round(at(f)*100)/100):null;
 const fit=PEQEngine.fitNonLinearPEQ(grid?f=>PEQEngine.evalGridAt(grid,f):at,{mode:state.peqFitMode,sr,bands:trialBands()});
 return {filters:fit.filters,peaks:remainingPeaks(sessionCuts(state.runPeak),fit.filters,sr)};
}
