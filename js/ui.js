function updateNotchDestination(){
 const dest=hasMultiTargetIem()?getSelectedTargetSession():null;
 const key=dest?dest.id+'|'+frKey(dest):'delta|'+state.selectedSessionIds.join('|');
 if(lastDestination!==key){
    state.includeNotches=false;
    $('includeNotchesToggle').checked=false;
 }
 lastDestination=key;
}
function renderResults({ skipNotchList = false, skipSessionsList = false } = {}) {
  syncResultsView();updateNotchDestination();
  $('refineMoreBtn').hidden=getSelectedSessions().some(s=>s.testEngine==='slider-1');
  // Always detect Sound Signature from user's personal Delta preference, never from IEM correction
  const draftView=!getSelectedSessions().length||getSelectedSessions().some(isDraft);
  signature.firstElementChild.hidden=draftView;
  const sig = detectSignature(getPersonalDeltaGains(state.intensity));
  $('signatureTitle').textContent = sig.title;
  $('signatureDesc').textContent = sig.desc;

  // Session-scoped confidence & fatigue warning
  const sensBox=$('sensitivityResultsV5'), selectedSens=getSelectedSessions();
  const evidence=selectedSens.length===1?selectedSens[0].sensitivityV5:
    (transferSources().length===selectedSens.length && frGroups(selectedSens).length===1?selectedSens.flatMap(s=>s.sensitivityV5||[]):null);
  sensBox.hidden=!Array.isArray(evidence)||!evidence.length;sensBox.style.display=sensBox.hidden?'none':'';
  if(!sensBox.hidden){sensBox.replaceChildren();const h=document.createElement('p');h.textContent='Saringan A/B/C · Peluang meneka betul ialah 1 dalam 3. Satu percubaan tidak menentukan ambang pendengaran atau tahap sensitiviti. Bandingkan keputusan selepas mengulang ujian.';sensBox.append(h);
    BANDS.forEach((b,i)=>{
      const a=evidence.filter(x=>x.band===i);
      const parts=[1.5,3,4.5,6].map(g=>{
        const xs=a.filter(x=>!x.skip&&!x.weak && x.gain===g);
        return xs.length?xs.filter(x=>x.correct).length+'/'+xs.length+' betul pada '+g+' dB':'';
      }).filter(Boolean);
      if(a.some(x=>x.skip))parts.push(a.filter(x=>x.skip).length+" kali tak dapat bezakan");
      if(a.some(x=>x.weak))parts.push('klip lemah diketepikan');
      sensBox.append(uiElement('p','',b.name+' · '+(parts.join(' · ')||'belum diuji')));
    });}
  report9.textContent=selectedSens.length===1?Object.entries(selectedSens[0].precision9||{}).map(([f,x])=>f+' Hz · '+(Number.isFinite(x?.db)?x.db.toFixed(1)+' dB':'Belum stabil')+' ('+Math.round(x.volume*100)+'%)').join(' / '):'';
  renderReview();
  let note=$('peakNote');if(!note){note=uiElement('p','');note.id='peakNote';sensBox.after(note)}
  note.textContent=targetPeaks().map(p=>'Notch sesi · '+p.freq+' Hz · '+p.gain+' dB · Q '+p.q).join(' / ');
  const sel = getPersonalTargetSessions(), cb = $('confidenceBadge'), catchNote = $('catchQualityNote');
  let conf = null, showFatigue = false;
  if (sel.length === 1) {
    conf = sel[0].confidence || null;
    showFatigue = sel[0].catchPassed === false;
  } else if (sel.length > 1) {
    const withConf = sel.filter(s => s.confidence);
    if (withConf.length) {
      conf = {
        sd: withConf.reduce((a, s) => a + s.confidence.sd, 0) / withConf.length,
        quality: Math.round(withConf.reduce((a, s) => a + s.confidence.quality, 0) / withConf.length),
      };
    }
    showFatigue = sel.some(s => s.catchPassed === false);
  } else {
    conf = calcConfidenceScore();
    showFatigue = state.catchPassed === false;
  }
  const consistent=conf?.quality>=75&&!sel.some(needsReview);
  if (conf&&!draftView) { cb.textContent = consistent?'Konsisten':'Perlu semakan';cb.style.color=consistent?'var(--mint)':'#ffce84';cb.style.background=consistent?'#113634':'#382910'; cb.classList.remove('hidden'); }
  else cb.classList.add('hidden');
  catchNote.classList.toggle('hidden', !showFatigue || sel.some(x=>x.review));

  if (!skipNotchList) renderNotchList();
  renderSessionsPanel(skipSessionsList);
  renderTransfer();targetBox.hidden=!transferSources().length;
  renderBandChips();
  drawTargetGraph();

  const multi = hasMultiTargetIem(), ti = multi ? getSelectedTargetSession() : null;
  if ($('csvExportTabBtn')) $('csvExportTabBtn').textContent = multi ? 'CSV EQ Sasaran' : 'CSV Delta';
  $('exportPreview').value = buildExportText();
  $('exportTargetNote').textContent = ti
    ? `Graf: Personal Target purata vs Fitted PEQ. Pratonton & eksport EQ untuk ${ti.name} (${state.peqFitMode === 'auto10' ? 'AutoEQ 10-jalur LM' : '6-jalur LM'}). Wavelet kekal 127 jalur dengan had puncak ≤ 0 dB.`
    : 'Tanpa FR aktif, CSV mengandungi perubahan EQ relatif sahaja.';
  applyCurrentEQ();
}

function setCompare(mode) {
  state.compareMode = mode;
  $('compareTargetBtn').className = 'touch-target px-4 py-2 rounded-lg text-xs font-semibold seg ' + (mode === 'target' ? 'on-green' : '');
  $('compareFlatBtn').className = 'touch-target px-4 py-2 rounded-lg text-xs font-semibold seg ' + (mode === 'flat' ? 'on-slate' : '');
  setActiveSide(mode === 'target' ? 'A' : 'B', true);
}

// ---------- Meters ----------
function resetMeters() {
  const mc = $('setupMeterCanvas'); if (mc) mc.getContext('2d').clearRect(0, 0, mc.width, mc.height);
  ['barsA','barsB'].forEach(id => Array.from($(id).children).forEach(b => { b.style.height = '18%'; b.style.opacity = '.25'; }));
}
function startMeters() {
  if (meterRaf) return;
  const data = new Uint8Array(analyser.frequencyBinCount);
  const draw = () => {
    if (!state.isPlaying) { meterRaf = null; return; }
    if(state.step===2){accumulateDwell();playPass();
      if(state.source==='file'&&state.currentTrial?.clip9&&playing9){
       const clip=state.currentTrial.clip9,len=clip.end-clip.start;
       const elapsed=Math.floor((audioCtx.currentTime-playing9.time)%len);
       const label=(clip.extra?'Lagu lain · ':'Auto-Clip · ')+fmtTime(clip.start)+' · '+fmtTime(elapsed)+' / '+fmtTime(len)+(state.currentTrial.overlap9?' · petikan dikongsi':weakBand(state.currentTrial.bandIdx,state.currentTrial)?' · bukti terhad':'');
       if($('activeClipBadge').textContent!==label)$('activeClipBadge').textContent=label;
      }
    }
    else if(state.step===1){
      analyser.getByteFrequencyData(data);
      const mc=$('setupMeterCanvas'),ctx=mc.getContext('2d'),bw=mc.width/24;
      ctx.clearRect(0,0,mc.width,mc.height);
      for(let i=0;i<24;i++){const bh=Math.max(2,data[i*2]/255*mc.height);ctx.fillStyle=i<8?'#22D3EE':'#6366F1';ctx.fillRect(i*bw+1,mc.height-bh,bw-2,bh)}
    }
    meterRaf = requestAnimationFrame(draw);
  };
  draw();
}

// ---------- Navigation ----------
function goToStep(n) {
  endSeal();
  if(state.cross&&n!==2)closeCross();
  if(state.step===2 && n!==2 && state.testActive){stopAudio();resetListening();state.hasUnsavedTestRun=false}
  state.step = n;
  if(n===1){
   $('resume9').hidden=!state.testActive;refreshSetup();
  }
  if(n===3)showPane(0);
  if (n !== 1 && state.previewBandIdx !== null) { state.previewBandIdx = null; if (state.bandClips) renderClipPreview(); }
  [1,2,3].forEach(i => $(`step-${i}`).classList.toggle('hidden', i !== n));
  if(n===2 && state.testActive){state.hasUnsavedTestRun=!state.cross;state.autoLevel=true;setAutoLevelBtn();if(state.passOrder?.length)state.activeSide='A'}
  if (n !== 2) stopAutoSwitch();
  if (n !== 3 && state.probe.playing) stopProbe();
  document.querySelectorAll('.stepper-btn').forEach(btn => {
    const on = parseInt(btn.dataset.goto) === n, badge = btn.querySelector('.step-badge');
    btn.className = 'stepper-btn px-3.5 py-1.5 rounded-full text-xs font-medium transition flex items-center gap-1.5 ' + (on ? 'bg-indigo-500/20 text-white' : 'text-dt-muted hover:text-white');
    badge.className = 'step-badge w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center ' + (on ? 'bg-dt-indigo text-white' : 'bg-slate-800 text-slate-300');
    if (on) btn.setAttribute('aria-current', 'step'); else btn.removeAttribute('aria-current');
  });
  document.querySelectorAll('.mobile-step').forEach(el => {
    const on = parseInt(el.dataset.mstep) === n;
    if(on)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');
    el.className = 'mobile-step px-3 py-1 rounded-full transition ' + (on ? 'font-semibold bg-cyan-500/15 text-dt-cyan border border-cyan-500/30' : 'font-medium text-dt-muted');
  });
  window.scrollTo({ top:0, behavior:'smooth' });
  if (n === 3) {
    renderResults();
    setCompare(state.compareMode);
    syncFileClipIfNeeded();
    requestAnimationFrame(() => drawTargetGraph());
  } else if (n === 2) {
    applyCurrentEQ(); setActiveSide(state.activeSide, true); updateRoundUI(); updateAutoClipUI(); syncFileClipIfNeeded();
  } else {
    applyCurrentEQ(); syncFileClipIfNeeded();
  }
}
function navigate(n) {
  if(n===2&&state.testActive&&!state.cross&&state.step!==2){
    if(!state.refining&&(state.runName!==$('iemNameInput').value.trim()||state.runFr!==state.setupFrPoints||state.runRig!==$('setupFrRig').value))return showToast('Maklumat IEM berubah. Pulihkan tetapan asal atau mula ujian baharu.','amber');
    goToStep(2);startAudio();return
  }
  if(state.cross && n===2)return;
  if (n === 2 && !state.testActive) {
    if (state.source === 'file' && !state.customBuffer) { showToast('Muat naik fail audio dahulu, atau pilih sumber lain.', 'amber'); return; }
    startBlindTest(false); return;
  }
  goToStep(n);
}

