// ---------- Smart Auto-Clip v4.1 ----------
const bandIdxAt = f => {
  for (let b = 0; b < NB; b++) if (f >= BANDS[b].fLo && f <= BANDS[b].fHi) return b;
  return f < BANDS[0].fLo ? 0 : NB - 1;
};
const yieldUI = () => new Promise(r => setTimeout(r, 0));
const quantile = (arr, q) => {
  const a = Float64Array.from(arr).sort();
  return a.length ? a[Math.min(a.length - 1, Math.max(0, Math.floor(q * (a.length - 1))))] : 0;
};
function pctRank(arr) {
  const n = arr.length;
  if (n <= 1) return new Float64Array(n).fill(0.5);
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < n; i++) { if (arr[i] < mn) mn = arr[i]; if (arr[i] > mx) mx = arr[i]; }
  if (mx - mn < 1e-9) return new Float64Array(n).fill(0.5);
  const idx = Array.from(arr, (_, i) => i).sort((a, b) => arr[a] - arr[b]);
  const r = new Float64Array(n);
  idx.forEach((i, k) => { r[i] = k / (n - 1); });
  return r;
}
const prefixOf = (arr, sq) => {
  const p = new Float64Array(arr.length + 1);
  for (let i = 0; i < arr.length; i++) p[i + 1] = p[i] + (sq ? arr[i] * arr[i] : arr[i]);
  return p;
};

async function extractFrames(buffer, onProgress, isStale) {
  const sr = buffer.sampleRate, n = buffer.length, dur = buffer.duration;
  const srScale = sr > 100000 ? 4 : (sr > 60000 ? 2 : 1);
  const acFft = 8192 * srScale;
  const baseHop = dur > 360 ? 2048 : 1024;
  const hop = baseHop * srScale;
  const F = Math.floor((n - acFft) / hop) + 1;
  if (F < 16) return null;
  let ch0, ch1, origin=0;
  if(!buffer.read){
    ch0=buffer.getChannelData(0);
    if(buffer.numberOfChannels>1)ch1=buffer.getChannelData(1);
  }
  const hann = new Float32Array(acFft);
  for (let i = 0; i < acFft; i++) hann[i] = 0.5 * (1 - Math.cos(2 * Math.PI * i / (acFft - 1)));
  const halfN = acFft >> 1;
  const ranges = BANDS.map(b => ({
    lo: Math.max(1, Math.floor(b.fLo * acFft / sr)),
    hi: Math.min(halfN - 1, Math.ceil(b.fHi * acFft / sr))
  }));
  const cnt = ranges.map(r => Math.max(1, r.hi - r.lo + 1));
  const octaves = ranges.map(r => Math.log2((r.hi + 0.5) / Math.max(0.5, r.lo - 0.5)));
  const airLo = Math.max(1, Math.floor(8000 * acFft / sr));
  const airHi = Math.min(halfN - 1, Math.ceil(16000 * acFft / sr));
  const airOct = Math.log2((airHi + 0.5) / Math.max(0.5, airLo - 0.5));
  const P = BANDS.map(() => new Float32Array(F)), PM = BANDS.map(() => new Float32Array(F));
  const PS = BANDS.map(() => new Float32Array(F)), SF = BANDS.map(() => new Float32Array(F));
  // Reuse the stereo FFT. Keep a compact spectral summary for every ~100 ms.
  const block=Math.max(1,Math.round(.1*sr/hop)),bin=new Uint16Array(halfN);
  const blockPower=new Float32Array(LOG_GRID_N*Math.ceil(F/block));
  const endBin=Math.min(halfN-1,Math.floor(20000*acFft/sr));
  for(let k=1;k<=endBin;k++)bin[k]=Math.max(0,Math.min(LOG_GRID_N-1,Math.round(Math.log(k*sr/(20*acFft))/Math.log(1000)*(LOG_GRID_N-1))));
  function spectrum(fa,fb){
    const out=new Float64Array(LOG_GRID_N);
    const first=Math.floor(fa/block),last=Math.min(Math.ceil(F/block),Math.ceil(fb/block));
    for(let j=first;j<last;j++){
      const w=(Math.min(fb,(j+1)*block)-Math.max(fa,j*block))/Math.min(block,F-j*block);
      for(let i=0;i<LOG_GRID_N;i++)out[i]+=blockPower[j*LOG_GRID_N+i]*w;
    }
    const peak=Math.max(...out);return Array.from(out,v=>peak>1e-12?v/peak:0);
  }
  const PAir = new Float32Array(F);
  const {re,im,run}=buffer.createFFT?.(acFft)??{
    re:new Float32Array(acFft),im:new Float32Array(acFft),run:fftRadix2
  };
  for (let f = 0; f < F; f++) {
    // Include overlap for the last window in each batch.
    if(buffer.read && f%128===0){
      origin=f*hop;
      [ch0,ch1]=await buffer.read(origin,acFft+(Math.min(128,F-f)-1)*hop);
    }
    const off = f * hop-origin;
    if (ch1) {
      for (let i = 0; i < acFft; i++) {
        const a = ch0[off + i], b = ch1[off + i], w = hann[i];
        re[i] = 0.5 * (a + b) * w;
        im[i] = 0.5 * (a - b) * w;
      }
    } else {
      for (let i = 0; i < acFft; i++) { re[i] = ch0[off + i] * hann[i]; im[i] = 0; }
    }
    run(re,im);
    const row=Math.floor(f/block)*LOG_GRID_N;
    let airPower=0;
    for(let k=1;k<=endBin;k++){
      const j=acFft-k,p=.5*(re[k]**2+re[j]**2+im[k]**2+im[j]**2);
      blockPower[row+bin[k]]+=p;
      if(k>=airLo&&k<=airHi)airPower+=p;
    }
    for (let b = 0; b < NB; b++) {
      let sMid = 0, sSide = 0, sRaw = 0, sLog = 0;
      const { lo, hi } = ranges[b];
      for (let k = lo; k <= hi; k++) {
        const nk = acFft - k;
        const mRe = 0.5 * (re[k] + re[nk]), mIm = 0.5 * (im[k] - im[nk]);
        const sRe = 0.5 * (im[k] + im[nk]), sIm = 0.5 * (re[nk] - re[k]);
        const pM = mRe * mRe + mIm * mIm, pS = sRe * sRe + sIm * sIm;
        const p = pM + pS;
        sMid += pM; sSide += pS; sRaw += p; sLog += Math.log(p + 1e-12);
      }
      const oct = Math.max(1e-9, octaves[b]);
      P[b][f] = (sMid + sSide) / oct;
      PM[b][f] = sMid / oct; PS[b][f] = sSide / oct;
      const meanRawDb = 10 * Math.log10(sRaw / cnt[b] + 1e-12);
      SF[b][f] = Math.max(-40, Math.min(0, (sLog / cnt[b]) * 4.342944819 - meanRawDb));
    }
    PAir[f]=airOct>0?airPower/airOct:P[5][f];
    if ((f & 127) === 127) {
      onProgress(0.82 * f / F); if(!buffer.read)await yieldUI();
      if (isStale()) return null;
    }
  }
  return { spectrum,sr, hop, F, fps: sr / hop, fftSize: acFft, P, PM, PS, SF, PAir, hasStereo: !!ch1 };
}

