function updateRoundUI() {
  const budget = getBlindBudget(), curr = Math.min(state.roundCount + 1, budget);
  $('roundCounterText').textContent=state.phase==='validate'?'Semakan akhir':
    isSensitivityTrial()?'Semakan · Pink noise':'Dengar · '+curr+' / maks. '+budget;
  const budgetPart = Math.max(0, Math.min(1, state.roundCount / budget));
  const pct = state.phase==='validate'?99:Math.min(98, Math.round(100 * budgetPart));
  $('testProgressBar').style.width = pct + '%'; $('progressWrap').setAttribute('aria-valuenow', pct);
  $('undoRoundBtn').disabled = state.history.length === 0;
  const mixing=state.phase==='mix'&&!state.cross;
  arena.classList.toggle('mixing',mixing);
  $('mixPanel').hidden=!mixing;
  if(mixing){if(state.currentTrial)renderMix();return}
  const r = state.currentTrial, badge = $('bandHintBadge');
  const final=r?.phase==='validate'||!!state.cross;
  $('finishEarlyBtn').textContent=state.cross?'Keluar':'Tamat awal';
  if(state.cross){
    const count=state.cross.votes.length;
    $('roundCounterText').textContent='Semakan '+(count+1)+' / 3';
    $('undoRoundBtn').disabled=!count;
    $('testProgressBar').style.width=count*100/3+'%';$('progressWrap').setAttribute('aria-valuenow',Math.round(count*100/3));
  }
  const probe=isSensitivityTrial(), show=!final && !!r && $('showHintToggle').checked;
  $('auditionCardC').hidden=!probe;$('auditionCardC').style.display=probe?'block':'none';
  vote.classList.toggle('probing',probe);
  const macro=r?.phase==='macro', band=BANDS[r?.bandIdx], noise=probe||state.source==='pink';
  const cue=$('listenCue');
  badge.classList.toggle('hidden',!show);
  badge.textContent=show?(probe?'Saringan':'Sedang diuji')+' · '+(macro?macroFocus[r.macroIdx]:band.name):'';
  if(show&&r.phase==='detail')badge.textContent='Sedang diuji · '+DETAIL[r.index].name;
  $('listenTitle').textContent=probe?'Mana satu bunyinya berbeza?':'Mana yang lebih sedap didengar?';
  $('listenTask').hidden=show;
  $('listenTask').textContent=state.cross?'Pilih bunyi yang anda suka pada IEM sasaran.':final?'Semakan akhir · Bandingkan keseluruhan bunyi A dan B.':probe?'Pink noise · Dua sama, satu berbeza.':'Dengar A dan B. Kemudian tukar bebas.';
  if(r?.retrying){
    $('listenTask').hidden=false;
    $('listenTask').textContent=r.alternate?'Cuba petikan lain pada jalur yang sama.':'Cuba lagi pada jalur yang sama.';
  }
  cue.hidden=!show;
  cue.textContent='';
  if(show){
    if(r.phase==='detail'){const f=DETAIL[r.index];cue.append(noise?'Perhatikan desiran tinggi':f.cue,uiElement('span','focusHz',f.freq+' Hz'))}
    else if(macro) cue.textContent=noise?[macroCues[0],'Fokus pada berat bunyi rendah.','Bandingkan nada tengah dengan nada rendah dan tinggi.'][r.macroIdx]:macroCues[r.macroIdx];
    else {
      const hz=uiElement('span','focusHz',band.fLo+'–'+band.fHi+' Hz');
      cue.append((noise?noiseFocus:bandFocus)[r.bandIdx],hz);
    }
  }
  $('probeInstructionV5').hidden=!probe;$('probeInstructionV5').textContent=probe?'Saringan sensitiviti: dua bunyi sama, satu berbeza. Pilih bunyi yang berbeza, bukan yang paling sedap.':'';
  $('chooseTieBtn').querySelector('span').textContent=probe?'Pilih C':'Sama suka';
  $('autoToggleBtn').disabled=probe||!!state.passOrder?.length; $('autoLevelBtn').disabled=true; $('autoClipBtn').disabled=probe||!!state.cross;

}

