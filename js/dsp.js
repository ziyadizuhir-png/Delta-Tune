/**
 * DeltaTune v6 Beta 2 — Psychoacoustic Quick Precision + APRE Adaptive Reconstruction + Non-Linear AutoEQ
 * Quick Precision v2: adaptive expected information gain, balanced band coverage, posterior persistence.
 * APRE v1.1: weighted absolute reconstruction (FR@1kHz + preference delta); heuristic reliability weights, not empirically validated.
 * 6 psychoacoustic bands • Bayesian 1D posterior • Auto-Clip v4 • 240-pt FR • LM 10-band PEQ • FFT Pink Noise
 */
const BANDS = [
  { id:'sub',      name:'Sub-Bass',   freq:60,   type:'lowshelf',  q:0.71, fLo:25,   fHi:75    },
  { id:'bass',     name:'Bass',       freq:110,  type:'peaking',   q:1.00, fLo:75,   fHi:180   },
  { id:'lowmid',   name:'Low-Mid',    freq:280,  type:'peaking',   q:1.10, fLo:180,  fHi:500   },
  { id:'mid',      name:'Vocal/Mid',  freq:900,  type:'peaking',   q:1.10, fLo:500,  fHi:1800  },
  { id:'presence', name:'Presence',   freq:2800, type:'peaking',   q:1.25, fLo:1800, fHi:5200  },
  { id:'treble',   name:'Treble/Air', freq:7500, type:'highshelf', q:0.71, fLo:5200, fHi:16000 },
];
const NB = BANDS.length;
// A shelf gain is only meaningful together with its original corner frequency.
const legacyBands=BANDS.map((b,i)=>i?b:{...b,freq:45});
const sessionBands=s=>s?.subHz===60?BANDS:legacyBands;
const trialBands=()=>state.runHz===45?legacyBands:BANDS;
// Residual filters always follow the six main controls. Old sessions use zero residuals.
const DETAIL=[
 {type:'peaking',freq:5500,q:1.6,name:'Lower Treble',cue:'Ketajaman sebutan dan gitar'},
 {type:'peaking',freq:8000,q:1.7,name:'Mid Treble',cue:'Desis huruf S dan kilauan simbal'},
 {type:'highshelf',freq:11000,q:.707,name:'Air',cue:'Hujung bunyi simbal dan rasa lapang'}
];
const AUDITION=[...BANDS,...DETAIL];
const fine0=()=>[0,0,0];
function fineOf(s){return Array.isArray(s?.fine)&&s.fine.length===3&&s.fine.every(x=>Number.isFinite(x)&&Math.abs(x)<=2)?s.fine:fine0()}
function fineAt(freq,values,sr=48000){
 return DETAIL.reduce((y,b,i)=>y+(values?.[i]?PEQEngine.biquadMagDb(freq,{...b,gain:values[i]},sr):0),0);
}
function combinedFine(scale=1){
 const src=getPersonalTargetSessions();
 return fine0().map((_,i)=>scale*(src.length?src.reduce((a,x)=>a+fineOf(x)[i],0)/src.length:fineOf(state)[i]));
}