// ---------- Source / File ----------
function selectSource(src) {
  if(state.testActive&&state.source!==src){showToast('Kekalkan sumber semasa ujian.','amber');return}
  if(state.cross){showToast('Keluar daripada semakan untuk menukar sumber.','amber');return}
  if (src !== 'file' && state.previewBandIdx !== null) {
    state.previewBandIdx = null;
    if (state.bandClips) renderClipPreview();
  }
  if (src === 'file' && !state.customBuffer && state.step !== 1) {
    showToast('Muat naik lagu di Langkah 1 dahulu.', 'amber'); return;
  }
  if(state.step===2 && state.source!==src){resetListening();setActiveSide('A',true);updateDwellUI()}
  $('sourceNote').textContent=({pink:'Bunyi sekata untuk mendengar perubahan halus.',beat:'Fokus pada hentakan dram dan bes.',synth:'Kord lembut untuk membandingkan tona.',file:'Auto-Clip memilih petikan lagu mengikut julat.'})[src];
  document.querySelectorAll('.src-card').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.source===src)));
  state.source = src; refreshSetup();saveUiSettings(); if(state.step===2 && state.currentTrial)updateRoundUI();
  document.querySelectorAll('.src-card').forEach(c => c.classList.toggle('on', c.dataset.source === src));
  document.querySelectorAll('.quick-src-btn').forEach(b => {
    const on = b.dataset.quickSrc === src;
    b.className = 'quick-src-btn px-2 py-1.5 rounded-lg text-[11px] font-medium border transition ' +
      (on ? 'border-dt-cyan bg-dt-cyan/10 text-dt-cyan' : 'border-dt-border bg-dt-bg text-dt-muted hover:text-white');
  });
  $('uploadDropzone').classList.toggle('hidden', src !== 'file');
  if (src === 'file' && state.songEnvelope) requestAnimationFrame(drawClipTimeline);
  updateAutoClipUI();
  if (state.isPlaying) startAudio();
}

let analysisToken = 0;
function audioActivity(buf){
    let active=0;const activity=new Uint32Array(Math.ceil(buf.duration*10)+1);
    for(let j=0;j<buf.length;j+=1024){
      let hit=false,at=j;
      for(let c=0;c<Math.min(2,buf.numberOfChannels)&&!hit;c++){
       const samples=buf.getChannelData(c);for(let k=j;k<j+1024;k+=4)if(Math.abs(samples[k])>.0001){hit=true;at=k;break}
      }
      if(hit){active+=Math.min(1024,buf.length-j);activity[1+Math.floor(10*at/buf.sampleRate)]=1}
    }
    for(let j=1;j<activity.length;j++)activity[j]+=activity[j-1];
    return {active,activity};
}
// The reserved song must have a usable six-second validation passage.
function extraStart(buf,preferred){
  const {activity,active}=audioActivity(buf),sr=buf.sampleRate;
  if(active<6*sr)throw Error('short');
  const last=Math.floor((buf.length-8*sr)*10/sr);
  const score=j=>activity[j+60]-activity[j];
  let best=Math.max(0,Math.min(last,Math.round(preferred*10)));
  if(score(best)<51){
    for(let j=0;j<=last;j++)if(score(j)>score(best))best=j;
    if(score(best)<51)throw Error('silent');
  }
  return Math.round(best*sr/10);
}
async function handleAudioFile(file) {
  if (!file) return;
  const isAudio = file.type.startsWith('audio/') || /\.(mp3|wav|flac|ogg|m4a|aac|opus)$/i.test(file.name);
  if (!isAudio) { showToast('Sila pilih fail audio.', 'amber'); return; }
  if(state.testActive&&file&&!confirm('Tukar lagu dan batalkan ujian yang belum selesai?'))return;
  if(file&&state.testActive){state.testActive=false;resume9.hidden=true}
  cancelExtraLoad();
  cancelClipAnalysis?.();
  const token = ++analysisToken;state.analyzing=true;refreshSetup();
  if(state.isPlaying)stopAudio();state.customBuffer=null;state.bandClips=null;state.qualityGrid=null;
  renderClipPreview();
  $('fileNameDisplay').textContent = file.name;
  $('fileClipSummary').textContent = 'Membaca fail audio...';
  try {
    ensureAudio();
    const bytes=await file.arrayBuffer(),key=await trackKey(file,bytes);
    if(token!==analysisToken)return;
    const buf = await audioCtx.decodeAudioData(bytes);
    if (token !== analysisToken) return;
    if(buf.duration<6.1)throw Error('short');
    const {active,activity}=audioActivity(buf);state.activity9=activity;
    if(active<buf.sampleRate*6)throw Error('short');
    state.mainFileKey=key;
    state.extraTracks=state.extraTracks.filter(t=>t.key!==key);
    if(state.finalTrackKey===key)state.finalTrackKey=null;
    state.trackSerial=(state.trackSerial||0)+1;state.customBuffer = buf;
    state.bandClips = null; state.bandClipAlts = null; state.bandAltIdx = zeros();
    state.chorusClip = null; state.songSpecWeights = null; state.clipSpec = null;
    state.tempoInfo = null; state.previewBandIdx = null; state.songEnvelope = null; state.sectionBounds = [];
    loopCache.clear();
    renderClipPreview(); updateAutoClipUI();
    const analysis = await analyzeSongClips(buf,
      p => { if (token === analysisToken) $('fileClipSummary').textContent = `Menganalisis struktur & spektrum... ${Math.round(p * 100)}%`; },
      () => token !== analysisToken);
    if (token !== analysisToken || !analysis) return;
    state.bandClipAlts = analysis.bandClipAlts; state.bandAltIdx = zeros();
    state.bandClips = analysis.bandClips; state.chorusClip = analysis.chorusClip;state.hold8=analysis.hold;state.pool9=analysis.pool9||[];state.qualityGrid=analysis.qualityGrid;
    state.songSpecWeights = analysis.songSpecWeights; state.clipSpec = analysis.clipSpec;
    state.tempoInfo = analysis.tempo; state.songEnvelope = analysis.envelope; state.sectionBounds = analysis.sectionBounds;
    const t = analysis.tempo;
    const beatTxt = t ? `${Math.round(t.bpm)} BPM (${t.beatsPerBar || 4}/4) • gelung ${t.bars} bar` : 'bebas tempo • ikut frasa struktur';
    $('fileClipSummary').textContent = `Auto-Clip Pintar sedia (${fmtTime(buf.duration)}) • ${beatTxt} • Korus: ${fmtTime(analysis.chorusClip.start)}–${fmtTime(analysis.chorusClip.end)}`;
    renderClipPreview(); updateAutoClipUI();
    showToast(`Lagu & 6 Auto-Clip pintar siap: ${file.name}`);
    if (state.isPlaying && state.source === 'file') startAudio();
  } catch (e) {
    if (token !== analysisToken) return;
    state.customBuffer=null;
    $('fileClipSummary').textContent=e.message==='short'?'Pilih lagu dengan sekurang-kurangnya 6 saat audio aktif.':'Gagal membaca fail audio.';
    showToast($('fileClipSummary').textContent,'amber');
  }finally{if(token===analysisToken)state.analyzing=false;refreshSetup()}
}

// ---------- Event Wiring ----------
$('logoHomeBtn').addEventListener('click', () => goToStep(1));
document.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => navigate(parseInt(b.dataset.goto))));
$('headerSessionsBtn').addEventListener('click', () => {goToStep(3);showPane(1)});

const popover = $('audioPopover');
$('audioPopoverBtn').addEventListener('click', e => {
  e.stopPropagation();
  const hidden = popover.classList.toggle('hidden');
  $('audioPopoverBtn').setAttribute('aria-expanded', !hidden);
});
document.addEventListener('click', () => { popover.classList.add('hidden'); $('audioPopoverBtn').setAttribute('aria-expanded', 'false'); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { popover.classList.add('hidden'); $('audioPopoverBtn').setAttribute('aria-expanded', 'false'); } });
popover.addEventListener('click', e => e.stopPropagation());

['popoverPlayBtn','setupTestSoundBtn','arenaPlayBtn'].forEach(id => $(id).addEventListener('click', togglePlay));
$('setupVolSlider').addEventListener('input', e => syncVolume(parseInt(e.target.value)));
$('popoverVolSlider').addEventListener('input', e => syncVolume(parseInt(e.target.value)));

document.querySelectorAll('.src-card').forEach(c => c.addEventListener('click', () => selectSource(c.dataset.source)));
document.querySelectorAll('.quick-src-btn').forEach(b => b.addEventListener('click', () => selectSource(b.dataset.quickSrc)));

$('fileInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; handleAudioFile(f); });
const dz = $('uploadDropzone');
dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('border-dt-cyan'); });
dz.addEventListener('dragleave', () => dz.classList.remove('border-dt-cyan'));
dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('border-dt-cyan'); handleAudioFile(e.dataTransfer.files[0]); });

document.querySelectorAll('.mode-card').forEach(m => m.addEventListener('click', () => {
  state.mode = 'quick'; saveUiSettings();
  document.querySelectorAll('.mode-card').forEach(c => c.classList.toggle('on', c.dataset.mode === 'quick'));
}));

$('startTestBtn').addEventListener('click', () => {
  if (state.source === 'file' && !state.customBuffer) { showToast('Muat naik fail audio dahulu, atau pilih sumber lain.', 'amber'); return; }
  if(state.testActive&&!confirm('Buang ujian belum selesai dan mula semula?'))return;
  startBlindTest(false);
});