function trackBeats(fr, L) {
  const { F, fps, hop, sr } = fr, W = [1.1,1.1,.8,.7,.6,.6], raw = new Float64Array(F);
  for (let t = 1; t < F; t++) {
    let v = 0; for (let b = 0; b < NB; b++) v += W[b] * Math.max(0, L[b][t] - L[b][t-1]);
    raw[t] = v;
  }
  const pr = prefixOf(raw, false), half = Math.max(2, Math.round(fps * .4)), env = new Float64Array(F);
  let ss = 0;
  for (let t = 0; t < F; t++) {
    const a = Math.max(0, t - half), e = Math.min(F, t + half + 1);
    env[t] = Math.max(0, raw[t] - (pr[e] - pr[a]) / (e - a)); ss += env[t] * env[t];
  }
  const rms = Math.sqrt(ss / F); if (rms < 1e-6) return null;
  for (let t = 0; t < F; t++) env[t] /= rms;
  const smooth = new Float64Array(F), ker = [1,4,6,4,1]; let ss2 = 0;
  for (let t = 0; t < F; t++) { let v = 0; for (let j = -2; j <= 2; j++) v += ker[j+2] * env[Math.max(0, Math.min(F-1, t+j))]; smooth[t] = v / 16; ss2 += smooth[t] * smooth[t]; }
  const r2 = Math.sqrt(ss2 / F) || 1; for (let t = 0; t < F; t++) smooth[t] /= r2;
  const minLag = Math.max(2, Math.floor(fps * 60 / 200)), maxLag = Math.ceil(fps * 60 / 55), acLen = Math.min(F - 2, maxLag * 2 + 2), ac = new Float64Array(acLen + 2);
  for (let lag = 1; lag <= acLen; lag++) { let v = 0, n = F - lag; for (let t = 0; t < n; t++) v += smooth[t] * smooth[t + lag]; ac[lag] = v / n; }
  let best = 0, bestS = -1;
  for (let lag = minLag; lag <= maxLag && lag <= acLen; lag++) {
    const bpm = 60 * fps / lag; let v = ac[lag]; if (2 * lag <= acLen) v += .5 * ac[2 * lag];
    const h = Math.round(lag / 2); if (h >= 1) v += .25 * ac[h];
    v *= Math.exp(-.5 * Math.pow(Math.log2(bpm / 115) / .9, 2));
    if (v > bestS) { bestS = v; best = lag; }
  }
  if (!best || ac[best] < .22) return null;
  let period = best;
  if (best > 1 && best < acLen) { const y0 = ac[best-1], y1 = ac[best], y2 = ac[best+1], d = y0 - 2*y1 + y2; if (d < 0) period += Math.max(-.5, Math.min(.5, .5 * (y0 - y2) / d)); }
  const C = new Float64Array(F), back = new Int32Array(F).fill(-1), tmin = Math.max(1, Math.round(period / 2)), tmax = Math.round(period * 2);
  for (let t = 0; t < F; t++) { let bv = 0, bp = -1; for (let tau = tmin; tau <= tmax; tau++) { const p = t - tau; if (p < 0) break; const v = C[p] - 100 * Math.pow(Math.log(tau / period), 2); if (v > bv) { bv = v; bp = p; } } C[t] = env[t] + bv; back[t] = bp; }
  let end = F - 1; for (let t = Math.max(0, F - tmax - 1); t < F; t++) if (C[t] > C[end]) end = t;
  const path = []; for (let t = end; t >= 0; t = back[t]) path.push(t); path.reverse(); if (path.length < 16) return null;
  const rawT = path.map(f => (f * hop + fr.fftSize * .5) / sr), nb = rawT.length, times = new Float64Array(nb), per = new Float64Array(nb);
  const fitAt = (i, rad) => { const a = Math.max(0, i - rad), e = Math.min(nb - 1, i + rad), n = e - a + 1; let mx = 0, my = 0; for (let j = a; j <= e; j++) { mx += j; my += rawT[j]; } mx /= n; my /= n; let xy = 0, xx = 0; for (let j = a; j <= e; j++) { xy += (j - mx) * (rawT[j] - my); xx += (j - mx) * (j - mx); } const m = xx > 0 ? xy / xx : period * hop / sr; return {m, t: my + m * (i - mx)}; };
  const gp = fitAt(Math.floor(nb / 2), nb);
  for (let i = 0; i < nb; i++) { times[i] = fitAt(i, 12).t; per[i] = Math.max(gp.m * .985, Math.min(gp.m * 1.015, fitAt(i, 24).m)); }
  const bpm = 60 / gp.m; if (!(bpm >= 50 && bpm <= 210)) return null;
  const low = new Float64Array(F); for (let t = 1; t < F; t++) low[t] = Math.max(0, L[0][t] - L[0][t-1]) + Math.max(0, L[1][t] - L[1][t-1]);
  const scoreMeter = m => {
    const sums = new Array(m).fill(0), counts = new Array(m).fill(0);
    path.forEach((f, i) => { sums[i % m] += low[f] + (low[f+1] || 0) + (low[f-1] || 0); counts[i % m]++; });
    const means = sums.map((v, i) => v / Math.max(1, counts[i]));
    let downOffset = 0; for (let i = 1; i < m; i++) if (means[i] > means[downOffset]) downOffset = i;
    const maxMean = Math.max(...means), avgMean = means.reduce((a, v) => a + v, 0) / m;
    return { contrast: maxMean / Math.max(1e-6, avgMean), downOffset };
  };
  const meter3 = scoreMeter(3), meter4 = scoreMeter(4);
  const beatsPerBar = meter3.contrast > meter4.contrast * 1.12 ? 3 : 4;
  return { times, per, bpm, beatDur: gp.m, conf: ac[best], downOffset: beatsPerBar === 3 ? meter3.downOffset : meter4.downOffset, beatsPerBar };
}

function computeNovelty(L, dur, fOf) {
  const stepSec = .5, K = Math.max(4, Math.floor(dur / stepSec)), V = Array.from({length:K}, (_, k) => {
    const a = fOf(k * stepSec), b = Math.max(a + 1, fOf((k + 1) * stepSec)), v = new Float64Array(NB);
    for (let j = 0; j < NB; j++) { let x = 0; for (let f = a; f < b; f++) x += L[j][f]; v[j] = x / (b - a); } return v;
  });
  const W = 8, nov = new Float64Array(K);
  for (let k = W; k < K - W; k++) { let d2 = 0; for (let b = 0; b < NB; b++) { let pre = 0, post = 0, wt = 0; for (let d = 0; d < W; d++) { const w = W - d; pre += w * V[k-1-d][b]; post += w * V[k+d][b]; wt += w; } const x = (post - pre) / wt; d2 += x * x; } nov[k] = Math.sqrt(d2 / NB); }
  const norm = Math.max(1e-6, quantile(nov, .95)); for (let k = 0; k < K; k++) nov[k] /= norm;
  const bounds = [];
  for (let k = W; k < K - W; k++) { if (nov[k] < .72) continue; let peak = true; for (let j = -4; j <= 4; j++) if (j && nov[k+j] > nov[k]) { peak = false; break; } if (peak && (!bounds.length || k * stepSec - bounds[bounds.length - 1] >= 6)) bounds.push(k * stepSec); }
  return { nov, stepSec, K, bounds };
}
function bandReasonTag(b, f) {
  const opts = [
    [['subExt','Sub dalam & padu'],['cov','Sub-bass penuh & stabil'],['prom','Sub-bass menonjol']],
    [['flux','Punch kick & bass padu'],['prom','Mid-bass seimbang'],['cov','Groove bass konsisten']],
    [['tonal','Body hangat & harmoni'],['prom','Tonaliti low-mid penuh'],['stab','Low-mid stabil']],
    [['center','Vokal tengah & jelas'],['vocMod','Artikulasi vokal hidup'],['tonal','Harmoni mid menonjol']],
    [['flux','Artikulasi & bite jelas'],['prom','Kejelasan vokal/gitar'],['cov','Presence konsisten']],
    [['airExt','Kilauan air 8–16 kHz'],['flux','Sparkle hi-hat & simbal'],['wide','Ruang treble & stereo luas']]
  ][b];
  let best = opts[0][1], v = -Infinity;
  for (const [k, t] of opts) if ((f[k] || 0) > v) { v = f[k] || 0; best = t; }
  return best;
}

