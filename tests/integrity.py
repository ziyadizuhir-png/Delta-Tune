"""Beta 11 integrasi UI sebenar dan fixture posterior. Jalankan dari akar repo."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    page = browser.new_page(viewport={'width':360,'height':780})
    errors = []
    page.on('pageerror',lambda error: errors.append(str(error)))
    def run(name, body):
        page.goto(Path('index.html').resolve().as_uri())
        page.evaluate("""async()=>{
          const check=(v,m)=>{if(!v)throw Error(m)};
          const wait=ms=>new Promise(r=>setTimeout(r,ms));
          const hide=()=>{
            Object.defineProperty(document,'hidden',{value:true,configurable:true});
            document.dispatchEvent(new Event('visibilitychange'));
            delete document.hidden;
            document.dispatchEvent(new Event('visibilitychange'));
          };
          const ready=()=>{state.passOrder=[];state.heardMsA=state.heardMsB=state.heardMsC=9000};
          ensureAudio();await audioCtx.resume();
        """+body+"}")
        assert not errors, errors
        print(name,flush=True)

    run('raw source offset, silent intro and FR cancellation',"""
      ensureAudio();
      const sr=audioCtx.sampleRate,buf=audioCtx.createBuffer(1,12*sr,sr);
      const data=buf.getChannelData(0);
      for(let j=4*sr;j<data.length;j++)data[j]=.1*Math.sin(2*Math.PI*110*j/sr);
      check(extraStart(buf,0)===4*sr,'skip silent intro');
      Object.assign(state,{source:'file',customBuffer:buf,step:2,autoLevel:true,autoClip:false,guided:false,
        currentTrial:{phase:'band',bandIdx:1},phase:'band',activity9:audioActivity(buf).activity});
      const clip=getDesiredFileClip(),filters=[{type:'peaking',freq:110,q:1,gain:6}];
      const pair=matchExcerpt(filters,[],sr);
      check(clip.start===4&&Math.abs(20*Math.log10(pair.A/pair.B)+6)<.03,'match real source');
      let resolve;
      const pending=readFr({text:()=>new Promise(r=>resolve=r)},'setup');
      clearSetupFrBtn.click();resolve('late');check(await pending===null,'clear during read');
      state.testActive=true;
      await handleAudioFile({type:'text/plain',name:'bad.txt'});
      check(state.testActive,'invalid file keeps session');
    """)
    run('replay, coverage, missing ID and undo',"""
      selectSource('pink');startBlindTest(false,true);initPosteriors();
      const p=Array.from(state.posteriors[0]), context=stimulusKey();
      const src={id:'src',prior:p,context,bandIdx:0,choice:'A',profileA:zeros(),profileB:zeros(),gA:2,gB:-2,spread:2};
      const obs={...src,id:'later',gA:3,gB:-3,strength:.32,lapse:.04,weak:true};
      updatePosterior(0,3,-3,'A',.32,.04);
      const expected=state.posteriors[0].slice();
      state.posteriors[0]=Float64Array.from(p);
      updatePosterior(0,2,-2,'A',1,.04);updatePosterior(0,3,-3,'A',.32,.04);
      const before=state.posteriors[0].slice();
      state.trialLog=[src,obs,...Array.from({length:10},(_,i)=>({...src,id:'b'+i,bandIdx:1+i%5,choice:i%2?'A':'B'}))];
      state.indivTrials=14;state.bandTrialCounts=BANDS.map(()=>2);
      state.phase='catch';state.catchTrialState.sourceTrial=src;prepareRound();
      ready();submitChoice('A');
      const same=p=>p.every((x,i)=>Math.abs(state.posteriors[0][i]-x)<1e-10);
      check(same(expected)&&Math.abs(state.lapse6-.075)<1e-10,'historical strength and lapse');
      check(state.trialLog[0].cancelled&&state.bandTrialCounts[0]===1,'cancel');
      check(calcConfidenceScore().coverage===5/6&&reviewSession().n===12&&reviewSession().evidenceCount===11,'coverage');
      check(!cancelObservation(0)&&same(expected),'idempotent');
      check(Number.isFinite(bestPair(0).score),'cache');
      state.extraBands=[];state.catchPassed=true;state.posteriorStats=BANDS.map(()=>({mean:0,sd:.8}));
      check(!shouldFinishBlind(),'early stop');
      undoRound();
      check(same(before)&&!state.trialLog[0].cancelled&&state.checks.length===0&&state.lapse6===.04,'undo');
      state.currentTrial.sourceTrialId='missing';ready();submitChoice('A');
      check(!state.checks[0].valid&&same(before)&&state.lapse6===.04,'missing ID');
      undoRound();state.currentTrial.sourceTrialId=src.id;ready();submitChoice('TIE');
      check(same(before)&&!state.trialLog[0].cancelled,'tie');
      check(nextCheck()?.bandIdx!==0,'no repeat of checked band');
      const session={review:{validation:'target',flags:[],hits:4},confidence:{quality:80}};
      check(initialCompareMode(session)==='flat','conservative preview');
      session.review.hits=0;session.review.valid=session.review.passed=2;check(initialCompareMode(session)==='flat','preview independent of screening');
      check(!validDistributions(BANDS.map(()=>Array(73).fill(1e308))),'overflow');
      check(!validDistributions(BANDS.map(()=>Array(73).fill(0))),'zero mass');
      check(Math.abs(expected.reduce((a,b)=>a+b)-1)<1e-10,'normalization');
    """)
    run('candidate quality, playback position and clip undo',"""
      state.source='file';state.autoClip=true;state.sensitivityV5=[];initChecks();initPosteriors();
      state.bandClips=BANDS.map(()=>({start:0,end:12,suitability:.9}));
      state.currentTrial={bandIdx:5,window7:{quality:.1}};
      check(!weakBand(5)&&weakBand(5,state.currentTrial),'planning vs listening');
      state.clipSpec={band:BANDS.map(()=>LOG_FREQS.map(()=>1))};
      state.trialLog=Array.from({length:4},()=>({choice:'A'}));
      check(detailQueue().length===3,'detail');state.trialLog[0].cancelled=true;
      check(!detailQueue().length,'cancelled detail');
      const sr=audioCtx.sampleRate;
      state.customBuffer=audioCtx.createBuffer(1,sr*25,sr);
      state.customBuffer.getChannelData(0).fill(.02);
      state.bandClipAlts=state.bandClips.map(c=>[c,{...c,start:10,end:24}]);
      state.activity9=Array.from({length:251},(_,i)=>Math.max(0,i-70));
      state.qualityGrid=BANDS.map(()=>({4:Array(126).fill(.1)}));
      startBlindTest(false,true);state.phase='band';initPosteriors();
      state.currentTrial={phase:'band',bandIdx:3,vocalIndex:0,gA:2,gB:-2};
      const clip=getDesiredFileClip();
      check(clip.start>=6.9&&weakBand(3,state.currentTrial),'actual quality');
      ready();submitChoice('SKIP');
      check(state.used9.length===1&&state.weakTrials[3]===0&&state.omitted8[3]===1,'skip');
      state.bandAltIdx[3]=1;state.bandClips[3]=state.bandClipAlts[3][1];
      undoRound();
      check(!state.used9.length&&state.bandAltIdx[3]===0&&state.bandClips[3].start===0,'clip undo');
      state.used9=[{start:10,end:14}];
      check(!overlapSeconds(heardInterval({start:0,end:16},6))&&overlapSeconds(heardInterval({start:0,end:16},11))>0,'overlap');
    """)
    run('zero volume, pause, resume and session isolation',"""
      selectSource('pink');syncVolume(0);startBlindTest();
      check(!peakCheck.open,'zero sweep');startBlindTest(false,true);
      await wait(250);check(!state.heardMsA,'zero dwell');
      ready();submitChoice('A');check(!state.roundCount,'zero vote');
      syncVolume(30);await wait(250);check(state.heardMsA>0,'audible dwell');
      stopAudio();check(!canSubmitChoice(),'early pause');
      ready();updateDwellUI();check(!chooseABtn.disabled&&canSubmitChoice(),'paused ready');
      chooseABtn.click();check(state.roundCount===1,'paused vote');
      const priorDelta=state.deltas[0];state.sessions=[{id:'other',name:'other',deltas:[4,0,0,0,0,0],fine:[1,0,0]}];state.selectedSessionIds=['other'];
      goToStep(3);adjust.open=true;
      check(!document.querySelector('[data-tweak-band]'),'no edit UI');
      tweakBandDelta(0,.5);navigate(2);
      check(state.deltas[0]===priorDelta&&state.fine[0]===0&&state.sessions[0].deltas[0]===4,'unchanged');
      hide();check(!state.isPlaying&&!canSubmitChoice(),'hidden');
    """)
    run('refining, original notch, FR, storage retry and legacy',"""
      selectSource('pink');initPosteriors();
      const old={id:'s',name:'IEM',deltas:zeros(),frCurve:LOG_FREQS.map(()=>1),frName:'a.txt',measurementRig:'5128',
        peakHz:[{freq:6000,gain:-2,q:4}],posteriorDistributions:state.posteriors.map(p=>Array.from(p)),bandTrialCounts:BANDS.map(()=>3)};
      state.sessions=[old];state.selectedSessionIds=['s'];goToStep(3);
      refineMoreBtn.click();check(!pkPrompt.textContent.includes('Saringan sahaja'),'non-file tone review');
      pkPlus.click();pkNext.click();pkKeep.click();
      check(state.refining&&state.runPeak[0].freq===6000,'retain');
      goToStep(3);document.querySelector('[data-delete-session]').click();check(state.sessions.length===1,'protected');
      navigate(2);
      state.bandTrialCounts=BANDS.map(()=>1);state.indivTrials=6;
      state.trialLog=BANDS.map((_,i)=>({choice:i%2?'A':'B',context:stimulusKey()}));
      const original=JSON.stringify(old);
      state.finalVote='target';saveCurrentSession(true);
      check(JSON.stringify(old)===original&&state.sessions.length===1,'reject diffuse posterior');
      state.posteriors=BANDS.map(()=>makePrior(0,1,.04));
      state.posteriorStats=state.posteriors.map(posteriorMeanSd);
      state.finalVote='stock';saveCurrentSession(true);
      check(JSON.stringify(old)===original&&state.sessions.length===1,'retain original on stock vote');
      state.finalVote='target';finishTest();
      check(old.frName==='a.txt'&&old.measurementRig==='5128'&&old.frCurve.length===240&&old.peakHz.length===1,'metadata');
      check(old.confidence.coverage===1&&old.bandTrialCounts.every(n=>n===4),'inherited coverage');
      check(state.sessions.length===2,'backup');
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=()=>{throw Error('quota')};
      check(!persistSessions()&&state.storageDirty&&!storageAlert.hidden,'quota');
      Storage.prototype.setItem=set;retryStorage.click();
      check(!state.storageDirty&&storageAlert.hidden,'retry');
      state.runPeak=[];state.lastSavedSessionId=old.id;startBlindTest(true,true);
      check(state.inheritedCounts.every(n=>!n),'changed notch invalidates history');
      old.posteriorDistributions=null;state.lastSavedSessionId=old.id;startBlindTest(true,true);
      check(state.inheritedCounts.every(n=>!n),'legacy no inherited evidence');
    """)
    run('screening lifecycle and rapid reopen',"""
      const old=[{freq:6000,gain:-2,q:4}];let n=0;
      for(let i=0;i<100;i++){checkPeak(()=>n++);pkCancel.click()}
      checkPeak(()=>n++,true,old);await wait(100);
      pkPlus.click();pkT.click();hide();
      check(pkT.textContent.includes('1050'),'draft retained');
      pkMark.click();hide();check(pkFreq.textContent.includes('1/2'),'mark retained');
      let prompts=0;window.confirm=()=>++prompts===2;
      pkNext.click();check(prompts===1&&n===0&&pkFreq.textContent.includes('1/2')&&!pkReview.disabled,'cancel preserves mark');
      pkNext.click();check(prompts===2,'explicit discard');pkRemove.click();check(n===1&&!state.runPeak.length,'remove');
      check(peakLimit(24000)*2**(1/6)<12000&&peakLimit(44100)===12000,'Nyquist');
      checkPeak(()=>n++);pkPlay.click();pkCancel.click();hide();check(n===1&&!peakCheck.open,'cleanup');
    """)
    run('tone-only confirmation, custom Q, interruptions and graph',"""
      const sr=audioCtx.sampleRate;
      state.source='file';state.customBuffer=audioCtx.createBuffer(1,sr*8,sr);
      const data=state.customBuffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=.02*Math.sin(2*Math.PI*6000*i/sr);
      state.bandClips=BANDS.map(()=>({start:0,end:8,suitability:.8}));
      const move=f=>{
        const slider=pkPanel.querySelector('input');
        slider.value=Math.round(100000*Math.log(f/1000)/Math.log(12));
        slider.dispatchEvent(new Event('input'));
      };
      const until=async fn=>{for(let i=0;i<200;i++){if(fn())return;await wait(50)}throw Error('audio timeout')};
      let calls=0;
      checkPeak(()=>calls++);
      move(5280);pkS.click();move(6000);pkT.click();move(6720);pkE.click();pkMark.click();
      move(8500);pkT.click();pkMark.click();hide();
      check(pkFreq.textContent.includes('2/2'),'both retained');
      pkReview.click();hide();pkContinue.click();
      check(pkFreq.textContent.includes('4.17'),'Q from S/E');
      for(let i=0;i<4;i++)pkWidth.click();
      check(pkFreq.textContent.includes('4.17'),'Q cycle');
      pkPlay.click();await until(()=>!pkYes.disabled);pkYes.click();hide();
      check(pkFreq.textContent.includes('-2 dB · Q 4.17')&&!pkWidth.disabled&&pkAccept.disabled,'review pause');
      pkPlay.click();await until(()=>!pkAccept.disabled);pkAccept.click();
      pkPlay.click();await until(()=>!pkYes.disabled);pkYes.click();
      await until(()=>!pkAccept.disabled);
      pkAccept.click();
      check(calls===1&&!peakCheck.open&&!$('pkMusic')&&state.runPeak.length===2,'finish without music');
      const cuts=state.runPeak;
      check(cuts[0].freq===6000&&cuts[0].gain===-2&&cuts[0].q===4.17&&cuts[1].freq===8500,'both retained');
      const s={id:'tones',name:'Tone',deltas:zeros(),peakHz:cuts,measurementRig:'5128'};
      state.sessions=[s];state.selectedSessionIds=[s.id];state.targetIemId=s.id;
      state.normalizePeak=false;state.exportTab='apo';state.includeNotches=false;
      for(const fr of [null,LOG_FREQS.map(()=>0)]){
        s.frCurve=fr;goToStep(3);
        const expected=PEQEngine.evalFiltersDb(6000,cuts,state.exportSr);
        check(Math.abs(getActiveCurveAt(6000)-expected)<.01,'graph applies once');
        check((buildExportText().match(/Fc 6000 Hz/g)||[]).length===1,'APO applies once');
      }
    """)
    run('tone confirmation without file and skipping second mark',"""
      selectSource('pink');let calls=0;checkPeak(()=>calls++);
      pkPlus.click();pkT.click();pkMark.click();
      for(let i=0;i<10;i++)pkPlus.click();
      pkT.click();pkReview.click();pkContinue.click();pkPlay.click();
      await wait(1800);pkYes.click();await wait(1800);pkAccept.click();pkNo.click();
      check(calls===1&&state.runPeak.length===1&&state.runPeak[0].freq===1050,'only confirmed tone');
    """)

    run('frozen pink, timed ABC, music, undo and free switching',"""
      const sr=audioCtx.sampleRate;
      state.source='file';state.customBuffer=audioCtx.createBuffer(1,sr*24,sr);
      state.customBuffer.getChannelData(0).fill(.02);state.autoClip=false;
      startBlindTest(false,true);
      check(state.phase==='macro'&&srcNode.buffer===state.customBuffer,'music first');
      for(let i=0;i<3;i++){ready();submitChoice('TIE')}
      const band=state.currentTrial.bandIdx;
      ready();submitChoice('SKIP');
      check(isSensitivityTrial()&&state.currentTrial.bandIdx===band,'adaptive probe');
      const used=state.used9.length;
      const pink=srcNode.buffer;
      check(pink===pinkBuf&&trialLevels.has(state.currentTrial)&&!playing9,'pink match');
      const seen=new Set();
      for(let i=0;i<120&&!canSubmitChoice();i++){
        seen.add(state.activeSide);check(srcNode.buffer===pink,'same waveform');await wait(50);
      }
      check(canSubmitChoice()&&seen.size===3,'timed pass');
      check(skip7.getBoundingClientRect().bottom<=innerHeight,'mobile voting');
      ready();submitChoice('SKIP');
      check(state.phase==='band'&&state.currentTrial.bandIdx===band&&srcNode.buffer===state.customBuffer&&state.used9.length===used,'music handoff');
      const node=srcNode;ready();setActiveSide('B');check(srcNode===node,'free switch');
      check(state.sensitivityV5.length===1&&state.currentTrial.retrying,'probe recorded');
      check(state.sensitivityV5.every(x=>x.source==='pink'&&!x.weak),'isolated evidence');
      undoRound();check(isSensitivityTrial()&&srcNode.buffer===pink&&!playing9&&!state.sensitivityV5.length,'undo transition');
      ready();submitChoice(state.currentTrial.odd);
      check(state.currentTrial.bandIdx===band&&state.sensitivityV5[0].correct,'re-answer probe');
      stopAudio();
    """)

    run('weak clip replacement, probe cap and pending controls',"""
      const sr=audioCtx.sampleRate;
      state.source='file';state.customBuffer=audioCtx.createBuffer(1,sr*24,sr);
      state.customBuffer.getChannelData(0).fill(.02);state.autoClip=true;
      state.bandClipAlts=BANDS.map(()=>[0,10].map(start=>({start,end:start+12,suitability:start?.9:.1})));
      state.bandClips=state.bandClipAlts.map(x=>x[0]);
      state.qualityGrid=BANDS.map(()=>({4:Array.from({length:121},(_,i)=>i>=50?.9:.1)}));
      startBlindTest(false,true);stopAudio();
      state.phase='band';initPosteriors();
      const original=chooseNextBand;chooseNextBand=()=>3;prepareRound();
      check(state.currentTrial.clip9.start===0,'first vocal');
      const before=JSON.stringify(state.posteriors);
      ready();submitChoice('SKIP');
      check(state.phase==='band'&&state.currentTrial.clip9.start===10&&!state.sensitivityV5.length,'alternate before ABC');
      check(weakBand(3,state.currentTrial)===false&&before===JSON.stringify(state.posteriors),'no preference from skip');
      undoRound();check(!state.pendingRetry&&state.currentTrial.clip9.start===0,'undo alternate');
      state.currentTrial.clip9.quality=.9;state.controlAt=1;
      ready();submitChoice('SKIP');
      check(state.phase==='control'&&state.pendingRetry.probe,'control reserved');
      ready();submitChoice('TIE');check(isSensitivityTrial(),'resume probe');
      ready();submitChoice(state.currentTrial.odd);
      check(state.currentTrial.clip9.start===10&&before===JSON.stringify(state.posteriors),'probe never changes EQ');
      ready();submitChoice('SKIP');chooseNextBand=original;
      check(!state.pendingRetry&&state.omitted8[3]===2,'retry limit');
      state.sensitivityV5=Array(4).fill({band:3,gain:3,correct:true});
      planRetry({bandIdx:2,spread:1.75,clip9:{start:0,quality:.9}});
      check(!state.pendingRetry.probe&&state.pendingRetry.minSpread===2.75,'global cap');
      state.pendingRetry=null;state.indivTrials=16;planRetry({bandIdx:0});
      check(!state.pendingRetry,'last slot');
    """)
    run('selective refinement and optional treble',"""
      selectSource('pink');initPosteriors();state.posteriors=BANDS.map(()=>makePrior(0,1,.01));state.posteriorStats=state.posteriors.map(posteriorMeanSd);
      const old={id:'sel',name:'Focus',deltas:zeros(),posteriorStats:state.posteriorStats,
        review:{flags:[],decisive:8},confidence:{quality:80,sd:1},
        peakHz:[{freq:6000,gain:-2,q:4}],posteriorDistributions:state.posteriors.map(p=>Array.from(p)),bandTrialCounts:BANDS.map(()=>3)};
      state.sessions=[old];state.selectedSessionIds=['sel'];goToStep(3);
      const orig=JSON.stringify(old.posteriorDistributions.slice(1));
      document.querySelector('.bandAction').click();
      check(state.focusBand===0&&state.runPeak[0].freq===6000,'start focus');
      while(state.phase==='band'&&state.roundCount<5){
        check(state.currentTrial.bandIdx===0,'band isolation');ready();submitChoice('A');
      }
      check(state.indivTrials>=2&&state.indivTrials<=4&&state.phase==='validate','budget');
      ready();submitChoice(state.currentTrial.targetSide);
      check(old.bandTrialCounts[0]>3&&old.bandTrialCounts.slice(1).every(x=>x===3),'counts');
      check(state.sessions.length===2&&JSON.stringify(old.posteriorDistributions.slice(1))===orig,'backup and exact preservation');
      check(old.deltas.slice(1).every(x=>x===0),'untouched gains');
      const saved=JSON.stringify(old);startBlindTest(true,false,1);
      for(let i=0;i<2;i++){ready();submitChoice('SKIP')}
      ready();submitChoice('TIE');check(JSON.stringify(old)===saved,'abstain without overwrite');
      startBlindTest(true,false,'detail');
      check(state.phase==='detail'&&getBlindBudget()<=5,'optional detail');
      while(state.phase==='detail'){ready();submitChoice('A')}
      check(state.phase==='detailCheck','detail confirmation');
      ready();submitChoice(state.currentTrial.targetSide);ready();submitChoice(state.currentTrial.targetSide);
      check(old.fine.some(x=>x!==0)&&JSON.stringify(old.posteriorDistributions.slice(1))===orig,'detail saved');
    """)
    browser.close()
