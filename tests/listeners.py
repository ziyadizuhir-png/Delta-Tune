"""Matched synthetic listeners. Exercise real scheduling, scoring and saving, without audio."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as w:
    b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    url=Path('index.html').resolve().as_uri()
    for engine in ['legacy','joint6'] if Path('js/joint.js').exists() else ['legacy']:
        p=b.new_page()
        p.goto(url+'#'+engine)
        rows=p.evaluate("""engine=>{
          selectSource('pink');ensureAudio();
          startAudio=stopAudio=applyCurrentEQ=updateRoundUI=updateDwellUI=renderResults=persistSessions=()=>{};
          goToStep=i=>state.step=i;
          const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
          const normal=r=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(2*Math.PI*r());
          const mae=(a,b)=>a.reduce((s,x,i)=>s+Math.abs(x-b[i]),0)/NB;
          const rows=[];
          for(const scenario of ['stable','drift','fatigue','bias','combined']){
            let error=0,repeat=0,rounds=0,drafts=0,dual=0;
            const n=48;
            for(let j=1;j<=n;j++){
              const taste=rng(9137+j*7919);
              const bass=normal(taste),tilt=normal(taste),mid=normal(taste);
              const target=BANDS.map((_,i)=>Math.max(-6,Math.min(6,
                1.35*tilt*(1-.4*i)+(i<2?1.6*bass:i<4?1.6*mid:-.8*mid)+.85*normal(taste))));
              const weights=BANDS.map(()=>.65+.7*taste());
              const active=x=>scenario===x||scenario==='combined';
              const outputs=[];
              for(let k=0;k<2;k++){
                const seed=300001*j+4999*k;
                Math.random=rng(seed);
                const noise=rng(seed+37),direction=normal(noise);
                state.sessions=[];startBlindTest(false,true);
                let t=0;
                while(state.step===2){
                  if(++t>getBlindBudget())throw Error('budget');
                  const progress=t/24;
                  const fatigue=active('fatigue')?progress**2:0;
                  // Correlated perceptual residuals, asymmetric loss, Gaussian decision noise.
                  const loss=g=>{
                    const d=g.map((x,i)=>x-target[i]-(active('drift')?1.4*direction*progress*(1-.4*i):0));
                    return d.reduce((v,x,i)=>{
                      const e=x+.14*((d[i-1]||0)+(d[i+1]||0));
                      return v+weights[i]*Math.abs(e)**1.7*(e>0?1.08:1);
                    },0);
                  };
                  const diff=(loss(state.profileB)-loss(state.profileA))/4+
                    (active('bias')?(j%2?1:-1)*.95:0)+normal(noise)*(.38+1.7*fatigue);
                  const lapse=noise(),randomVote=noise();
                  const vote=lapse<.015+.18*fatigue?(randomVote<.5?'A':'B'):
                    Math.abs(diff)<.55+.45*fatigue?'TIE':diff>0?'A':'B';
                  if(engine==='joint6'&&state.phase!=='validate'){
                    const changed=state.profileA.filter((v,i)=>v!==state.profileB[i]).length;
                    if(changed>1)dual++;
                    if(changed!==(state.phase==='control'?0:1)||state.phase==='macro')throw Error('contrast');
                  }
                  state.isPlaying=true;state.passOrder=[];
                  state.heardMsA=state.heardMsB=state.heardMsC=9000;submitChoice(vote);
                }
                const s=state.sessions[0];
                if((s.testEngine==='joint6')!==(engine==='joint6')||!finiteArr(s.deltas,6))throw Error('engine or output');
                outputs.push(s.deltas);error+=mae(s.deltas,target);rounds+=t;drafts+=+isDraft(s);
              }
              repeat+=mae(...outputs);
            }
            rows.push([scenario,error/(2*n),rounds/(2*n),repeat/n,drafts,dual]);
          }
          const totals=rows.reduce((sum,row)=>sum.map((v,i)=>v+row[i+1]),[0,0,0,0,0]);
          rows.push(['all',...totals.map((v,i)=>i<3?v/rows.length:v)]);
          return rows;
        }""",engine)
        for row in rows:
            print(engine,*[round(x,4) if isinstance(x,float) else x for x in row],flush=True)
        p.close()
