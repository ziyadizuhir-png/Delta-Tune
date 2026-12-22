// ---------- Web Audio Engine ----------
let audioCtx = null, masterGain = null, limiter = null, softClipper = null, analyser = null, sourceBus = null, srcNode = null;
let loopTimer = null, autoSwitchTimer = null;
let filtersA = [], filtersB = [], notchFiltersA = [], busA = null, busB = null, trimA = null, trimB = null;
let meterRaf = null, pinkBuf = null, hatBuf = null;
let probeOsc = null, probeNoiseSrc = null, probeBp1 = null, probeBp2 = null, probeModeGain = null, probeSafetyGain = null;
let probeAutoStopTimer = null, probeCountdownTimer = null;

const volToGain = v => v * v;

// ---------- Treble Peak Detector & Notch Filters ----------
function loadNotches() {
  try {
    const parsed = JSON.parse(localStorage.getItem(NOTCH_STORAGE_KEY) || '[]');
    if (Array.isArray(parsed)) {
      const usedSlots = new Set();
      state.notchFilters = parsed.filter(n => n && typeof n.id === 'string' && !isNaN(n.freq) && !isNaN(n.gain) && !isNaN(n.q))
        .slice(0, MAX_NOTCHES)
        .map(n => {
          let slot = Number.isInteger(n.slot) && n.slot >= 0 && n.slot < MAX_NOTCHES && !usedSlots.has(n.slot) ? n.slot : -1;
          if (slot < 0) for (let i = 0; i < MAX_NOTCHES; i++) if (!usedSlots.has(i)) { slot = i; break; }
          if (slot >= 0) usedSlots.add(slot);
          return {
            id: n.id, slot,
            freq: Math.max(1000, Math.min(12000, Math.round(Number(n.freq)))),
            gain: Math.max(-9, Math.min(3, Math.round(Number(n.gain) * 2) / 2)),
            q: Math.max(1.5, Math.min(12, Math.round(Number(n.q) * 2) / 2)),
            enabled: Boolean(n.enabled),
          };
        });
    }
  } catch (e) { state.notchFilters = []; }
}
function persistNotches() {
  try { localStorage.setItem(NOTCH_STORAGE_KEY, JSON.stringify(state.notchFilters)); } catch (e) {}
}
function activeManualNotches(){
 if(state.step===3&&!getSelectedSessions().length)return [];
 return state.includeNotches?state.notchFilters.filter(n=>n.enabled&&n.gain!==0&&!rawSessionPeaks().some(p=>n.gain<0&&Math.abs(Math.log2(p.freq/n.freq))<.08)):[];
}
function getActiveNotches(sr=state.exportSr||48000) {
  return [...targetPeaks(sr),...activeManualNotches()];
}
function evalNotchesDb(freq, sr = 48000) {
  const active = getActiveNotches(sr);
  if (!active.length) return 0;
  let sum = 0;
  for (const n of active) sum += PEQEngine.biquadMagDb(freq, { type:'peaking', freq:n.freq, gain:n.gain, q:n.q }, sr);
  return sum;
}

const probeSliderToFreq = val => Math.round(1000 * Math.pow(12, Math.max(0, Math.min(1000, val)) / 1000));
const probeFreqToSlider = freq => Math.round(1000 * Math.log(Math.max(1000, Math.min(12000, freq)) / 1000) / Math.log(12));
const probeVolToGain = pct => 0.125 * Math.pow(Math.max(0, Math.min(35, pct)) / 35, 1.5);
const probeNoiseMakeup = freq => PEQEngine.calcProbeNoiseMakeup(freq, audioCtx?.sampleRate || 48000, 0.095);

function updateHeaderAudioDot() {
  const dot = $('headerAudioDot');
  if (!dot) return;
  const cls = state.probe.playing ? 'bg-dt-amber pulse-dot' : state.isPlaying ? 'bg-dt-emerald pulse-dot' : 'bg-slate-500';
  dot.className = 'w-2 h-2 rounded-full ' + cls;
}

function updateProbeUI() {
  const f = state.probe.freq;
  $('probeFreqReadout').textContent = f >= 1000 ? `${(f / 1000).toFixed(2)} kHz` : `${f} Hz`;
  $('probeFreqSlider').value = probeFreqToSlider(f);
  $('probeVolVal').textContent = `${state.probe.vol}%`;
  $('probeVolSlider').value = state.probe.vol;
  const zone = $('probeZoneHint');
  if (f < 5000) {
    zone.className = 'text-[11px] text-amber-200/95 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2';
    zone.textContent = 'Zon sensitiviti vokal semula jadi (ISO 226, 1–5 kHz) — jangan potong membuta tuli; semak dengan muzik dahulu.';
  } else {
    zone.className = 'text-[11px] text-cyan-200/90 bg-cyan-500/10 border border-cyan-500/20 rounded-xl px-3 py-2';
    zone.textContent = 'Zon resonans IEM (5–12 kHz) — sesuai untuk mengesan puncak sempit, kemudian sahkan semula dengan pink noise atau muzik.';
  }
  document.querySelectorAll('.probe-mode-btn').forEach(b => b.classList.toggle('on', b.dataset.probeMode === state.probe.mode));
  $('probePlayLabel').textContent = state.probe.playing ? `Henti (${state.probe.timerSec}s)` : 'Main Nada';
  $('probePlayDot').className = 'w-2 h-2 rounded-full ' + (state.probe.playing ? 'bg-dt-amber pulse-dot' : 'bg-slate-500');
  $('probeTimerText').textContent = state.probe.playing
    ? `Aktif • mati automatik dalam ${state.probe.timerSec}s`
    : 'Mati automatik: 30s • Menutup audio utama semasa aktif';
  updateHeaderAudioDot();
}