let cancelClipAnalysis=null;
async function analyzeSongClips(buffer,onProgress=()=>{},isStale=()=>false){
  if(isStale())return null;
  if(typeof Worker==='function' && location.protocol!=='file:'){
    try{
      return await new Promise((resolve,reject)=>{
        const worker=new Worker('js/clip-worker.js');
        const channels=Math.min(2,buffer.numberOfChannels);
        let timer;
        function finish(result,error){
          clearTimeout(timer);
          worker.terminate();
          if(cancelClipAnalysis===cancel)cancelClipAnalysis=null;
          if(error)reject(error);else resolve(result);
        }
        const cancel=()=>finish(null);
        cancelClipAnalysis=cancel;
        function watch(){
          clearTimeout(timer);
          timer=setTimeout(()=>finish(null,Error('Auto-Clip timeout')),30000);
        }
        worker.onerror=e=>{e.preventDefault();finish(null,Error(e.message))};
        worker.onmessageerror=()=>finish(null,Error('Auto-Clip message'));
        worker.onmessage=({data})=>{
          if(isStale())return cancel();
          watch();
          try{
            if(data.type==='progress')onProgress(data.p);
            else if(data.type==='read'){
              const chunks=Array.from({length:channels},(_,i)=>{
                const chunk=new Float32Array(data.count);
                buffer.copyFromChannel(chunk,i,data.start);
                return chunk;
              });
              worker.postMessage(chunks,chunks.map(x=>x.buffer));
            }else if(data.type==='done')finish(data.result);
            else finish(null,Error(data.message));
          }catch(e){finish(null,e)}
        };
        watch();
        try{worker.postMessage({sampleRate:buffer.sampleRate,length:buffer.length,
          duration:buffer.duration,numberOfChannels:channels})}catch(e){finish(null,e)}
      });
    }catch(e){console.warn('Auto-Clip fallback',e)}
  }
  return isStale()?null:analyzeClipsLocal(buffer,onProgress,isStale);
}