const earTerms = [
 ['Getaran paling dalam','Dengar dengung rendah “wuumm” yang berlarutan selepas hentakan dram atau pada nada rendah bass elektronik.','Sub-bass memberi rasa berat. Jika kurang, hentakan masih jelas tetapi getarannya cepat hilang.'],
 ['Hentakan dan rentak','Ikut bunyi “dum, dum” dram bes dan petikan gitar bes. Boleh dengar setiap nota dengan jelas?','Jika terlalu kuat, bunyi bes boleh menenggelamkan suara penyanyi.'],
 ['Ketebalan suara dan gitar','Dengar suara rendah dan kord gitar akustik. Adakah bunyinya penuh dan hangat atau nipis dan kosong?','Low-Mid yang terlalu kuat boleh membuat suara dan gitar bercampur hingga sukar dibezakan.'],
 ['Bunyi utama vokal','Ikut melodi penyanyi ketika dia memanjangkan bunyi “aa” atau “oo”. Adakah suaranya kedengaran semula jadi?','Jika julat ini lemah, vokal boleh tenggelam di sebalik instrumen.'],
 ['Sejauh mana vokal terasa dekat','Dengar sebutan lirik dan saat tali gitar mula dipetik. Adakah suara terasa dekat atau jauh di belakang muzik?','Presence yang kuat boleh membuat sebutan lebih jelas, tetapi vokal juga boleh terasa seperti menjerit.'],
 ['Bunyi tinggi dan rasa lapang','Dengar simbal dari saat dipukul hingga bunyinya hilang. Treble ialah bunyi tinggi seperti “tss” dan desis huruf S.','Air (sebut “er”) ialah kesan lapang daripada bunyi paling tinggi, seperti kilauan halus simbal yang semakin pudar. Selepas ujian umum, DeltaTune boleh menyemak 5.5, 8 dan 11 kHz secara berasingan jika bunyi dan jawapan sesuai.']
];
const macroFocus=['Imbangan nada','Kekuatan bes','Vokal dan muzik'];
const macroCues=['Bandingkan bunyi hangat dengan bunyi cerah.','Fokus pada berat dan hentakan bes.','Dengar suara penyanyi berbanding bes dan simbal.'];
const bandFocus=['Getaran paling dalam','Hentakan dram dan gitar bes','Ketebalan suara dan gitar','Nada utama suara penyanyi','Kejelasan dan jarak vokal','Desis dan kilauan simbal'];
const noiseFocus=['Getaran rendah yang dalam','Bunyi rendah yang berat','Ketebalan bunyi','Kepadatan bunyi di bahagian tengah','Kejelasan bunyi pertengahan tinggi','Desiran halus bernada tinggi'];
if(typeof document!=="undefined")for(const box of document.querySelectorAll('[data-ear-guide]')){
 box.innerHTML='<p>Pilih satu bunyi yang mudah diikuti dalam lagu. Dengar bahagian yang sama setiap kali bertukar sampel.</p><div class="tones">'+BANDS.map((band,i)=>{
 const [title,cue,detail]=earTerms[i];
 return `<article><header><strong>${band.name}</strong><small>${band.fLo}–${band.fHi} Hz</small></header><h4>${title}</h4><p>${cue}</p><p>${detail}</p></article>`;
 }).join('')+'</div><p>Hz menunjukkan frekuensi. Semakin besar nombornya, semakin tinggi nada. Julat ini mengikut tetapan DeltaTune. Satu instrumen boleh kedengaran dalam beberapa julat.</p>';
}
const MAX_PEQ_SLOTS = 10;
const MAX_NOTCHES = 6;
const zeros = () => new Array(NB).fill(0);

const STORAGE_KEY = 'deltatune_sessions_v1';
const UI_SETTINGS_KEY = 'deltatune_ui_v1';
const NOTCH_STORAGE_KEY = 'deltatune_notches_v1';
const APRE_TARGET_KEY = 'deltatune_apre_external_target_v1';

const LOG_GRID_N = 240;
const LEGACY_GRID_N = 64;
const LOG_FREQS = Array.from({length:LOG_GRID_N}, (_,i) => 20 * Math.pow(1000, i / (LOG_GRID_N - 1)));
// Spectral approximation to ungated K-weighted energy (not integrated LUFS).
// Squared transfer of the shelf and RLB stages, prewarped to the playback rate.
const weightByRate=new Map();
function kSpectrum(sr){
 if(weightByRate.has(sr))return weightByRate.get(sr);
 const shelf=Math.tan(Math.PI*1681.974450955532/sr),hp=Math.tan(Math.PI*38.13547087614/sr);
 const vh=10**(3.99984385397/20),vb=vh**.499666774155;
 const weights=LOG_FREQS.map(f=>{
  if(f>=sr*.5)return 0;
  const t=Math.tan(Math.PI*f/sr),u=t/shelf,v=t/hp;
  const sh=((1-vh*u*u)**2+(vb*u/.707175236955)**2)/((1-u*u)**2+(u/.707175236955)**2);
  return sh*v**4/((1-v*v)**2+(v/.500327037325)**2);
 });
 weightByRate.set(sr,weights);return weights;
}
const SESSION_COLORS = ['#22D3EE','#A78BFA','#F472B6','#34D399','#FBBF24','#FB7185','#60A5FA','#C084FC'];
const BAND_COLORS = ['#22D3EE', '#38BDF8', '#818CF8', '#A78BFA', '#F472B6', '#FBBF24'];
const K_BAND_W = [0.55, 0.85, 1.0, 1.15, 1.35, 1.10];