function stopProbe() {
  state.probe.playing = false;
  clearTimeout(probeAutoStopTimer); probeAutoStopTimer = null;
  clearInterval(probeCountdownTimer); probeCountdownTimer = null;

  // Detach the active nodes immediately so a fast restart can create a clean new graph.
  const nodes = {
    osc:probeOsc, noiseSrc:probeNoiseSrc, bp1:probeBp1, bp2:probeBp2,
    modeGain:probeModeGain, safetyGain:probeSafetyGain,
  };
  probeOsc = probeNoiseSrc = probeBp1 = probeBp2 = probeModeGain = probeSafetyGain = null;

  const now = audioCtx ? audioCtx.currentTime : 0;
  if (nodes.safetyGain && audioCtx) {
    try {
      const param = nodes.safetyGain.gain;
      param.cancelScheduledValues(now);
      param.setValueAtTime(Math.max(0.0001, Number.isFinite(param.value) ? param.value : probeVolToGain(state.probe.vol)), now);
      param.linearRampToValueAtTime(0.0001, now + 0.025);
    } catch (e) {}
  }
  setTimeout(() => {
    [nodes.osc, nodes.noiseSrc].forEach(node => {
      if (!node) return;
      try { node.stop(); } catch (e) {}
      try { node.disconnect(); } catch (e) {}
    });
    [nodes.bp1, nodes.bp2, nodes.modeGain, nodes.safetyGain].forEach(node => {
      if (node) { try { node.disconnect(); } catch (e) {} }
    });
  }, 40);

  state.probe.timerSec = 30;
  updateProbeUI();
}

function startProbe() {
  if (state.isPlaying) stopAudio();
  stopProbe();
  ensureAudio();
  state.gapUntil7=0;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  probeModeGain = audioCtx.createGain();
  probeSafetyGain = audioCtx.createGain();
  probeSafetyGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  probeSafetyGain.gain.linearRampToValueAtTime(probeVolToGain(state.probe.vol), audioCtx.currentTime + 0.04);
  probeModeGain.connect(probeSafetyGain);
  probeSafetyGain.connect(limiter);

  if (state.probe.mode === 'sine') {
    probeOsc = audioCtx.createOscillator();
    probeOsc.type = 'sine';
    probeOsc.frequency.setValueAtTime(state.probe.freq, audioCtx.currentTime);
    probeModeGain.gain.setValueAtTime(1.0, audioCtx.currentTime);
    probeOsc.connect(probeModeGain);
    probeOsc.start();
  } else {
    probeNoiseSrc = audioCtx.createBufferSource();
    probeNoiseSrc.buffer = createPinkNoiseBuffer();
    probeNoiseSrc.loop = true;
    probeBp1 = audioCtx.createBiquadFilter();
    probeBp2 = audioCtx.createBiquadFilter();
    [probeBp1, probeBp2].forEach(bp => {
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(state.probe.freq, audioCtx.currentTime);
      bp.Q.setValueAtTime(5.0, audioCtx.currentTime);
    });
    probeModeGain.gain.setValueAtTime(probeNoiseMakeup(state.probe.freq), audioCtx.currentTime);
    probeNoiseSrc.connect(probeBp1);
    probeBp1.connect(probeBp2);
    probeBp2.connect(probeModeGain);
    probeNoiseSrc.start();
  }

  state.probe.playing = true;
  state.probe.timerSec = 30;
  probeAutoStopTimer = setTimeout(() => { stopProbe(); showToast('Nada dihentikan automatik (had keselamatan 30s).', 'amber'); }, 30000);
  probeCountdownTimer = setInterval(() => { state.probe.timerSec = Math.max(0, state.probe.timerSec - 1); updateProbeUI(); }, 1000);
  updateProbeUI();
}

function setProbeFreq(freq) {
  state.probe.freq = Math.max(1000, Math.min(12000, Math.round(freq)));
  if (audioCtx && state.probe.playing) {
    const now = audioCtx.currentTime;
    if (probeOsc) probeOsc.frequency.setTargetAtTime(state.probe.freq, now, 0.015);
    if (probeBp1 && probeBp2) {
      probeBp1.frequency.setTargetAtTime(state.probe.freq, now, 0.015);
      probeBp2.frequency.setTargetAtTime(state.probe.freq, now, 0.015);
      probeModeGain.gain.setTargetAtTime(probeNoiseMakeup(state.probe.freq), now, 0.02);
    }
  }
  updateProbeUI();
}

