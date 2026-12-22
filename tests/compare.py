"""Compare with a Beta 10 checkout supplied via BASELINE_DIR.
Deterministic hypothetical listeners. No waveform or human hearing is measured.
20 s sweep, 1.5 s per vote, no replays, optional notch reviews or loading.
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

baseline = os.getenv('BASELINE_DIR')
with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    results = {}
    for version, directory in ([('b10',baseline)] if baseline else []) + [('v6b1','.')]:
        page = browser.new_page()
        page.goto((Path(directory)/'index.html').resolve().as_uri())
        results[version] = page.evaluate("""version=>{
          selectSource('pink');ensureAudio();
          startAudio=stopAudio=applyCurrentEQ=updateRoundUI=updateDwellUI=renderResults=persistSessions=()=>{};
          goToStep=i=>state.step=i;
          const random=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
          const results={},runs=100;
          for(const scenario of ['consistent','twoSkips','fourSkips','noisy']){
            let seconds=0,mae=0,drafts=0,rounds=0,probes=0;
            for(let j=1;j<=runs;j++){
              const listener=random(j*101),probe=random(j*41);
              Math.random=random(j*71);
              const target=BANDS.map(()=>listener()*7-3.5);
              const loss=a=>a.reduce((v,x,k)=>v+Math.abs(x-target[k])**1.4,0);
              const skipped=new Set();
              const omissions=scenario==='twoSkips'?2:scenario==='fourSkips'?4:0;
              state.sessions=[];startBlindTest(false,true);
              while(state.step===2){
                if(state.roundCount>=getBlindBudget())throw Error('budget exceeded');
                const r=state.currentTrial,abc=isSensitivityTrial();
                seconds+=minimumListeningMs()/1000*(abc?3:2)+(abc?2:1)*.12+1.5;
                rounds++;
                let vote;
                if(abc){
                  probes++;vote=probe()<.7?r.odd:'SKIP';
                }else if(r.phase==='band'&&skipped.size<omissions&&!skipped.has(r.bandIdx)){
                  skipped.add(r.bandIdx);vote='SKIP';
                }else{
                  const diff=loss(state.profileA)-loss(state.profileB)+(listener()-.5)*(scenario==='noisy'?1.6:.7);
                  vote=Math.abs(diff)<.55?'TIE':diff<0?'A':'B';
                }
                state.isPlaying=true;state.passOrder=[];
                state.heardMsA=state.heardMsB=state.heardMsC=9000;submitChoice(vote);
              }
              const s=state.sessions[0];
              if(s.sensitivityV5.length!==(version==='b10'?6:omissions))throw Error('ABC count');
              drafts+=+isDraft(s);
              mae+=s.deltas.reduce((v,x,k)=>v+Math.abs(x-target[k]),0)/NB;
            }
            results[scenario]=[seconds/runs+20,rounds/runs,mae/runs,drafts,probes/runs];
          }
          return results;
        }""",version)
        for scenario, (seconds,rounds,mae,drafts,probes) in results[version].items():
            print(f"{version} {scenario}: {seconds:.1f}s, {rounds:.2f} rounds, {mae:.3f} dB MAE, {drafts} drafts/100, {probes} ABC",flush=True)
        page.close()
    for scenario,(seconds,rounds,mae,drafts,probes) in results['v6b1'].items():
        assert rounds<=28 and probes<=4
        if scenario=='consistent':
            assert drafts<5 and mae<.6
        if baseline:
            ref=results['b10'][scenario]
            assert seconds<ref[0] and mae<=ref[2]+.25 and drafts<=ref[3]+5