// ---------- Pure DSP / PEQ Engine (DOM-independent) ----------
const fftCache = new Map();
function getFftTables(n) {
  if (fftCache.has(n)) return fftCache.get(n);
  const bitRev = new Uint32Array(n), bits = Math.round(Math.log2(n));
  for (let i = 0; i < n; i++) {
    let x = i, r = 0;
    for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; }
    bitRev[i] = r;
  }
  const cos = new Float32Array(n >> 1), sin = new Float32Array(n >> 1);
  for (let i = 0; i < (n >> 1); i++) {
    const ang = -2 * Math.PI * i / n;
    cos[i] = Math.cos(ang); sin[i] = Math.sin(ang);
  }
  const tbl = { bitRev, cos, sin };
  fftCache.set(n, tbl);
  return tbl;
}
function fftRadix2(re, im) {
  const n = re.length, { bitRev, cos, sin } = getFftTables(n);
  for (let i = 0; i < n; i++) {
    const j = bitRev[i];
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = n / len;
    for (let i = 0; i < n; i += len) {
      for (let j = 0, tw = 0; j < half; j++, tw += step) {
        const wRe = cos[tw], wIm = sin[tw], k = i + j, l = k + half;
        const vRe = re[l] * wRe - im[l] * wIm;
        const vIm = re[l] * wIm + im[l] * wRe;
        re[l] = re[k] - vRe; im[l] = im[k] - vIm;
        re[k] += vRe; im[k] += vIm;
      }
    }
  }
}
function ifftRadix2(re, im) {
  const n = re.length;
  for (let i = 0; i < n; i++) im[i] = -im[i];
  fftRadix2(re, im);
  const inv = 1 / n;
  for (let i = 0; i < n; i++) { re[i] *= inv; im[i] = -im[i] * inv; }
}