function setAutoBtn(on) {
  $('autoToggleBtn').className = 'px-4 py-2 rounded-full border text-xs font-medium transition flex items-center gap-2 ' +
    (on ? 'bg-cyan-500/15 border-dt-cyan/40 text-dt-cyan' : 'bg-dt-card border-dt-border text-dt-muted hover:text-white');
  $('autoToggleDot').className = 'w-2 h-2 rounded-full ' + (on ? 'bg-dt-cyan pulse-dot' : 'bg-slate-600');
  $('autoToggleBtn').setAttribute('aria-pressed', on);
}
function stopAutoSwitch() {
  state.autoSwitch = false;
  if (autoSwitchTimer) { clearInterval(autoSwitchTimer); autoSwitchTimer = null; }
  setAutoBtn(false);
}
function toggleAutoSwitch() {
  if(isSensitivityTrial()||state.passOrder?.length)return;
  if (state.autoSwitch) { stopAutoSwitch(); return; }
  state.passOrder=[];
  state.autoSwitch = true;lastDwellUiKey='';
  if (!state.isPlaying) startAudio();
  setAutoBtn(true);
  autoSwitchTimer = setInterval(() => {
    if (state.step === 2 && state.isPlaying) setActiveSide(state.activeSide === 'A' ? 'B' : 'A');
  }, 2500);
}
function setAutoLevelBtn() {
  $('autoLevelBtn').className = 'px-4 py-2 rounded-full border text-xs font-medium transition flex items-center gap-2 ' +
    (state.autoLevel ? 'bg-emerald-500/10 border-emerald-500/30 text-dt-emerald' : 'bg-dt-card border-dt-border text-dt-muted');
  $('autoLevelDot').className = 'w-2 h-2 rounded-full ' + (state.autoLevel ? 'bg-dt-emerald' : 'bg-slate-600');
  $('autoLevelBtn').setAttribute('aria-pressed', state.autoLevel);
}

// ---------- Results, Graph & Exports ----------
function detectSignature(a) {
  const low = (a[0] + a[1]) / 2, mid = (a[2] + a[3]) / 2, high = (a[4] + a[5]) / 2;
  if (low > 1.5 && high > 1.5 && mid < 0.8) return { title:'V-Shaped Energetic', desc:'Anda suka bass yang menghentam dan treble yang berkilau serta jelas.' };
  if (low > 1.2 && high < -0.5) return { title:'Warm & Punchy', desc:'Anda lebih selesa dengan bunyi tebal, hangat di bass dan lembut di treble.' };
  if (mid > 1.2 && low < 1.0) return { title:'Vocal Forward', desc:'Fokus telinga anda ialah kejelasan vokal dan instrumen tengah yang intim.' };
  if (high < -1.2 && low < 1.0) return { title:'Dark Smooth', desc:'Anda menggemari bunyi santai tanpa sebarang ketajaman treble.' };
  return { title:'Neutral Studio', desc:'Anda menggemari bunyi yang seimbang merentasi semua julat frekuensi.' };
}

