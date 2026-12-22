"""Touch layouts at multiple CSS widths, text sizes and orientations."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as w:
    browser=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    p=browser.new_page(viewport={'width':412,'height':820},is_mobile=True,has_touch=True)
    errors=[]
    p.on('pageerror',lambda error:errors.append(str(error)))
    p.goto(Path('index.html').resolve().as_uri())
    p.evaluate("""()=>{
      state.sessions=[{id:'s',name:'Long-IEM-name'.repeat(6),deltas:zeros(),frCurve:LOG_FREQS.map(()=>0),measurementRig:'5128'}];
      state.selectedSessionIds=['s'];
    }""")
    def fits(screen):
        width=p.evaluate('document.documentElement.scrollWidth')
        assert width<=size[0],(screen,size,width)
    for size in [(412,820),(384,760),(360,740),(320,640),(915,412),(768,1024),(1280,800),(412,892)]:
        width,height=size
        p.set_viewport_size(dict(width=width,height=height))
        p.evaluate("v=>document.documentElement.style.fontSize=v",'125%' if height==892 else '100%')
        p.evaluate('goToStep(1)')
        fits('setup')
        p.evaluate('audioPopoverBtn.click()')
        assert p.evaluate('audioPopover.getBoundingClientRect().left>=0'),size
        p.evaluate('audioPopoverBtn.click();checkPeak(()=>{})')
        assert p.evaluate('peakCheck.scrollWidth<=peakCheck.clientWidth+1'),size
        if size in [(412,820),(360,740),(320,640),(915,412)]:
            assert p.evaluate('peakCheck.scrollHeight<=peakCheck.clientHeight+1'),size
        p.evaluate('pkCancel.click();goToStep(3)')
        for i in range(4):
            p.evaluate('i=>showPane(i,true)',i)
            fits('results '+str(i))
        print(size,'passed')
    p.set_viewport_size(dict(width=412,height=820))
    p.evaluate("""()=>{
      document.documentElement.style.fontSize='100%';
      goToStep(1);selectSource('pink');learnMode.checked=true;startBlindTest(false,true);
    }""")
    p.wait_for_timeout(250)
    assert p.evaluate('mixDone.getBoundingClientRect().bottom<=innerHeight')
    p.evaluate('state.heardMsA=2000;updateDwellUI();mixDone.click()')
    for size in [(412,820),(360,740),(320,640),(915,412)]:
        p.set_viewport_size(dict(width=size[0],height=size[1]))
        p.wait_for_timeout(150)
        fits('blind')
        assert p.evaluate("""()=>{
          const a=auditionCardA.getBoundingClientRect(),v=chooseABtn.getBoundingClientRect();
          return a.bottom<=v.top||a.right<=v.left;
        }"""),size
    assert not errors,errors