function renderNotchList() {
  const list = $('notchListContainer');
  $('notchCountBadge').textContent = `(${state.notchFilters.length}/${MAX_NOTCHES})`;
  $('clearNotchesBtn').classList.toggle('hidden', state.notchFilters.length === 0);
  if (!state.notchFilters.length) {
    list.innerHTML = `<div class="text-center py-4 rounded-xl bg-dt-bg border border-dashed border-dt-border text-xs text-dt-muted">Belum ada puncak ditanda. Gerakkan slider ke frekuensi puncak, kemudian tekan <strong>+ Tanda Puncak</strong>.</div>`;
    return;
  }
  list.innerHTML = state.notchFilters.map(n => `
    <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-3 rounded-xl bg-dt-bg border ${n.enabled ? 'border-amber-500/35' : 'border-dt-border opacity-60'}">
      <label class="sm:col-span-2 flex items-center gap-2 text-xs font-medium text-white cursor-pointer">
        <input type="checkbox" data-notch-toggle="${esc(n.id)}" ${n.enabled ? 'checked' : ''} class="accent-amber-400 w-4 h-4"><span>Aktif</span>
      </label>
      <div class="sm:col-span-3 flex items-center gap-1.5 text-[11px]">
        <span class="text-dt-muted w-7">Fc</span>
        <input type="number" min="1000" max="12000" step="10" value="${n.freq}" data-notch-field="freq" data-notch-id="${esc(n.id)}" class="w-full px-2 py-1.5 rounded-lg bg-dt-card border border-dt-border font-mono text-white text-xs">
        <span class="text-dt-muted">Hz</span>
      </div>
      <div class="sm:col-span-3 flex items-center gap-1.5 text-[11px]">
        <span class="text-dt-muted w-8">Gain</span>
        <input type="number" min="-9" max="3" step="0.5" value="${n.gain}" data-notch-field="gain" data-notch-id="${esc(n.id)}" class="w-full px-2 py-1.5 rounded-lg bg-dt-card border border-dt-border font-mono text-dt-amber text-xs">
        <span class="text-dt-muted">dB</span>
      </div>
      <div class="sm:col-span-2 flex items-center gap-1.5 text-[11px]">
        <span class="text-dt-muted">Q</span>
        <input type="number" min="1.5" max="12" step="0.5" value="${n.q}" data-notch-field="q" data-notch-id="${esc(n.id)}" class="w-full px-2 py-1.5 rounded-lg bg-dt-card border border-dt-border font-mono text-white text-xs">
      </div>
      <div class="sm:col-span-2 flex items-center justify-end gap-1.5">
        <button data-notch-test="${esc(n.id)}" class="px-2.5 py-1.5 rounded-lg bg-dt-card hover:bg-slate-800 border border-dt-border text-[11px] font-medium text-dt-cyan transition">Uji</button>
        <button data-notch-del="${esc(n.id)}" class="px-2.5 py-1.5 rounded-lg hover:bg-rose-500/15 text-[11px] text-rose-400 transition">Padam</button>
      </div>
    </div>`).join('');

  list.querySelectorAll('[data-notch-toggle]').forEach(cb => cb.addEventListener('change', () => {
    const n = state.notchFilters.find(x => x.id === cb.dataset.notchToggle); if (!n) return;
    n.enabled = cb.checked; persistNotches(); renderResults();
  }));
  list.querySelectorAll('[data-notch-field]').forEach(inp => inp.addEventListener('change', () => {
    const n = state.notchFilters.find(x => x.id === inp.dataset.notchId); if (!n) return;
    const f = inp.dataset.notchField, v = Number(inp.value);
    if (f === 'freq') n.freq = Math.max(1000, Math.min(12000, Math.round(isNaN(v) ? n.freq : v)));
    if (f === 'gain') n.gain = Math.max(-9, Math.min(3, Math.round((isNaN(v) ? n.gain : v) * 2) / 2));
    if (f === 'q') n.q = Math.max(1.5, Math.min(12, Math.round((isNaN(v) ? n.q : v) * 2) / 2));
    inp.value = String(n[f]);
    persistNotches(); renderResults({ skipNotchList:true });
  }));
  list.querySelectorAll('[data-notch-test]').forEach(btn => btn.addEventListener('click', () => {
    const n = state.notchFilters.find(x => x.id === btn.dataset.notchTest); if (!n) return;
    setProbeFreq(n.freq); startProbe();
  }));
  list.querySelectorAll('[data-notch-del]').forEach(btn => btn.addEventListener('click', () => {
    state.notchFilters = state.notchFilters.filter(x => x.id !== btn.dataset.notchDel);
    persistNotches(); renderResults();
  }));
}

function makeSoftClipCurve() {
  const n = 2048, curve = new Float32Array(n), knee = 0.92;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1, ax = Math.abs(x);
    curve[i] = ax <= knee ? x : Math.sign(x) * (knee + (1 - knee) * Math.tanh((ax - knee) / (1 - knee)));
  }
  return curve;
}