// Step 1 FR import (fixed: always reset e.target.value so re-importing edited same-name file works)
// Each input owns its pending read. Clearing or replacing it cancels older results.
const frReads={setup:0,replace:0,external:0};
async function readFr(file,key){
  const job=++frReads[key];
  try{
    const raw=await file.text();
    return job===frReads[key]?raw:null;
  }catch{
    if(job===frReads[key])showToast('Fail FR tidak dapat dibaca.','amber');
    return null;
  }
}
$('setupFrInput').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const text=await readFr(file,'setup');if(text===null)return;
  const pts = PEQEngine.parseFrText(text);
  if (!pts) {
    showToast(PEQEngine.isLikelyEqPreset(text) ? 'Fail ini kelihatan seperti preset EQ (GraphicEQ/Filter). Import data pengukuran FR IEM dalam format frequency, dB — bukan preset EQ.' : 'Format FR tidak sah. Sila gunakan data pengukuran frequency, dB.', 'amber');
    return;
  }
  state.setupFrPoints = pts; state.setupFrName = file.name;
  $('setupFrStatus').textContent = `FR dimuat (240 titik): ${file.name}`;
  $('clearSetupFrBtn').classList.remove('hidden');
  showToast(`FR dimuat & dilicinkan: ${file.name}`);
});
$('clearSetupFrBtn').addEventListener('click', () => {
  frReads.setup++;state.setupFrPoints = null; state.setupFrName = '';
  $('setupFrInput').value = '';
  $('setupFrStatus').textContent = 'Tiada fail — disimpan sebagai Delta Sahaja';
  $('clearSetupFrBtn').classList.add('hidden');
});

// Step 2
$('auditionCardC').addEventListener('click',()=>{if(isSensitivityTrial()){if(!state.isPlaying)startAudio();setActiveSide('C');}});
$('unsureV5').addEventListener('click',()=>{if(state.step!==2)return;state.uncertainV5=(state.uncertainV5||0)+1;resetListening();setActiveSide('A',true);startAudio();updateDwellUI();showToast('Tiada jawapan direkod. Cuba dengar sekali lagi atau undo.', 'amber');});
document.addEventListener('visibilitychange',()=>{if(state.step===2){resetListening();if(document.hidden)stopAudio();updateDwellUI();}});
$('auditionCardA').addEventListener('click', () => { if (!state.isPlaying) startAudio(); setActiveSide('A'); });
$('auditionCardB').addEventListener('click', () => { if (!state.isPlaying) startAudio(); setActiveSide('B'); });
$('chooseABtn').addEventListener('click', () => submitChoice('A'));
$('chooseTieBtn').addEventListener('click', () => submitChoice(isSensitivityTrial()?'C':'TIE'));
$('chooseBBtn').addEventListener('click', () => submitChoice('B'));
$('undoRoundBtn').addEventListener('click', undoRound);
$('finishEarlyBtn').addEventListener('click', () => {
  if(state.cross){goToStep(3);showPane(2,true);return}
  if (!state.indivTrials) { showToast('Lengkapkan saringan dan sekurang-kurangnya satu ujian preference dahulu.', 'amber'); return; }
  if(state.hybrid&&!state.mix){state.phase='mix';prepareRound();return}
  finishTest();
});
$('showHintToggle').addEventListener('change', () => { saveUiSettings(); updateRoundUI(); });
$('autoToggleBtn').addEventListener('click', toggleAutoSwitch);
$('autoLevelBtn').addEventListener('click', () => { if(isSensitivityTrial())return;resetListening();state.autoLevel = !state.autoLevel; saveUiSettings(); setAutoLevelBtn(); applyCurrentEQ(); });
$('autoClipBtn').addEventListener('click', () => {
  if(isSensitivityTrial())return;resetListening();setActiveSide('A',true);state.autoClip = !state.autoClip; saveUiSettings();
  updateAutoClipUI(); syncFileClipIfNeeded();applyCurrentEQ();updateDwellUI();
  showToast(state.autoClip ? 'Auto-Clip aktif (ikut julat ujian).' : 'Auto-Clip dimatikan (lagu penuh).', 'cyan');
});
$('newbieGuideToggle').addEventListener('click', () => {
  const hidden = $('newbieGuideBody').classList.toggle('hidden');
  $('newbieGuideChevron').style.transform = hidden ? '' : 'rotate(180deg)';
  $('newbieGuideToggle').setAttribute('aria-expanded', !hidden);
});

// Step 3
$('compareTargetBtn').addEventListener('click', () => { setCompare('target'); if (!state.isPlaying) startAudio(); });
$('compareFlatBtn').addEventListener('click', () => { setCompare('flat'); if (!state.isPlaying) startAudio(); });
let intensityRenderTimer = null;
function renderIntensityChange() {
  renderResults({ skipNotchList:true, skipSessionsList:true });
}
$('intensitySlider').addEventListener('input', e => {
  const v = parseInt(e.target.value);
  state.intensity = v / 100;
  $('intensityVal').textContent = v + '%';
  clearTimeout(intensityRenderTimer);
  intensityRenderTimer = setTimeout(() => { intensityRenderTimer = null; renderIntensityChange(); }, 90);
});
$('intensitySlider').addEventListener('change', () => {
  clearTimeout(intensityRenderTimer); intensityRenderTimer = null;
  renderResults();
});
$('normalizeToggle').addEventListener('change', e => { state.normalizePeak = e.target.checked; renderResults(); });
$('showIndividualToggle').addEventListener('change', e => { state.showIndividualCurves = e.target.checked; drawTargetGraph(); });
$('refineMoreBtn').addEventListener('click', () => {
  if (state.source === 'file' && !state.customBuffer) { showToast('Muat naik fail audio dahulu, atau pilih sumber lain.', 'amber'); return; }
  if(state.testActive)return showToast('Selesaikan ujian aktif dahulu.','amber');
  const sel = getSelectedSessions();
  if(sel.length!==1){showToast('Pilih satu sesi IEM untuk diperhalusi.','amber');return}
  if(sel[0].testEngine==='slider-1')return showToast('Gunakan pelarasan pada graf untuk profil slider.','amber');
  if(isDraft(sel[0]))return recheckDraft(sel[0].id);
  state.lastSavedSessionId=sel[0].id;
  startBlindTest(true);
});
function recheckDraft(id){
  const s=state.sessions.find(x=>x.id===id);
  if(!isDraft(s)||s.archived||s.testEngine==='slider-1'||state.testActive)return showToast('Semak sesi aktif dahulu.','amber');
  if(state.source==='file'&&(!state.customBuffer||state.analyzing||state.loadingExtra)){
    goToStep(1);return showToast('Sediakan lagu dahulu, kemudian buka semula tab Sesi.','amber');
  }
  if(!confirm('Semak semula draf dalam sehingga 17 pusingan? Kekalkan IEM dan pemasangan yang sama. Semakan merangkumi ulangan, kawalan EQ sama dan pilihan akhir. Jika bukti belum cukup, draf asal kekal.'))return;
  state.lastSavedSessionId=id;
  startBlindTest(true);
}
$('restartAllBtn').addEventListener('click', () => goToStep(1));
$('saveCurrentSessionBtn').addEventListener('click', () => {
  const n = prompt('Nama IEM untuk sesi ini:', $('iemNameInput').value.trim());
  if (n === null) return;
  if(state.testActive)return showToast('Selesaikan ujian aktif dahulu.','amber');
  state.refining = false;
  saveCurrentSession(false, n.trim());
});
document.querySelectorAll('.combine-mode-btn').forEach(btn => btn.addEventListener('click', () => {
  state.combineMode = btn.dataset.combine;
  document.querySelectorAll('.combine-mode-btn').forEach(b => b.classList.toggle('on', b.dataset.combine === state.combineMode));
  renderResults();
}));
document.querySelectorAll('.peq-fit-btn').forEach(btn => btn.addEventListener('click', () => {
  state.peqFitMode = btn.dataset.peqFit; saveUiSettings();
  document.querySelectorAll('.peq-fit-btn').forEach(b => b.classList.toggle('on', b.dataset.peqFit === state.peqFitMode));
  renderResults();
}));
$('targetIemSelect').addEventListener('change', e => { state.targetIemId = e.target.value; renderResults(); showToast('IEM sasaran EQ dikemas kini.', 'cyan'); });
$('replaceFrInput').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file || !state.replaceFrTargetId) return;
  const target=state.sessions.find(s=>s.id===state.replaceFrTargetId);
  const text=await readFr(file,'replace');
  if(text===null||!target||target.id!==state.replaceFrTargetId||!state.sessions.includes(target))return;
  const pts = PEQEngine.parseFrText(text);
  if (!pts) {
    showToast(PEQEngine.isLikelyEqPreset(text) ? 'Fail ini kelihatan seperti preset EQ (GraphicEQ/Filter). Import data pengukuran FR IEM dalam format frequency, dB — bukan preset EQ.' : 'Format FR tidak sah. Sila gunakan data pengukuran frequency, dB.', 'amber');
    return;
  }
  if(state.testActive&&state.refining&&state.lastSavedSessionId===state.replaceFrTargetId)return showToast('Selesaikan ujian sesi ini dahulu.','amber');
  const s = state.sessions.find(x => x.id === state.replaceFrTargetId);
  if (s) { s.frCurve = pts; s.frName = file.name; s.measurementRig='unknown'; invalidatePeqCache(); persistSessions(); renderResults(); showToast(`FR dikemas kini. Sahkan rig untuk "${s.name}"`); }
});

// External target IEM persistence is isolated from source sessions and APRE reconstruction.
function persistExternalTarget() {
  try {
    if (Array.isArray(state.externalTargetFr)) localStorage.setItem(APRE_TARGET_KEY, JSON.stringify({name:state.externalTargetName, frCurve:state.externalTargetFr, rig:state.externalTargetRig || 'unknown'}));
    else localStorage.removeItem(APRE_TARGET_KEY);
  } catch (e) { showToast('IEM sasaran luaran tidak dapat disimpan ke storan pelayar.', 'amber'); }
}
function loadExternalTarget() {
  try {
    const saved = JSON.parse(localStorage.getItem(APRE_TARGET_KEY) || 'null');
    if (saved && typeof saved.name === 'string' && Array.isArray(saved.frCurve) && saved.frCurve.length === LOG_GRID_N && saved.frCurve.every(Number.isFinite)) {
      state.externalTargetName = saved.name; state.externalTargetFr = saved.frCurve; state.externalTargetRig = ['711','5128','other','unknown'].includes(saved.rig) ? saved.rig : 'unknown'; $('externalTargetRig').value = state.externalTargetRig;
      state.targetIemId = '__external__';
      $('externalTargetName').value = saved.name;
      $('externalTargetStatus').textContent = 'IEM sasaran dipulihkan daripada storan tempatan.';
      $('clearExternalTargetBtn').classList.remove('hidden');
    }
  } catch (e) { state.externalTargetFr = null; state.externalTargetName = ''; }
}

