function finishTest() {
  stopAutoSwitch(); accumulateDwell();
  $('testProgressBar').style.width = '100%'; $('progressWrap').setAttribute('aria-valuenow', 100);
  state.deltas = state.deltas.map(v => Number.isFinite(v)?v:0);
  state.testActive = false; state.currentTrial = null;state.passOrder=[];
  state.combineMode='target';
  document.querySelectorAll('.combine-mode-btn').forEach(b=>b.classList.toggle('on',b.dataset.combine==='target'));
  stopAudio();
  saveCurrentSession(true); state.targetIemId=state.lastSavedSessionId; state.compareMode = state.pendingDraft||needsReview(getSelectedSessions()[0])||state.finalVote!=='target'?'flat':'target'; goToStep(3);
}

function selectSaved(session){
 state.pendingDraft=isDraft(session)?session.id:null;
 state.selectedSessionIds=state.pendingDraft?[]:[session.id];
 if(state.pendingDraft){state.deltas=zeros();state.fine=fine0();state.includeNotches=false}
}
function saveCurrentSession(isAuto = false, nameOverride = null) {
  if(!isAuto&&state.step===3&&!getSelectedSessions().length)return showToast("Pilih sesi dahulu.","amber");
  const typed = (nameOverride ?? $('iemNameInput').value ?? '').trim();
  const fromTestRun = !!(isAuto || state.hasUnsavedTestRun);
  const deltasToSave = fromTestRun ? [...state.deltas] : getPersonalDeltaGains(state.intensity);
  const frToSave=fromTestRun && !state.refining && state.runFr ? [...state.runFr] : null;
  const fine=fromTestRun?[...fineOf(state)]:combinedFine(state.intensity);
  const deltaCurve=LOG_FREQS.map(f=>Math.round((PEQEngine.evalBandsDb(f,deltasToSave)+fineAt(f,fine))*100)/100);
  const confidence = fromTestRun ? calcConfidenceScore() : null;
  const review=fromTestRun&&state.checks?reviewSession():null;
  const catchPassed = fromTestRun && typeof state.catchPassed === 'boolean' ? state.catchPassed : null;
  const existing = (isAuto && state.refining) ? state.sessions.find(s => s.id === state.lastSavedSessionId) : null;
  if (existing) {
    state.sessions.push({...existing,id:existing.id+'_before_'+Date.now(),name:existing.name+' (sebelum diperhalusi)'});
    if(review){
      review.previous=existing.review?.flags?.length||0;
      if(review.previous)review.flags.push('Sesi asal pernah ditanda. Sahkan dengan ujian baharu');
      if(existing.confidence)confidence.quality=Math.min(confidence.quality,existing.confidence.quality);
      existing.review=review;
    }
    existing.peakHz=state.runPeak;existing.fine=fine;existing.deltas = [...deltasToSave]; existing.deltaCurve = deltaCurve;
    if (confidence) existing.confidence = confidence;
    if (catchPassed !== null) existing.catchPassed = catchPassed;
    // Refinement keeps the original measurement and rig paired.
    existing.posteriorStats = (state.posteriorStats || []).map(x => ({mean:x.mean, sd:x.sd}));
    existing.posteriorDistributions = (state.posteriors || []).map(p => Array.from(p));
    existing.bandTrialCounts = (state.bandTrialCounts||zeros()).map((n,i)=>n+(existing.bandTrialCounts?.[i]||0));
    existing.sensitivityV5=[...(state.sensitivityV5||[])];
    existing.trialCount = (existing.trialCount||0)+(state.indivTrials||0);
    existing.testEngine = 'quick-precision-v6'; existing.apreVersion = 1;
    selectSaved(existing);
    state.hasUnsavedTestRun = false;
    persistSessions(); return;
  }
  const label = (fromTestRun?state.runName:typed) || `IEM #${state.sessions.length + 1}`;
  const session = {
    id: 'ses_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    name: label,
    date: new Date().toLocaleDateString('ms-MY', { day:'2-digit', month:'short', year:'numeric' }),
    mode: 'Quick Precision',
    deltas: [...deltasToSave], deltaCurve,fine,
    frCurve: frToSave,
    frName: frToSave ? (state.runFrName || null) : null,
    measurementRig: frToSave ? (state.runRig || 'unknown') : 'unknown',
    peakHz:fromTestRun?state.runPeak:null,review,confidence: confidence || null,
    catchPassed,
    posteriorStats: fromTestRun ? (state.posteriorStats || []).map(x => ({mean:x.mean, sd:x.sd})) : null,
    posteriorDistributions: fromTestRun ? (state.posteriors || []).map(p => Array.from(p)) : null,
    bandTrialCounts: fromTestRun ? [...(state.bandTrialCounts || zeros())] : null,
    sensitivityV5:fromTestRun?[...(state.sensitivityV5||[])]:null,
    trialCount: fromTestRun ? (state.indivTrials || 0) : 0,
    testEngine: fromTestRun ? 'quick-precision-v6' : 'manual-profile',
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
  persistSessions();
  if (!isAuto) { showToast(`Sesi "${label}" disimpan!`); if (state.step === 3) renderResults(); }
}