function ensureAudio() {
  if (audioCtx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  audioCtx = new AC();
  audioCtx.addEventListener('statechange',()=>{
    if(state.step===2){
      state.dwellStartedAt=0;
      if(audioCtx.state==='running')beginDwell();
      else if(state.isPlaying)stopAudio();
      updateDwellUI();
    }
  });
  masterGain = audioCtx.createGain(); masterGain.gain.value = volToGain(state.volume);
  analyser = audioCtx.createAnalyser(); analyser.fftSize = 128;
  busA = audioCtx.createGain(); busB = audioCtx.createGain();
  trimA = audioCtx.createGain(); trimB = audioCtx.createGain();
  busA.gain.value = 1; busB.gain.value = 0;

  // Dynamic 10-slot PEQ pool on Bus A (6 fixed bands in Step 2; up to 10 dynamic AutoEQ filters in Step 3)
  filtersA = Array.from({length:MAX_PEQ_SLOTS}, (_, i) => {
    const f = audioCtx.createBiquadFilter(), b = BANDS[i] || { type:'peaking', freq:1000, q:1.0 };
    f.type = b.type; f.frequency.value = b.freq; f.Q.value = b.q; f.gain.value = 0;
    return f;
  });
  filtersB = AUDITION.map(b => {
    const f = audioCtx.createBiquadFilter();
    f.type = b.type; f.frequency.value = b.freq; f.Q.value = b.q; f.gain.value = 0;
    return f;
  });
  for (let i = 0; i < MAX_PEQ_SLOTS - 1; i++) filtersA[i].connect(filtersA[i + 1]);
  for (let i = 0; i < AUDITION.length - 1; i++) filtersB[i].connect(filtersB[i + 1]);

  notchFiltersA = Array.from({length:MAX_NOTCHES}, () => {
    const f = audioCtx.createBiquadFilter();
    f.type = 'peaking'; f.frequency.value = 8000; f.Q.value = 5.0; f.gain.value = 0;
    return f;
  });
  peakA=peakChain(trimA,filtersA[0]);
  filtersA[MAX_PEQ_SLOTS - 1].connect(notchFiltersA[0]);
  for (let i = 0; i < MAX_NOTCHES - 1; i++) notchFiltersA[i].connect(notchFiltersA[i + 1]);
  notchFiltersA[MAX_NOTCHES - 1].connect(busA);
  busA.connect(masterGain);

  peakB=peakChain(trimB,filtersB[0]); filtersB[AUDITION.length - 1].connect(busB); busB.connect(masterGain);

  // Compressor and oversampled soft clipping. No calibrated true-peak guarantee.
  limiter = audioCtx.createDynamicsCompressor();
  limiter.threshold.value = -1.0; limiter.knee.value = 3.0; limiter.ratio.value = 20.0;
  limiter.attack.value = 0.002; limiter.release.value = 0.05;
  softClipper = audioCtx.createWaveShaper();
  softClipper.curve = makeSoftClipCurve();
  softClipper.oversample = '2x';
  masterGain.connect(limiter); limiter.connect(softClipper); softClipper.connect(analyser); analyser.connect(audioCtx.destination);
  recreateSourceBus();
}

function recreateSourceBus() {
  const oldBus = sourceBus, t0 = audioCtx.currentTime;
  if (oldBus) {
    try {
      if (typeof oldBus.gain.cancelAndHoldAtTime === 'function') oldBus.gain.cancelAndHoldAtTime(t0);
      else { oldBus.gain.cancelScheduledValues(t0); oldBus.gain.setValueAtTime(Math.max(0.0001, oldBus.gain.value), t0); }
      oldBus.gain.linearRampToValueAtTime(0.0001, t0 + 0.025);
    } catch (e) {}
    setTimeout(() => { try { oldBus.disconnect(); } catch (e) {} }, 45);
  }
  sourceBus = audioCtx.createGain();
  sourceBus.gain.setValueAtTime(0.0001, t0);
  sourceBus.gain.linearRampToValueAtTime(0.5, t0 + 0.05);
  sourceBus.connect(trimA);
  sourceBus.connect(trimB);
}

function createPinkNoiseBuffer() {
  if (pinkBuf && pinkBuf.sampleRate === audioCtx.sampleRate) return pinkBuf;
  const samples = PEQEngine.generateFftPinkNoiseSamples(audioCtx.sampleRate, 0.095);
  const buf = audioCtx.createBuffer(1, samples.length, audioCtx.sampleRate);
  buf.getChannelData(0).set(samples);
  pinkBuf = buf; return buf;
}

function getHatBuffer() {
  if (hatBuf && hatBuf.sampleRate === audioCtx.sampleRate) return hatBuf;
  const n = Math.floor(audioCtx.sampleRate * 0.06);
  const nb = audioCtx.createBuffer(1, n, audioCtx.sampleRate), nd = nb.getChannelData(0);
  for (let i = 0; i < n; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / n);
  hatBuf = nb; return nb;
}

// Upgraded: look-ahead Web Audio clock scheduler (zero UI-thread drift)
function startSynthLoop() {
  const chords = [
    [55,110,164.81,220,277.18,329.63,659.25,1318.5],
    [43.65,87.31,130.81,174.61,220,261.63,523.25,1046.5],
    [49,98,146.83,196,246.94,293.66,587.33,1174.66],
    [41.20,82.41,123.47,164.81,196,246.94,493.88,987.77],
  ];
  let idx = 0;
  const bus = sourceBus;
  let nextTime = audioCtx.currentTime + 0.05;
  const triggerChord = (t, chord) => {
    chord.forEach((freq, i) => {
      const osc = audioCtx.createOscillator(), g = audioCtx.createGain(), lp = audioCtx.createBiquadFilter();
      osc.type = i < 2 ? 'sawtooth' : (i === 7 ? 'sawtooth' : 'triangle');
      osc.frequency.setValueAtTime(freq, t);
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(i < 2 ? 450 : 12000, t);
      const peak = i < 2 ? 0.05 : (i === 7 ? 0.012 : 0.025);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.9);
      osc.connect(lp); lp.connect(g); g.connect(bus);
      osc.start(t); osc.stop(t + 3.0);
    });
  };
  const pump = () => {
    if (!state.isPlaying || state.source !== 'synth' || bus !== sourceBus) return;
    if (nextTime < audioCtx.currentTime - 0.1) nextTime = audioCtx.currentTime + 0.02;
    while (nextTime < audioCtx.currentTime + 0.4) {
      triggerChord(nextTime, chords[idx % chords.length]);
      idx++; nextTime += 2.6;
    }
  };
  pump(); loopTimer = setInterval(pump, 150);
}