function drawTargetGraph(hoverFreq = null) {
  const canvas = $('targetCanvas'); if (!canvas) return;
  const rect = canvas.getBoundingClientRect(); if (!rect.width) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
  const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
  const w = rect.width, h = rect.height, pad = { top:24, right:20, bottom:32, left:42 };
  const pw = w - pad.left - pad.right, ph = h - pad.top - pad.bottom, fMin = 20, fMax = 20000;
  const included = getPersonalTargetSessions();
  const sr = state.exportSr || 48000;

  const N = 240;
  const sampleFreqs = Array.from({length:N + 1}, (_, i) => fMin * Math.pow(fMax / fMin, i / N));
  getActiveNotches().forEach(n => sampleFreqs.push(n.freq));
  sampleFreqs.sort((a, b) => a - b);
  const raw = sampleFreqs.map(f => ({ f, d:getActiveCurveAt(f, sr) }));
  const normOffset = state.normalizePeak ? -Math.max(...raw.map(p => p.d)) : 0;
  const pts = raw.map(p => ({ f:p.f, d:p.d + normOffset }));
  const indiv = (state.showIndividualCurves && included.length > 1)
    ? included.map(s => pts.map(p => getSessionCurveAt(s, p.f, state.intensity, sr) + normOffset))
    : [];

  // Optional dashed Fitted PEQ curve (FR_target + PEQ_fitted + DC_offset + Notches) in Multi-IEM mode
  let fittedPts = null;
  if (hasMultiTargetIem()) {
    const ti = getSelectedTargetSession(), fit = getMultiIemFit(state.exportSr);
    if (ti && fit) {
      fittedPts = pts.map(p => ({
        f: p.f,
        d: PEQEngine.evalGridAt(ti.frCurve, p.f) + PEQEngine.evalFiltersDb(p.f, fit.filters, state.exportSr) + fit.dcOffset + evalNotchesDb(p.f, state.exportSr) + normOffset
      }));
    }
  }

  const ref=state.overlay;
  const compatible=ref&&hasMultiTargetIem()&&knownRig(ref.rig)&&included[0]?.measurementRig===ref.rig;
  const offset=compatible?getActiveCurveAt(1000,sr)+normOffset-PEQEngine.evalGridAt(ref.curve,1000):0;
  const overlay=compatible?pts.map(p=>PEQEngine.evalGridAt(ref.curve,p.f)+offset):[];
  const note=$('refNote');
  if(note)note.textContent=ref?ref.name+' · '+ref.rig+(compatible?
    ' · Garis kuning putus-putus, sejajar pada 1 kHz.':
    ' · Disembunyikan. Pilih target FR dengan rig yang sama.'):'Paparan sahaja. Audio dan eksport kekal sama.';
  const maxAbs = Math.max(1, ...overlay.map(Math.abs), ...pts.map(p => Math.abs(p.d)), ...indiv.flat().map(Math.abs), ...(fittedPts ? fittedPts.map(p => Math.abs(p.d)) : []));
  const L = [6,10,18,30,50].find(v => v >= maxAbs * 1.1) || 50;
  const dMin = -L, dMax = L;

  const f2x = f => pad.left + (Math.log10(f) - Math.log10(fMin)) / (Math.log10(fMax) - Math.log10(fMin)) * pw;
  const d2y = d => pad.top + (dMax - Math.max(dMin, Math.min(dMax, d))) / (dMax - dMin) * ph;
  ctx.clearRect(0, 0, w, h);
  ctx.font = '10px "JetBrains Mono", monospace'; ctx.textAlign = 'center';
  [20,40,60,100,200,500,1000,2000,5000,10000,20000].forEach(f => {
    const x = f2x(f);
    ctx.strokeStyle = '#141D2E'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, pad.top); ctx.lineTo(x, pad.top + ph); ctx.stroke();
    ctx.fillStyle = '#64748B'; ctx.fillText(f >= 1000 ? (f / 1000) + 'k' : f, x, h - 10);
  });
  ctx.textAlign = 'right';
  [-L, -L / 2, 0, L / 2, L].forEach(d => {
    const y = d2y(d);
    ctx.strokeStyle = d === 0 ? '#334155' : '#141D2E';
    ctx.setLineDash(d === 0 ? [5,5] : []);
    ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + pw, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#64748B'; ctx.fillText((d > 0 ? '+' : '') + d, pad.left - 8, y + 3);
  });

  indiv.forEach((ds, idx) => {
    ctx.strokeStyle = SESSION_COLORS[idx % SESSION_COLORS.length] + '90'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ds.forEach((d, i) => { const x = f2x(pts[i].f), y = d2y(d); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
  });

  ctx.beginPath();
  pts.forEach((p, i) => { const x = f2x(p.f), y = d2y(p.d); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.lineTo(f2x(fMax), d2y(0)); ctx.lineTo(f2x(fMin), d2y(0)); ctx.closePath();
  const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + ph);
  grad.addColorStop(0, 'rgba(34,211,238,.24)'); grad.addColorStop(.5, 'rgba(99,102,241,.05)'); grad.addColorStop(1, 'rgba(99,102,241,.20)');
  ctx.fillStyle = grad; ctx.fill();

  const lg = ctx.createLinearGradient(pad.left, 0, pad.left + pw, 0);
  lg.addColorStop(0, '#22D3EE'); lg.addColorStop(1, '#6366F1');
  ctx.strokeStyle = lg; ctx.lineWidth = 3.2; ctx.lineJoin = 'round';
  ctx.beginPath(); pts.forEach((p, i) => { const x = f2x(p.f), y = d2y(p.d); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();

  if (fittedPts) {
    ctx.save();
    ctx.strokeStyle = '#10B981'; ctx.lineWidth = 1.8; ctx.setLineDash([5,4]);
    ctx.beginPath(); fittedPts.forEach((p, i) => { const x = f2x(p.f), y = d2y(p.d); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
    ctx.restore();
  }

  if(overlay.length){
    ctx.save();ctx.strokeStyle='#facc15';ctx.setLineDash([7,4]);ctx.lineWidth=1.8;
    ctx.beginPath();
    overlay.forEach((d,i)=>{const x=f2x(pts[i].f),y=d2y(d);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
    ctx.stroke();ctx.restore();
  }
  if (hoverFreq !== null) {
    const hx = f2x(hoverFreq), hy = d2y(getActiveCurveAt(hoverFreq, sr) + normOffset);
    ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(hx, pad.top); ctx.lineTo(hx, pad.top + ph); ctx.stroke();
    ctx.fillStyle = '#22D3EE'; ctx.beginPath(); ctx.arc(hx, hy, 5, 0, Math.PI * 2); ctx.fill();
  }

  getActiveNotches().forEach(n => {
    const nx = f2x(n.freq), ny = d2y(getActiveCurveAt(n.freq, sr) + normOffset);
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(nx, ny - 6); ctx.lineTo(nx + 5, ny); ctx.lineTo(nx, ny + 6); ctx.lineTo(nx - 5, ny);
    ctx.closePath(); ctx.fill();
  });
}

function inspectGraph(clientX) {
  const canvas = $('targetCanvas'), tip = $('graphTooltip'), rect = canvas.getBoundingClientRect();
  const padL = 42, padR = 20, pw = rect.width - padL - padR;
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left - padL) / pw));
  const freq = 20 * Math.pow(1000, ratio);
  const off = getNormOffset(state.exportSr);
  const included = getPersonalTargetSessions();
  let html = `<div class="font-bold text-white border-b border-dt-border pb-1 mb-1">${freq >= 1000 ? (freq / 1000).toFixed(2) + ' kHz' : Math.round(freq) + ' Hz'}</div>`;
  html += `<div class="flex justify-between gap-3"><span>${included.length > 1 ? 'Purata' : 'Target'}:</span><span class="text-dt-cyan font-bold">${fmtDb(getActiveCurveAt(freq, state.exportSr) + off)} dB</span></div>`;
  if (hasMultiTargetIem()) {
    const ti = getSelectedTargetSession(), fit = getMultiIemFit(state.exportSr);
    if (ti && fit) {
      const fVal = PEQEngine.evalGridAt(ti.frCurve, freq) + PEQEngine.evalFiltersDb(freq, fit.filters, state.exportSr) + fit.dcOffset + evalNotchesDb(freq, state.exportSr) + off;
      html += `<div class="flex justify-between gap-3 text-[10px] text-dt-emerald"><span>Fitted PEQ:</span><span>${fmtDb(fVal)} dB</span></div>`;
    }
  }
  if (state.showIndividualCurves && included.length > 1) {
    included.slice(0, 5).forEach(s => {
      html += `<div class="flex justify-between gap-3 text-[10px] text-slate-300"><span class="truncate max-w-[110px]">${esc(s.name)}</span><span>${fmtDb(getSessionCurveAt(s, freq, state.intensity, state.exportSr) + off)} dB</span></div>`;
    });
  }
  tip.innerHTML = html; tip.classList.remove('hidden');
  drawTargetGraph(freq);
}

function renderSessionsPanel(skipList = false) {
  renderMasterOptions();
  const list = $('sessionsListContainer'), sel = getSelectedSessions();
  $('selectedSessionsBadge').textContent = `${sel.length} dipilih`;
  const frCount = sel.filter(s => s.frCurve).length;
  const warn = $('mixedScaleWarning'), diagNow = getApreDiagnostics();
  const mixedShelf=(!frCount||state.combineMode!=='target')&&compatibleShelves(sel).length!==sel.length;
  const showWarn = mixedShelf||state.combineMode === 'target' && ((frCount > 0 && frCount < sel.length) || diagNow.rigWarning || (Array.isArray(state.externalTargetFr) && !isExternalTargetRigCompatible()));
  warn.classList.toggle('hidden', !showWarn); warn.classList.toggle('flex', showWarn);
  warn.querySelector('p').innerHTML = diagNow.rigWarning || (Array.isArray(state.externalTargetFr) && !isExternalTargetRigCompatible())
    ? '⚠️ FR daripada rig/coupler berlainan atau tidak diketahui tidak boleh dianggap setara. DeltaTune mengasingkan kumpulan rig yang berlainan; pastikan insertion, fit, normalisasi dan kaedah pengukuran sepadan. External target dengan rig berlainan tidak ditawarkan.'
    : 'Anda menggabungkan sesi <strong>dengan FR</strong> bersama sesi <strong>Delta Sahaja</strong> — sesi Delta Sahaja dikecualikan daripada purata Target mutlak.';

  if(mixedShelf)warn.querySelector('p').textContent='Profil 45 dan 60 Hz diasingkan. Purata delta menggunakan kumpulan profil pertama sahaja.';
  checkResult.textContent='';
  const diag = state.combineMode==='target'?getApreDiagnostics():{included:0};
  const targetOpts = state.combineMode === 'target' ? getPersonalTargetSessions().filter(x => Array.isArray(x.frCurve)) : [];
  if (diag.included > 0 && isExternalTargetRigCompatible()) targetOpts.push({id:'__external__', name:(state.externalTargetName || 'IEM luaran') + ' · External'});
  $('apreStatusBadge').textContent = state.combineMode==='delta'?'Delta':diag.included ? `${diag.included} FR · ${diag.excluded} dikecualikan` : 'Menunggu FR';
  $('apreStatusBadge').className = 'text-[10px] rounded-full px-2 py-0.5 ' + (diag.included ? 'bg-cyan-500/15 text-dt-cyan' : 'bg-slate-800 text-slate-300');
  $('apreStatusText').textContent = state.combineMode!=='target'?'Delta sahaja menunjukkan perubahan EQ relatif.':diag.included
    ? `Kumpulan aktif mengikut FR pertama yang dipilih dalam senarai. ${diag.included} sesi digunakan, ${diag.excluded} diasingkan. ${diag.unknownRig?'Rig belum disahkan. Hanya satu sesi digunakan.':''} Pemberat ialah anggaran model.`
    : 'Import FR mentah bagi setiap IEM. Tanpa FR, hanya perubahan EQ relatif tersedia.';
  if(state.externalTargetFr)$('externalTargetStatus').textContent=isExternalTargetRigCompatible()
    ?'FR luaran serasi mengikut label rig. Semak nama IEM sasaran di bawah.'
    :'FR luaran tidak digunakan. Sahkan rig yang sama bagi sumber dan sasaran dalam Target peribadi.';
  const targetWrap = $('targetIemSelectorWrap'), targetSelect = $('targetIemSelect');
  if (targetOpts.length) {
    if (!targetOpts.some(x => x.id === state.targetIemId)) state.targetIemId = targetOpts[0].id;
    targetWrap.classList.remove('hidden');
    targetSelect.innerHTML = targetOpts.map(x => `<option value="${esc(x.id)}" ${x.id === state.targetIemId ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    const fit = getMultiIemFit(state.exportSr), rmseBadge = $('peqRmseBadge');
    if (rmseBadge && fit) {
      rmseBadge.textContent = `Ralat padanan hingga 10 kHz: ${fit.rmse10k.toFixed(2)} dB (${fit.filters.length} jalur)`;
      rmseBadge.classList.remove('hidden');
    }
    $('targetIemExplain').textContent = 'Garis padu menunjukkan target. Garis hijau putus-putus menunjukkan jangkaan bunyi IEM selepas EQ. FR luaran hanya digunakan untuk mengira EQ.';
  } else {
    targetWrap.classList.add('hidden');
    if ($('peqRmseBadge')) $('peqRmseBadge').classList.add('hidden');
  }

  const included = getPersonalTargetSessions();
  $('graphMainTitle').textContent = hasMultiTargetIem() && included.length > 1
    ? `Personal Target Purata (${included.length} sesi) • 20 Hz – 20 kHz`
    : hasMultiTargetIem()?'Target peribadi (20 Hz – 20 kHz)':'Delta EQ (20 Hz – 20 kHz)';

  if (skipList) return;
  if (!state.sessions.length) {
    list.innerHTML = `<div class="col-span-full text-center py-6 rounded-2xl bg-dt-bg border border-dashed border-dt-border text-xs text-dt-muted">Belum ada sesi disimpan. Lengkapkan ujian buta atau klik <strong>+ Simpan Sesi Semasa</strong>.</div>`;
    return;
  }
  list.innerHTML = state.sessions.map((s, idx) => {
    const checked = state.selectedSessionIds.includes(s.id);
    const color = SESSION_COLORS[idx % SESSION_COLORS.length];
    const badge = s.frCurve
      ? `<span class="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-dt-emerald border border-emerald-500/30" title="${esc(s.frName || '')}">FR + Delta</span>`
      : `<span class="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-dt-border">Delta</span>`;
    return `
      <div class="p-3.5 rounded-2xl bg-dt-bg border ${checked ? 'border-indigo-500/50' : 'border-dt-border'} space-y-2.5">
        <div class="flex items-start justify-between gap-2">
          <label class="flex items-start gap-2.5 cursor-pointer min-w-0">
            <input type="checkbox" data-session-check="${esc(s.id)}" ${checked ? 'checked' : ''} class="mt-1 accent-indigo-400 w-4 h-4 shrink-0">
            <div class="min-w-0">
              <p class="text-sm font-semibold text-white truncate"><span class="inline-block w-2 h-2 rounded-full mr-1.5" style="background:${color}"></span>${esc(s.name)}${isDraft(s)?' · Draf':''}</p>
              <p class="text-[11px] text-dt-muted mt-0.5">${esc(s.date || '')} • ${esc(s.mode || '')}</p>
            </div>
          </label>
          ${badge}
        </div>
        ${(s.excludeLearning||learningPool([s],s.measurementRig).length)?`<label class="fineprint"><input type="checkbox" data-learn-id="${esc(s.id)}" ${s.excludeLearning?'':'checked'}> Guna untuk pembelajaran</label>`:''}
        ${isDraft(s)&&!s.archived&&s.testEngine!=='slider-1'?'<button class="recover6" data-recheck="'+esc(s.id)+'">Halus Lagi · Semak Draf →</button>':''}
        ${recoveryBand(s)>=0?'<button class="recover6" data-recover="'+esc(s.id)+'">Pulihkan · '+BANDS[recoveryBand(s)].name+' →</button>':''}
        ${s.frCurve?`<label class="text-xs text-dt-muted">Rig FR <select data-session-rig="${esc(s.id)}" class="bg-dt-card text-white rounded-lg px-2 py-2">${['unknown','711','5128','other'].map(k=>`<option value="${k}" ${k===(s.measurementRig||'unknown')?'selected':''}>${({unknown:'Sahkan rig',other:'Lain-lain'})[k]||k}</option>`).join('')}</select></label>`:''}
        <div class="flex items-center gap-2 pt-2 border-t border-dt-border/60 text-[11px]">
          <button data-rename-session="${esc(s.id)}" class="px-2.5 py-1.5 rounded-lg bg-dt-card hover:bg-slate-800 border border-dt-border text-slate-300 transition">Tukar Nama</button>
          <button data-fr-session="${esc(s.id)}" class="px-2.5 py-1.5 rounded-lg bg-dt-card hover:bg-slate-800 border border-dt-border text-dt-cyan transition">${s.frCurve ? 'Ganti FR' : 'Import FR'}</button>
          <button data-delete-session="${esc(s.id)}" class="ml-auto px-2.5 py-1.5 rounded-lg hover:bg-rose-500/15 text-rose-400 transition">Padam</button>
        </div>
      </div>`;
  }).join('');

  if(state.testActive&&state.refining){
    for(const el of list.querySelectorAll('[data-session-rig],[data-fr-session],[data-delete-session],[data-rename-session]')){
      const id=el.dataset.sessionRig??el.dataset.frSession??el.dataset.deleteSession??el.dataset.renameSession;
      if(id===state.lastSavedSessionId)el.disabled=true;
    }
  }
  list.querySelectorAll('[data-learn-id]').forEach(el=>el.onchange=()=>{
    const s=state.sessions.find(x=>x.id===el.dataset.learnId);
    if(s){s.excludeLearning=!el.checked;persistSessions();renderResults()}
  });
  list.querySelectorAll('[data-session-rig]').forEach(el=>el.onchange=()=>{
    const session=state.sessions.find(s=>s.id===el.dataset.sessionRig);
    if(!session)return;
    session.measurementRig=el.value;invalidatePeqCache();persistSessions();renderResults();
  });
  list.querySelectorAll('[data-session-check]').forEach(cb => cb.addEventListener('change', () => {
    const id = cb.dataset.sessionCheck;
    const session=state.sessions.find(x=>x.id===id);
    if(cb.checked&&isDraft(session)&&!confirm('Bukti tidak mencukupi. Gunakan draf ini untuk pratonton, gabungan dan eksport semasa?')){cb.checked=false;return}
    state.pendingDraft=null;
    state.selectedSessionIds = cb.checked ? [...new Set([...state.selectedSessionIds, id])] : state.selectedSessionIds.filter(x => x !== id);
    renderResults();
  }));
  list.querySelectorAll('[data-rename-session]').forEach(b => b.addEventListener('click', () => {
    const s = state.sessions.find(x => x.id === b.dataset.renameSession); if (!s) return;
    const n = prompt('Nama baru untuk sesi IEM ini:', s.name);
    if (n && n.trim()) { s.name = n.trim().slice(0, 40); persistSessions(); renderResults(); }
  }));
  list.querySelectorAll('[data-fr-session]').forEach(b => b.addEventListener('click', () => {
    state.replaceFrTargetId = b.dataset.frSession; $('replaceFrInput').click();
  }));
  list.querySelectorAll('[data-recheck]').forEach(b=>b.onclick=()=>recheckDraft(b.dataset.recheck));
  list.querySelectorAll('[data-recover]').forEach(b=>b.onclick=()=>recoverDraft(b.dataset.recover));
  list.querySelectorAll('[data-delete-session]').forEach(b => b.addEventListener('click', () => {
    const s = state.sessions.find(x => x.id === b.dataset.deleteSession); if (!s) return;
    if(state.testActive&&state.refining&&s.id===state.lastSavedSessionId)return showToast('Selesaikan ujian sesi ini dahulu.','amber');
    if (!confirm(`Padam sesi "${s.name}"?`)) return;
    state.sessions = state.sessions.filter(x => x.id !== s.id);
    state.selectedSessionIds = state.selectedSessionIds.filter(x => x !== s.id);
    if(persistSessions())showToast('Sesi dipadam.', 'amber');
    renderResults();
  }));
}

// Interactive band chips: allows ±0.5 dB live micro-tweaking when 0 or 1 session is active
function tweakBandDelta(bandIdx, step) {
  if(state.testActive)return showToast('Selesaikan ujian sebelum menyunting EQ.','amber');
  const sel = getSelectedSessions();
  if (sel.length === 1) {
    const s = sel[0];
    if (!Array.isArray(s.deltas) || s.deltas.length !== NB) s.deltas = sessionBands(s).map(b => s.deltaCurve ? PEQEngine.evalGridAt(s.deltaCurve, b.freq) : 0);
    s.deltas[bandIdx] = Math.max(-9, Math.min(9, Math.round((s.deltas[bandIdx] + step) * 10) / 10));
    s.deltaCurve=LOG_FREQS.map(f=>Math.round((PEQEngine.evalBandsDb(f,s.deltas,48000,sessionBands(s))+fineAt(f,s.fine))*100)/100);
    s.posteriorDistributions=null;
    if(s.review&&!s.review.flags.includes('EQ disunting selepas ujian'))s.review.flags.push('EQ disunting selepas ujian');
    state.deltas = [...s.deltas];state.fine=[...fineOf(s)];
    persistSessions();
  } else if (sel.length === 0) {
    state.deltas[bandIdx] = Math.max(-9, Math.min(9, Math.round((state.deltas[bandIdx] + step) * 10) / 10));
  }
  renderResults();
}

function renderBandChips() {
  const off = getNormOffset(state.exportSr), sel = getSelectedSessions(), editable = !state.testActive && sel.length <= 1;
  const personalDeltas = getPersonalDeltaGains(state.intensity);
  const showDeltaSub = state.combineMode === 'target' && sel.some(s => Array.isArray(s.frCurve));
  $('bandChipsContainer').innerHTML = sessionBands(getPersonalTargetSessions()[0]).map((b, i) => {
    const v = getActiveCurveAt(b.freq, state.exportSr) + off;
    const col = v > 0.2 ? 'text-dt-cyan' : v < -0.2 ? 'text-indigo-300' : 'text-slate-400';
    return `<div class="p-3 rounded-2xl bg-dt-bg border border-dt-border flex flex-col gap-1.5">
      <div class="flex items-center justify-between gap-1">
        <span class="text-[11px] text-dt-muted truncate">${b.name}</span>
        <span class="text-[10px] font-mono text-slate-600">${b.freq >= 1000 ? b.freq / 1000 + 'k' : b.freq}Hz</span>
      </div>
      <div class="flex items-center justify-between gap-1">
        <div class="flex flex-col min-w-0 gap-0.5">
          <span class="text-sm font-bold font-mono ${col}">${fmtDb(v)} dB</span>
          ${showDeltaSub ? `<span class="text-[10px] font-mono text-dt-muted">Δ ${fmtDb(personalDeltas[i])} dB</span>` : ''}
        </div>
        ${editable ? `<div class="flex items-center gap-1">
          <button data-tweak-band="${i}" data-tweak-dir="-0.5" aria-label="Kurang ${esc(b.name)}" class="w-6 h-6 rounded-md bg-dt-card hover:bg-slate-800 border border-dt-border text-xs font-mono text-slate-300">−</button>
          <button data-tweak-band="${i}" data-tweak-dir="0.5" aria-label="Tambah ${esc(b.name)}" class="w-6 h-6 rounded-md bg-dt-card hover:bg-slate-800 border border-dt-border text-xs font-mono text-slate-300">+</button>
        </div>` : ''}
      </div>
    </div>`;
  }).join('');
  if (editable) {
    $('bandChipsContainer').querySelectorAll('[data-tweak-band]').forEach(btn => btn.addEventListener('click', () => {
      tweakBandDelta(Number(btn.dataset.tweakBand), Number(btn.dataset.tweakDir));
    }));
  }
}
