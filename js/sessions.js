// ---------- Sessions Persistence & 64->240 Migration ----------
const finiteArr = (a, n) => Array.isArray(a) && a.length === n && a.every(v => typeof v === 'number' && Number.isFinite(v));
const validGridArr = a => finiteArr(a, LOG_GRID_N) || finiteArr(a, LEGACY_GRID_N);
function validSession(s) {
  return !!s && typeof s.id === 'string' && typeof s.name === 'string' &&
    (s.deltaCurve ? validGridArr(s.deltaCurve) : finiteArr(s.deltas, NB)) &&
    (s.deltas == null || finiteArr(s.deltas, NB)) &&
    (!s.frCurve || validGridArr(s.frCurve));
}
function validDistributions(rows){
  return Array.isArray(rows)&&rows.length===NB&&rows.every(row=>{
    if(!finiteArr(row,73)||row.some(v=>v<0))return false;
    const sum=row.reduce((a,b)=>a+b,0);
    return Number.isFinite(sum)&&sum>0;
  });
}
function normalizeSession(s) {
  const out = {...s,fine:fineOf(s)};
  if(!out.review || !Array.isArray(out.review.flags))out.review=null;
  if (out.deltaCurve) out.deltaCurve = PEQEngine.migrateCurve(out.deltaCurve);
  if (out.frCurve) out.frCurve = PEQEngine.migrateCurve(out.frCurve);
  out.confidence = out.confidence && Number.isFinite(out.confidence.sd) && Number.isFinite(out.confidence.quality)
    ? { estimate:out.confidence.estimate,reliability:out.confidence.reliability,sd:out.confidence.sd, quality:out.confidence.quality, maxSd:Number.isFinite(out.confidence.maxSd)?out.confidence.maxSd:null, coverage:Number.isFinite(out.confidence.coverage)?out.confidence.coverage:null, method:typeof out.confidence.method==='string'?out.confidence.method:'legacy' } : null;
  out.catchPassed = typeof out.catchPassed === 'boolean' ? out.catchPassed : null;
  out.posteriorStats = Array.isArray(out.posteriorStats) && out.posteriorStats.length === NB && out.posteriorStats.every(x => x && Number.isFinite(x.mean) && Number.isFinite(x.sd) && x.sd >= 0) ? out.posteriorStats.map(x => ({mean:x.mean, sd:x.sd})) : null;
  out.trialCount = Number.isFinite(out.trialCount) ? Math.max(0, Math.floor(out.trialCount)) : 0;
  out.bandTrialCounts = Array.isArray(out.bandTrialCounts) && out.bandTrialCounts.length === NB && out.bandTrialCounts.every(v => Number.isFinite(v) && v >= 0)
    ? out.bandTrialCounts.map(v => Math.floor(v)) : null;
  out.posteriorDistributions = validDistributions(out.posteriorDistributions)
    ? out.posteriorDistributions.map(a => a.map(Number)) : null;
  out.measurementRig = ['711','5128','other','unknown'].includes(out.measurementRig) ? out.measurementRig : 'unknown';
  out.sensitivityV5=Array.isArray(out.sensitivityV5)?out.sensitivityV5.filter(x=>x&&Number.isInteger(x.band)&&x.band>=0&&x.band<NB&&Number.isFinite(x.gain)&&typeof x.correct==='boolean').slice(0,120):null;
  out.testEngine = typeof out.testEngine === 'string' ? out.testEngine : 'legacy-v4.7';
  return out;
}
let unreadableStorage=false, pendingRaw=null;
function preserveRaw(){
  if(pendingRaw===null)return;
  const raw=pendingRaw, base=STORAGE_KEY+'_recovery';
  let key=base;
  for(let n=1;;n++){
    const previous=localStorage.getItem(key);
    if(previous===raw)break;
    if(previous===null){localStorage.setItem(key,raw);break}
    key=base+'_'+n;
  }
  pendingRaw=null;
  $('recoveryMessage').textContent='Sebahagian data sesi tidak dapat dibaca. Salinan asal disimpan pada peranti.';
}
function loadSessions() {
  let raw=null,parsed=null;
  unreadableStorage=false;pendingRaw=null;state.sessions=[];
  const alert=$('recoveryAlert');
  alert.hidden=true;
  try {raw=localStorage.getItem(STORAGE_KEY)}catch {unreadableStorage=true}
  try {parsed=JSON.parse(raw??'[]')}catch {}
  if(Array.isArray(parsed))for(const item of parsed){
    try {if(validSession(item))state.sessions.push(normalizeSession(item))}catch {}
  }
  if(unreadableStorage||!Array.isArray(parsed)||parsed.length!==state.sessions.length){
    alert.hidden=false;
    $('rawDownload').hidden=unreadableStorage;
    $('rawDownload').onclick=()=>downloadBlob(raw,'DeltaTune_Recovery.txt','text/plain');
    $('recoveryMessage').textContent='Data asal dilindungi. Simpanan dijeda sehingga salinan boleh dibuat.';
    pendingRaw=raw;
    try {preserveRaw()}catch {}
  }
  const first=state.sessions[0];
  state.compareMode=initialCompareMode(first);
  state.pendingDraft=isDraft(first)?first.id:null;
  state.selectedSessionIds=first&&!state.pendingDraft?[first.id]:[];
  invalidatePeqCache();
  updateHeaderSessionsBadge();
}
function persistSessions() {
  invalidatePeqCache();
  try {
    if(unreadableStorage)throw Error("Reload storage first");
    preserveRaw();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.sessions));
    state.storageDirty=false;
  } catch {
    state.storageDirty=true;
    showToast('Simpanan gagal. Eksport backup sebelum keluar.', 'amber');
  }
  $('storageAlert').hidden=!state.storageDirty;
  updateHeaderSessionsBadge();
  return !state.storageDirty;
}
function updateHeaderSessionsBadge() { $('headerSessionsCount').textContent = state.sessions.length; }