function startBeatLoop() {
  let step = 0;
  const bus = sourceBus;
  let nextTime = audioCtx.currentTime + 0.05;
  const trigger = (now, s) => {
    if (s === 0 || s === 3 || s === 4) {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.setValueAtTime(130, now); o.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      g.gain.setValueAtTime(0.30, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.26);
    }
    if (s === 0 || s === 4) {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(s === 0 ? 55 : 65.41, now);
      g.gain.setValueAtTime(0.14, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.46);
    }
    if (s === 2 || s === 6) {
      const ns = audioCtx.createBufferSource(), bp = audioCtx.createBiquadFilter(), sg = audioCtx.createGain();
      ns.buffer = getHatBuffer(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.7;
      sg.gain.setValueAtTime(0.16, now); sg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      ns.connect(bp); bp.connect(sg); sg.connect(bus); ns.start(now);
      const bo = audioCtx.createOscillator(), bg = audioCtx.createGain();
      bo.type = 'triangle'; bo.frequency.setValueAtTime(240, now); bo.frequency.exponentialRampToValueAtTime(150, now + 0.08);
      bg.gain.setValueAtTime(0.14, now); bg.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      bo.connect(bg); bg.connect(bus); bo.start(now); bo.stop(now + 0.11);
    }
    const ns = audioCtx.createBufferSource(), hp = audioCtx.createBiquadFilter(), hg = audioCtx.createGain();
    ns.buffer = getHatBuffer(); hp.type = 'highpass'; hp.frequency.value = 6500; hg.gain.value = s % 2 === 1 ? 0.09 : 0.04;
    ns.connect(hp); hp.connect(hg); hg.connect(bus); ns.start(now);
  };
  const pump = () => {
    if (!state.isPlaying || state.source !== 'beat' || bus !== sourceBus) return;
    if (nextTime < audioCtx.currentTime - 0.1) nextTime = audioCtx.currentTime + 0.02;
    while (nextTime < audioCtx.currentTime + 0.3) { trigger(nextTime, step % 8); step++; nextTime += 0.24; }
  };
  pump(); loopTimer = setInterval(pump, 80);
}

function stopSource() {
  if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
  const oldSrc = srcNode, t0 = audioCtx ? audioCtx.currentTime : 0;
  srcNode = null;
  if (oldSrc) {
    try { oldSrc.stop(t0 + 0.035); } catch (e) { try { oldSrc.stop(); } catch (err) {} }
    setTimeout(() => { try { oldSrc.disconnect(); } catch (e) {} }, 45);
  }
  state.activeClipKey = null;
  if (audioCtx) recreateSourceBus();
}

let playing9=null;
function hasSignal(){
 if(!(state.volume>0))return false;
 if(state.source!=='file'||!playing9)return true;
 const {buf,time,offset}=playing9;
 const j=Math.floor((audioCtx.currentTime-time)*buf.sampleRate)%(buf.length-Math.round(offset*buf.sampleRate))+Math.round(offset*buf.sampleRate);
 for(let ch=0;ch<buf.numberOfChannels;ch++){
  const data=buf.getChannelData(ch);
  for(let i=0;i<512;i+=3)if(Math.abs(data[(j+i)%data.length])>.0001)return true;
 }return false;
}
function startAudio() {
  endSeal();
  stopProbe();
  ensureAudio();
  state.gapUntil7=0;
  if(audioCtx.state!=='running'){
    audioCtx.resume().catch(()=>showToast('Audio dijeda. Tekan Main semula.','amber'));
  }
  stopSource();
  if (state.source === 'file' && !state.customBuffer) {
    showToast('Sila muat naik fail audio dahulu.', 'amber');
    state.isPlaying = false; updateAudioUI(); return;
  }
  state.isPlaying = true;
  if (state.step === 2) {
    state.dwellStartedAt = 0;
    if(state.passOrder?.length)state['heardMs'+state.activeSide]=0;
  }
  playing9=null;
  if (isSensitivityTrial()||state.source === 'pink') {
    if(isSensitivityTrial())state.activeClipKey='screen-pink';
    const s = audioCtx.createBufferSource();
    s.buffer = createPinkNoiseBuffer();
    s.loop = true; s.connect(sourceBus); s.start(); srcNode = s;
  } else if (state.source === 'file') {
    if(state.step===2)applyCurrentEQ();
    const clip = getDesiredFileClip();
    const s = audioCtx.createBufferSource();
    const lb = clip.extra ? extraTrack().buf : clip.key === 'full'||(!state.autoClip&&state.step===2) ? null : getLoopBuffer(clip);
    s.loop = true;
    if (lb) { s.buffer = lb; s.connect(sourceBus); s.start(0); }
    else { s.buffer = state.customBuffer; s.loopStart = clip.start; s.loopEnd = clip.end; s.connect(sourceBus); s.start(0, clip.start); }
    playing9={buf:s.buffer,time:audioCtx.currentTime,offset:lb?0:clip.start};srcNode = s;
    state.activeClipKey = clip.key;
  } else if (state.source === 'synth') startSynthLoop();
  else if (state.source === 'beat') startBeatLoop();
  applyCurrentEQ();
  setActiveSide(state.activeSide, true);
  updateAudioUI();
  updateAutoClipUI();
  startMeters();
}

function syncFileClipIfNeeded() {
  if(isSensitivityTrial()){
    if(state.isPlaying&&state.activeClipKey!=='screen-pink')startAudio();
    return;
  }
  if (!state.isPlaying || state.source !== 'file' || !state.customBuffer) return;
  const clip = getDesiredFileClip();
  if (!clip || clip.key === state.activeClipKey) return;
  startAudio();
}

function stopAudio() {
  endSeal();
  accumulateDwell();
  state.isPlaying = false;
  state.dwellStartedAt = 0;
  stopSource();
  if (meterRaf) { cancelAnimationFrame(meterRaf); meterRaf = null; }
  resetMeters();
  if (state.previewBandIdx !== null) {
    state.previewBandIdx = null;
    if (state.bandClips) renderClipPreview();
  }
  if (state.autoSwitch) stopAutoSwitch();
  updateAudioUI();
}
const togglePlay = () => state.isPlaying ? stopAudio() : startAudio();

// ITU-R BS.1770 K-Weighted perceptual loudness matching for any arbitrary filter list
function calcTrimDbFromFilters(filters, includeNotches = false) {
  if (!state.autoLevel) return 0;
  const spec = currentSpecWeights();
  const sr = audioCtx?.sampleRate || 48000;
  const K_WEIGHTS=kSpectrum(sr);
  let num = 0, den = 0;
  for (let i = 0; i < LOG_GRID_N; i++) {
    const w = K_WEIGHTS[i] * (spec ? spec[i] : 1);
    const eqDb = PEQEngine.evalFiltersDb(LOG_FREQS[i], filters, sr) + (includeNotches ? evalNotchesDb(LOG_FREQS[i], sr) : 0);
    num += w * Math.pow(10, eqDb / 10);
    den += w;
  }
  if(!(den>1e-12 && num>0))return 0;
  return -10 * Math.log10(num / den);
}

// Offline, ungated energy of the guided excerpt. Reuse the actual loop and
// cascaded RBJ coefficients. No microphone, SPL or true-peak estimate.
function filterBlock(x,c){
 const [b0,b1,b2,a1,a2]=c;
 let s1=0,s2=0;
 for(let i=0;i<x.length;i++){
  const t=x[i],y=b0*t+s1;
  s1=b1*t-a1*y+s2;s2=b2*t-a2*y;x[i]=y;
 }
}
function weightingStages(sr){
 const h=Math.tan(Math.PI*38.13547087614/sr),qh=.500327037325;
 const z=Math.tan(Math.PI*1681.974450955532/sr),q=.707175236955;
 const v=10**(3.99984385397/20),m=v**.499666774155;
 const d=1+z/q+z*z,g=1+h/qh+h*h;
 return [[v+m*z/q+z*z,2*(z*z-v),v-m*z/q+z*z,2*(z*z-1),1-z/q+z*z].map(x=>x/d),
 [1,-2,1,2*(h*h-1),1-h/qh+h*h].map(x=>x/g)];
}
const trialLevels=new WeakMap();
function matchExcerpt(fa,fb,sr){
 if(state.step===2&&state.phase==='mix')return null;
 const r=state.currentTrial;
 if(isSensitivityTrial()){
   const cached=trialLevels.get(r);
   if(cached?.key==='pink'+sr)return cached;
   const result=measurePair(fa,fb,sr,createPinkNoiseBuffer(),Math.round(sr*minimumListeningMs()/1000));
   if(result)trialLevels.set(r,{...result,key:'pink'+sr});
   return result;
 }
 if(!r||state.step!==2||!state.autoLevel||state.source!=='file'||!state.customBuffer)return null;
 const clip=getDesiredFileClip(),key=[state.trackSerial,clip.key,clip.start,clip.end,state.autoClip,sr].join('|');
 const cached=trialLevels.get(r);if(cached?.key===key)return cached;
 // Follow startAudio exactly, including the unprocessed source when Auto-Clip is off.
 const loop=clip.extra?extraTrack().buf:state.autoClip&&clip.key!=='full'?getLoopBuffer(clip):null;
 const buf=loop||state.customBuffer,offset=loop?0:Math.round(clip.start*sr);
 if(sr!==buf.sampleRate||offset<0||offset>=buf.length)return null;
 const n=Math.min(buf.length-offset,Math.round(sr*minimumListeningMs()/1000));
 const result=measurePair(fa,fb,sr,buf,n,offset);
 if(result)trialLevels.set(r,{...result,key});
 return result;
}
function measurePair(fa,fb,sr,buf,n,offset=0){
 const x=new Float64Array(n),k=weightingStages(sr);
 function render(filters){
  const coeffs=filters.filter(f=>Math.abs(f.gain)>.0001).map(f=>PEQEngine.coefficients(f,sr));
  let energy=0,peak=0;
  for(let ch=0;ch<Math.min(2,buf.numberOfChannels);ch++){
   const data=buf.getChannelData(ch);
   for(let j=0;j<n;j++)x[j]=data[offset+j]*Math.min(1,j/(.05*sr));
   for(const c of coeffs)filterBlock(x,c);
   for(let j=0;j<n;j++)peak=Math.max(peak,Math.abs(x[j]));
   for(const c of k)filterBlock(x,c);
   for(let j=0;j<n;j++)energy+=x[j]*x[j];
  }
  return {peak,energy};
 }
 const a=render(fa),b=render(fb);
 if(!(a.energy>1e-10&&b.energy>1e-10))return null;
 // Match to common energy without raising the calibrated baseline.
 const base=render([]),min=Math.min(a.energy,b.energy,base.energy);
 if(!(min>1e-10))return null;
 let A=Math.sqrt(min/a.energy),B=Math.sqrt(min/b.energy);
 const pad=Math.min(1,1.6/Math.max(a.peak*A,b.peak*B,.0001));
 const result={A:A*pad,B:B*pad,residual:Math.abs(10*Math.log10((a.energy*A*A)/(b.energy*B*B)))};
 return result;
}

function applyCurrentEQ() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime, sr = audioCtx.sampleRate;
  let fltsA = [], fltsB = [];
  if (state.step === 2) {
    const filters=(main,tail)=>[...trialBands(),...DETAIL].map((b,i)=>({type:b.type,freq:b.freq,q:b.q,gain:i<NB?Math.max(-9,Math.min(9,main[i]||0)):(tail?.[i-NB]||0)}));
    fltsA=state.cross?[...state.cross.filters]:filters(state.profileA,state.currentTrial?.fineA);
    fltsB=state.cross?[]:filters(state.profileB,state.currentTrial?.fineB);
    if(state.currentTrial?.fit){fltsA=[...state.currentTrial.fit.filters];fltsB=[]}
  } else if (state.step === 3) {
    fltsA = getActiveEqFilters(sr).slice(0, MAX_PEQ_SLOTS).map(f => ({ ...f, gain:Math.max(-12, Math.min(12, f.gain)) }));
    fltsB = BANDS.map(b => ({ type:b.type, freq:b.freq, q:b.q, gain:0 }));
  } else {
    fltsA = [];
    fltsB = BANDS.map(b => ({ type:b.type, freq:b.freq, q:b.q, gain:0 }));
  }

  for (let i = 0; i < MAX_PEQ_SLOTS; i++) {
    const node = filtersA[i], cfg = fltsA[i];
    if (cfg && Math.abs(cfg.gain) > 1e-4) {
      const wasSilent = Math.abs(node.gain.value) < 0.02 || node.type !== cfg.type;
      if (node.type !== cfg.type) node.type = cfg.type;
      node.frequency.cancelScheduledValues(now);
      node.Q.cancelScheduledValues(now);
      node.gain.cancelScheduledValues(now);
      if (wasSilent) {
        node.frequency.setValueAtTime(cfg.freq, now);
        node.Q.setValueAtTime(cfg.q, now);
      } else {
        node.frequency.setTargetAtTime(cfg.freq, now, 0.02);
        node.Q.setTargetAtTime(cfg.q, now, 0.02);
      }
      node.gain.setTargetAtTime(cfg.gain, now, 0.02);
    } else {
      node.gain.cancelScheduledValues(now);
      node.gain.setTargetAtTime(0, now, 0.02);
    }
  }
  for (let i = 0; i < AUDITION.length; i++) {
    if(i===0)filtersB[i].frequency.value=trialBands()[0].freq;
    filtersB[i].gain.cancelScheduledValues(now);
    filtersB[i].gain.setTargetAtTime(fltsB[i] ? fltsB[i].gain : 0, now, 0.02);
  }

  notchFiltersA.forEach((nf, i) => {
    const n = state.notchFilters.find((x, idx) => (Number.isInteger(x.slot) ? x.slot : idx) === i);
    nf.frequency.cancelScheduledValues(now);
    nf.Q.cancelScheduledValues(now);
    nf.gain.cancelScheduledValues(now);
    if (((state.step===3&&getSelectedSessions().length)||state.cross) && state.includeNotches && n && !((state.cross?.peaks||rawSessionPeaks()).some(p=>n.gain<0&&Math.abs(Math.log2(p.freq/n.freq))<.08)) && n.enabled && n.gain !== 0) {
      const slotWasSilent = Math.abs(nf.gain.value) < 0.02;
      if (slotWasSilent) { nf.frequency.setValueAtTime(n.freq, now); nf.Q.setValueAtTime(n.q, now); }
      else { nf.frequency.setTargetAtTime(n.freq, now, 0.02); nf.Q.setTargetAtTime(n.q, now, 0.02); }
      nf.gain.setTargetAtTime(n.gain, now, 0.02);
    } else {
      nf.gain.setTargetAtTime(0, now, 0.02);
    }
  });

  const both=state.step===2&&!state.cross?sessionCuts(state.runPeak):[];
  const valid=state.currentTrial?.phase==='validate',side=state.currentTrial?.targetSide;
  const fit=state.step===2&&state.currentTrial?.fit;
  const left=fit?fit.peaks:state.cross?state.cross.peaks:state.step===3?targetPeaks(sr):valid&&side==='B'?[]:both;
  const right=fit||valid&&side==='A'?[]:both;
  for(const [chain,list] of [[peakA,left],[peakB,right]])chain.forEach((node,i)=>{
    const f=list[i];node.frequency.value=f?.freq||8000;node.Q.value=f?.q||5;node.gain.value=f?.gain||0;
  });
  if(state.cross&&state.includeNotches)fltsA.push(...state.notchFilters.filter(n=>n.enabled&&!state.cross.peaks.some(p=>n.gain<0&&Math.abs(Math.log2(p.freq/n.freq))<.08)).map(n=>({...n,type:'peaking'})));
  if(state.step===2){fltsA.push(...left);fltsB.push(...right)}
  const pair=matchExcerpt(fltsA,fltsB,sr);
  const a=pair?.A??Math.pow(10, calcTrimDbFromFilters(fltsA,state.step===3)/20);
  const b=pair?.B??Math.pow(10, calcTrimDbFromFilters(fltsB,false)/20);
  if(state.step===2&&state.currentTrial)state.currentTrial.trimDb=[a,b].map(v=>+(20*Math.log10(Math.max(v,1e-8))).toFixed(2));
  trimA.gain.setTargetAtTime(a,now,.012);trimB.gain.setTargetAtTime(b,now,.012);
}