async function analyzeClipsLocal(buffer, onProgress = () => {}, isStale = () => false) {
  const sr = buffer.sampleRate, dur = buffer.duration, defLen = Math.min(11, Math.max(4, dur * .4));
  if (dur < .8) {
    const full = { start:0, end:dur, score:0, suitability:null, reason:'Lagu pendek — kesesuaian belum disahkan' };
    return { bandClips:BANDS.map(() => ({...full})), bandClipAlts:BANDS.map(() => [{...full, spec:null}]), chorusClip:{...full}, songSpecWeights:null, clipSpec:null, tempo:null, envelope:null, sectionBounds:[] };
  }
  const fr = await extractFrames(buffer, onProgress, isStale); if (!fr) return null;
  const { F, hop, P, PM, PS, SF, PAir, fps, hasStereo } = fr;
  const fOf = t => Math.max(0, Math.min(F, Math.round((t * sr - fr.fftSize * .5) / hop)));
  const L = P.map(a => Float64Array.from(a, v => 10 * Math.log10(v + 1e-12)));
  const q90 = L.map(a => quantile(a, .9)), activity = new Float64Array(F);
  for (let t = 0; t < F; t++) { let m = -1e9; for (let b = 0; b < NB; b++) m = Math.max(m, L[b][t] - q90[b]); activity[t] = Math.max(-40, m); }
  const sm = new Float64Array(F), rad = Math.max(2, Math.round(fps * .15));
  for (let t = 0; t < F; t++) { let m = -40; for (let j = -rad; j <= rad; j++) m = Math.max(m, activity[Math.max(0, Math.min(F-1, t+j))]); sm[t] = m; }
  const pSm = prefixOf(sm, false), win = Math.max(4, Math.round(fps)); let fs = 0, fe = F - 1;
  for (let t = 0; t + win < F; t++) if ((pSm[t+win] - pSm[t]) / win > -18) { fs = t; break; }
  for (let t = F - 1; t - win >= 0; t--) if ((pSm[t] - pSm[t-win]) / win > -18) { fe = t; break; }
  let usableStart = Math.min(dur * .25, Math.max(dur >= 45 ? 1.5 : 0, fs * hop / sr));
  let usableEnd = Math.max(dur * .75, Math.min(dur - .2, fe * hop / sr));
  if (usableEnd - usableStart < defLen + 2) { usableStart = 0; usableEnd = Math.max(defLen, dur - .15); }
  const fU0 = fOf(usableStart), fU1 = Math.max(fU0 + 8, fOf(usableEnd)), q90B = L.map(a => quantile(a.subarray(fU0, fU1), .9));
  const floorB = q90B.map(v => v - 26), IND = L.map((a, b) => Float64Array.from(a, v => v > floorB[b] ? 1 : 0));
  const Lc = L.map((a, b) => Float64Array.from(a, v => Math.max(v, q90B[b] - 42)));
  const FX = Lc.map((a, b) => { const x = new Float64Array(F); for (let t = 1; t < F; t++) x[t] = L[b][t] > floorB[b] ? Math.max(0, a[t] - a[t-1]) : 0; return x; });
  const pL3 = prefixOf(Lc[3], false), rFast = Math.max(1, Math.round(fps * .04)), rSlow = Math.max(3, Math.round(fps * .22)), VocMod = new Float64Array(F);
  for (let t = 0; t < F; t++) { const a1 = Math.max(0, t-rFast), e1 = Math.min(F, t+rFast+1), a2 = Math.max(0, t-rSlow), e2 = Math.min(F, t+rSlow+1); const d = Math.abs((pL3[e1]-pL3[a1])/(e1-a1) - (pL3[e2]-pL3[a2])/(e2-a2)); VocMod[t] = IND[3][t] ? Math.min(10, d) : 0; }
  let stereoActive = false; if (hasStereo) { let ss = 0, mm = 0; for (let t = fU0; t < fU1; t++) for (let b = 0; b < NB; b++) { ss += PS[b][t]; mm += PM[b][t]; } stereoActive = ss / Math.max(1e-12, ss + mm) > .025; }
  const MR = BANDS.map((_, b) => Float64Array.from(PM[b], (v, t) => v / (v + PS[b][t] + 1e-12)));
  const pP = P.map(a => prefixOf(a, false)), pL = Lc.map(a => prefixOf(a, false)), pL2 = Lc.map(a => prefixOf(a, true));
  const pAir = prefixOf(PAir, false), pI = IND.map(a => prefixOf(a, false)), pSF = SF.map(a => prefixOf(a, false)), pFX = FX.map(a => prefixOf(a, false)), pMR = MR.map(a => prefixOf(a, false));
  const pVM = prefixOf(VocMod, false), pAct = prefixOf(sm, false), pAct2 = prefixOf(sm, true), pQuiet = prefixOf(Float64Array.from(sm, v => v < -28 ? 1 : 0), false);
  const { nov, stepSec, K, bounds } = computeNovelty(Lc, dur, fOf), bt = trackBeats(fr, L); onProgress(.89);
  const maxNovIn = (t0, t1) => { const a = Math.max(0, Math.floor(t0 / stepSec)), b = Math.min(K - 1, Math.ceil(t1 / stepSec)); let m = 0; for (let k = a; k <= b; k++) m = Math.max(m, nov[k]); return m; };
  let cands = [], bars = null;
  if (bt) {
    const bpb = bt.beatsPerBar || 4, bar = bt.beatDur * bpb; let k = 0, best = Infinity;
    for (const kk of [2,4,8,1]) { const len = bar * kk; if (len < 5.5 || len > 13.5) continue; const d = Math.abs(len - 9.2); if (d < best) { best = d; k = kk; } }
    if (!k) k = Math.max(1, Math.round(9 / bar)); bars = k;
    const phase = new Array(bpb).fill(0), counts = new Array(bpb).fill(0);
    for (let bi = bt.downOffset, idx = 0; bi < bt.times.length; bi += bpb, idx++) { const t = bt.times[bi]; if (t >= usableStart && t <= usableEnd) { phase[idx % bpb] += maxNovIn(t - .6, t + .6); counts[idx % bpb]++; } }
    let bestPhase = 0; for (let j = 1; j < bpb; j++) if (phase[j] / Math.max(1, counts[j]) > phase[bestPhase] / Math.max(1, counts[bestPhase])) bestPhase = j;
    for (let bi = bt.downOffset, idx = 0; bi + bpb * k < bt.times.length; bi += bpb, idx++) { const start = bt.times[bi] - .015, end = bt.times[bi + bpb * k] - .015; if (!(end > start + 2.0) || start < usableStart || end > usableEnd) continue; cands.push({ start, end, fa:fOf(start), fb:fOf(end), isPhraseStart:idx % bpb === bestPhase ? 1 : 0 }); }
  }
  if (cands.length < 4) { cands = []; const seen = new Set(), push = (start, phrase) => { const key = Math.round(start * 2); if (seen.has(key) || start < usableStart || start + defLen > usableEnd + .05) return; seen.add(key); cands.push({ start, end:start + defLen, fa:fOf(start), fb:fOf(start + defLen), isPhraseStart:phrase }); }; bounds.forEach(t => push(t, 1)); for (let t = usableStart; t + defLen <= usableEnd + 1e-6; t += 1.5) push(t, 0); }
  const keys=new Set(cands.map(c=>Math.round(c.start*2)));
  for(let t=usableStart;t+defLen<=usableEnd+.001;t+=1.5){const k=Math.round(t*2);if(!keys.has(k)){keys.add(k);cands.push({start:t,end:t+defLen,fa:fOf(t),fb:fOf(t+defLen),isPhraseStart:0});}}
  cands = cands.filter(c => c.fb - c.fa >= 8); if (!cands.length) cands.push({ start:0, end:Math.min(dur, defLen), fa:0, fb:Math.min(F, fOf(defLen)), isPhraseStart:1 });
  const seamFrames = Math.max(3, Math.round(fps * .5));
  for (const c of cands) {
    const n = Math.max(1, c.fb - c.fa), mean = (pAct[c.fb] - pAct[c.fa]) / n;
    c.mA = mean; c.sdA = Math.sqrt(Math.max(0, (pAct2[c.fb] - pAct2[c.fa]) / n - mean * mean)); c.quiet = (pQuiet[c.fb] - pQuiet[c.fa]) / n;
    c.startNov = maxNovIn(c.start - .75, c.start + .75); c.innerNov = maxNovIn(c.start + (c.end - c.start) * .22, c.end - (c.end - c.start) * .22);
    const h0 = c.fa, h1 = Math.min(F, c.fa + seamFrames), e0 = Math.max(0,c.fb-seamFrames), e1 = Math.min(F,c.fb); let seam = 0;
    if (h1 > h0 && e1 > e0) for (let b = 0; b < NB; b++) { const x = (pL[b][h1] - pL[b][h0]) / (h1 - h0), y = (pL[b][e1] - pL[b][e0]) / (e1 - e0); seam += (x - y) * (x - y); } c.seam = Math.sqrt(seam / NB);
    c.mL = []; c.sdL = []; c.cov = []; c.sf = []; c.fx = []; c.mr = []; const mp = [];
    for (let b = 0; b < NB; b++) { const power = (pP[b][c.fb] - pP[b][c.fa]) / n; mp.push(power); c.mL.push(10 * Math.log10(power + 1e-12)); const m = (pL[b][c.fb] - pL[b][c.fa]) / n; c.sdL.push(Math.sqrt(Math.max(0, (pL2[b][c.fb] - pL2[b][c.fa]) / n - m * m))); c.cov.push((pI[b][c.fb] - pI[b][c.fa]) / n); c.sf.push((pSF[b][c.fb] - pSF[b][c.fa]) / n); c.fx.push((pFX[b][c.fb] - pFX[b][c.fa]) / n); c.mr.push((pMR[b][c.fb] - pMR[b][c.fa]) / n); }
    c.mR = []; for (let b = 0; b < NB; b++) { let sum = 0, w = 0; for (let j = 0; j < NB; j++) if (j !== b) { sum += mp[j] * K_BAND_W[j]; w += K_BAND_W[j]; } c.mR.push(10 * Math.log10((mp[b] + 1e-12) / (sum / w + 1e-12))); }
    c.mAir = 10 * Math.log10((pAir[c.fb] - pAir[c.fa]) / n + 1e-12);
    c.vocMod = (pVM[c.fb] - pVM[c.fa]) / n;
  }
  let pool = []; for (let gate = 18;; gate += 8) { pool = cands.filter(c => c.mA >= -gate / 1.5 && c.quiet <= .08 + (gate - 18) * .012); if (pool.length >= Math.min(8, Math.ceil(cands.length * .25)) || gate >= 42) break; } if (pool.length < 3) pool = cands;
  onProgress(.93);
  const rStab = pctRank(pool.map(c => -c.sdA)), rCoh = pctRank(pool.map(c => -c.innerNov)), rSeam = pctRank(pool.map(c => -c.seam)), rStart = pctRank(pool.map(c => c.startNov));
  const rSub = pctRank(pool.map(c => c.mL[0] - c.mL[1])), rAir = pctRank(pool.map(c => c.mAir - c.mL[4])), rVoc = pctRank(pool.map(c => c.vocMod));
  const scoreMat = [], featMat = [];
  for (let b = 0; b < NB; b++) {
    const rProm = pctRank(pool.map(c => c.mR[b])), rLvl = pctRank(pool.map(c => c.mL[b])), rBandStab = pctRank(pool.map(c => -c.sdL[b])), rTonal = pctRank(pool.map(c => -c.sf[b])), rFlux = pctRank(pool.map(c => c.fx[b]));
    const rCenter = stereoActive ? pctRank(pool.map(c => c.mr[b])) : new Float64Array(pool.length).fill(.5), scores = [], features = [];
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i], phrase = .55 * c.isPhraseStart + .45 * rStart[i], mus = .10 * rCoh[i] + .08 * rStab[i] + .06 * rSeam[i] + .04 * phrase; let a = 0;
      if (b === 0) a = .24 * rProm[i] + .14 * rSub[i] + .12 * c.cov[0] + .10 * rBandStab[i] + .06 * rLvl[i] + .06 * rCenter[i];
      else if (b === 1) a = .22 * rProm[i] + .18 * rFlux[i] + .12 * c.cov[1] + .08 * rLvl[i] + .06 * rBandStab[i] + .06 * rTonal[i];
      else if (b === 2) a = .24 * rProm[i] + .16 * rTonal[i] + .12 * c.cov[2] + .10 * rBandStab[i] + .10 * rLvl[i];
      else if (b === 3) a = .22 * rProm[i] + .14 * rTonal[i] + .12 * rCenter[i] + .10 * rVoc[i] + .08 * c.cov[3] + .06 * rBandStab[i];
      else if (b === 4) a = .24 * rProm[i] + .16 * rFlux[i] + .10 * c.cov[4] + .08 * rTonal[i] + .08 * rLvl[i] + .06 * rBandStab[i];
      else a = .20 * rProm[i] + .16 * rAir[i] + .14 * rFlux[i] + .10 * c.cov[5] + .06 * (1 - rCenter[i]) + .06 * rBandStab[i];
      const power=10**(c.mL[b]/10), neighbor=BANDS.reduce((sum,other,j)=>j===b?sum:sum+10**(c.mL[j]/10)*Math.exp(-Math.abs(Math.log2(other.freq/BANDS[b].freq))*2),0);
      const dbfs=10*Math.log10(Math.max(1e-20,power*8/(fr.fftSize*fr.fftSize)));
      const mask=10*Math.log10((power+1e-20)/(neighbor+1e-20));
      const clamp=x=>Math.max(0,Math.min(1,x));
      const suitability=clamp((dbfs+75)/35)*(.25+.75*clamp((mask+30)/25))*Math.sqrt(clamp(c.cov[b]))*(1-c.quiet);
      c.suitability=c.suitability||[];c.suitability[b]=suitability;
      scores.push(Math.max(0,Math.min(1,(mus+a)*(.15+.85*suitability))));
      features.push({ prom:rProm[i], subExt:rSub[i], airExt:rAir[i], cov:c.cov[b], stab:rBandStab[i], tonal:rTonal[i], flux:rFlux[i], center:rCenter[i], wide:1 - rCenter[i], vocMod:rVoc[i] });
    }
    scoreMat.push(scores); featMat.push(features);
  }
  const overlap = (a, b) => Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start)) / Math.max(1e-6, Math.min(a.end - a.start, b.end - b.start));
  const pick = scoreMat.map(row => row.indexOf(Math.max(...row)));
  for (let it = 0; it < 4; it++) for (let b = 0; b < NB; b++) { let bi = pick[b], bo = -Infinity; for (let i = 0; i < pool.length; i++) { let ov = 0; for (let j = 0; j < NB; j++) if (j !== b) ov = Math.max(ov, overlap(pool[i], pool[pick[j]])); const v = scoreMat[b][i] - .14 * ov; if (v > bo) { bo = v; bi = i; } } pick[b] = bi; }
  const specOf=fr.spectrum;
  // Avoid trading the only usable excerpt for a different timestamp.
  for(let b=0;b<NB;b++){
    if(pool[pick[b]].suitability[b]>=.25)continue;
    const eligible=pool.map((c,i)=>c.suitability[b]>=.25?scoreMat[b][i]:-1);
    const peak=Math.max(...eligible);if(peak>=0)pick[b]=eligible.indexOf(peak);
  }
  // Scan focus windows over the whole track, retaining spectra only for finalists.
  // Voice cues only: centered mids, changing syllable envelopes and spectral balance.
  // A centered guitar can score well too. Let the listener override this shortlist.
  const shape9=prefixOf(Float64Array.from(VocMod,(v,i)=>{
    const j=Math.max(0,i-Math.round(fps*.12));
    const shift=Math.abs((Lc[3][i]-Lc[4][i])-(Lc[3][j]-Lc[4][j]));
    return IND[3][i]*Math.min(1,shift/6);
  }),false);
  // Retain only scalar quality per 200 ms position, not the FFT frames.
  const qualityGrid=BANDS.map(()=>({}));
  const bandClipAlts=BANDS.map((_,b)=>{
    const best=[], lengths=b===0?[4,6]:b===3?[4,5]:[3,4];
    for(const seconds of lengths){
      const ranked=[];
      const grid=qualityGrid[b][seconds]=new Float32Array(Math.ceil(dur*5)+1);
      for(let t=0;t+seconds+.06<=dur;t+=.2){
        const lo=fOf(t+.06),hi=fOf(t+.06+seconds),n=hi-lo;if(n<1)continue;
        const power=(pP[b][hi]-pP[b][lo])/n;
        const level=10*Math.log10(1e-20+power*8/fr.fftSize**2);
        const coverage=(pI[b][hi]-pI[b][lo])/n;
        const other=pP.reduce((v,p,j)=>j===b?v:v+(p[hi]-p[lo])/n*Math.exp(-2*Math.abs(Math.log2(BANDS[j].freq/BANDS[b].freq))),0);
        const clamp=x=>Math.min(1,Math.max(0,x));
        const mask=clamp((30+10*Math.log10((power+1e-20)/(other+1e-20)))/25);
        const continuity=1-(pQuiet[hi]-pQuiet[lo])/n;
        const quality=coverage*clamp((level+75)/35)*(.25+.75*mask)*continuity;
        grid[Math.round(t*5)]=quality;
        let voice=1;
        if(b===3){
          const mid=clamp((pMR[3][hi]-pMR[3][lo])/n);
          // Prefer a centered onset too, so an instrumental lead-in
          // cannot win solely from the transition into a centered passage.
          const first=Math.min(hi,lo+Math.max(1,Math.round(.5*fps)));
          const onset=clamp((pMR[3][first]-pMR[3][lo])/(first-lo));
          const center=stereoActive ? .8*clamp((mid-.45)/.5)+.2*clamp((onset-.45)/.5):.55;
          const articulation=clamp((pVM[hi]-pVM[lo])/(n*3));
          const shape=clamp((shape9[hi]-shape9[lo])/n);
          voice=.18+.34*center+.24*articulation+.24*shape;
        }
        ranked.push({voice,start:t,end:t+seconds+.06,seconds,lo,hi,coverage,quality,score:.25*coverage+.2*mask+.1*continuity+.1*clamp((level+75)/35)});
      }
      const top=[];
      for(const w of ranked.sort((a,b)=>b.quality*b.voice-a.quality*a.voice||b.score-a.score)){
        if(top.some(x=>Math.abs(x.start-w.start)<seconds))continue;
        top.push(w);best.push({...w,spec:specOf(w.lo,w.hi)});if(top.length===6)break;
      }
    }
    if(b===3){
      const focus=best.filter(w=>w.seconds===5&&w.quality>.08);
      // Rank preview and playback with the same reference midrange probe.
      const k=kSpectrum(sr),response=LOG_FREQS.map(f=>PEQEngine.biquadMagDb(f,{...BANDS[3],gain:3},sr));
      for(const w of focus){
        let mass=0,m=0,m2=0;
        w.spec.forEach((v,i)=>{const weight=v*k[i];mass+=weight;m+=weight*response[i];m2+=weight*response[i]**2});
        const contrast=mass>0?Math.sqrt(Math.max(0,m2/mass-(m/mass)**2)):0;
        w.rank=w.voice*w.quality*(.75+.25*Math.min(1,contrast));
        w.start=Math.round(w.start*1000)/1000;
      }
      focus.sort((a,b)=>b.rank-a.rank);
      if(focus.length){
        return focus.slice(0,3).map(w=>{
          const end=Math.min(dur,w.start+14);
          return {start:w.start,end,score:w.rank,suitability:w.quality,
            reason:'Vokal / mid · anggaran',spec:w.spec,windows:[w],global9:[w]};
        });
      }
    }
    const order=[pick[b],...pool.map((_,i)=>i).sort((i,j)=>scoreMat[b][j]-scoreMat[b][i])],chosen=[];
    for(const i of order){
      const c=pool[i];if(chosen.some(x=>overlap(x,c)>.4))continue;
      const windows=best.filter(w=>w.start>=c.start&&w.end<=c.end);
      chosen.push({start:c.start,end:c.end,windows,score:scoreMat[b][i],suitability:c.suitability[b],reason:bandReasonTag(b,featMat[b][i]),spec:specOf(c.fa,c.fb)});
      if(chosen.length===3)break;
    }
    chosen[0].global9=best;
    return chosen;
  });
  const all = BANDS.map((_, b) => (pP[b][fU1] - pP[b][fU0]) / Math.max(1, fU1 - fU0));
  const profile = BANDS.map((_, b) => { let sum = 0, w = 0; for (let j = 0; j < NB; j++) if (j !== b) { sum += all[j] * K_BAND_W[j]; w += K_BAND_W[j]; } return 10 * Math.log10((all[b] + 1e-12) / (sum / w + 1e-12)); });
  const dist = c => Math.sqrt(c.mR.reduce((a, v, b) => a + (v - profile[b]) ** 2, 0) / NB), rLoud = pctRank(pool.map(c => c.mL.reduce((a, v) => a + v, 0) / NB)), rDist = pctRank(pool.map(dist));
  let chorus = pool[0], chScore = -Infinity;
  pool.forEach((c, i) => { const cov = c.cov.reduce((a, v) => a + v, 0) / NB, phrase = .5 * c.isPhraseStart + .5 * rStart[i], sc = .24 * rLoud[i] + .22 * (1 - rDist[i]) + .16 * rStab[i] + .14 * cov + .12 * rCoh[i] + .08 * rSeam[i] + .04 * phrase; if (sc > chScore) { chScore = sc; chorus = c; } });
  const used=[chorus,...bandClipAlts.flat()];
  const scoreHold=c=>c.mA-.5*c.sdA-40*Math.max(...used.map(x=>overlap(c,x)));
  const hold=pool.reduce((a,b)=>scoreHold(a)>scoreHold(b)?a:b);
  const envelope = new Float32Array(140);
  for (let i = 0; i < 140; i++) { const a = Math.floor(i * F / 140), b = Math.max(a + 1, Math.floor((i + 1) * F / 140)); let m = -40; for (let f = a; f < b; f++) m = Math.max(m, sm[f]); envelope[i] = Math.max(.05, Math.min(1, (m + 36) / 36)); }
  onProgress(1);
  return {qualityGrid,pool9:pool.map(c=>({start:c.start,end:c.end,score:c.mA-.5*c.sdA})),hold:{start:hold.start,end:hold.end},bandClips:bandClipAlts.map(a => a[0]), bandClipAlts, chorusClip:{ start:chorus.start, end:chorus.end, score:Math.max(0, Math.min(1, chScore)) }, songSpecWeights:specOf(fU0, fU1), clipSpec:{ band:bandClipAlts.map(a => a[0].spec), chorus:specOf(chorus.fa, chorus.fb) }, tempo:bt ? { bpm:bt.bpm, bars, conf:bt.conf, beatsPerBar:bt.beatsPerBar || 4 } : null, envelope, sectionBounds:bounds };
}

