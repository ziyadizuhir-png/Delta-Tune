function buildExportText() {
  if(!getSelectedSessions().length)return '';
  const sr = state.exportSr || 48000;
  const notches = getActiveNotches(), normOffset = getNormOffset(sr);
  const multi = hasMultiTargetIem(), targetIem = multi ? getSelectedTargetSession() : null;
  const eqFilters = getActiveEqFilters(sr);
  const evalEq = f => PEQEngine.evalFiltersDb(f, eqFilters, sr) + evalNotchesDb(f, sr);

  if (state.exportTab === 'apo') {
    // Round exported filter parameters BEFORE preamp calculation so preamp matches exact APO output
    const roundedMain = eqFilters.map(f => ({
      type: f.type,
      freq: Math.round(f.freq),
      gain: Math.round(f.gain * 10) / 10,
      q: Math.round(f.q * 100) / 100,
    })).filter(f => Math.abs(f.gain) >= 0.1);
    const roundedNotches = notches.map(n => ({
      type: 'peaking', freq: Math.round(n.freq), gain: Math.round(n.gain * 10) / 10, q: Math.round(n.q * 100) / 100
    })).filter(n => Math.abs(n.gain) >= 0.1);
    const allRounded = [...roundedMain, ...roundedNotches];

    const checkFreqs = Array.from({length:240}, (_, i) => 20 * Math.pow(1000, i / 239));
    allRounded.forEach(f => checkFreqs.push(f.freq));
    const peak = Math.max(0, ...checkFreqs.map(f => PEQEngine.evalFiltersDb(f, allRounded, sr)));
    const preamp = peak > 0 ? -(Math.ceil(peak * 10) / 10 + 0.2) : 0;

    const fit = multi ? getMultiIemFit(sr) : null;
    const modeLabel = multi
      ? `EQ untuk ${targetIem?.name || 'IEM sasaran'} (${state.peqFitMode === 'auto10' ? 'AutoEQ 10-jalur LM' : '6-jalur LM'}, RMSE ${fit ? fit.rmse10k.toFixed(2) : '—'} dB)`
      : 'Delta';
    const lines = [
      `# DeltaTune v5.0 Beta 9.2 Personal EQ (${modeLabel}${roundedNotches.length ? ' + Treble Notch' : ''})`,
      `# Frekuensi reka bentuk eksport parametrik: ${sr} Hz`,
      `Preamp: ${preamp.toFixed(1)} dB`
    ];
    let fNum = 1;
    roundedMain.forEach(f => {
      const t = f.type === 'lowshelf' ? 'LSC' : f.type === 'highshelf' ? 'HSC' : 'PK';
      lines.push(`Filter ${fNum++}: ON ${t} Fc ${f.freq} Hz Gain ${f.gain.toFixed(1)} dB Q ${f.q.toFixed(2)}`);
    });
    if (roundedNotches.length) {
      lines.push('# Treble Peak Notch Filters (1 kHz – 12 kHz)');
      roundedNotches.forEach(n => lines.push(`Filter ${fNum++}: ON PK Fc ${n.freq} Hz Gain ${n.gain.toFixed(1)} dB Q ${n.q.toFixed(2)}`));
    }
    if (fNum === 1) lines.push('# Tiada perubahan EQ aktif (semua jalur 0.0 dB)');
    return lines.join('\n');
  }

  if (state.exportTab === 'wavelet') {
    // Strictly 127 ISO/log-spaced bands with automatic digital headroom (peak <= 0.0 dB)
    const freqs = Array.from({length:127}, (_, i) => Math.round(20 * Math.pow(1000, i / 126)));
    const vals = freqs.map(f => evalEq(f));
    const maxVal = Math.max(...vals);
    const shift = state.normalizePeak ? -maxVal : (maxVal > 0 ? -maxVal : 0);
    const pairs = freqs.map((f, i) => `${f} ${(vals[i] + shift).toFixed(1)}`);
    return `GraphicEQ: ${pairs.join('; ')}`;
  }

  if (multi) {
    const eqOff = state.normalizePeak ? -Math.max(...[...NORM_FREQS, ...notches.map(n => n.freq)].map(evalEq)) : 0;
    const rows = [`frequency,db_eq_for_${(targetIem?.name || 'target').replace(/[^a-z0-9_-]+/gi, '_')}`];
    for (const f of LOG_FREQS) {
      rows.push(`${f.toFixed(1)},${(evalEq(f) + eqOff).toFixed(2)}`);
    }
    return rows.join('\n');
  }
  const rows = ['frequency,db_delta'];
  for (const f of LOG_FREQS) {
    rows.push(`${f.toFixed(1)},${(getActiveCurveAt(f, sr) + normOffset).toFixed(2)}`);
  }
  return rows.join('\n');
}

let lastDestination=null;