function accumulateDwell() {
  if (state.step === 2 && state.isPlaying && !state.gapUntil7 && state.dwellStartedAt) {
    const elapsed = Math.max(0, audioCtx.currentTime*1000 - state.dwellStartedAt);
    if (!document.hidden && audioCtx?.state==='running' && elapsed<1000 && hasSignal()) {
      if(state.activeSide==='C')state.heardMsC=(state.heardMsC||0)+elapsed;
      else if(state.activeSide==='A')state.heardMsA+=elapsed;else state.heardMsB+=elapsed;
    }
    state.dwellStartedAt = audioCtx.currentTime*1000;
  }
  updateDwellUI();
}
function beginDwell() { if (state.step === 2 && state.isPlaying) state.dwellStartedAt = audioCtx.currentTime*1000; }
let lastDwellUiKey = '';
function canSubmitChoice(){
  const ms=minimumListeningMs();
  return state.step===2&&!!state.currentTrial&&!document.hidden&&state.volume>0&&
    audioCtx?.state==='running'&&!state.passOrder?.length&&state.heardMsA>=ms&&
    state.heardMsB>=ms&&(!isSensitivityTrial()||state.heardMsC>=ms);
}
function updateDwellUI() {
  if(state.step===2&&state.phase==='mix'){
    const button=$('mixDone');
    button.disabled=!(state.volume>0&&state.heardMsA+state.heardMsB>=1500);
    const label=button.disabled?(state.volume<=0?'Naikkan volum untuk mendengar':!state.isPlaying?'Tekan Main untuk sambung':'Dengar tetapan selama 1.5 s…')
      :state.learning?'Teruskan ujian buta →':'Bandingkan dengan asal →';
    if(button.textContent!==label)button.textContent=label;
    return;
  }
  const a=state.heardMsA>=minimumListeningMs(),b=state.heardMsB>=minimumListeningMs(), c=!isSensitivityTrial()||state.heardMsC>=minimumListeningMs();
  for(const id of ['A','B','C']){
    const card=$('auditionCard'+id);
    const tag=card.firstElementChild;
    if(tag && tag.tagName==='SPAN'){
      const copy=state.isPlaying&&state.activeSide===id?'Main':state.passOrder?.length?(state['heardMs'+id]>=minimumListeningMs()?'Selesai':'Dengar'):'Dengar';
      if(tag.textContent!==copy)tag.textContent=copy;
    }
    card.style.setProperty('--heard',Math.min(100,(state['heardMs'+id]||0)*100/minimumListeningMs())+'%');
  }
  const key=`${a}${b}${c}${isSensitivityTrial()}${state.activeSide}${state.passOrder?.length}`;
  const ready=canSubmitChoice();
  const statusKey=key+'|'+state.isPlaying+'|'+!!state.cross+'|'+ready+'|'+(state.volume>0);
  if (statusKey === lastDwellUiKey) return;
  lastDwellUiKey = statusKey;
  if ($('heardMarkA')) $('heardMarkA').textContent = a ? '✓' : '';
  if ($('heardMarkB')) $('heardMarkB').textContent = b ? '✓' : '';
  $('heardMarkC').textContent=c?'✓':'';

  $('skip7').disabled=!ready;
  $('skip7').hidden=!!state.cross;
  $('autoToggleBtn').disabled=!ready||isSensitivityTrial();
  for(const id of ['A','B','C'])$('auditionCard'+id).disabled=!!state.passOrder?.length&&state.isPlaying;
  for(const key of ['chooseABtn','chooseTieBtn','chooseBBtn'])$(key).disabled=!ready;
  const hint = $('dwellHintText');
  if (hint) {
    const seq=isSensitivityTrial()?['A','B','C']:['A','B'];
    hint.textContent=state.volume===0?'Volum aplikasi dimatikan. Laraskan pada tahap selesa.':ready?(isSensitivityTrial()?'Pilih yang berbeza atau dengar semula.':'Tukar A/B atau pilih bunyi kegemaran.'):!state.isPlaying?'Tekan Main untuk sambung.':seq.join(' → ')+'  ·  '+(minimumListeningMs()/1000)+' s setiap sampel';
    hint.classList.remove('hidden');
  }
  if ($('chooseABtn')) {
    ['chooseABtn','chooseTieBtn','chooseBBtn'].forEach(id => $(id).classList.toggle('opacity-50', !ready));
  }
}
function setActiveSide(side, instant = false) {
  accumulateDwell();
  if(side==='C'&&!isSensitivityTrial())side='A';
  if(!instant && state.step===2 && state.passOrder?.length)return;
  state.activeSide = side;
  for(const id of ['A','B','C'])$('auditionCard'+id).setAttribute('aria-pressed',String(id===side));
  const busSide=state.step===2&&state.phase==='mix'?'A':state.step===2&&(state.cross||state.currentTrial?.fit)?(side===state.currentTrial.targetSide?'A':'B'):isSensitivityTrial()?(side===state.currentTrial.odd?'B':'A'):side;
  if (state.step === 2 && state.isPlaying) beginDwell();
  if (audioCtx) {
    const now = audioCtx.currentTime, tau = instant ? 0.005 : 0.008;
    busA.gain.setTargetAtTime(busSide === 'A' ? 1 : 0, now, tau);
    busB.gain.setTargetAtTime(busSide === 'B' ? 1 : 0, now, tau);
  }
  $('auditionCardA').classList.toggle('ab-active-a', side === 'A');
  $('auditionCardB').classList.toggle('ab-active-b', side === 'B');
  $('auditionCardC').style.borderColor=side==='C'?'#22d3ee':'';
  updateDwellUI();
}