const loopCache = new Map();
const MAX_LOOP_CACHE = 5;
function getLoopBuffer(clip) {
  if(clip.extra)return extraTrack()?.buf;
  const buf = state.customBuffer; if (!buf || !audioCtx) return null;
  const key = clip.start.toFixed(3) + '_' + clip.end.toFixed(3);
  if (loopCache.has(key)) { const cached = loopCache.get(key); loopCache.delete(key); loopCache.set(key, cached); return cached; }
  const sr = buf.sampleRate, s0 = Math.max(0, Math.round(clip.start * sr)), s1 = Math.min(buf.length, Math.round(clip.end * sr)), len = s1 - s0;
  let out = null;
  if (len > sr * .5) {
    const xf=Math.min(Math.round(sr*.06),Math.floor(len/4));
    if(xf>0&&len>2*xf){
      const outLen=len-xf;out=audioCtx.createBuffer(buf.numberOfChannels,outLen,sr);
      for(let ch=0;ch<buf.numberOfChannels;ch++){
        const src=buf.getChannelData(ch),dst=out.getChannelData(ch);dst.set(src.subarray(s0+xf,s1));
        for(let i=0;i<xf;i++){const t=i/Math.max(1,xf-1);dst[outLen-xf+i]=src[s1-xf+i]*Math.cos(t*Math.PI/2)+src[s0+i]*Math.sin(t*Math.PI/2);}
      }
    }else{out=audioCtx.createBuffer(buf.numberOfChannels,len,sr);for(let ch=0;ch<buf.numberOfChannels;ch++)out.getChannelData(ch).set(buf.getChannelData(ch).subarray(s0,s1));}

  }
  loopCache.set(key, out);
  while (loopCache.size > MAX_LOOP_CACHE) loopCache.delete(loopCache.keys().next().value);
  return out;
}