// External target IEM: used only as the destination for Cross-IEM AutoEQ; never enters APRE reconstruction.
$('externalTargetFrInput').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  const raw=await readFr(file,'external');if(raw===null)return;
  const pts=PEQEngine.parseFrText(raw);
  if (!pts) { showToast(PEQEngine.isLikelyEqPreset(raw) ? 'Fail kelihatan seperti preset EQ, bukan FR measurement.' : 'Format FR tidak sah. Gunakan frequency,dB.', 'amber'); return; }
  state.externalTargetFr = pts; state.externalTargetName = ($('externalTargetName').value || file.name.replace(/\.[^.]+$/, '')).trim(); state.externalTargetRig = $('externalTargetRig').value || 'unknown';
  state.targetIemId = '__external__'; $('clearExternalTargetBtn').classList.remove('hidden'); persistExternalTarget();
  $('externalTargetStatus').textContent = `FR sasaran dimuat (240 titik): ${file.name} · normalisasi 1 kHz`;
  invalidatePeqCache(); renderResults(); showToast('FR IEM sasaran luaran dimuat. Ia tidak mengubah Personal Target.');
});
$('externalTargetRig').addEventListener('change', () => { state.externalTargetRig = $('externalTargetRig').value || 'unknown'; if(state.externalTargetFr){ if(isExternalTargetRigCompatible())state.targetIemId='__external__';persistExternalTarget(); renderResults(); } });
$('externalTargetName').addEventListener('change', () => { state.externalTargetName = $('externalTargetName').value.trim(); if (state.externalTargetFr) { state.targetIemId='__external__'; persistExternalTarget(); invalidatePeqCache(); renderResults(); } });
$('clearExternalTargetBtn').addEventListener('click', () => { frReads.external++;state.externalTargetFr=null; state.externalTargetName=''; state.externalTargetRig='unknown'; state.targetIemId=null; $('externalTargetRig').value='unknown'; $('externalTargetName').value=''; $('externalTargetFrInput').value=''; $('externalTargetStatus').textContent='Belum ada IEM sasaran luaran.'; $('clearExternalTargetBtn').classList.add('hidden'); persistExternalTarget(); invalidatePeqCache(); renderResults(); });

// Export
document.querySelectorAll('.exp-tab').forEach(btn => btn.addEventListener('click', () => {
  state.exportTab = btn.dataset.exportTab;
  document.querySelectorAll('.exp-tab').forEach(b => b.classList.toggle('on', b.dataset.exportTab === state.exportTab));
  $('exportPreview').value = buildExportText();
}));
if ($('exportSrSelect')) {
  $('exportSrSelect').addEventListener('change', e => {
    state.exportSr = parseInt(e.target.value) || 48000; saveUiSettings(); renderResults();
  });
}
$('copyExportBtn').addEventListener('click', async () => {
  const text = $('exportPreview').value;
  try { await navigator.clipboard.writeText(text); showToast('Disalin!'); }
  catch (e) {
    const ta = $('exportPreview'); ta.select();
    try { document.execCommand('copy'); showToast('Disalin!'); } catch (err) { showToast('Gagal menyalin.', 'amber'); }
  }
});
function downloadBlob(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('downloadExportBtn').addEventListener('click', () => {
  const multi = hasMultiTargetIem(), ti = multi ? getSelectedTargetSession() : null;
  const csvName = multi ? `DeltaTune_EQ_${(ti?.name || 'IEM').replace(/[^a-z0-9_-]+/gi, '_')}.csv` : 'DeltaTune_Delta.csv';
  const map = { apo:['DeltaTune_APO.txt','text/plain'], wavelet:['DeltaTune_Wavelet.txt','text/plain'], csv:[csvName,'text/csv'] };
  const [name, type] = map[state.exportTab];
  downloadBlob(buildExportText(), name, type); showToast(`Dimuat turun: ${name}`);
});

// Keep the warning across navigation until storage accepts the complete list.
$('retryStorage').onclick=()=>persistSessions();
$('backupStorage').onclick=()=>$('exportJsonBtn').click();
// Session backup
$('exportJsonBtn').addEventListener('click', () => {
  downloadBlob(JSON.stringify(state.sessions, null, 2), 'DeltaTune_Sessions_Backup.json', 'application/json');
  showToast('Backup JSON dimuat turun!');
});
$('importJsonInput').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed)) throw new Error('bad');
    const known = new Set(state.sessions.map(s => s.id));
    const fresh = [];
    for (const candidate of parsed) {
      if (!validSession(candidate) || known.has(candidate.id)) continue;
      const normalized = normalizeSession(candidate);
      fresh.push(normalized);
      known.add(normalized.id);
    }
    if (!fresh.length) { showToast('Tiada sesi baharu untuk diimport.', 'amber'); return; }
    state.sessions = [...fresh, ...state.sessions];
    state.selectedSessionIds.push(...fresh.filter(s=>!isDraft(s)).map(s => s.id));
    if(persistSessions())showToast(`${fresh.length} sesi berjaya diimport!`);renderResults();
  } catch (err) { showToast('Gagal membaca fail JSON backup.', 'amber'); }
});

// Graph inspect
const gc = $('targetCanvas');
let tipTimer = null;
gc.addEventListener('pointerdown', e => { clearTimeout(tipTimer); inspectGraph(e.clientX); });
gc.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons > 0) { clearTimeout(tipTimer); inspectGraph(e.clientX); } });
gc.addEventListener('pointerleave', () => { clearTimeout(tipTimer); $('graphTooltip').classList.add('hidden'); drawTargetGraph(null); });
gc.addEventListener('pointerup', e => {
  if (e.pointerType !== 'mouse') {
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => { $('graphTooltip').classList.add('hidden'); drawTargetGraph(null); }, 1500);
  }
});

// Keyboard shortcuts
window.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const el = e.target, tag = el.tagName;
  const typing = tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable ||
    (tag === 'INPUT' && !['checkbox','radio','button'].includes(el.type));
  if (typing) return;
  if (e.code === 'Space') {
    if (tag === 'BUTTON' || tag === 'A' || tag === 'LABEL' || tag === 'INPUT') return;
    e.preventDefault();
    if (state.probe.playing) stopProbe();
    else togglePlay();
    return;
  }
  if (state.step !== 2||state.phase==='mix') return;
  const k = e.key.toLowerCase();
  if (k === 'a' || k === '1' || e.key === 'ArrowLeft') { if (!state.isPlaying) startAudio(); setActiveSide('A'); }
  else if (k === 'b' || k === '2' || e.key === 'ArrowRight') { if (!state.isPlaying) startAudio(); setActiveSide('B'); }
  else if(k==='3'||k==='c'){if(isSensitivityTrial()){if(!state.isPlaying)startAudio();setActiveSide('C');}}
  else if (k === 'q'&&!e.repeat) submitChoice('A');
  else if (k === 'w'&&!e.repeat) submitChoice(isSensitivityTrial()?'C':'TIE');
  else if (k === 'e'&&!e.repeat) submitChoice('B');
  else if (k === 'z') undoRound();
});

let resizeT;
window.addEventListener('resize', () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    if (state.step === 3) drawTargetGraph();
    if (state.step === 1 && state.songEnvelope) drawClipTimeline();
  }, 100);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state.isPlaying) stopAudio();
    if (state.probe.playing) stopProbe();
  }
});

// Treble Peak Detector events
$('toggleProbePanelBtn').addEventListener('click', () => {
  const hidden = $('probePanelBody').classList.toggle('hidden');
  $('toggleProbePanelBtn').textContent = hidden ? 'Buka' : 'Tutup';
  $('toggleProbePanelBtn').setAttribute('aria-expanded', !hidden);
  if (hidden && state.probe.playing) stopProbe();
});
$('includeNotchesToggle').addEventListener('change', e => { state.includeNotches = e.target.checked; renderResults(); });
$('probeFreqSlider').addEventListener('input', e => setProbeFreq(probeSliderToFreq(parseInt(e.target.value))));
$('probeVolSlider').addEventListener('input', e => {
  state.probe.vol = Math.max(1, Math.min(35, parseInt(e.target.value)));
  if (audioCtx && probeSafetyGain && state.probe.playing) {
    probeSafetyGain.gain.setTargetAtTime(probeVolToGain(state.probe.vol), audioCtx.currentTime, 0.02);
  }
  updateProbeUI();
});
document.querySelectorAll('.probe-step-btn').forEach(b => b.addEventListener('click', () => setProbeFreq(state.probe.freq + parseInt(b.dataset.probeStep))));
document.querySelectorAll('.probe-preset-btn').forEach(b => b.addEventListener('click', () => setProbeFreq(parseInt(b.dataset.probePreset))));
document.querySelectorAll('.probe-mode-btn').forEach(b => b.addEventListener('click', () => {
  state.probe.mode = b.dataset.probeMode;
  if (state.probe.playing) startProbe(); else updateProbeUI();
}));
$('probePlayBtn').addEventListener('click', () => state.probe.playing ? stopProbe() : startProbe());
$('addNotchBtn').addEventListener('click', () => {
  if (state.notchFilters.length >= MAX_NOTCHES) { showToast(`Maksimum ${MAX_NOTCHES} penapis notch sahaja.`, 'amber'); return; }
  const usedSlots = new Set(state.notchFilters.map((n, idx) => Number.isInteger(n.slot) ? n.slot : idx));
  const slot = Array.from({length:MAX_NOTCHES}, (_, i) => i).find(i => !usedSlots.has(i));
  if(!state.notchFilters.length){state.includeNotches=true;$('includeNotchesToggle').checked=true;}
  state.notchFilters.push({
    id: 'nt_' + Date.now() + '_' + Math.floor(Math.random() * 1000), slot,
    freq: state.probe.freq, gain: -3.0, q: 5.0, enabled: true,
  });
  persistNotches(); renderResults();
  showToast(`Notch ditambah di ${(state.probe.freq / 1000).toFixed(2)} kHz (−3.0 dB, Q 5.0).`, 'amber');
});
$('clearNotchesBtn').addEventListener('click', () => {
  if (!confirm('Buang semua penapis notch treble?')) return;
  state.notchFilters = []; persistNotches(); renderResults();
});

