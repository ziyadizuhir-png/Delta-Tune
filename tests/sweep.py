"""Touch layout, pause, session boundaries and tone references."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    p = browser.new_page(viewport={'width':360,'height':740},is_mobile=True,has_touch=True)
    errors=[]
    p.on('pageerror',lambda exc:errors.append(str(exc)))
    p.goto(Path('index.html').resolve().as_uri())
    p.evaluate("""()=>{
        selectSource('pink');checkPeak(()=>{});
        for(const sr of [16000,24000,44100,48000]){
            const limit=peakLimit(sr);
            for(let f=1000;f<=limit;f++){
                const refs=peakReferences(f,limit);
                if(refs[1]!==f||new Set(refs).size!==3||refs.some(x=>x<1000||x>limit))
                    throw Error('reference outside sweep');
            }
        }
        const up={rate:Math.log2(12)/20,elapsed:1},down={rate:Math.log2(.91/1.09)/3,elapsed:1};
        for(const t of [0,.16,.3,.5]){
          const a=6000*2**(t*up.rate),b=6000*2**(t*down.rate);
          const m=compareSweepMarks(a,b,up,down);
          if(!m.close||m.frequency!==6000||Math.abs(m.delay-t)>1e-6)throw Error('reaction fit');
          if(compareSweepMarks(6000,b,null,down).frequency!==6000)throw Error('manual anchor');
        }
        if(compareSweepMarks(6000,6500,up,down).close||compareSweepMarks(7000,6000,up,down).close||
           compareSweepMarks(6400,6000,null,null).close||compareSweepMarks(6400,6000,{...up,elapsed:.02},down).close)
          throw Error('false match');
        const cuts=[999,1000,12000,12001].map(freq=>sessionCuts([{freq,gain:-2,q:5}]).length);
        if(cuts.join()!=='0,1,1,0')throw Error('session boundaries');
    }""")
    assert p.evaluate('peakCheck.scrollHeight<=peakCheck.clientHeight+1 && peakCheck.scrollWidth<=peakCheck.clientWidth+1')
    assert p.inner_text('#pkFreq').startswith('1000')
    p.tap('#pkPlay')
    p.wait_for_function('parseInt(pkFreq.textContent)>1010')
    p.tap('#pkPlay')
    paused=p.inner_text('#pkFreq')
    p.wait_for_timeout(180)
    assert p.inner_text('#pkFreq')==paused
    p.tap('#pkScale')
    assert abs(p.evaluate('parseInt(pkFreq.textContent)')-3464)<30
    p.tap('#pkT')
    p.tap('#pkMark')
    assert '1/2' in p.inner_text('#pkFreq')
    p.tap('#pkUndo')
    assert '0/2' in p.inner_text('#pkFreq')
    p.evaluate('pkScale.value=pkScale.max;pkScale.oninput()')
    p.tap('#pkPlus')
    assert p.inner_text('#pkFreq').startswith('12000')
    p.tap('#pkCancel')
    assert not errors,errors
    print('Sweep passed')