let SYNTH_SPEC = null, BEAT_SPEC = null;
function buildAnalyticSourceSpecs() {
  if (SYNTH_SPEC && BEAT_SPEC) return;
  const gaussian = (f, fc, width) => Math.exp(-0.5 * Math.pow(Math.log2(f / fc) / width, 2));
  const chords = [
    [55,110,164.81,220,277.18,329.63,659.25,1318.5],
    [43.65,87.31,130.81,174.61,220,261.63,523.25,1046.5],
    [49,98,146.83,196,246.94,293.66,587.33,1174.66],
    [41.20,82.41,123.47,164.81,196,246.94,493.88,987.77]
  ];
  SYNTH_SPEC = LOG_FREQS.map(f => {
    let total = 0;
    for (const chord of chords) {
      let chordPower = 0;
      chord.forEach((root, i) => {
        const saw = i < 2 || i === 7, peak = i < 2 ? .05 : (i === 7 ? .012 : .025), cutoff = i < 2 ? 450 : 12000;
        for (let h = 1; h <= 48; h++) {
          if (!saw && h % 2 === 0) continue;
          const hz = root * h; if (hz > 20000) break;
          const harmonic = saw ? (2 / Math.PI) / h : (8 / (Math.PI * Math.PI)) / (h * h);
          const lpPower = 1 / (1 + Math.pow(hz / cutoff, 4));
          chordPower += peak * peak * harmonic * harmonic * lpPower * gaussian(f, hz, .075);
        }
      });
      total += chordPower / chords.length;
    }
    return Math.max(1e-5, total);
  });
  BEAT_SPEC = LOG_FREQS.map(f => {
    const kick = .65 * gaussian(f, 68, .48) + .34 * gaussian(f, 125, .55);
    const bass = .35 * gaussian(f, 60, .42);
    const snare = .30 * gaussian(f, 1400, .62) + .18 * gaussian(f, 190, .48);
    const hat = .25 / (1 + Math.exp(-(Math.log2(f / 6500)) * 3.2));
    return Math.max(.0001, kick + bass + snare + hat);
  });
  const norm = a => { const mx = Math.max(...a); return a.map(v => v / mx); };
  SYNTH_SPEC = norm(SYNTH_SPEC); BEAT_SPEC = norm(BEAT_SPEC);
}

// Fixed: matches getDesiredFileClip() including Macro Bass (macroIdx === 1)
function currentSpecWeights() {
  if(extraTrack())return extraTrack().spec;
  if (state.source === 'file') {
    if (state.autoClip && state.clipSpec) {
      if(state.step===2&&state.phase==="mix"&&state.currentTrial?.clipBand>=0)return state.clipSpec.band[state.currentTrial.clipBand]||state.songSpecWeights;
      if (state.step === 1 && state.previewBandIdx !== null) return state.clipSpec.band[state.previewBandIdx] || state.songSpecWeights;
      if (state.step === 2 && state.phase === 'macro' && state.currentTrial && state.currentTrial.macroIdx === 1) return state.clipSpec.band[1] || state.songSpecWeights;
      if (state.step === 2 && (['band','catch','control','detail','detailCheck'].includes(state.phase)||(state.cross&&state.currentTrial?.bandIdx>=0)) && state.currentTrial) return state.clipSpec.band[state.currentTrial.bandIdx] || state.songSpecWeights;
      return state.clipSpec.chorus || state.songSpecWeights;
    }
    return state.songSpecWeights;
  }
  if (state.source === 'synth' || state.source === 'beat') {
    buildAnalyticSourceSpecs();
    return state.source === 'synth' ? SYNTH_SPEC : BEAT_SPEC;
  }
  return null;
}

