function finishTest() {
  stopAutoSwitch(); accumulateDwell();
  if(state.testActive&&state.posteriorStats?.length===NB)state.deltas=outputGains();
  $('testProgressBar').style.width = '100%'; $('progressWrap').setAttribute('aria-valuenow', 100);
  state.deltas = state.deltas.map(v => Number.isFinite(v)?v:0);
  state.testActive = false; state.currentTrial = null;state.passOrder=[];
  state.combineMode='target';
  document.querySelectorAll('.combine-mode-btn').forEach(b=>b.classList.toggle('on',b.dataset.combine==='target'));
  stopAudio();
  saveCurrentSession(true); state.targetIemId=state.lastSavedSessionId; state.compareMode=initialCompareMode(getSelectedSessions()[0]); goToStep(3);
}

function selectSaved(session){
 state.pendingDraft=isDraft(session)?session.id:null;
 state.selectedSessionIds=state.pendingDraft?[]:[session.id];
 if(state.pendingDraft){state.deltas=zeros();state.fine=fine0();state.includeNotches=false}
}
function saveCurrentSession(isAuto = false, nameOverride = null) {
  if(!isAuto&&state.step===3&&!getSelectedSessions().length)return showToast("Pilih sesi dahulu.","amber");
  const typed = (nameOverride ?? $('iemNameInput').value ?? '').trim();
  const fromTestRun = !!isAuto;
  const deltasToSave = fromTestRun ? [...state.deltas] : getPersonalDeltaGains(state.intensity);
  const frToSave=fromTestRun && state.runFr ? [...state.runFr] : null;
  const fine=fromTestRun?[...fineOf(state)]:combinedFine(state.intensity);
  const subHz=fromTestRun?state.runHz:sessionBands(getPersonalTargetSessions()[0])[0].freq;
  const deltaCurve=LOG_FREQS.map(f=>Math.round((PEQEngine.evalBandsDb(f,deltasToSave,48000,sessionBands({subHz}))+fineAt(f,fine))*100)/100);
  const counts=state.bandTrialCounts.map((n,i)=>n+(state.refining?state.inheritedCounts[i]:0));
  const confidence = fromTestRun ? calcConfidenceScore(counts) : null;
  const review=fromTestRun&&state.checks?reviewSession():null;
  const catchPassed = fromTestRun && typeof state.catchPassed === 'boolean' ? state.catchPassed : null;
  const existing = (isAuto && state.refining) ? state.sessions.find(s => s.id === state.lastSavedSessionId) : null;
  const diagnostics=fromTestRun?(state.history||[]).map(snap=>{
    const o=snap.currentTrial;
    const obs=state.trialLog.find(v=>v.id===o.id);
    return {phase:o.phase,reason:o.reason||o.phase,answer:snap.answer,
      heardMs:[snap.heardMsA,snap.heardMsB,snap.heardMsC],
    ...(state.joint&&o.phase==='band'?{informationBits:o.bits}:{}),
    band:o.bandIdx,gA:o.gA,gB:o.gB,weight:obs?.strength,trimDb:o.trimDb,
    contrastDb:o.window7?.contrastDb,clipQuality:o.clip9?.quality,offset:o.clip9?.start,cancelled:obs?.cancelled};
  }):[];
  if (existing) {
    const rechecked=state.recheckingDraft&&isDraft(existing);
    if(rechecked){
      const reason=draftCheckFailure(review,confidence,counts);
      if(reason){
        selectSaved(existing);state.hasUnsavedTestRun=false;
        showToast(reason+'. Draf asal dikekalkan.','amber');return;
      }
    }
    const recovered=state.recovering&&recoveryBand(existing)===state.focusBand&&
      review.controls.length===1&&review.controls[0]===true&&review.weak===0&&
      review.decisive>=2&&counts.every(n=>n>=2)&&!review.biased;
    if(state.recovering&&!recovered){
      selectSaved(existing);state.hasUnsavedTestRun=false;
      showToast('Pemulihan belum cukup. Draf asal dikekalkan.','amber');return;
    }
    // Never publish an incomplete follow-up or overwrite a valid result with it.
    if(!confidence||confidence.quality<55||state.finalVote!=='target'||(state.focusBand!=null&&(review.evidenceCount<2||review.indeterminate))||
      (state.detailOnly&&!state.detailAccepted)){
      state.deltas=[...existing.deltas];state.fine=[...fineOf(existing)];
      selectSaved(existing);state.hasUnsavedTestRun=false;
      showToast('Bukti tambahan belum cukup. Profil asal dikekalkan.','amber');return;
    }
    if(state.focusBand!=null||state.detailOnly){
      review.decisive+=Number(existing.review?.decisive)||0;
      for(const k of ['weakBands','skippedBands','conflicts']){
        review[k]=review[k].map((n,i)=>n+(Number(existing.review?.[k]?.[i])||0));
      }
    }
    const previous={...existing,archived:true,id:existing.id+'_before_'+Date.now(),name:existing.name+' (sebelum diperhalusi)'};
    state.sessions.push(previous);
    if(review){
      review.previous=existing.review?.flags?.length||0;
      if(review.previous&&!rechecked)review.flags.push('Sesi asal pernah ditanda. Sahkan dengan ujian baharu');
      if(rechecked){
        review.rechecked=true;
        review.previousQuality=existing.confidence?.quality;
        // Same conservative ceiling as targeted recovery.
        confidence.quality=Math.min(74,confidence.quality);
      }else if(recovered){
        confidence.quality=Math.min(74,confidence.quality);
        review.flags=['Draf dipulihkan · semak bunyi sebelum eksport'];
        review.recovered=true;
        review.valid=existing.review.valid;review.passed=existing.review.passed;
      }else if(existing.confidence)confidence.quality=Math.min(confidence.quality,existing.confidence.quality);
      existing.review=review;
    }
    existing.peakChecks=state.runPeakChecks||[];existing.peakHz=state.runPeak;existing.fine=fine;existing.deltas = [...deltasToSave]; existing.deltaCurve = deltaCurve;
    if (confidence) existing.confidence = confidence;
    if (catchPassed !== null) existing.catchPassed = catchPassed;
    // Refinement keeps the original measurement and rig paired.
    existing.posteriorStats = (state.posteriorStats || []).map(x => ({mean:x.mean, sd:x.sd}));
    existing.posteriorDistributions = (state.posteriors || []).map(p => Array.from(p));
    if(state.focusBand!=null||state.detailOnly){
      for(let i=0;i<NB;i++)if(i!==state.focusBand){
        existing.posteriorDistributions[i]=previous.posteriorDistributions[i];
        if(previous.posteriorStats)existing.posteriorStats[i]=previous.posteriorStats[i];
      }
    }
    existing.bandTrialCounts = counts;
    existing.sensitivityV5=[...(state.sensitivityV5||[])];
    existing.trialCount = (existing.trialCount||0)+(state.indivTrials||0);
    if(recovered||rechecked)existing.draft=false;
    existing.subHz=subHz;existing.diagnostics=diagnostics;
    delete existing.listener6;delete existing.model6;
    existing.learning=null;existing.mix=null;existing.mode='Diperhalusi';
    existing.testEngine = 'guided-6b1'; existing.apreVersion = 1;
    selectSaved(existing);
    state.hasUnsavedTestRun = false;
    persistSessions(); return;
  }
  const label = (fromTestRun?state.runName:typed) || `IEM #${state.sessions.length + 1}`;
  const session = {
    id: 'ses_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    name: label,
    date: new Date().toLocaleDateString('ms-MY', { day:'2-digit', month:'short', year:'numeric' }),
    learning:fromTestRun&&state.learning?freshLearning():null,
    mode: fromTestRun&&state.joint?'Eksperimen 6D':fromTestRun&&state.learning?'Test & Learn':fromTestRun&&state.hybrid?'Slider A/B':'Quick Precision',
    mix:fromTestRun&&(state.hybrid||state.learning)?state.mix:null,
    deltas: [...deltasToSave], deltaCurve,fine,
    frCurve: frToSave,
    frName: frToSave ? (state.runFrName || null) : null,
    measurementRig: frToSave ? (state.runRig || 'unknown') : 'unknown',
    peakChecks:fromTestRun?state.runPeakChecks||[]:[],
    peakHz:fromTestRun?state.runPeak:null,review,confidence: confidence || null,
    catchPassed,
    posteriorStats: fromTestRun ? (state.posteriorStats || []).map(x => ({mean:x.mean, sd:x.sd})) : null,
    posteriorDistributions: fromTestRun&&!state.hybrid&&!state.joint ? (state.posteriors || []).map(p => Array.from(p)) : null,
    bandTrialCounts: fromTestRun ? counts : null,
    sensitivityV5:fromTestRun?[...(state.sensitivityV5||[])]:null,
    trialCount: fromTestRun ? (state.indivTrials || 0) : 0,
    ...(fromTestRun&&state.joint?{model6:"particles-6000",listener6:Joint6.estimate(state.joint.weights)}:{}),
    subHz,diagnostics,fitNote:fromTestRun?state.fitNote:'',
    testEngine: fromTestRun ? (state.joint?'joint6':state.learning?'learn-1':state.hybrid?'slider-1':'guided-6b1') : 'manual-profile',
    apreVersion: 1,
  };
  state.sessions.unshift(session);
  selectSaved(session);
  state.lastSavedSessionId = session.id;
  state.hasUnsavedTestRun = false;
  if (!fromTestRun && state.intensity !== 1) {
    state.intensity = 1;
    if ($('intensitySlider')) $('intensitySlider').value = 100;
    if ($('intensityVal')) $('intensityVal').textContent = '100%';
  }
  const saved=persistSessions();
  if (!isAuto && saved) { showToast(`Sesi "${label}" disimpan!`); if (state.step === 3) renderResults(); }
}