const PEQEngine = (() => {
  const OPT_N = 160;
  const OPT_FREQS = Array.from({length:OPT_N}, (_,i) => 20 * Math.pow(1000, i / (OPT_N - 1)));
  const SHELF_Q = Math.SQRT1_2; // Web Audio BiquadFilterNode shelf uses S=1 (Q = 1/sqrt(2) ≈ 0.7071)

  function biquadMagDb(freq, f, sr = 48000, coeff=false) {
    if (!f || Math.abs(f.gain) < 1e-6) return 0;
    const fc = Math.max(10, Math.min(sr * 0.48, f.freq));
    const w0 = 2 * Math.PI * fc / sr, w = 2 * Math.PI * freq / sr;
    const A = Math.pow(10, f.gain / 40), cw0 = Math.cos(w0);
    const q = (f.type === 'lowshelf' || f.type === 'highshelf') ? SHELF_Q : Math.max(0.1, f.q);
    const alpha = Math.sin(w0) / (2 * q);
    let b0, b1, b2, a0, a1, a2;
    if (f.type === 'peaking') {
      b0 = 1 + alpha * A; b1 = -2 * cw0; b2 = 1 - alpha * A;
      a0 = 1 + alpha / A; a1 = -2 * cw0; a2 = 1 - alpha / A;
    } else {
      const sq = Math.sqrt(A);
      if (f.type === 'lowshelf') {
        b0 = A * ((A + 1) - (A - 1) * cw0 + 2 * sq * alpha);
        b1 = 2 * A * ((A - 1) - (A + 1) * cw0);
        b2 = A * ((A + 1) - (A - 1) * cw0 - 2 * sq * alpha);
        a0 = (A + 1) + (A - 1) * cw0 + 2 * sq * alpha;
        a1 = -2 * ((A - 1) + (A + 1) * cw0);
        a2 = (A + 1) + (A - 1) * cw0 - 2 * sq * alpha;
      } else {
        b0 = A * ((A + 1) + (A - 1) * cw0 + 2 * sq * alpha);
        b1 = -2 * A * ((A - 1) + (A + 1) * cw0);
        b2 = A * ((A + 1) + (A - 1) * cw0 - 2 * sq * alpha);
        a0 = (A + 1) - (A - 1) * cw0 + 2 * sq * alpha;
        a1 = 2 * ((A - 1) - (A + 1) * cw0);
        a2 = (A + 1) - (A - 1) * cw0 - 2 * sq * alpha;
      }
    }
    if(coeff)return [b0/a0,b1/a0,b2/a0,a1/a0,a2/a0];
    const cw = Math.cos(w), sw = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
    const nr = b0 + b1 * cw + b2 * c2, ni = -(b1 * sw + b2 * s2);
    const dr = a0 + a1 * cw + a2 * c2, di = -(a1 * sw + a2 * s2);
    return 10 * Math.log10((nr * nr + ni * ni) / Math.max(1e-20, dr * dr + di * di));
  }

  function evalBandsDb(freq, gains, sr = 48000, bands=BANDS) {
    let s = 0;
    for (let i = 0; i < NB; i++) s += biquadMagDb(freq, {...bands[i], gain:gains[i]}, sr);
    return s;
  }

  function evalFiltersDb(freq, filters, sr = 48000) {
    let s = 0;
    for (let i = 0; i < filters.length; i++) s += biquadMagDb(freq, filters[i], sr);
    return s;
  }

  function psychoWeight(f) {
    if (f <= 6000) return 1.0;
    if (f >= 10000) return 0.18;
    const t = (Math.log2(f) - Math.log2(6000)) / (Math.log2(10000) - Math.log2(6000));
    return 0.18 + 0.82 * 0.5 * (1 + Math.cos(Math.PI * t));
  }
  const OPT_W = OPT_FREQS.map(psychoWeight);
  const OPT_SQRT_W = OPT_W.map(Math.sqrt);

  function solveLinearSystem(A, b) {
    const n = b.length, M = A.map((row, i) => [...row, b[i]]);
    for (let i = 0; i < n; i++) {
      let pivot = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[pivot][i])) pivot = r;
      if (Math.abs(M[pivot][i]) < 1e-12) { M[i][n] = 0; continue; }
      [M[i], M[pivot]] = [M[pivot], M[i]];
      const d = M[i][i];
      for (let c = i; c <= n; c++) M[i][c] /= d;
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const f = M[r][i];
        for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c];
      }
    }
    return M.map(row => Number.isFinite(row[n]) ? row[n] : 0);
  }

  function evalGridAt(grid, freq) {
    const n = grid.length;
    const lo = Math.log10(20), hi = Math.log10(20000);
    const pos = ((Math.log10(Math.max(20, Math.min(20000, freq))) - lo) / (hi - lo)) * (n - 1);
    const i0 = Math.floor(pos), i1 = Math.min(n - 1, i0 + 1), t = pos - i0;
    return grid[i0] + t * (grid[i1] - grid[i0]);
  }

  function migrateCurve(arr) {
    if (!Array.isArray(arr)) return null;
    if (arr.length === LOG_GRID_N) return arr;
    if (arr.length === LEGACY_GRID_N) {
      return LOG_FREQS.map(f => Math.round(evalGridAt(arr, f) * 100) / 100);
    }
    return null;
  }

  // Variable psychoacoustic smoothing: 1/12 octave <= 6 kHz tapering to 1/6 octave >= 8 kHz
  function smoothLogGrid(grid) {
    const n = grid.length, out = new Array(n);
    const log2Step = Math.log2(1000) / (n - 1);
    for (let i = 0; i < n; i++) {
      const f = LOG_FREQS[i];
      const octWidth = f <= 6000 ? (1 / 12) : (f >= 8000 ? (1 / 6) : (1 / 12) + ((f - 6000) / 2000) * (1 / 12));
      const sigma = Math.max(0.5, (octWidth * 0.5) / log2Step);
      const rad = Math.ceil(sigma * 3);
      let num = 0, den = 0;
      const j0 = Math.max(0, i - rad), j1 = Math.min(n - 1, i + rad);
      for (let j = j0; j <= j1; j++) {
        const d = (j - i) / sigma, w = Math.exp(-0.5 * d * d);
        num += w * grid[j]; den += w;
      }
      out[i] = num / den;
    }
    return out;
  }

  function isLikelyEqPreset(text) {
    const hasPresetHeader = /(?:^|\n)\s*(?:GraphicEQ\s*:|Filter\s*\d+\s*:)/im.test(String(text || ''));
    if (!hasPresetHeader) return false;
    let measurementRows = 0;
    for (const line of String(text || '').split(/\r?\n/)) {
      const c = line.trim();
      if (!c || /^[#*]/.test(c) || /^(Preamp|GraphicEQ|Filter)/i.test(c)) continue;
      const p = c.split(/[\s,;]+/);
      if (p.length < 2) continue;
      const f = parseFloat(p[0]), d = parseFloat(p[1]);
      if (Number.isFinite(f) && Number.isFinite(d) && f >= 10 && f <= 30000) measurementRows++;
      if (measurementRows >= 2) return false;
    }
    return true;
  }

  function parseFrText(text) {
    if(/^\s*frequency[,;\s]+(?:db_eq|db_delta|equalization|parametric_eq|error)/im.test(text))return null;
    const raw = [];
    for (const line of text.split(/\r?\n/)) {
      const c = line.trim();
      if (!c || /^[#*]/.test(c) || /^(Preamp|GraphicEQ|Filter)/i.test(c)) continue;
      const p = c.split(/[\s,;]+/);
      if (p.length < 2) continue;
      const f = parseFloat(p[0]), d = parseFloat(p[1]);
      if (Number.isFinite(f) && Number.isFinite(d) && f >= 10 && f <= 30000) raw.push({f, d});
    }
    if (raw.length < 2) return null;
    raw.sort((a, b) => a.f - b.f);
    if(raw[0].f>=1000||raw[raw.length-1].f<=1000)return null;
    if((raw[0].f>30||raw[raw.length-1].f<16000)&&!confirm('FR ini tidak meliputi 30 Hz hingga 16 kHz. Di luar julat data, app mengekalkan nilai hujung. Teruskan?'))return null;
    const at = freq => {
      if (freq <= raw[0].f) return raw[0].d;
      if (freq >= raw[raw.length - 1].f) return raw[raw.length - 1].d;
      let lo = 0, hi = raw.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (raw[mid].f <= freq) lo = mid; else hi = mid;
      }
      const p1 = raw[lo], p2 = raw[hi];
      const span = Math.log10(p2.f) - Math.log10(p1.f);
      if (span === 0) return p1.d;
      return p1.d + ((Math.log10(freq) - Math.log10(p1.f)) / span) * (p2.d - p1.d);
    };
    const sampled = LOG_FREQS.map(at);
    const smoothed = smoothLogGrid(sampled);
    const ref = evalGridAt(smoothed, 1000);
    return smoothed.map(v => Math.round((v - ref) * 100) / 100);
  }

  // Non-linear Damped Gauss-Newton (Levenberg-Marquardt) PEQ Optimizer
  function fitNonLinearPEQ(targetFn, opts = {}) {
    const mode = opts.mode || 'auto10';
    const sr = opts.sr || 48000;
    const rawTarget = OPT_FREQS.map(f => targetFn(f));

    // DC / overall loudness offset removal (mean across 100 Hz – 4 kHz)
    let midSum = 0, midCnt = 0;
    for (let i = 0; i < OPT_N; i++) {
      if (OPT_FREQS[i] >= 100 && OPT_FREQS[i] <= 4000) { midSum += rawTarget[i]; midCnt++; }
    }
    const dcOffset = midCnt ? midSum / midCnt : 0;
    const desired = rawTarget.map(v => v - dcOffset);

    let filters = [];
    if (mode === 'fixed6') {
      filters = (opts.bands||BANDS).map(b => ({type:b.type, freq:b.freq, gain:0, q:b.q}));
      // Linear init then box-constrained nonlinear LM on gains
      const G = Array.from({length:NB}, () => new Array(NB).fill(0)), y = new Array(NB).fill(0);
      for (let k = 0; k < OPT_N; k++) {
        const w = OPT_W[k], d = desired[k];
        const basis = filters.map(flt => biquadMagDb(OPT_FREQS[k], {...flt, gain:1}, sr));
        for (let i = 0; i < NB; i++) {
          y[i] += w * basis[i] * d;
          for (let j = 0; j < NB; j++) G[i][j] += w * basis[i] * basis[j];
        }
      }
      for (let i = 0; i < NB; i++) G[i][i] += 0.15;
      const g0 = solveLinearSystem(G, y);
      filters.forEach((flt, i) => { flt.gain = Math.max(-12, Math.min(12, g0[i])); });

      const evalRes = p => {
        const cur = filters.map((flt, i) => ({...flt, gain:Math.max(-12, Math.min(12, p[i]))}));
        const r = new Float64Array(OPT_N);
        for (let k = 0; k < OPT_N; k++) r[k] = (evalFiltersDb(OPT_FREQS[k], cur, sr) - desired[k]) * OPT_SQRT_W[k];
        return r;
      };
      let p = filters.map(f => f.gain), r = evalRes(p);
      let cost = 0; for (let k = 0; k < OPT_N; k++) cost += r[k] * r[k];
      let lam = 1e-2;
      const eps = 1e-3, n = p.length;
      const projectGainParams = values => values.map(v => Math.max(-12, Math.min(12, v)));
      for (let it = 0; it < 18; it++) {
        const J = Array.from({length:n}, () => new Float64Array(OPT_N));
        for (let j = 0; j < n; j++) {
          const base = projectGainParams(p);
          let trial = [...base]; trial[j] += eps;
          let projected = projectGainParams(trial), delta = projected[j] - base[j];
          if (Math.abs(delta) < eps * 0.5) {
            trial = [...base]; trial[j] -= eps;
            projected = projectGainParams(trial); delta = projected[j] - base[j];
          }
          if (Math.abs(delta) < 1e-12) continue;
          const r2 = evalRes(projected);
          for (let k = 0; k < OPT_N; k++) J[j][k] = (r2[k] - r[k]) / delta;
        }
        const JTJ = Array.from({length:n}, () => new Array(n).fill(0)), gVec = new Array(n).fill(0);
        for (let i = 0; i < n; i++) {
          let s = 0; for (let k = 0; k < OPT_N; k++) s += J[i][k] * r[k];
          gVec[i] = -s;
          for (let j = i; j < n; j++) {
            let v = 0; for (let k = 0; k < OPT_N; k++) v += J[i][k] * J[j][k];
            JTJ[i][j] = JTJ[j][i] = v;
          }
          JTJ[i][i] += lam * Math.max(1e-4, JTJ[i][i]);
        }
        const step = solveLinearSystem(JTJ, gVec);
        const pNew = p.map((v, i) => Math.max(-12, Math.min(12, v + step[i])));
        const rNew = evalRes(pNew);
        let costNew = 0; for (let k = 0; k < OPT_N; k++) costNew += rNew[k] * rNew[k];
        if (costNew < cost) {
          const delta = cost - costNew;
          p = pNew; r = rNew; cost = costNew; lam = Math.max(1e-5, lam * 0.4);
          if (delta < 1e-5) break;
        } else lam = Math.min(1e4, lam * 4);
      }
      filters.forEach((flt, i) => { flt.gain = p[i]; });
    } else {
      // AutoEQ 10-band: 1 Low-Shelf + 1 High-Shelf + up to 8 greedy peaking filters -> joint LM optimization
      filters = [
        {type:'lowshelf',  freq:105,  gain:0, q:0.71},
        {type:'highshelf', freq:8000, gain:0, q:0.71},
      ];
      // Quick initial fit for shelves
      const Gs = [[0,0],[0,0]], ys = [0,0];
      for (let k = 0; k < OPT_N; k++) {
        const w = OPT_W[k], d = desired[k];
        const b0 = biquadMagDb(OPT_FREQS[k], {...filters[0], gain:1}, sr);
        const b1 = biquadMagDb(OPT_FREQS[k], {...filters[1], gain:1}, sr);
        ys[0] += w * b0 * d; ys[1] += w * b1 * d;
        Gs[0][0] += w * b0 * b0; Gs[0][1] += w * b0 * b1; Gs[1][0] += w * b1 * b0; Gs[1][1] += w * b1 * b1;
      }
      Gs[0][0] += 0.2; Gs[1][1] += 0.2;
      const gs = solveLinearSystem(Gs, ys);
      filters[0].gain = Math.max(-12, Math.min(12, gs[0]));
      filters[1].gain = Math.max(-12, Math.min(12, gs[1]));

      // Greedy placement of up to 8 peaking filters at largest weighted residuals
      for (let pIdx = 0; pIdx < 8; pIdx++) {
        let bestI = -1, bestScore = 0;
        const res = new Float64Array(OPT_N);
        for (let k = 0; k < OPT_N; k++) {
          res[k] = desired[k] - evalFiltersDb(OPT_FREQS[k], filters, sr);
          const f = OPT_FREQS[k];
          if (f < 30 || f > 11000) continue;
          let sc = Math.abs(res[k]) * OPT_W[k];
          for (let m = 2; m < filters.length; m++) {
            const distOct = Math.abs(Math.log2(f / filters[m].freq));
            sc *= (1 - 0.85 * Math.exp(-0.5 * Math.pow(distOct / 0.18, 2)));
          }
          if (sc > bestScore) { bestScore = sc; bestI = k; }
        }
        if (bestI < 0 || Math.abs(res[bestI]) < 0.18) break;
        const fc = OPT_FREQS[bestI], peakVal = res[bestI], half = 0.5 * Math.abs(peakVal), sgn = Math.sign(peakVal);
        let loI = bestI, hiI = bestI;
        while (loI > 0 && Math.abs(res[loI]) > half && Math.sign(res[loI]) === sgn) loI--;
        while (hiI < OPT_N - 1 && Math.abs(res[hiI]) > half && Math.sign(res[hiI]) === sgn) hiI++;
        const bwOct = Math.max(0.25, Math.log2(OPT_FREQS[hiI] / Math.max(20, OPT_FREQS[loI])));
        // Avoid chasing narrow simulator features when transferring across 5128 FRs.
            const qMax = opts.transfer5128&&fc>=100&&fc<=200?3:fc>6000?4:6;
        const qInit = Math.max(0.7, Math.min(qMax, 1.4 / bwOct));
        filters.push({type:'peaking', freq:fc, gain:Math.max(-10, Math.min(10, peakVal * 0.75)), q:qInit});
      }

      const pack = flts => {
        const p = [];
        for (const f of flts) {
          p.push(Math.log(f.freq), f.gain);
          if (f.type === 'peaking') p.push(Math.log(f.q));
        }
        return p;
      };
      const unpack = (p, tmpl) => {
        const out = [];
        let k = 0;
        for (const f of tmpl) {
          if (f.type === 'lowshelf') {
            out.push({type:'lowshelf', freq:Math.exp(Math.max(Math.log(30), Math.min(Math.log(250), p[k]))), gain:Math.max(-12, Math.min(12, p[k+1])), q:0.71});
            k += 2;
          } else if (f.type === 'highshelf') {
            out.push({type:'highshelf', freq:Math.exp(Math.max(Math.log(4000), Math.min(Math.log(14000), p[k]))), gain:Math.max(-12, Math.min(12, p[k+1])), q:0.71});
            k += 2;
          } else {
            const fc = Math.exp(Math.max(Math.log(25), Math.min(Math.log(12000), p[k])));
            // Avoid chasing narrow simulator features when transferring across 5128 FRs.
            const qMax = opts.transfer5128&&fc>=100&&fc<=200?3:fc>6000?4:6;
            const q = Math.exp(Math.max(Math.log(0.5), Math.min(Math.log(qMax), p[k+2])));
            out.push({type:'peaking', freq:fc, gain:Math.max(-12, Math.min(12, p[k+1])), q});
            k += 3;
          }
        }
        return out;
      };
      const evalRes = p => {
        const cur = unpack(p, filters);
        const r = new Float64Array(OPT_N);
        for (let k = 0; k < OPT_N; k++) r[k] = (evalFiltersDb(OPT_FREQS[k], cur, sr) - desired[k]) * OPT_SQRT_W[k];
        return r;
      };

      let p = pack(filters), r = evalRes(p);
      let cost = 0; for (let k = 0; k < OPT_N; k++) cost += r[k] * r[k];
      let lam = 1e-2;
      const eps = 1e-4, n = p.length;
      const projectPackedParams = values => pack(unpack(values, filters));
      for (let it = 0; it < 26; it++) {
        const J = Array.from({length:n}, () => new Float64Array(OPT_N));
        for (let j = 0; j < n; j++) {
          const base = projectPackedParams(p);
          let trial = [...base]; trial[j] += eps;
          let projected = projectPackedParams(trial), delta = projected[j] - base[j];
          if (Math.abs(delta) < eps * 0.5) {
            trial = [...base]; trial[j] -= eps;
            projected = projectPackedParams(trial); delta = projected[j] - base[j];
          }
          if (Math.abs(delta) < 1e-12) continue;
          const r2 = evalRes(projected);
          for (let k = 0; k < OPT_N; k++) J[j][k] = (r2[k] - r[k]) / delta;
        }
        const JTJ = Array.from({length:n}, () => new Array(n).fill(0)), gVec = new Array(n).fill(0);
        for (let i = 0; i < n; i++) {
          let s = 0; for (let k = 0; k < OPT_N; k++) s += J[i][k] * r[k];
          gVec[i] = -s;
          for (let j = i; j < n; j++) {
            let v = 0; for (let k = 0; k < OPT_N; k++) v += J[i][k] * J[j][k];
            JTJ[i][j] = JTJ[j][i] = v;
          }
          JTJ[i][i] += lam * Math.max(1e-4, JTJ[i][i]) + 1e-4;
        }
        const step = solveLinearSystem(JTJ, gVec);
        const pNew = pack(unpack(p.map((v, i) => v + step[i]), filters));
        const rNew = evalRes(pNew);
        let costNew = 0; for (let k = 0; k < OPT_N; k++) costNew += rNew[k] * rNew[k];
        if (costNew < cost) {
          const delta = cost - costNew;
          p = pNew; r = rNew; cost = costNew; lam = Math.max(1e-5, lam * 0.4);
          if (delta < 1e-5 && it > 5) break;
        } else lam = Math.min(1e4, lam * 4);
      }
      filters = unpack(p, filters).filter(f => Math.abs(f.gain) >= 0.08);
      // Sort nicely: lowshelf, peaking ascending freq, highshelf
      filters.sort((a, b) => (a.type === 'lowshelf' ? -1 : b.type === 'lowshelf' ? 1 : a.type === 'highshelf' ? 1 : b.type === 'highshelf' ? -1 : a.freq - b.freq));
    }

    // Compute fit RMSE (weighted & <=10kHz)
    let wSq = 0, wSum = 0, uSq = 0, uCnt = 0;
    for (let k = 0; k < OPT_N; k++) {
      const err = evalFiltersDb(OPT_FREQS[k], filters, sr) - desired[k];
      wSq += OPT_W[k] * err * err; wSum += OPT_W[k];
      if (OPT_FREQS[k] <= 10000) { uSq += err * err; uCnt++; }
    }
    return {
      filters, dcOffset,
      rmseWeighted: Math.sqrt(wSq / Math.max(1e-9, wSum)),
      rmse10k: Math.sqrt(uSq / Math.max(1, uCnt)),
    };
  }

  // Exact sample-rate-independent RMS makeup for 2 cascaded Q=5 bandpass filters fed by FFT pink noise
  function biquadBandpassMag2(freq, fc, q, sr) {
    const w0 = 2 * Math.PI * fc / sr, w = 2 * Math.PI * freq / sr;
    const alpha = Math.sin(w0) / (2 * q);
    const b0 = alpha, b2 = -alpha, a0 = 1 + alpha, a1 = -2 * Math.cos(w0), a2 = 1 - alpha;
    const cw = Math.cos(w), sw = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
    const nr = b0 + b2 * c2, ni = -(b2 * s2);
    const dr = a0 + a1 * cw + a2 * c2, di = -(a1 * sw + a2 * s2);
    return (nr * nr + ni * ni) / Math.max(1e-20, dr * dr + di * di);
  }
  function calcProbeNoiseMakeup(fc, sr = 48000, pinkRms = 0.095) {
    const fLo = Math.max(20, fc / 3), fHi = Math.min(Math.min(20000, sr * 0.49), fc * 3);
    const u0 = Math.log(fLo), u1 = Math.log(fHi), steps = 96, du = (u1 - u0) / (steps - 1);
    let integral = 0;
    for (let i = 0; i < steps; i++) {
      const f = Math.exp(u0 + i * du);
      const h2 = biquadBandpassMag2(f, fc, 5.0, sr);
      const w = (i === 0 || i === steps - 1) ? 0.5 : 1.0;
      integral += w * h2 * h2 * du;
    }
    const ratio = integral / Math.log(1000);
    const outRms = pinkRms * Math.sqrt(Math.max(1e-12, ratio));
    return Math.SQRT1_2 / outRms;
  }

  // Frequency-domain FFT Pink Noise (1/sqrt(f) -> IFFT): exact -3 dB/oct at any SR, zero loop seam
  function generateFftPinkNoiseSamples(sr, targetRms = 0.095) {
    const n = sr > 60000 ? 524288 : 262144;
    const re = new Float32Array(n), im = new Float32Array(n);
    const half = n >> 1, df = sr / n;
    for (let k = 1; k < half; k++) {
      const f = k * df;
      if (f < 20 || f > 20000) continue;
      const mag = 1 / Math.sqrt(f);
      const phi = Math.random() * 2 * Math.PI;
      const rv = mag * Math.cos(phi), iv = mag * Math.sin(phi);
      re[k] = rv; im[k] = iv;
      re[n - k] = rv; im[n - k] = -iv;
    }
    ifftRadix2(re, im);
    let ss = 0;
    for (let i = 0; i < n; i++) ss += re[i] * re[i];
    const scale = targetRms / Math.sqrt(Math.max(1e-12, ss / n));
    for (let i = 0; i < n; i++) re[i] *= scale;
    return re;
  }

  return {
    coefficients:(f,sr)=>biquadMagDb(1000,f,sr,true),biquadMagDb, evalBandsDb, evalFiltersDb, psychoWeight, solveLinearSystem,
    evalGridAt, migrateCurve, parseFrText, isLikelyEqPreset, fitNonLinearPEQ,
    calcProbeNoiseMakeup, generateFftPinkNoiseSamples,
  };
})();