const ck = c => c.start.toFixed(2) + '_' + c.end.toFixed(2);
// Rank the audible windows by spectral contrast after removing the level difference.
// This is an estimate for selection only. matchExcerpt measures the rendered buffer.
// Prefer a different audible passage, scored over the actual guided duration.
function alternateExcerpt(r){
 if(state.source!=='file'||!state.autoClip||!r.clip9)return null;
 const b=r.bandIdx,seconds=minimumListeningMs()/1000;
 const grid=state.qualityGrid?.[b]?.[seconds];
 const alts=state.bandClipAlts?.[b]||[];
 let best=null;
 for(const [index,c] of alts.entries()){
   const windows=b===3?[c]:(c.global9||c.windows||[]).filter(w=>w.seconds===seconds);
   for(const w of windows){
     const quality=grid?.[Math.round(w.start*5)]??w.quality??w.suitability;
     if(!(quality>=.25)||Math.abs(w.start-r.clip9.start)<seconds||w.start+seconds+.06>state.customBuffer.duration)continue;
     const score=quality*(.5+(w.score||0));
     if(!best||score>best.score)best={start:w.start,end:w.end,index,quality,score};
   }
 }
 return best;
}
function auditionWindow(r){
 const b=r.bandIdx, sr=state.customBuffer.sampleRate, seconds=minimumListeningMs()/1000;
 if(r.phase==='catch'&&state.catchTrialState.sourceTrial?.window7&&state.catchTrialState.sourceTrial.context===stimulusKey())
   return r.window7={...state.catchTrialState.sourceTrial.window7,start:state.catchTrialState.sourceTrial.clip9?.start??state.catchTrialState.sourceTrial.window7.start};
 if(r.alternate)return r.window7=r.alternate;
 const selected=state.bandClips[b],alts=state.bandClipAlts?.[b]||[selected];
 if(b===3){
   const index=r.vocalIndex??(state.bandAltIdx[3]||0);
   const clip=alts[index]||selected;
   const w=clip.windows?.find(x=>x.seconds===seconds);
   return r.window7={start:clip.start,end:clip.end,quality:w?.quality??clip.suitability,score:clip.score};
 }
 const key=[state.trackSerial,b,seconds,selected.start].join('/');
 if(r.window7?.cache===key)return r.window7;
 const power=(main,fine)=>LOG_FREQS.map(f=>10**((PEQEngine.evalBandsDb(f,main,sr,trialBands())+fineAt(f,fine,sr))/10));
 const a=power(state.profileA,r.fineA),d=power(state.profileB,r.fineB),k=kSpectrum(sr);
 const candidates=[];
 for(const clip of alts){
   if(state.bandAltIdx?.[b] && clip!==selected)continue;
   for(const win of (!state.bandAltIdx?.[b]?clip.global9:clip.windows)||[]){if(win.seconds!==seconds)continue;
   let ea=0,eb=0;
   win.spec.forEach((v,i)=>{ea+=v*k[i]*a[i];eb+=v*k[i]*d[i]});
   let contrast=0,local=0,mass=0;
   if(ea>0&&eb>0)win.spec.forEach((v,i)=>{
     const delta=10*Math.log10(a[i]*eb/(d[i]*ea));
     if(LOG_FREQS[i]>=BANDS[b].fLo&&LOG_FREQS[i]<=BANDS[b].fHi){
       mass+=v;local+=v*delta*delta;
     }
     contrast+=v*k[i]*(a[i]/ea+d[i]/eb)*.5*delta*delta;
   });
   const quality=win.quality;
   // Keep the broad contrast term and reward contrast within the actual test band.
   const localDb=mass?Math.sqrt(local/mass):0;
   const score=(.20*Math.min(1,Math.sqrt(contrast)/3)+.15*Math.min(1,localDb/3)+win.score)*quality;
   candidates.push({start:win.start,end:win.end,score,quality,contrastDb:localDb,cache:key});}
 }
 candidates.sort((x,y)=>y.score-x.score);
 if(!candidates.length)return selected;
 return r.window7=candidates[0];
}
function heardInterval(clip,seconds){
 const start=clip.start+(state.autoClip ? .06:0);
 return {start,end:Math.min(clip.end,start+seconds)};
}
function overlapSeconds(x){
 return Math.max(0,...(state.used9||[]).map(y=>Math.max(0,Math.min(x.end,y.end)-Math.max(x.start,y.start))));
}
function getDesiredFileClip(){
 const extra=extraTrack();
 if(extra){
   const r=state.currentTrial;
   return r.clip9={extra:true,key:'extra-'+r.id+'-'+r.clipBand,start:0,end:extra.buf.duration};
 }
 const c=baseClip();if(!c||state.step!==2||!state.currentTrial)return c;
 const r=state.currentTrial,buf=state.customBuffer,d=buf.duration;
 const key=[state.trackSerial,c.key,state.autoClip].join('/');
 if(r.clip9?.cache===key)return r.clip9;
 let start=c.start;
 if(r.phase==='validate'&&state.autoClip&&state.pool9?.length){
  const rank=x=>x.score-100*overlapSeconds(heardInterval({start:x.start,end:d},minimumListeningMs()/1000));
  const pick=state.pool9.reduce((a,b)=>rank(a)>rank(b)?a:b);start=pick.start;
 }
 const len=r.bandIdx===0||r.bandIdx<0?22:18;
 if(start+minimumListeningMs()/1000+.06>d)start=Math.max(0,d-minimumListeningMs()/1000-.06);
 const activity=state.activity9;
 if(activity){
   const need=Math.ceil(minimumListeningMs()/100);
   const level=j=>activity[Math.min(j+need,activity.length-1)]-activity[j];
   let j=Math.floor(start*10);
   if(level(j)<need*.85){
    let best=j;
    for(let x=0;x+need<activity.length;x++)if(level(x)>level(best)){
      best=x;if(level(best)>=need)break;
    }
    start=best/10;
   }
 }
 if(!r.alternate&&r.phase!=='catch'&&r.bandIdx!==3&&state.autoClip&&d>=12&&start>d-12&&(!activity||activity[Math.floor((d-12)*10)+40]-activity[Math.floor((d-12)*10)]>=34))start=d-12;
 const end=state.autoClip?Math.min(d,start+len):d;
 const clip={start,end,key:ck({start,end}),cache:key};
 if(state.autoClip&&r.bandIdx>=0){
   const grid=state.qualityGrid?.[r.bandIdx]?.[minimumListeningMs()/1000];
   clip.quality=grid?.[Math.round(start*5)] ?? (Math.abs(start-c.start)<.05?r.window7?.quality:0);
 }
 if(r.phase==='validate')r.overlap9=overlapSeconds(heardInterval(clip,minimumListeningMs()/1000))>0;
 return r.clip9=clip;
}
function baseClip() {
  if (!state.customBuffer) return null;
  if (state.step === 1 && state.previewBandIdx !== null && state.bandClips && state.bandClips[state.previewBandIdx]) {
    const c = state.bandClips[state.previewBandIdx]; return { key:ck(c), start:c.start, end:c.end };
  }
  if(state.step===2&&state.phase==='mix'&&state.autoClip&&state.bandClips){
    const c=state.bandClips[state.currentTrial?.clipBand];
    if(c)return {key:ck(c),start:c.start,end:c.end};
  }
  if (!state.autoClip || !state.bandClips) return { key:'full', start:0, end:state.customBuffer.duration };
  if (state.step === 2 && state.phase === 'macro' && state.currentTrial && state.currentTrial.macroIdx === 1 && state.bandClips[1]) {
    const c = state.bandClips[1]; return { key:ck(c), start:c.start, end:c.end };
  }
  if (state.step === 2 && (['band','catch','control','detail','detailCheck'].includes(state.phase)||(state.cross&&state.currentTrial?.bandIdx>=0)) && state.currentTrial) {
    const r=state.currentTrial;
    const c=state.cross?state.bandClips[r.bandIdx]:auditionWindow(r); return { key:ck(c), start:c.start, end:c.end };
  }
  const c = (state.step===2&&state.phase==='validate'&&state.hold8)||state.chorusClip || { start:0, end:state.customBuffer.duration };
  return { key:ck(c), start:c.start, end:c.end };
}

