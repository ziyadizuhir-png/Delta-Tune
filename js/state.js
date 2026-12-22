const state = {
  runHz:60,recovering:false,recheckingDraft:false,fitNote:'',
  step:1, source:'file', mode:'quick', volume:0.7, isPlaying:false, testActive:false, autoLevel:true, autoSwitch:false,
  autoClip:true, bandClips:null, chorusClip:null, activeClipKey:null, songSpecWeights:null,
  bandClipAlts:null, bandAltIdx:zeros(), previewBandIdx:null, songEnvelope:null, sectionBounds:[],
  activeSide:'A', heardMsA:0, heardMsB:0, dwellStartedAt:0, compareMode:'flat', intensity:1, normalizePeak:false,
  exportTab:'apo', exportSr:48000, peqFitMode:'auto10',
  deltas:zeros(), history:[], profileA:zeros(), profileB:zeros(), customBuffer:null, clipSpec:null, tempoInfo:null,
  phase:'macro', macroIdx:0, indivTrials:0, inheritedCounts:zeros(),storageDirty:false, roundCount:0, lastBandIdx:-1, posteriors:[], posteriorStats:[], bandTrialCounts:zeros(),
  currentTrial:null, trialLog:[], catchTrialState:{done:false,passed:null,scheduled:false,sourceTrial:null}, catchPassed:null,
  targetIemId:null, externalTargetFr:null, externalTargetName:'', externalTargetRig:'unknown', focusBand:null, detailOnly:false, refining:false, hasUnsavedTestRun:false, setupFrPoints:null, setupFrName:'', sessions:[], selectedSessionIds:[],
  combineMode:'target', showIndividualCurves:true, lastSavedSessionId:null, replaceFrTargetId:null,
  includeNotches:false, notchFilters:[],
  probe:{ playing:false, mode:'sine', freq:8000, vol:12, timerSec:30 },
};

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDb = v => (v > 0 ? '+' : '') + v.toFixed(1);
const fmtTime = sec => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
};

// ---------- UI Settings Persistence ----------
function saveUiSettings() {
  try {
    localStorage.setItem(UI_SETTINGS_KEY, JSON.stringify({
      source:state.source, mode:state.mode, volume:state.volume,
      autoLevel:state.autoLevel, autoClip:state.autoClip,
      peqFitMode:state.peqFitMode, exportSr:state.exportSr,
      guided:state.guided!==false,showFocusV5:!!$('showHintToggle')?.checked
    }));
  } catch (e) {}
}
function loadUiSettings() {
  try {
    const x = JSON.parse(localStorage.getItem(UI_SETTINGS_KEY) || 'null');
    if (!x || typeof x !== 'object') return;
    if (['pink','synth','beat','file'].includes(x.source)) state.source = x.source;
    if (['fast','deep','quick'].includes(x.mode)) state.mode = 'quick'; // legacy modes migrate to the single adaptive mode
    if (Number.isFinite(x.volume)) state.volume = Math.max(0, Math.min(1, x.volume));
    if (typeof x.autoLevel === 'boolean') state.autoLevel = x.autoLevel;
    if (typeof x.autoClip === 'boolean') state.autoClip = x.autoClip;
    if (['auto10','fixed6'].includes(x.peqFitMode)) state.peqFitMode = x.peqFitMode;
    if ([44100,48000].includes(x.exportSr)) state.exportSr = x.exportSr;
    state.guided=true;
    if (typeof x.showFocusV5 === 'boolean') $('showHintToggle').checked = x.showFocusV5;
    document.querySelectorAll('.mode-card').forEach(c => c.classList.toggle('on', c.dataset.mode === 'quick'));
    document.querySelectorAll('.peq-fit-btn').forEach(b => b.classList.toggle('on', b.dataset.peqFit === state.peqFitMode));
    if ($('exportSrSelect')) $('exportSrSelect').value = String(state.exportSr);
    syncVolume(Math.round(state.volume * 100));
    setAutoLevelBtn();
  } catch (e) {}
}

// ---------- Toast ----------
let toastTimer;
function showToast(msg, tone='emerald') {
  const colors = { emerald:'#10B981', amber:'#F59E0B', indigo:'#6366F1', cyan:'#22D3EE' };
  $('toastMsg').textContent = msg;
  $('toastDot').style.background = colors[tone] || colors.emerald;
  const t = $('toast'); t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}