function uiElement(tag,cls,txt){
 const e=document.createElement(tag);e.className=cls;if(txt)e.textContent=txt;return e;
}
function fold(title,...nodes){
 const el=uiElement('details','fold'),wrap=uiElement('div','foldBody');
 el.append(uiElement('summary','',title),wrap);wrap.append(...nodes);return el;
}
const uiHome=$('step-1'),arena=$('step-2'),output=$('step-3');
const [hero,gloss,how,highlights,setup]=uiHome.children;
const [src,config,device,launch]=setup.children;
const [mode,vol]=config.children;
const [nameBox,frBox]=device.children;
const [status,question,tutorial,listen,third,probeText,switches,decisions]=arena.children;
const [screening,terms,signature,chart,sessions,treble,exportBox]=output.children;
const [sessionHeading,combine,targetBox,method,other,warning,destination,list,replaceFile]=sessions.children;

hero.className='welcome';
hero.innerHTML='<div><small>DELTATUNE  /  V6 BETA 5</small><h1>Cari bunyi pilihanmu</h1><p>4–5 min · Sehingga 28 pusingan</p></div>';
const waves=uiElement('div','soundMark');waves.setAttribute('aria-hidden','true');
for(let i=0;i<40;i++){
 const bar=uiElement('i','');
 bar.style.height=(4+58*Math.pow(Math.sin(i*.08),2)*(.28+.72*Math.pow(Math.cos(i*.245+.35),2)))+'px';
 bar.style.background='hsl('+(172+i*1.85)+' 85% 70%)';waves.append(bar);
}
hero.append(waves);
src.className='sourceGroup';src.firstElementChild.innerHTML='<h2>Sumber audio</h2>';
src.children[1].className='sources';
const labels=['Pink noise','Kord','Rentak','Lagu'];
const glyphs=['M3 10v4m4-8v12M12 3v18m5-14v10m4-7v4','M3 5h18v14H3z M9 13v6m6-6v6 M7 5v7h3V5m4 0v7h3V5','M3 8v8c0 5 18 5 18 0V8 M3 8c0-5 18-5 18 0s-18 5-18 0 M7 12l4 7 5-7 M13 7l8-5','M9 17V6l12-3v12M9 17a3 3 0 1 1-3-3h3M21 15a3 3 0 1 1-3-3h3M9 10l12-3'];
document.querySelectorAll('.src-card').forEach((b,i)=>{
 b.className='src-card';b.innerHTML='<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65"><path d="'+glyphs[i]+'"/></svg>'+labels[i];
});
src.children[1].after(uiElement('p','fineprint'));src.children[2].id='sourceNote';
vol.className='volumeGroup';
vol.querySelector('h2').textContent='Volum';
vol.lastElementChild.textContent='Mulakan perlahan. Matikan EQ lain sebelum ujian.';
nameBox.className='naming';
nameBox.querySelector('h2').innerHTML='<label for="iemNameInput">Nama IEM</label><small> Pilihan</small>';
$('iemNameInput').placeholder='Contoh: Truthear PURE';
nameBox.lastElementChild.remove();nameBox.querySelector('h2').classList.add('sr-only');
frBox.querySelector('h2').textContent='Ukuran frekuensi · CSV / TXT';
const frFold=fold('Import FR untuk AutoEq',frBox);
const frLabel=uiElement('span','frLabel','Pilihan');frFold.firstChild.append(frLabel);
function updateFrLabel(){frLabel.textContent=state.setupFrPoints?'Dimuatkan':'Pilihan';}
new MutationObserver(updateFrLabel).observe(frBox.querySelector('#setupFrStatus'),{childList:true,subtree:true,characterData:true});
launch.className='launch';launch.firstElementChild.remove();
$('startTestBtn').innerHTML='<span>Mula · Sweep 20 saat</span><span aria-hidden="true">→</span>';
const uploadLabel=document.querySelector('label[for=fileInput]');
uploadLabel.tabIndex=0;uploadLabel.setAttribute('role','button');
uploadLabel.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();$('fileInput').click()}};
function refreshSetup(){
 sourceOptions.firstChild.textContent='Sumber · '+({file:'Lagu sendiri',pink:'Pink noise',beat:'Rentak',synth:'Kord'})[state.source];
 if($('extraBox')){ $('extraBox').hidden=state.source!=='file';renderExtraTracks() }
 const file=state.source==='file',busy=file&&(state.analyzing||state.loadingExtra),missing=file&&!state.customBuffer;
 $('startTestBtn').disabled=!!(busy||missing);
 $('startTestBtn').firstElementChild.textContent=busy?'Menganalisis lagu…':missing?'Pilih fail lagu dahulu':state.testActive?'Ujian baharu':'Semak peak · 20 saat';
 $('startTestBtn').lastElementChild.hidden=!!(busy||missing);
 $('setupTestSoundBtn').disabled=!!(busy||missing);
 uploadLabel.textContent=state.customBuffer&&!state.analyzing?'Tukar fail':'Pilih fail';
}
$('fileNameDisplay').setAttribute('role','status');
$('headerSessionsBtn').setAttribute('aria-label','Buka sesi tersimpan');
const resume9=uiElement('button','jump','Sambung ujian');resume9.id='resume9';resume9.style.cssText='width:100%;min-height:48px;color:var(--mint)';resume9.onclick=()=>navigate(2);launch.append(resume9);
const instructions=fold('Cara ujian & panduan bunyi',mode,gloss,how);
mode.firstElementChild.remove();mode.querySelector('button').firstElementChild.textContent='Quick Precision';
setup.className='setupCard';const sourceOptions=fold('Sumber audio lain',src.children[1]);
src.firstElementChild.remove();src.prepend(sourceOptions);
setup.replaceChildren(src,vol,fold('Nama IEM',nameBox),frFold);
uiHome.replaceChildren(hero,setup,launch,instructions);
const hintToggle=$('showHintToggle').parentNode;
status.className='roundTop';status.firstElementChild.className='roundLine';
status.firstElementChild.lastElementChild.className='roundActions';
status.firstElementChild.lastElementChild.append($('undoRoundBtn'),$('arenaPlayBtn'));
status.after($('activeClipBadge'));question.prepend($('bandHintBadge'));$('bandHintBadge').setAttribute('aria-live','polite');
const options=fold('Tetapan',hintToggle,switches,$('finishEarlyBtn'));
options.classList.add('testOptions');
listen.className='listenGrid';listen.append(third);third.className='relative';
third.firstChild.remove();third.prepend(uiElement('span','','Dengar'));third.append(uiElement('span','','C'));
for(const b of listen.children){b.setAttribute('aria-pressed','false');b.children[2].classList.add('letter')}
question.className='prompt';tutorial.className='guideToggle';
$('newbieGuideToggle').querySelector('div').lastElementChild.textContent='Apa nak dengar?';
probeText.setAttribute('aria-hidden','true');
$('unsureV5').textContent='↻ Ulang semua';
decisions.className='response';
const vote=decisions.lastElementChild;vote.className='votes';
const skip7=uiElement('button','', 'Tak dapat bezakan · Langkau');
skip7.id='skip7';skip7.type='button';skip7.disabled=true;
skip7.onclick=()=>submitChoice('SKIP');
const toolsRow=uiElement('div','listenTools');toolsRow.append($('unsureV5'),options);decisions.append(skip7);
const swapVocal=uiElement('button','jump','Tukar klip vokal');
swapVocal.id='swapVocal';swapVocal.hidden=true;
swapVocal.style.cssText='min-height:44px;color:var(--mint);font-size:14px';
swapVocal.onclick=()=>{
 const r=state.currentTrial,alts=state.bandClipAlts?.[3];
 if(swapVocal.hidden||!alts?.length||r?.bandIdx!==3)return;
 stopAudio();
 const i=((r.vocalIndex??state.bandAltIdx[3]??0)+1)%alts.length;
 state.bandAltIdx[3]=i;state.bandClips[3]=alts[i];
 state.clipSpec.band[3]=alts[i].spec;
 r.vocalIndex=i;delete r.alternate;delete r.window7;delete r.clip9;trialLevels.delete(r);
 resetListening();renderClipPreview();startAudio();
};
arena.replaceChildren(status,question,listen,$('activeClipBadge'),swapVocal,toolsRow,tutorial,probeText,decisions);
$('dwellHintText').setAttribute('aria-live','polite');
const resultTabs=uiElement('nav','resultTabs');resultTabs.setAttribute('aria-label','Paparan hasil');
const sections=['Ringkasan','Sesi','AutoEQ','Eksport'].map((name,i)=>{
 const b=uiElement('button','',name);b.onclick=()=>showPane(i,true);resultTabs.append(b);
 const part=uiElement('div','resultPage');part.id='resultPage'+i;b.setAttribute('aria-controls',part.id);
 return part;
});
const graphTools=chart.firstElementChild.lastElementChild;
const adjust=fold('Tetapan graf & pelarasan',graphTools,$('bandChipsContainer'));
adjust.addEventListener('toggle',()=>{if(state.step===3)drawTargetGraph()});
chart.append(adjust);
// Display-only reference. Keep its declared rig tied to the imported file.
const refTools=uiElement('div','refTools');
refTools.innerHTML='<label>Rig fail rujukan <select id="refRig"><option value="">Pilih rig</option><option>711</option><option>5128</option></select></label><label>Target rujukan · TXT / CSV<input type="file" id="refInput" accept=".txt,.csv"></label><small id="refNote" role="status"></small><button id="refClear" hidden>Buang rujukan</button>';
adjust.lastChild.append(refTools);
let refRead=0;
$('refInput').onchange=async e=>{
 const file=e.target.files[0],rig=$('refRig').value;
 e.target.value='';
 if(!file)return;
 if(!knownRig(rig))return showToast('Pilih rig fail rujukan dahulu.','amber');
 const id=++refRead;
 try{
   const raw=await file.text();
   if(id!==refRead)return;
   const curve=PEQEngine.parseFrText(raw);
   if(!curve||!curve.every(Number.isFinite))throw Error();
   state.overlay={curve,rig,name:file.name};
   $('refClear').hidden=false;drawTargetGraph();
 }catch{if(id===refRead)showToast('Gagal membaca target. Gunakan frekuensi dan dB.','amber')}
};
$('refRig').onchange=()=>{refRead++};
$('refClear').onclick=()=>{
 refRead++;state.overlay=null;$('refClear').hidden=true;drawTargetGraph();
};

