"""Deterministic synthetic stress test. Not listening data or a model of hearing."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
import os
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

with ThreadingHTTPServer(('127.0.0.1',0),Quiet) as server,sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
    p=b.new_page()
    p.goto(f'http://127.0.0.1:{server.server_port}/tala.html')
    p.wait_for_selector('#list button')
    metrics=p.evaluate("""async()=>{
     const {fresh}=await import('./js/tala-store.js')
     const {plan,passed,question,uncertain}=await import('./js/tala-validation.js')
     const {initial,grid,normalize,macros,suggest,align}=await import('./js/tala-core.js')
     const {aggregate}=await import('./js/tala-model.js')
     let seed=3127
     const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
     const checks=plan(false,rand)
     const rows=answers=>checks.map((r,j)=>({...r,answer:answers[j],seconds:[1,1]}))
     const ideal=checks.map(r=>r.label==='control'?2:r.order.indexOf(0))
     const accepted=rows(ideal)
     if(!passed(accepted)||passed(accepted.map(r=>({...r,seconds:[0,0]}))))throw Error('duration')
     for(let k=0;k<3;k++)if(passed(rows(Array(6).fill(k))))throw Error('constant')
     let randomPass=0
     for(let i=0;i<729;i++)randomPass+=+passed(rows(checks.map((_,j)=>Math.floor(i/3**j)%3)))
     const w=fresh(),norm=x=>normalize(x,w.settings),base=norm(w.base)
     const rms=(x,lo,hi)=>{
      const a=x.filter((_,j)=>grid[j]>=lo&&grid[j]<=hi)
      return Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length)
     }
     const response=bank=>grid.map(f=>PEQEngine.evalFiltersDb(f,bank,48000))
     const metrics={}
     for(const i of w.iems){
      const bank=align(i,w.base,w.settings,48000)
      const assess=b=>{
       const r=norm(response(b).map((v,j)=>v+i.fr_curve.raw_db[j]-base[j]))
       return [rms(r,20,4000),rms(r,4000,10000)]
      }
      const before=assess(bank.slice(0,6)),after=assess(bank)
      if(after.some((v,j)=>v>before[j]+1e-8)||bank.length>10)throw Error('alignment regression')
      metrics[i.name]={before,after,filters:bank.length}
      i.sessions=[{branch_name:'utama',include_in_target:true,session_id:i.id,sliders:initial,alignment:bank}]
     }
     if(aggregate(w))throw Error('silently included')
     for(const i of w.iems)i.sessions[0].validation={version:'3.1',rows:accepted}
     for(const i of w.iems){
      const t=aggregate({...w,iems:w.iems.filter(x=>x!==i)})
      if(t.source_session_ids.includes(i.id)||t.iem_count!==2)throw Error('holdout leak')
     }
     // Same synthetic listener on every starting profile. Generate perceived
     // errors as broad correlated deviations, independent of quiz scoring.
     const profiles=[[-1,0],[-.8,3],[-.5,5]]
     const shelf=response([{type:'lowshelf',freq:105,q:.71,gain:1}])
     const sample=grid.map((f,j)=>j).filter(j=>j%5===0&&grid[j]<10000)
     const predictions=profiles.map(()=>[0,0,0])
     const trials=60
     for(let l=0;l<trials;l++){
      const draw=()=>2*rand()-1
      const a=draw(),b=draw(),c=draw()
      const goal=grid.map(f=>a*2/(1+(f/130)**2)+b*Math.exp(-(Math.log2(f/2800)**2)/2)+c*.2*Math.log2(f/1000))
      const flips=Array.from({length:14},rand),noise=Array.from({length:14},()=>draw()*.08)
      for(const [j,[tilt,bass]] of profiles.entries()){
       const offset=grid.map((f,k)=>(tilt+.8)*Math.log2(f/1000)+(bass-3)*shelf[k])
       const err=v=>{
        const filters=macros(v)
        const values=sample.map(k=>offset[k]+PEQEngine.evalFiltersDb(grid[k],filters,48000)-goal[k])
        const avg=values.reduce((x,y)=>x+y,0)/values.length
        return Math.sqrt(values.reduce((x,y)=>x+(y-avg)**2,0)/values.length)
       }
       const log=[]
       let extra=[]
       for(let n=0;n<10+extra.length;n++){
        const m=question(log,initial,extra,()=>flips[n])
        const diff=err({...initial,[m.axis]:m.a})-err({...initial,[m.axis]:m.b})+noise[n]
        log.push({...m,winner:Math.abs(diff)<.05?'same':diff<0?'a':'b'})
        if(n===9){
         predictions[j][0]+=err(suggest(log,initial))/trials
         extra=uncertain(log)
        }
       }
       predictions[j][1]+=err(suggest(log,initial))/trials
       predictions[j][2]+=log.length/trials
      }
     }
     return {metrics,randomPass,predictions}
    }""")
    print(metrics)
    assert metrics['randomPass']<73