// ---------- Curve & Multi-IEM Logic ----------
function getSessionCurveAt(s, freq, intensity = 1, sr = 48000) {
  const useDirect = sr !== 48000 && Array.isArray(s.deltas) && s.deltas.length === NB;
  const d = (useDirect
    ? PEQEngine.evalBandsDb(freq, s.deltas, sr,sessionBands(s))+fineAt(freq,s.fine,sr)
    : (s.deltaCurve ? PEQEngine.evalGridAt(s.deltaCurve, freq) : PEQEngine.evalBandsDb(freq, s.deltas || zeros(), sr,sessionBands(s))+fineAt(freq,s.fine,sr))) * intensity;
  return (state.combineMode === 'target' && s.frCurve) ? PEQEngine.evalGridAt(s.frCurve, freq) + d : d;
}
const getSelectedSessions = () => state.sessions.filter(s => state.selectedSessionIds.includes(s.id));

function knownRig(r){return r==='5128'||r==='711'}
function getPersonalTargetSessions() {
  const sel=getSelectedSessions();
  if(state.combineMode==='target') {
    const fr=sel.filter(x=>Array.isArray(x.frCurve));
    if(!fr.length) return compatibleShelves(sel);
    // Never average known-different rigs. Use the newest selected FR rig group;
    // unknown legacy measurements remain isolated from declared 711/5128 groups.
    const anchor=fr[0].measurementRig || 'unknown';
    return knownRig(anchor) ? fr.filter(x=>x.measurementRig===anchor) : [fr[0]];
  }
  return compatibleShelves(sel);
}
function compatibleShelves(sel){return sel.filter(s=>sessionBands(s)===sessionBands(sel[0]))}
function getApreSessionWeight(s, freq) {
  // Frequency-local uncertainty is interpolated across the six tested psychoacoustic bands.
  const stats = Array.isArray(s.posteriorStats) && s.posteriorStats.length === NB && s.posteriorStats.every(x=>Number.isFinite(x?.sd)) ? s.posteriorStats : null;
  const bands = sessionBands(s);
  let sd = s.confidence && Number.isFinite(s.confidence.sd) ? s.confidence.sd : 1.25;
  if (stats) {
    if (freq <= bands[0].freq) sd = stats[0].sd;
    else if (freq >= bands[NB-1].freq) sd = stats[NB-1].sd;
    else {
      let j = 0; while (j < NB-1 && bands[j+1].freq < freq) j++;
      const t = (Math.log(freq) - Math.log(bands[j].freq)) / (Math.log(bands[j+1].freq) - Math.log(bands[j].freq));
      sd = stats[j].sd * (1-t) + stats[j+1].sd * t;
    }
  }
  if (!Number.isFinite(sd)) sd = 1.25;
  const quality = s.confidence && Number.isFinite(s.confidence.quality) ? Math.max(s.testEngine==='quick-precision-v6' ? .1:.5, Math.min(1, s.confidence.quality / 100)) : .75;
  const catchFactor = ['review-v8','evidence-92','evidence-93','evidence-10','evidence-11','evidence-6b1','evidence-6b2'].includes(s.confidence?.method)?1:s.catchPassed === false ? .75 : (s.catchPassed === true ? 1 : .9);
  const weight=i=>{
    const n=s.review?.weakBands?.[i];
    return 1/(1+.6*(Number.isFinite(n)?Math.max(0,Math.min(3,n)):0));
  };
  let j=0;while(j<NB-2&&bands[j+1].freq<freq)j++;
  const blend=Math.max(0,Math.min(1,Math.log(freq/bands[j].freq)/Math.log(bands[j+1].freq/bands[j].freq)));
  const local=weight(j)*(1-blend)+weight(j+1)*blend;
  return Math.max(.008, Math.min(4, local*quality * catchFactor / (sd * sd + 1.0)));
}
function getApreDiagnostics() {
  const selected=getSelectedSessions(), fr=selected.filter(s=>Array.isArray(s.frCurve));
  const compatible=getPersonalTargetSessions().filter(s=>Array.isArray(s.frCurve));
  const rigs=[...new Set(fr.map(s=>s.measurementRig || 'unknown'))];
  const unknown=compatible.some(s=>!knownRig(s.measurementRig));
  return {selected:selected.length,included:compatible.length,excluded:selected.length-compatible.length,
    incompatible:Math.max(0,fr.length-compatible.length),unknownRig:unknown,rigs,
    weighted:compatible.some(s=>Array.isArray(s.posteriorStats)),rigWarning:unknown||rigs.length>1};
}
function isExternalTargetRigCompatible() {
  if(!Array.isArray(state.externalTargetFr)) return false;
  const source=getPersonalTargetSessions().find(s=>Array.isArray(s.frCurve));
  const a=source?.measurementRig || 'unknown', b=state.externalTargetRig || 'unknown';
  return knownRig(a) && a===b;
}
function hasMultiTargetIem() {
  return state.combineMode==='target' && getPersonalTargetSessions().some(s=>Array.isArray(s.frCurve));
}
function getSelectedTargetSession() {
  if (state.targetIemId === '__external__' && Array.isArray(state.externalTargetFr) && isExternalTargetRigCompatible())
    return { id:'__external__', name:state.externalTargetName || 'IEM luaran', frCurve:state.externalTargetFr, frName:'External target FR', deltas:[] };
  const opts = getPersonalTargetSessions();
  if (!opts.length) return null;
  let chosen = opts.find(x => x.id === state.targetIemId);
  if (!chosen) { chosen = opts[0]; state.targetIemId = chosen.id; }
  return chosen;
}
function getPersonalTargetAt(freq, intensity = 1, sr = 48000) {
  const sel = getPersonalTargetSessions();
  if (!sel.length) return (PEQEngine.evalBandsDb(freq, state.deltas, sr)+fineAt(freq,state.fine,sr)) * intensity;
  if (state.combineMode !== 'target') return sel.reduce((sum, x) => sum + getSessionCurveAt(x, freq, intensity, sr), 0) / sel.length;
  return pooledTarget(sel,freq,intensity,sr);
}
// Identical FR grids share a vote. Within each grid, use local precision weights.
const gridKeys=new WeakMap();
function frKey(s){
 if(!s.frCurve)return s.id;
 if(!gridKeys.has(s.frCurve))gridKeys.set(s.frCurve,JSON.stringify(s.frCurve));
 return gridKeys.get(s.frCurve);
}
function frGroups(sessions){
 const groups=new Map();
 for(const s of sessions){const k=frKey(s);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(s)}
 return [...groups.values()];
}
function pooledTarget(sel,f,intensity=1,sr=48000){
 let num=0,den=0;
 for(const group of frGroups(sel)){
   let value=0,wSum=0;
   for(const s of group){
     const w=getApreSessionWeight(s,f);
     value+=w*getSessionCurveAt(s,f,intensity,sr);wSum+=w;
   }
   num+=value/group.length;den+=wSum/group.length;
 }
 return den?num/den:0;
}
function transferSources(){
 if(state.combineMode!=='target')return [];
 return getPersonalTargetSessions().filter(s=>s.frCurve && knownRig(s.measurementRig));
}
function targetCsv(){
 const src=transferSources(); if(!src.length)return '';
 const at=f=>pooledTarget(src,f,state.intensity,48000);
 const ref=at(1000);
 return ['frequency,raw', ...[...LOG_FREQS,1000].sort((a,b)=>a-b).map(f=>f.toFixed(2)+','+(at(f)-ref).toFixed(3))].join('\n');
}
$('personalCsv').onclick=()=>{
 const csv=targetCsv(); if(!csv)return;
 downloadBlob(csv,'DeltaTune_Target_'+transferSources()[0].measurementRig+'_'+Math.round(100*state.intensity)+'pct.csv','text/csv');
};
function renderTransfer(){
 const src=transferSources(), groups=frGroups(src);
 $('personalCsv').disabled=!src.length;
 $('targetSummary').textContent=src.length?
  [src[0].measurementRig+' · '+groups.length+' FR berbeza · '+src.length+' sesi · intensiti '+Math.round(state.intensity*100)+'%.',
  groups.length===1?'Target awal daripada satu FR.':'Sesi dengan FR seiras berkongsi pemberat.',
  'CSV dirujuk kepada 0 dB pada 1 kHz. Tiada notch atau EQ IEM sasaran. Gunakan sebagai target dengan FR daripada rig yang sama.',
  src.some(s=>s.review?.flags?.length)?'Ada sesi yang perlu disemak. Lihat Ringkasan sebelum guna target.':'',
  src.some(s=>!s.bandTrialCounts?.every(n=>n>=2))?'Ada sesi dengan liputan ujian terhad atau tidak diketahui.':''].join(' '):
  'Pilih Target peribadi dan sesi dengan FR mentah. Sahkan rig 711 atau 5128 pada kad sesi. Delta sahaja tidak cukup untuk memindahkan target.';
 const box=$('holdRows');box.replaceChildren();
 $('holdInfo').textContent=groups.length<2?'Perlu sekurang-kurangnya dua FR berbeza daripada rig yang sama.':'Ralat bentuk dalam dB selepas diselaraskan pada 1 kHz. Semak bahawa setiap FR mewakili model berbeza. Julat tinggi lebih mudah berubah mengikut pemasangan.';
 for(const g of groups.filter(g=>g.length>1)){
   const fs=LOG_FREQS.filter(f=>f>=25&&f<=12000);
   const curves=g.map(s=>{const at=f=>getSessionCurveAt(s,f,state.intensity);const ref=at(1000);return fs.map(f=>at(f)-ref)});
   let sum=0;
   fs.forEach((f,i)=>{const avg=curves.reduce((a,c)=>a+c[i],0)/g.length;for(const c of curves)sum+=(c[i]-avg)**2});
   const rms=Math.sqrt(2*sum/((g.length-1)*fs.length));
   box.append(uiElement('p','',g[0].name+' · '+g.length+' sesi FR sama · perbezaan RMS antara ulangan '+rms.toFixed(2)+' dB (25 Hz–12 kHz, rujukan 1 kHz). Gunakan sesi bebas, bukan salinan.'));
 }
 if(groups.length<2)return;
 for(const group of groups){
   const others=groups.filter(g=>g!==group).flat();
   const diff=f=>pooledTarget(group,f,state.intensity)-pooledTarget(others,f,state.intensity);
   const ref=diff(1000);
   const rms=(lo,hi)=>{
     const fs=LOG_FREQS.filter(f=>f>=lo&&f<hi);
     return Math.sqrt(fs.reduce((a,f)=>a+(diff(f)-ref)**2,0)/fs.length).toFixed(2);
   };
   const line=document.createElement('p');line.style.cssText='padding:9px 0;border-top:1px solid #334155';
   const title=document.createElement('strong');title.textContent=group[0].name+' · '+group.length+' sesi';
   line.append(title,document.createElement('br'),'25–200 Hz · '+rms(25,200)+' dB  /  200 Hz–5 kHz · '+rms(200,5000)+' dB  /  5–12 kHz · '+rms(5000,12000)+' dB');
   box.append(line);
 }
}