function syncVolume(v) {
  endSeal();
  if(state.step===2 && Math.abs(state.volume-v/100)>.001){
    resetListening();setActiveSide('A',true);
    if(state.isPlaying)startAudio();
  }
  state.volume = v / 100;
  if(state.step===2)updateDwellUI();
  ['setupVolSlider','popoverVolSlider'].forEach(id => { $(id).value = v; });
  $('setupVolVal').textContent = v + '%';
  $('popoverVolVal').textContent = v + '%';
  if (audioCtx) masterGain.gain.setTargetAtTime(volToGain(state.volume), audioCtx.currentTime, 0.02);
  saveUiSettings();
}

function updateAudioUI() {
  const p = state.isPlaying;
  if(state.step===2)updateDwellUI();
  $('popoverPlayBtn').textContent = p ? 'Henti' : 'Main';
  meterWrap.classList.toggle('playing',p);
  $('setupTestSoundBtn').textContent = p ? '⏸ Henti Bunyi' : '▶ Uji Bunyi';
  $('arenaPlayLabel').textContent = p ? 'Henti' : 'Main';
  $('arenaPlayDot').className = 'w-2 h-2 rounded-full ' + (p ? 'bg-dt-emerald pulse-dot' : 'bg-slate-500');
  updateHeaderAudioDot();
}