signature.classList.add('toneCard');
const screenFold=fold('Saringan sensitiviti',screening);
const precision9=uiElement('button','jump','Uji sensitiviti terperinci');
const report9=uiElement('p','fineprint');
screenFold.lastChild.append(report9,precision9);
precision9.onclick=()=>{
 const sel=getSelectedSessions();if(sel.length!==1||state.testActive)return showToast('Pilih satu sesi selesai.','amber');
 const session=sel[0];stopAudio();stopProbe();ensureAudio();audioCtx.resume();
 const dlg=document.createElement('dialog');dlg.style.cssText='margin:auto;background:#101a2a;color:white;padding:22px;width:min(94vw,400px);border-radius:18px';
 document.body.append(dlg);
 const bands=[...BANDS,...DETAIL.filter((_,i)=>i!==1)];
 let i=0,gain=3,dir=0,hits=0,trials=0,turns=[],odd,playing=[],serial=0;
 function stop(){serial++;for(const n of playing){n.onended=null;try{n.stop()}catch{}}playing=[]}
 function close(){stop();dlg.close();dlg.remove();document.removeEventListener('visibilitychange',hide);renderResults()}
 function hide(){if(document.hidden)close()}
 document.addEventListener('visibilitychange',hide);dlg.oncancel=e=>{e.preventDefault();close()};
 function btn(label,fn){const b=uiElement('button','',label);b.style.cssText='min-height:46px;padding:10px;margin:4px;background:#21454c;border-radius:10px';b.onclick=fn;dlg.append(b);return b}
 function draw(){
  stop();dlg.replaceChildren();const band=bands[i];
  if(!band){close();return}
  dlg.append(uiElement('h2','',band.freq+' Hz · '+(i+1)+'/8'),uiElement('p','fineprint','Pink noise · Pilih yang berbeza. Jika ragu, teka. Percubaan '+(trials+1)+'/24'));
  const status=uiElement('p','','');dlg.append(status);
  const play=btn('Dengar A/B/C',()=>{
   stop();const token=serial;play.disabled=true;votes.forEach(b=>b.disabled=true);
   odd=Math.floor(Math.random()*3);const buf=createPinkNoiseBuffer(),sr=audioCtx.sampleRate;
   const filter={type:'peaking',freq:band.freq,q:1.4,gain};
   const pair=measurePair([],[filter],sr,buf,Math.min(buf.length,Math.floor(sr*.85)));
   const t=audioCtx.currentTime+.08;
   votes.forEach((v,j)=>{
    const src=audioCtx.createBufferSource(),eq=audioCtx.createBiquadFilter(),amp=audioCtx.createGain(),at=t+j*1.05;
    src.buffer=buf;src.loop=true;eq.type='peaking';eq.Q.value=filter.q;eq.frequency.value=filter.freq;eq.gain.value=j===odd?gain:0;
    const level=.4*(j===odd?pair.B:pair.A);amp.gain.setValueAtTime(0,at);amp.gain.linearRampToValueAtTime(level,at+.04);amp.gain.setValueAtTime(level,at+.8);amp.gain.linearRampToValueAtTime(0,at+.85);
    src.connect(eq).connect(amp).connect(masterGain);playing.push(src);src.start(at);src.stop(at+.85);
    if(j===2)src.onended=()=>{if(serial===token){status.textContent='Pilih sampel';votes.forEach(b=>b.disabled=false)}};
   });
   function tick(){if(token!==serial)return;const j=Math.floor((audioCtx.currentTime-t)/1.05);if(j<3&&votes[0].disabled){status.textContent='ABC'[j]||'…';requestAnimationFrame(tick)}}tick()
  });
  const votes=[0,1,2].map(j=>btn('ABC'[j],()=>{
    trials++;hits=j===odd?hits+1:0;
    const move=j!==odd?1:hits>=2?-1:0;
    if(move){hits=0;const next=Math.min(9,Math.max(.5,gain+move*(turns.length<2?1:.5)));
     if(next!==gain){if(dir&&dir!==move)turns.push(gain);dir=move;gain=next}}
    if(turns.length>=8||trials>=24){
      const last=turns.slice(-6),stable=turns.length>=8&&Math.max(...last)-Math.min(...last)<=2;
      session.precision9??={};session.precision9[band.freq]={db:stable?last.reduce((a,b)=>a+b)/6:null,trials,volume:state.volume};persistSessions();
      i++;trials=dir=hits=0;gain=3;turns=[];
    }
    draw();if(trials)dlg.querySelector('button').click()
  }));
  votes.forEach(b=>b.disabled=true);btn('Tutup',close);
 }
 draw();dlg.showModal();
};

const updateScreen=()=>{screenFold.hidden=screening.hidden};
new MutationObserver(updateScreen).observe(screening,{attributes:true,attributeFilter:['hidden']});updateScreen();
sections[0].append(signature,chart,screenFold,terms);
sessionHeading.querySelector('h3 span').textContent='Sesi IEM';
const files=fold('Simpan & pindah sesi',sessionHeading.lastElementChild);
sessions.replaceChildren(sessionHeading,combine,warning,list,files,replaceFile,fold('Kaedah pengiraan',method));
sections[1].append(sessions);
const masterOptions=uiElement('div','learnTools');
masterOptions.id='masterOptions';
sections[1].prepend(masterOptions);
function renderMasterOptions(){
 masterOptions.replaceChildren();
 for(const rig of ['5128','711']){
   const pool=learningPool(state.sessions,rig);
   if(!pool.length)continue;
   const btn=uiElement('button','jump','Gabung sesi layak · '+rig+' · '+pool.length+' sesi');
   btn.onclick=()=>{
     state.combineMode='target';state.selectedSessionIds=pool.map(x=>x.id);
     state.targetIemId=pool[0].id;state.pendingDraft=null;
     document.querySelectorAll('.combine-mode-btn').forEach(el=>el.classList.toggle('on',el.dataset.combine==='target'));
     invalidatePeqCache();renderResults();showPane(0,true);
   };
   masterOptions.append(btn);
   if(frGroups(pool).length>1){
     const test=uiElement('button','','Semak ramalan · '+rig);
     test.onclick=()=>{
       const result=predictionCheck(pool,rig);
       if(!result)return;
       const note=uiElement('small','',result.groups+' FR · Ralat purata tanpa EQ '+result.flat.toFixed(2)+' dB, dengan ramalan '+result.learned.toFixed(2)+' dB. Setiap FR diketepikan bergilir. 30 Hz–10 kHz, rujukan 1 kHz. Anggaran daripada sesi tersimpan.');
       test.replaceWith(note);
     };
     masterOptions.append(test);
   }
 }
 masterOptions.hidden=!masterOptions.childElementCount;
}

const link=uiElement('button','jump','Pilih sesi sumber  →');link.onclick=()=>showPane(1,true);
const eqCard=uiElement('div','eqCard');eqCard.append(link,other,destination);
sections[2].append(eqCard,treble);
// Holdout listening comparison. Bus A carries the fitted EQ, B is flat.
// The listener sees only shuffled labels. Never feed these votes back into APRE.
const externalCheck=uiElement('button','jump','Uji EQ secara buta · 3 pusingan');
externalCheck.id='checkExternal';
const checkHelp=uiElement('p','fineprint','Pakai IEM sasaran. Bandingkan PEQ termasuk notch aktif dengan bunyi asal. Cuba lagu lain jika ada. Sesi dan target kekal sama.');
const checkResult=uiElement('p','fineprint');
checkResult.setAttribute('aria-live','polite');
eqCard.append(checkHelp,externalCheck,checkResult);
function crossStart(checked=false){
 if(state.testActive)return showToast('Lengkapkan ujian semasa dahulu.','amber');
 const dest=hasMultiTargetIem()?getSelectedTargetSession():getSelectedSessions()[0];
 if(!dest)return showToast('Pilih sesi dahulu.','amber');
 if(dest.id==='__external__'&&transferSources().some(s=>frKey(s)===frKey(dest)))return showToast('Nyahpilih semua sesi FR IEM luaran dalam tab Sesi.','amber');
 if(state.source==='file'&&(!state.customBuffer||state.analyzing))return showToast('Tunggu lagu siap dimuat.','amber');
 if(checked!==true&&dest.id==='__external__')return checkPeak(()=>crossStart(true),false);
 stopAudio();stopProbe();ensureAudio();
 const sr=audioCtx.sampleRate;
 state.cross={name:dest.name,peaks:targetPeaks(sr),filters:getActiveEqFilters(sr).slice(0,MAX_PEQ_SLOTS),votes:[],restore:{autoLevel:state.autoLevel,autoClip:state.autoClip,phase:state.phase,currentTrial:state.currentTrial,uncertainV5:state.uncertainV5}};
 state.autoLevel=true;state.autoClip=true;state.phase='transfer';state.testActive=true;
 checkResult.textContent='';
 crossNext();
}
function crossNext(){
 const c=state.cross;
 stopAudio();
 state.currentTrial={phase:'transfer',targetSide:Math.random()<.5?'A':'B',bandIdx:[-1,3,1][c.votes.length]};
 state.heardMsA=state.heardMsB=state.heardMsC=state.dwellStartedAt=0;lastDwellUiKey='';
 state.activeSide='A';resetPass();goToStep(2);state.hasUnsavedTestRun=false;startAudio();
}
function closeCross(){
 const c=state.cross;if(!c)return;
 stopAudio();Object.assign(state,c.restore);state.cross=null;
 state.testActive=false;state.passOrder=[];state.hasUnsavedTestRun=false;setAutoLevelBtn();
}
function crossVote(choice){
 const c=state.cross;
 c.votes.push(choice==='TIE'?'tie':choice===state.currentTrial.targetSide?'eq':'stock');
 if(c.votes.length<3)return crossNext();
 const n=v=>c.votes.filter(x=>x===v).length;
 closeCross();goToStep(3);showPane(2,true);
 checkResult.textContent=c.name+' · EQ '+n('eq')+' · Asal '+n('stock')+' · Setara '+n('tie')+'. Tiga pilihan ini hanya semakan awal.';
 checkResult.scrollIntoView({block:'center'});
}
externalCheck.onclick=crossStart;