// Consistent intensity: PersonalTarget(f, intensity) - FR_target(f) matches graph 100%
function getMultiIemEqAt(freq, includeNotches = true, sr = 48000) {
  if (!hasMultiTargetIem()) return null;
  const targetIem = getSelectedTargetSession(); if (!targetIem) return null;
  const target = getPersonalTargetAt(freq, state.intensity, sr);
  const base = PEQEngine.evalGridAt(targetIem.frCurve, freq);
  return (target - base) + (includeNotches ? evalNotchesDb(freq, sr) : 0);
}
function getActiveCurveAt(freq, sr = 48000) {
  if(!hasMultiTargetIem())return PEQEngine.evalFiltersDb(freq,getActiveEqFilters(sr),sr)+evalNotchesDb(freq,sr);
  // Display only the remaining session cut. Keep the shared target and solver input unchanged.
  return getPersonalTargetAt(freq,state.intensity,sr)+PEQEngine.evalFiltersDb(freq,targetPeaks(sr),sr);
}

// Always returns the user's averaged personal delta gains (never IEM-to-IEM correction)
function getPersonalDeltaGains(intensity = state.intensity) {
  const sel = getPersonalTargetSessions();
  if (!sel.length) return state.deltas.map(v => v * intensity);
  return BANDS.map((b, i) => {
    const avg = sel.reduce((sum, s) => {
      if (Array.isArray(s.deltas) && s.deltas.length === NB) return sum + s.deltas[i];
      if (s.deltaCurve) return sum + PEQEngine.evalGridAt(s.deltaCurve, b.freq);
      return sum;
    }, 0) / sel.length;
    return avg * intensity;
  });
}

