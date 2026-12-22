// Classic worker. Reuse the exact DeltaTune response evaluator.
importScripts('dsp.js')
const grid=LOG_FREQS
function width(f){
 const x=Math.max(-1,Math.min(1,Math.log10(f/1000)))
 return x<0?1/6+x*(1/6-1/48):1/6+x/6
}
function smooth(values,mode){
 if(mode==='off')return values.slice()
 return grid.map(f=>{
  const span=mode==='sixth'?1/6:width(f)
  let mass=0,total=0
  grid.forEach((x,j)=>{
   const weight=Math.exp(-4*Math.LN2*(Math.log2(x/f)/span)**2)
   mass+=weight;total+=weight*values[j]
  })
  return total/mass
 })
}
function huber(x,d){return Math.abs(x)<=d?x*x/2:d*(Math.abs(x)-d/2)}
function fit({error,mode,delta,count,cap,shelves,sr}){
 const goal=smooth(error,mode)
 const loss=r=>r.reduce((sum,x)=>sum+huber(x,delta),0)/grid.length
 const rms=r=>Math.sqrt(r.reduce((sum,x)=>sum+x*x,0)/grid.length)
 const response=f=>grid.map(x=>PEQEngine.biquadMagDb(x,f,sr))
 const subtract=(a,b)=>a.map((v,j)=>v-b[j])
 let residual=goal.slice()
 const filters=[]
 // Each coordinate replaces one rounded band only if loss decreases.
 function optimize(base,old,choices){
  let best=old,r=old?subtract(base,response(old)):base,cost=loss(r)
  for(const f of choices){
   const freq=Math.round(f.freq),type=f.type
   if(freq<20||freq>Math.min(20000,sr*.48)||!shelves&&type!=='peaking')continue
   if(freq>10000&&type!=='highshelf')continue
   const q=type==='peaking'?Math.round(Math.min(6,Math.max(.5,f.q))*100)/100:.71
   const gain=Math.round(Math.min(cap,Math.max(-cap,f.gain))*10)/10
   const candidate={type,freq,q,gain}
   const next=subtract(base,response(candidate)),score=loss(next)
   if(score<cost){best=candidate;r=next;cost=score}
  }
  residual=r
  return best
 }
 for(let k=0;k<count;k++){
  const options=[]
  for(let j=0;j<grid.length;j+=4){
   const freq=grid[j],gain=residual[j]
   if(freq<=10000)for(const q of [.7,2,4,6])options.push({type:'peaking',freq,q,gain})
   if(shelves)options.push({type:freq<1000?'lowshelf':'highshelf',freq,gain})
  }
  const candidate=optimize(residual,null,options)
  if(!candidate)break
  filters.push(candidate)
 }
 for(const step of [1,.5,.25,.125,.0625]){
  for(let i=0;i<filters.length;i++){
   const f=filters[i],current=response(f),base=residual.map((v,j)=>v+current[j])
   const choices=[]
   for(const direction of [-1,0,1])for(const scale of [-1,0,1])for(const g of [-1,0,1]){
    choices.push({...f,freq:f.freq*2**(direction*step/2),q:f.q*2**(scale*step),gain:f.gain+g*step*2})
   }
   filters[i]=optimize(base,f,choices)
  }
 }
 const bank=filters.filter(f=>f.gain)
 return {filters:bank,loss:loss(residual),before:rms(error),after:rms(grid.map((f,j)=>error[j]-PEQEngine.evalFiltersDb(f,bank,sr))),
  fitRms:rms(residual)}
}
onmessage=({data})=>{
 if(data.check)return postMessage({widths:[50,1000,12000].map(width),loss:[1,3].map(x=>huber(x,1.5))})
 postMessage(fit(data))
}