treble.querySelector('#probePanelBody').classList.add('hidden');treble.querySelector('#toggleProbePanelBtn').textContent='Buka';treble.querySelector('#toggleProbePanelBtn').setAttribute('aria-expanded','false');
treble.querySelector('h3').textContent='Pengesan treble';
const left=uiElement('h3','exportTitle','EQ untuk IEM');
exportBox.prepend(left);
targetBox.className='eqCard';sections[3].append(exportBox,targetBox);
const goExport=uiElement('button','jump','Lihat eksport  →');goExport.onclick=()=>showPane(3,true);sections[2].append(goExport);
const summaryLink=uiElement('button','jump','Semak graf  →');summaryLink.onclick=()=>showPane(0,true);sections[1].append(summaryLink);
const noSession=uiElement('div','eqCard');
noSession.append(uiElement('h2','exportTitle','Belum ada sesi dipilih'),uiElement('p','fineprint','Mulakan ujian atau pilih sesi tersimpan untuk melihat hasil.'));
const openSessions=uiElement('button','jump','Pilih atau import sesi →');openSessions.onclick=()=>showPane(1,true);
const openSetup=uiElement('button','jump','Sediakan ujian →');openSetup.onclick=()=>goToStep(1);
noSession.append(openSessions,openSetup);
output.replaceChildren(resultTabs,noSession,...sections);
let currentPane=0;
function syncResultsView(){
 const empty=!getSelectedSessions().length;
 const draft=state.sessions.find(x=>x.id===state.pendingDraft);
 const i=recoveryBand(draft);recoveryAction.hidden=i<0;
 if(i>=0)recoveryAction.textContent="Pulihkan · "+BANDS[i].name+" · Maks. 6 pusingan";
 noSession.firstChild.textContent=draft?'Bukti tidak mencukupi':'Belum ada sesi dipilih';
 noSession.children[1].textContent=draft?draft.name+' disimpan sebagai draf. EQ tidak aktif. '+(draft.review?.flags?.join('. ')||'Ulang ujian untuk mengesahkan pilihan.'):'Mulakan ujian atau pilih sesi tersimpan untuk melihat hasil.';
 if(i>=0)noSession.children[1].textContent=draft.name+' · Kedua-dua ulangan sepadan. Bukti '+BANDS[i].name+' masih terhad. Kekalkan pemasangan asal untuk semakan tambahan. EQ tidak aktif.';
 openSessions.textContent=draft?'Semak draf dalam Sesi →':'Pilih atau import sesi →';
 openSetup.textContent=draft?'Ulang ujian →':'Sediakan ujian →';
 noSession.hidden=!empty||currentPane===1;
 sections.forEach((part,i)=>part.hidden=i!==currentPane||(!noSession.hidden));
}
function showPane(n,scroll=false){
 if(n!==2 && state.probe.playing) stopProbe();
 sections.forEach((section,i)=>{
  section.hidden=i!==n;resultTabs.children[i].setAttribute('aria-pressed',String(i===n));
 });
 currentPane=n;syncResultsView();if(n===0) requestAnimationFrame(()=>{if(state.step===3)drawTargetGraph()});
 if(scroll)window.scrollTo({top:0,behavior:'instant'});
}
// V6 · Brief, optional fit comparison. No answer enters the preference model.
for(const btn of document.querySelectorAll('.peakStep')){
 btn.onclick=()=>{
   if(state.testActive)return showToast('Selesaikan ujian aktif dahulu.','amber');
   if(state.step!==1)goToStep(1);
   if($('startTestBtn').disabled)return showToast('Sediakan audio dahulu.','amber');
   $('startTestBtn').click();
 };
}
const fitBox=uiElement('div','fitBox');
const seal=uiElement('button','seal6','▶  Semak pemasangan · 7 s');
seal.id='seal6';
const fitHelp=uiElement('p','fineprint','Dengar 50 dan 500 Hz bergilir. Jika bass berubah, pasang semula IEM dan ulang. Kekalkan volum rendah.');
const fitNote=document.createElement('input');
fitNote.id='fitNote';fitNote.maxLength=64;
fitNote.placeholder='Contoh: eartip M · ANC mati';
fitNote.setAttribute('aria-label','Catatan pemasangan');
fitBox.append(seal,fitHelp);
vol.after(fitBox);
frFold.after(fold('Catatan eartip dan ANC',fitNote));
let sealRun=null;
function endSeal(){
 if(!sealRun)return;
 const run=sealRun;sealRun=null;
 for(const node of run.nodes){node.onended=null;node.stop();node.disconnect()}
 seal.textContent='▶  Ulang semakan · 7 s';
}
seal.onclick=async()=>{
 if(sealRun)return endSeal();
 if(!state.volume)return showToast('Volum aplikasi dimatikan.','amber');
 stopAudio();ensureAudio();
 const run=sealRun={nodes:[]};seal.textContent='■  Henti semakan';
 try{
  await audioCtx.resume();
  if(sealRun!==run||document.hidden||state.step!==1)return endSealIfCurrent();
  const t=audioCtx.currentTime+.04;
  for(let i=0;i<6;i++){
   const node=audioCtx.createOscillator(),gain=audioCtx.createGain(),at=t+i*1.15;
   node.frequency.value=i%2?500:50;
   gain.gain.setValueAtTime(0,at);
   gain.gain.linearRampToValueAtTime(Math.min(.012,.012*state.volume),at+.06);
   gain.gain.setValueAtTime(Math.min(.012,.012*state.volume),at+.94);
   gain.gain.linearRampToValueAtTime(0,at+1);
   node.connect(gain).connect(audioCtx.destination);
   run.nodes.push(node);if(i===5)node.onended=endSealIfCurrent;
   node.start(at);node.stop(at+1.01);
  }
 }catch{endSealIfCurrent();showToast('Audio tidak tersedia. Cuba semula.','amber')}
 function endSealIfCurrent(){if(sealRun===run)endSeal()}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)endSeal()});
window.addEventListener('pagehide',endSeal);
function recoverDraft(id){
 const s=state.sessions.find(x=>x.id===id),i=recoveryBand(s);
 if(i<0||state.testActive)return showToast('Semak sesi aktif dahulu.','amber');
 if(state.source==='file'&&(!state.customBuffer||state.analyzing)){
   goToStep(1);return showToast('Sediakan lagu, kemudian buka Sesi → Pulihkan.','amber');
 }
 state.lastSavedSessionId=s.id;
 startBlindTest(true,false,i);
}
const recoveryAction=uiElement('button','recover6');
recoveryAction.id='recover6';recoveryAction.hidden=true;
recoveryAction.onclick=()=>recoverDraft(state.pendingDraft);
noSession.append(recoveryAction);

showPane(0);
const clipGrid=$('clipPreviewGrid'),clipMenu=fold('Semak 6 klip lagu',clipGrid);
$('uploadDropzone').append(clipMenu);
function syncClipMenu(){clipMenu.hidden=clipGrid.classList.contains('hidden')||!state.bandClips}
new MutationObserver(syncClipMenu).observe(clipGrid,{attributes:true,attributeFilter:['class']});syncClipMenu();
$('fileNameDisplay').textContent='Pilih lagu anda';
$('fileClipSummary').textContent='MP3, WAV, FLAC atau OGG';
$('setupFrStatus').textContent='Tanpa FR, hanya delta disimpan';
$('undoRoundBtn').textContent='↶ Undur';
$('externalTargetName').placeholder='Nama IEM sasaran';
$('graphMainTitle').nextElementSibling.textContent='Sentuh graf untuk melihat frekuensi dan dB.';
$('saveCurrentSessionBtn').textContent='Simpan sesi';
$('exportJsonBtn').textContent='Eksport JSON';
$('autoToggleBtn').lastElementChild.textContent='Auto-tukar · 2.5 s';
$('autoLevelBtn').lastElementChild.textContent='Samakan volum';
$('autoClipBtn').lastElementChild.textContent='Auto-Clip';
const meter=$('setupMeterCanvas'),meterWrap=uiElement('div','meterWrap');
meter.after(meterWrap);meterWrap.append(meter,uiElement('span','','Meter audio'));