// Memoized non-linear PEQ fit for Multi-IEM mode
let peqFitCache = { key:'', result:null };
function invalidatePeqCache() { peqFitCache = { key:'', result:null }; }
function curveFingerprint(curve, name = '') {
  if (!Array.isArray(curve)) return 'none';
  const n = curve.length;
  const indices = n > 1 ? [0, Math.floor((n - 1) * 0.1), Math.floor((n - 1) * 0.25), Math.floor((n - 1) * 0.5), Math.floor((n - 1) * 0.75), Math.floor((n - 1) * 0.9), n - 1] : [0];
  const samples = indices.filter((v, i, a) => v < n && a.indexOf(v) === i).map(i => Number.isFinite(curve[i]) ? Math.round(curve[i] * 1000) / 1000 : 'x');
  return `${n}:${name || ''}:${samples.join(',')}`;
}
function sessionFitFingerprint(s) {
  return [s.id,s.subHz, (s.deltas || []).map(v => Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 'x').join(','),
    curveFingerprint(s.frCurve, s.frName), curveFingerprint(s.deltaCurve),JSON.stringify([s.posteriorStats,s.confidence,s.catchPassed])].join('~');
}
function getMultiIemFit(sr = 48000) {
  if (!hasMultiTargetIem()) return null;
  const targetIem = getSelectedTargetSession(); if (!targetIem) return null;
  const pts = getPersonalTargetSessions();
  const key = [
    state.peqFitMode, targetIem.measurementRig, sr, state.intensity.toFixed(3), targetIem.id,
    curveFingerprint(targetIem.frCurve, targetIem.frName),
    pts.map(sessionFitFingerprint).join('|')
  ].join('#');
  if (peqFitCache.key === key && peqFitCache.result) return peqFitCache.result;
  const result = PEQEngine.fitNonLinearPEQ(
    f => getPersonalTargetAt(f, state.intensity, sr) - PEQEngine.evalGridAt(targetIem.frCurve, f),
    { mode: state.peqFitMode, sr, bands:sessionBands(targetIem),
      transfer5128:targetIem.measurementRig==='5128'&&pts.some(s=>s.id!==targetIem.id) }
  );
  peqFitCache = { key, result };
  return result;
}

// Returns array of {type, freq, gain, q} for live Step 3 playback or APO export
function getActiveEqFilters(sr = 48000) {
  if(state.step===3&&!getSelectedSessions().length)return [];
  if (hasMultiTargetIem()) {
    const fit = getMultiIemFit(sr);
    if (fit) return fit.filters;
  }
  const gains = getPersonalDeltaGains(state.intensity);
  const ext=combinedFine(state.intensity);
  return [...sessionBands(getPersonalTargetSessions()[0]).map((b,i)=>({type:b.type,freq:b.freq,gain:gains[i],q:b.q})),...DETAIL.map((b,i)=>({...b,gain:ext[i]})).filter(f=>f.gain!==0)];
}

const NORM_FREQS = Array.from({length:241}, (_,i) => 20 * Math.pow(1000, i / 240));
function getNormOffset(sr = state.exportSr || 48000) {
  if (!state.normalizePeak) return 0;
  const fs = [...NORM_FREQS, ...getActiveNotches().map(n => n.freq)];
  return -Math.max(...fs.map(f => getActiveCurveAt(f, sr)));
}