function drawClipTimeline() {
  const canvas = $('clipTimelineCanvas'); if (!canvas) return;
  if (!state.songEnvelope || !state.customBuffer || !state.bandClips) { canvas.classList.add('hidden'); return; }
  canvas.classList.remove('hidden'); const rect = canvas.getBoundingClientRect(); if (!rect.width) return;
  const dpr = window.devicePixelRatio || 1; canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const w = rect.width, h = rect.height, dur = state.customBuffer.duration; ctx.clearRect(0, 0, w, h);
  const env = state.songEnvelope, bw = w / env.length;
  for (let i = 0; i < env.length; i++) { const bh = Math.max(2, env[i] * (h - 24)); ctx.fillStyle = 'rgba(148,163,184,.22)'; ctx.fillRect(i * bw, h - 18 - bh, Math.max(1, bw - .8), bh); }
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1;
  (state.sectionBounds || []).forEach(t => { const x = t / dur * w; ctx.beginPath(); ctx.moveTo(x, 2); ctx.lineTo(x, h - 18); ctx.stroke(); });
  state.bandClips.forEach((c, i) => {
    const x0 = c.start / dur * w, x1 = c.end / dur * w, active = state.previewBandIdx === i && state.isPlaying;
    if (active) { ctx.fillStyle = BAND_COLORS[i] + '26'; ctx.fillRect(x0, 0, Math.max(3, x1 - x0), h - 18); }
    ctx.fillStyle = BAND_COLORS[i] + (active ? 'FF' : '99'); ctx.fillRect(x0, h - 16 + (i % 3) * 5, Math.max(4, x1 - x0), 3.2);
  });
}
function renderClipPreview() {
  const grid = $('clipPreviewGrid');
  if (!state.bandClips || !state.customBuffer) {
    grid.classList.add('hidden');
    if ($('clipTimelineCanvas')) $('clipTimelineCanvas').classList.add('hidden');
    return;
  }
  grid.classList.remove('hidden');
  grid.innerHTML = BANDS.map((b, i) => {
    const c = state.bandClips[i], alts = state.bandClipAlts ? state.bandClipAlts[i] : [c], altNum = (state.bandAltIdx[i] || 0) + 1, playing = state.previewBandIdx === i && state.isPlaying;
    return `<div data-preview-band="${i}" role="button" tabindex="0" aria-label="Pratonton ${esc(b.name)}" class="cursor-pointer p-2 rounded-xl bg-dt-card hover:bg-dt-cardHover border ${playing ? 'border-dt-cyan bg-dt-cyan/10' : 'border-dt-border'} transition space-y-1">
      <div class="flex items-center justify-between gap-1"><span class="text-[10px] font-semibold truncate flex items-center gap-1" style="color:${BAND_COLORS[i]}"><span>${playing ? '⏸' : '▶'}</span>${esc(b.name)}</span>
      ${alts.length > 1 ? `<button data-cycle-alt="${i}" title="Tukar bahagian alternatif" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-dt-bg text-[10px] font-mono text-slate-300 transition">↻${altNum}/${alts.length}</button>` : ''}</div>
      <p class="text-[11px] font-mono text-white">${fmtTime(c.start)}–${fmtTime(c.end)} <span class="text-dt-muted text-[10px]">${Math.round((c.score || 0) * 100)}%</span></p>
      ${c.reason ? `<p class="text-[10px] text-dt-muted truncate" title="${esc(c.reason)}">${esc(c.reason)}</p>` : ''}</div>`;
  }).join('');
  grid.querySelectorAll('[data-preview-band]').forEach(card => {
    const play = () => {
      const i = Number(card.dataset.previewBand);
      if (state.previewBandIdx === i && state.isPlaying) { state.previewBandIdx = null; stopAudio(); renderClipPreview(); return; }
      state.previewBandIdx = i; if (state.source !== 'file') selectSource('file'); startAudio(); renderClipPreview();
    };
    card.addEventListener('click', e => { if (e.target.closest('[data-cycle-alt]')) return; play(); });
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(); } });
  });
  grid.querySelectorAll('[data-cycle-alt]').forEach(btn => btn.addEventListener('click', e => {
    e.stopPropagation();
    const i = Number(btn.dataset.cycleAlt), alts = state.bandClipAlts && state.bandClipAlts[i];
    if (!alts || alts.length < 2) return;
    state.bandAltIdx[i] = (state.bandAltIdx[i] + 1) % alts.length;
    const chosen = alts[state.bandAltIdx[i]]; state.bandClips[i] = chosen;
    if (state.clipSpec && state.clipSpec.band) state.clipSpec.band[i] = chosen.spec;
    renderClipPreview();
    if (state.previewBandIdx === i && state.isPlaying) syncFileClipIfNeeded();
    showToast(`${BANDS[i].name}: alternatif #${state.bandAltIdx[i] + 1} (${fmtTime(chosen.start)}–${fmtTime(chosen.end)})`, 'cyan');
  }));
  requestAnimationFrame(drawClipTimeline);
}
function updateAutoClipUI() {
  const show = !isSensitivityTrial() && state.source === 'file' && !!state.customBuffer, btn = $('autoClipBtn');
  btn.classList.toggle('hidden', !show); btn.classList.toggle('flex', show);
  btn.className = (show ? 'flex ' : 'hidden ') + 'px-4 py-2 rounded-full border text-xs font-medium transition items-center gap-2 ' + (state.autoClip ? 'bg-cyan-500/15 border-dt-cyan/40 text-dt-cyan' : 'bg-dt-card border-dt-border text-dt-muted');
  $('autoClipDot').className = 'w-2 h-2 rounded-full ' + (state.autoClip ? 'bg-dt-cyan' : 'bg-slate-600');
  btn.setAttribute('aria-pressed', state.autoClip);
  const badge = $('activeClipBadge');
  const swap=$('swapVocal');
  if(swap){
    swap.hidden=!(show&&state.autoClip&&state.step===2&&state.currentTrial?.bandIdx===3&&state.currentTrial.phase==='band'&&state.bandClipAlts?.[3]?.length>1);
    if(!swap.hidden)swap.textContent='Tukar klip vokal · '+((state.currentTrial.vocalIndex??state.bandAltIdx[3]??0)+1)+'/'+state.bandClipAlts[3].length;
  }
  if (show && state.step === 2 && state.autoClip) {
    const clip = getDesiredFileClip();
    const limited=state.currentTrial?.bandIdx>=0 && weakBand(state.currentTrial.bandIdx,state.currentTrial);
    badge.textContent = `Auto-Clip · ${fmtTime(clip.start)}–${fmtTime(clip.end)}${limited?' · klip kurang sesuai':''}`;
    badge.classList.remove('hidden');
  } else badge.classList.add('hidden');
}