// Optional continuous adjustment. A and B indicate positions on a dB scale.
const mixMode=uiElement('label','mixMode');
mixMode.innerHTML='<input id="manualMix" type="checkbox"><span>Slider A/B<small>Laras sendiri tilt, bass dan sub-bass selepas ujian empat jalur.</small></span>';
src.after(mixMode);
function updateModeHint(){
 hero.querySelector('p').textContent=$('learnMode').checked?'5 slider · 6 jalur · Sehingga 26 pusingan':
   $('manualMix').checked?'4 jalur automatik · 3 slider · Sehingga 22 pusingan':
   location.hash==='#joint6'?'Eksperimen 6D · Satu jalur setiap pilihan · Sehingga 25 pusingan':'4–5 min · Sehingga 28 pusingan';
}
$('manualMix').onchange=updateModeHint;
const learnModeBox=uiElement('label','mixMode');
learnModeBox.innerHTML='<input id="learnMode" type="checkbox"><span>Test & Learn<small>5 slider dahulu, kemudian ujian buta. Import FR untuk belajar merentas IEM.</small></span>';
const learnTools=uiElement('div','learnTools');
learnTools.hidden=true;
learnTools.innerHTML='<label><input type="checkbox" id="useHistory" checked> Guna sejarah sesi yang layak</label><small>FR 711 dan 5128 diasingkan. Matikan untuk sesi bebas.</small><div id="extraBox"><strong>Lagu tambahan <span id="extraCount">0/3</span></strong><small id="extraNote" role="status"></small><div id="extraList"></div><input type="file" accept="audio/*,.flac" multiple id="extraFiles" hidden><div class="extraActions"><button id="addTrack">+ Tambah lagu</button><button id="cancelTracks" hidden>Batal muat</button><button id="clearTracks" hidden>Buang semua</button></div></div>';
mixMode.before(learnModeBox,learnTools);
updateModeHint();
window.addEventListener('hashchange',updateModeHint);
$('learnMode').onchange=()=>{
 const enabled=$('learnMode').checked;
 learnTools.hidden=!enabled;mixMode.hidden=enabled;
 if(enabled)$('manualMix').checked=false;
 updateModeHint();
 refreshSetup();
};
const mixPanel=uiElement('section','');
mixPanel.id='mixPanel';mixPanel.hidden=true;
mixPanel.innerHTML='<h2>Cari imbangan pilihanmu</h2><p>Gerakkan slider sambil mendengar. Ketik peratus untuk kembali ke tengah.</p>';
const mixRows=[['Tilt','Hangat','Cerah'],['Bass · 110 Hz','Ringan','Padu'],['Sub-bass · 60 Hz','Kurang','Lebih'],['Upper mids · 2.8 kHz','',''],['Treble · 7.5 kHz','','']].map(([name,a,b],i)=>{
 const row=uiElement('div','mixRow');
 row.innerHTML='<div><label for="mix'+i+'">'+name+'</label><button aria-label="Tetap semula '+name+'"></button></div><input id="mix'+i+'" type="range" min="0" max="100" step="1" value="50"><div><span>A · '+a+'</span><span>'+b+' · B</span></div>';
 const range=row.querySelector('input'),reset=row.querySelector('button');
 range.oninput=()=>{
   const r=state.currentTrial;if(r?.phase!=='mix')return;
   r.positions=[...r.positions];r.positions[i]=Number(range.value);
   if(r.touched){r.touched=[...r.touched];r.touched[i]=true}
   const gains=sliderGains(r,r.positions);
   state.profileA=gains;state.profileB=[...gains];
   state.heardMsA=state.heardMsB=0;beginDwell();
   renderMix();applyCurrentEQ();
 };
 reset.onclick=()=>{range.value=50;range.oninput()};
 mixPanel.append(row);return {range,reset,row};
});
const mixClips=uiElement('div','mixClips');
for(const [i,name] of [[-1,'Lagu'],[1,'Bass'],[0,'Sub-bass'],[-2,'Lagu 2'],[-3,'Lagu 3']]){
 const b=uiElement('button','',name);b.dataset.clip=i;
 b.onclick=()=>{
   const r=state.currentTrial;if(r?.phase!=='mix')return;
   if(r.clip9&&!r.clip9.extra)state.used9.push(heardInterval(r.clip9,(state.heardMsA+state.heardMsB)/1000));
   resetListening();r.clipBand=i;delete r.clip9;renderMix();startAudio();
 };
 mixClips.append(b);
}
const mixDone=uiElement('button','','Bandingkan dengan asal →');mixDone.id='mixDone';
mixDone.onclick=()=>{
 const r=state.currentTrial;
 if(r?.phase!=='mix'||mixDone.disabled)return;
 const snap=snapshotBlindState();snap.answer='manual';state.history.push(snap);
 state.mix={positions:[...r.positions],gains:[...state.profileA]};
 if(r.clip9&&!r.clip9.extra)state.used9.push(heardInterval(r.clip9,(state.heardMsA+state.heardMsB)/1000));
 if(state.learning){
   const chosen=r.positions.map((v,i)=>r.touched[i]?v:50);
   state.mix={positions:chosen,signs:r.signs,touched:r.touched,gains:sliderGains(r,chosen)};
   startLearning();state.phase='band';
 }else state.phase='validate';
 state.roundCount++;prepareRound();
};
mixPanel.append(mixClips,mixDone);arena.append(mixPanel);
function renderMix(){
 const r=state.currentTrial;
 $('roundCounterText').textContent='Laras sendiri';
 mixPanel.classList.toggle('learning',!!state.learning);
 mixPanel.querySelector('p').textContent=state.learning?
   'Pilih ikut telinga. Arah A/B dirahsiakan. Ketik peratus untuk tengah. Biarkan jika tak pasti.':
   'Gerakkan slider sambil mendengar. Ketik peratus untuk kembali ke tengah.';
 updateDwellUI();
 mixRows.forEach(({range,reset,row},i)=>{
   row.hidden=i>=r.positions.length;if(row.hidden)return;
   const v=r.positions[i];range.value=v;reset.textContent=(100-v)+'% A · '+v+'% B';
   range.setAttribute('aria-valuetext',reset.textContent);
 });
 mixClips.hidden=!(state.source==='file'&&((state.autoClip&&state.bandClips)||state.runTracks?.length));
 for(const el of mixClips.children){
   const i=Number(el.dataset.clip);
   el.hidden=i>=0?!state.autoClip:i<-1&&(!state.learning||!state.runTracks?.[-i-2]);
   if(i<-1&&state.runTracks?.[-i-2]?.name){
     el.title=state.runTracks[-i-2].name;
     el.setAttribute('aria-label',el.textContent+' · '+el.title);
   }
   el.setAttribute('aria-pressed',i===r.clipBand);
 }
}

// Keep only short decoded clips. A pending batch never mutates the live list.
let trackJob=0;
state.extraTracks=[];
async function trackKey(file,bytes){
 if(!globalThis.crypto?.subtle)return file.name+'|'+file.size;
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}
function cancelExtraLoad(){
 trackJob++;
 if(state.loadingExtra)cancelClipAnalysis?.();
 state.loadingExtra=false;
}
function renderExtraTracks(){
 const tracks=state.extraTracks,locked=!!(state.testActive||state.loadingExtra||state.analyzing);
 const list=$('extraList');
 list.replaceChildren();
 $('extraCount').textContent=tracks.length+'/3';
 $('addTrack').hidden=tracks.length===3;
 $('addTrack').disabled=locked||!state.customBuffer;
 $('clearTracks').hidden=!tracks.length||state.loadingExtra;
 $('clearTracks').disabled=locked;
 $('cancelTracks').hidden=!state.loadingExtra;
 if(!state.loadingExtra)$('extraNote').textContent=state.testActive?'Selesaikan ujian sebelum mengubah lagu.':
   !state.customBuffer?'Pilih lagu utama dahulu.':tracks.length?'Pilih satu lagu untuk semakan akhir. Lagu lain digunakan pada slider.':'Tambah satu demi satu atau pilih sehingga tiga fail.';
 let sliderNumber=2;
 const selected=tracks.find(t=>t.key===state.finalTrackKey)||tracks.at(-1);
 for(const track of tracks){
   const row=uiElement('div','extraTrack');
   const label=uiElement('label',''),radio=uiElement('input','');
   radio.type='radio';radio.name='finalTrack';radio.disabled=locked;
   radio.checked=selected===track;
   radio.setAttribute('aria-label','Semakan akhir · '+track.name);
   radio.onchange=()=>{state.finalTrackKey=track.key;renderExtraTracks()};
   const info=uiElement('span','',track.name);
   info.append(uiElement('small','',radio.checked?'Semakan akhir':'Slider · Lagu '+sliderNumber++));
   label.append(radio,info);
   const replace=uiElement('button','','Ganti'),remove=uiElement('button','','Buang');
   replace.disabled=remove.disabled=locked;
   replace.setAttribute('aria-label','Ganti '+track.name);
   remove.setAttribute('aria-label','Buang '+track.name);
   replace.onclick=()=>{
     const picker=uiElement('input','');
     picker.type='file';picker.accept=$('extraFiles').accept;
     picker.onchange=()=>loadExtraTracks([...picker.files],track);
     picker.click();
   };
   remove.onclick=()=>{
     state.extraTracks=tracks.filter(t=>t!==track);
     if(track.key===state.finalTrackKey)state.finalTrackKey=null;
     renderExtraTracks();
   };
   row.append(label,replace,remove);list.append(row);
 }
}
$('addTrack').onclick=()=>$('extraFiles').click();
$('cancelTracks').onclick=()=>{cancelExtraLoad();refreshSetup()};
$('clearTracks').onclick=()=>{state.extraTracks=[];state.finalTrackKey=null;renderExtraTracks()};
$('extraFiles').onchange=e=>{
 const files=Array.from(e.target.files);e.target.value='';
 loadExtraTracks(files);
};
async function loadExtraTracks(files,replace=null){
 if(!files.length||state.loadingExtra||state.testActive||!state.customBuffer||state.analyzing)return;
 const tracks=[...state.extraTracks],index=tracks.indexOf(replace);
 if(replace&&(index<0||files.length!==1))return;
 if(!replace&&tracks.length+files.length>3)return showToast('Maksimum tiga lagu tambahan. Buang atau ganti satu lagu.','amber');
 const job=++trackJob;
 state.loadingExtra=true;refreshSetup();
 try{
   for(const file of files){
     $('extraNote').textContent='Menganalisis '+file.name;
     const bytes=await file.arrayBuffer(),key=await trackKey(file,bytes);
     if(job!==trackJob)return;
     if(key===state.mainFileKey||tracks.some(t=>t.key===key))
       return showToast('Lagu ini sudah dipilih. Senarai asal dikekalkan.','amber');
     const buf=await audioCtx.decodeAudioData(bytes);
     if(job!==trackJob)return;
     if(buf.duration<8)throw Error();
     const a=await analyzeSongClips(buf,()=>{},()=>job!==trackJob);
     if(job!==trackJob)return;
     if(!a?.clipSpec?.chorus?.some(x=>x>0))throw Error();
     const sr=buf.sampleRate,first=extraStart(buf,a.chorusClip.start);
     const clip=audioCtx.createBuffer(Math.min(2,buf.numberOfChannels),Math.min(18*sr,buf.length-first),sr);
     for(let i=0;i<clip.numberOfChannels;i++){
       const x=clip.getChannelData(i);buf.copyFromChannel(x,i,first);
       const fade=Math.round(sr*.02);
       for(let k=0;k<fade;k++){x[k]*=k/fade;x[x.length-1-k]*=k/fade}
     }
     const track={key,name:file.name,buf:clip,spec:a.clipSpec.chorus};
     if(replace)tracks[index]=track;
     else tracks.push(track);
   }
   if(replace&&state.finalTrackKey===replace.key)state.finalTrackKey=tracks[index].key;
   state.extraTracks=tracks;
 }catch{
   if(job===trackJob)showToast('Senarai asal dikekalkan. Pilih audio minimum 8 saat dengan 6 saat muzik yang jelas.','amber');
 }finally{if(job===trackJob){state.loadingExtra=false;refreshSetup()}}
}
