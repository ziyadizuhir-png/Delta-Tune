// Tala Target uses the same grid, FFT and RBJ responses as DeltaTune.
export const grid=LOG_FREQS, at=PEQEngine.evalGridAt
export const axes=[
 ['tilt','Imbangan keseluruhan',-1.5,.5],
 ['bass','Bas',-6,10],
 ['warmth','Tebal suara',-5,5],
 ['vocal','Suara dekat',-5,5],
 ['treble','Kecerahan',-6,6]
]
export const initial={tilt:0,bass:0,warmth:0,vocal:0,treble:0}
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export function parse(text){
 const data=new Map()
 const number=s=>Number(s.replace(',','.'))
 for(let line of text.split(/\r?\n/)){
  line=line.trim()
  if(!/^[+\d.]/.test(line))continue
  const fields=line.includes(';')?line.split(';'):line.includes('\t')?line.split('\t'):
    /^\S+,?\s+[+-]?\d/.test(line)&&!line.split(/\s/)[0].endsWith(',')?line.split(/\s+/):line.split(',')
  if(!fields[1]?.trim())continue
  const [f,v]=fields.slice(0,2).map(number)
  if(f>=20&&f<=20000&&Number.isFinite(v)&&Math.abs(v)<1000)data.set(f,v)
 }
 const xs=[...data.keys()].sort((a,b)=>a-b)
 if(xs.length<2)throw Error('Perlu dua atau lebih frekuensi berbeza.')
 return grid.map(f=>{
  const i=xs.findIndex(x=>x>=f)
  if(i<0)return data.get(xs.at(-1))
  if(!i)return data.get(xs[0])
  const a=xs[i-1],b=xs[i]
  return data.get(a)+(data.get(b)-data.get(a))*Math.log(f/a)/Math.log(b/a)
 })
}
export function pair(l,r){
 return {freqs:grid,raw_db:r?l.map((x,i)=>(x+r[i])/2):l,left_db:r?l:null,right_db:r||null,
  channel_imbalance_warn:!!r&&[100,...grid.filter(f=>f>100&&f<6000),6000].some(f=>Math.abs(at(l,f)-at(r,f))>3)}
}
// Trapezoids on the piecewise log-linear curve, including both exact endpoints.
export function normalize(y,s){
 const c=s.normalization_center_hz
 let offset=at(y,c)
 if(s.normalization_mode==='range_4oct'){
  const x=[c/4,...grid.filter(f=>f>c/4&&f<c*4),c*4]
  offset=0
  for(let i=1;i<x.length;i++)offset+=(at(y,x[i-1])+at(y,x[i]))*Math.log2(x[i]/x[i-1])/8
 }
 return y.map(v=>v-offset)
}
export function scores(matches){
 const keys=[...new Set(matches.flatMap(m=>[m.a_id,m.b_id]))]
 const s=Object.fromEntries(keys.map(k=>[k,0]))
 const step=1/(.1+matches.length/2)
 for(let i=0;i<160;i++){
  const g=Object.fromEntries(keys.map(k=>[k,-.1*s[k]]))
  for(const {a_id:a,b_id:b,winner} of matches){
   const e=(winner==='a'?1:winner==='b'?0:.5)-1/(1+Math.exp(s[b]-s[a]))
   g[a]+=e;g[b]-=e
  }
  for(const k of keys)s[k]+=step*g[k]
 }
 return s
}
export function suggest(matches,start){
 const s=scores(matches),values={...start}
 for(const [axis] of axes){
  const rows=matches.filter(m=>m.axis===axis)
  let total=0,w=0
  for(const m of rows){
   const d=Math.tanh((s[m.a_id]-s[m.b_id])/2)
   total+=Math.abs(d)*(d>0?m.a:m.b); w+=Math.abs(d)
  }
  if(w)values[axis]=+(start[axis]+(total/w-start[axis])*w/rows.length).toFixed(2)
 }
 return values
}
export function macros(v,local={}){
 const g=k=>v[k]+(local[k]||0)
 return [['lowshelf',250,.71,-2*v.tilt],['highshelf',4000,.71,2*v.tilt],
  ['lowshelf',105,.7,g('bass')],['peaking',220,.7,g('warmth')],
  ['peaking',2900,1,g('vocal')],['highshelf',8000,.7,g('treble')]]
  .map(([type,freq,q,gain])=>({type,freq,q,gain}))
}
const aligned=new WeakMap()
export function align(iem,base,s,sr){
 const key=[sr,s.normalization_mode,s.normalization_center_hz].join('/')
 const cached=aligned.get(iem)
 if(cached?.key===key&&cached.base===base&&cached.fr===iem.fr_curve.raw_db)return cached.filters
 const y=normalize(iem.fr_curve.raw_db,s),z=normalize(base,s)
 const filters=PEQEngine.fitNonLinearPEQ(f=>at(z,f)-at(y,f),{sr,mode:'fixed6'}).filters
  .map(f=>({...f,gain:clamp(f.gain,-6,6)}))
 // Keep the six-band starting fit. Admit up to four residual corrections only
 // when the normalized 20–4000 Hz fit improves and 4–10 kHz does not regress.
 let residual=normalize(grid.map((f,j)=>z[j]-y[j]-PEQEngine.evalFiltersDb(f,filters,sr)),s)
 const score=r=>{
  let low=0,high=0
  for(let j=0;j<grid.length;j++){
   if(grid[j]<=4000)low+=r[j]**2
   else if(grid[j]<=10000)high+=r[j]**2
  }
  return {low,high}
 }
 const initial=score(residual)
 while(filters.length<10){
  let best=null,cost=score(residual).low
  const peaks=grid.map((_,i)=>i).filter(j=>grid[j]<=4000&&
   Math.abs(residual[j])>=Math.abs(residual[j-1]??0)&&Math.abs(residual[j])>=Math.abs(residual[j+1]??0))
  for(const j of peaks)for(const q of [.7,1,2,3.5])for(const part of [.5,1]){
   const gain=Math.round(clamp(residual[j]*part,-3,3)*10)/10
   if(!gain)continue
   const candidate={type:'peaking',freq:Math.round(grid[j]),gain,q}
   const r=normalize(grid.map((f,k)=>residual[k]-PEQEngine.biquadMagDb(f,candidate,sr)),s)
   const metric=score(r)
   if(metric.low<cost&&metric.high<=initial.high){
    cost=metric.low;best={candidate,r}
   }
  }
  if(!best)break
  filters.push(best.candidate);residual=best.r
 }
 aligned.set(iem,{base,key,fr:iem.fr_curve.raw_db,filters})
 return filters
}
export function programme(f){
 const db=[-5.7,-5.2,-5.1,-5.3,-6.2,-8.8,-14.1]
 const x=clamp(Math.log2(f/125),0,6),i=Math.floor(x)
 return 10**((db[i]+(db[Math.ceil(x)]-db[i])*(x-i))/10)
}
// Prewarped shelf and RLB. The RLB numerator uses the BS.1770 unity b0 convention.
export function kPower(sr,f){
 const stage=(fc,q,shelf)=>{
  const k=Math.tan(Math.PI*fc/sr),d=1+k/q+k*k
  const h=10**(3.99984385397/20),b=h**.499666774155
  const num=shelf?[(h+b*k/q+k*k)/d,2*(k*k-h)/d,(h-b*k/q+k*k)/d]:[1,-2,1]
  const den=[1,2*(k*k-1)/d,(1-k/q+k*k)/d],w=2*Math.PI*f/sr
  const power=([x,y,z])=>(x+y*Math.cos(w)+z*Math.cos(2*w))**2+(y*Math.sin(w)+z*Math.sin(2*w))**2
  return power(num)/power(den)
 }
 return f>=sr/2?0:stage(1681.974450955532,.707175236955,true)*stage(38.13547087614,.500327037325,false)
}
export function levels(db,sr,spectrum){
 let sum=0,wet=0
 grid.forEach((f,i)=>{
  const w=kPower(sr,f)*(spectrum?spectrum[i]:programme(f))
  sum+=w;wet+=w*10**(db[i]/10)
 })
 return {delta:sum&&wet?10*Math.log10(wet/sum):0,pre:-Math.max(0,...db)-.5}
}
export function check(){
 const l=parse('* x\n20\t1\n20000;1'),r=parse('20 5\n20000,5')
 const t=pair(l,r),s={normalization_center_hz:1000,normalization_mode:'range_4oct'}
 const spike=grid.map((f,i)=>i===135?10:0),y=normalize(spike,s)
 const rank=scores([{a_id:'a',b_id:'b',winner:'a'},{a_id:'x',b_id:'y',winner:'same'}])
 const tests=[t.raw_db.every(v=>v===3)&&t.channel_imbalance_warn,
  Math.abs(normalize(y,s)[0]-y[0])<1e-9&&Math.abs(y[0])<.2,
  rank.a>rank.b&&Number.isFinite(rank.x),
  [44100,48000].every(sr=>grid.every(f=>Number.isFinite(kPower(sr,f)))),
  programme(8000)<programme(1000),levels(l,48000).pre<=-1.5]
 tests.forEach((ok,i)=>console.assert(ok,'Tala',i))
 return tests.filter(Boolean).length+'/'+tests.length
}
