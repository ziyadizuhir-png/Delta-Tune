"""Preserve exact input before writing normalized sessions."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
    b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    p=b.new_page()
    p.goto(Path('index.html').resolve().as_uri())
    p.evaluate("""()=>{
      const key=STORAGE_KEY,backup=key+'_recovery';
      const good={id:'a',name:'legacy',deltas:zeros(),frCurve:Array(64).fill(0)};
      const mixed=JSON.stringify([good,null,{name:'bad'}],null,2);
      localStorage.setItem(key,mixed);loadSessions();
      if(state.sessions.length!==1||state.sessions[0].frCurve.length!==240||recoveryAlert.hidden||
         !persistSessions()||localStorage.getItem(backup)!==mixed)throw Error('mixed');
      localStorage.setItem(key,'{broken');loadSessions();loadSessions();
      if(recoveryAlert.hidden||localStorage.getItem(backup+'_1')!=='{broken'||localStorage.getItem(backup)!==mixed||
         localStorage.getItem(backup+'_2')!==null)throw Error('raw');
      localStorage.setItem(key,'{}');
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k.startsWith(backup))throw Error('quota');set.call(this,k,v)};
      loadSessions();
      if(persistSessions()||localStorage.getItem(key)!=='{}'||recoveryAlert.hidden)throw Error('quota guard');
      Storage.prototype.setItem=set;
      if(!persistSessions()||localStorage.getItem(backup+'_2')!=='{}')throw Error('retry');
      loadSessions();if(!recoveryAlert.hidden)throw Error('valid');
    }""")
    print('Recovery passed')
