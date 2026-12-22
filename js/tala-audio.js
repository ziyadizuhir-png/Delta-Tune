import {grid,programme,levels} from './tala-core.js'

let ctx,source,route,buffer,generation=0
const loops=new Map()
export function unlock(){
 ctx??=new (window.AudioContext||window.webkitAudioContext)()
 if(ctx.state!=='running')return ctx.resume()
}
export const context=()=>ctx
export const rate=()=>ctx?.sampleRate||48000
export const playing=()=>!!source

// Random-phase partials on exact FFT bins, periodic at the seam.
function loop(kind){
 if(loops.has(kind))return loops.get(kind)
 const sr=rate(),n=2**Math.ceil(Math.log2(sr*4))
 const re=new Float32Array(n),im=new Float32Array(n)
 for(let i=1;i<n/2;i++){
  const f=i*sr/n
  if(f<20||f>20000)continue
  const a=Math.sqrt((kind==='pink'?1:programme(f))/f),p=Math.random()*2*Math.PI
  re[i]=re[n-i]=a*Math.cos(p)
  im[i]=a*Math.sin(p);im[n-i]=-im[i]
 }
 ifftRadix2(re,im)
 let peak=0
 for(let i=0;i<n;i++){
  if(kind==='soft')re[i]*=.55-.45*Math.cos(8*Math.PI*i/n)
  peak=Math.max(peak,Math.abs(re[i]))
 }
 const b=ctx.createBuffer(1,n,sr)
 b.copyToChannel(re.map(v=>.5*v/peak),0)
 loops.set(kind,b)
 return b
}
// Estimate local music energy per log bin from windowed blocks across both channels.
let measured
function measure(b,from,to){
 const n=8192,power=grid.map(()=>0)
 for(let c=0;c<b.numberOfChannels;c++){
  const data=b.getChannelData(c)
  for(let start=from;start<to;start+=Math.max(n,Math.floor((to-from)/24))){
   const re=new Float32Array(n),im=new Float32Array(n)
   for(let i=0;i<n;i++)re[i]=(start+i<to?data[start+i]:0)*(.5-.5*Math.cos(2*Math.PI*i/n))
   fftRadix2(re,im)
   for(let i=1;i<n/2;i++){
    const j=Math.round(Math.log(i*b.sampleRate/n/20)/Math.log(1000)*(grid.length-1))
    if(j>=0&&j<grid.length)power[j]+=re[i]**2+im[i]**2
   }
  }
 }
 return power
}
let fileKey='',clip=null,excerpt=null
export const songInfo=()=>buffer?{fileKey,duration:buffer.duration,...clip}:null
export function selectClip(start,end){
 if(!buffer||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>buffer.duration+.001||end-start<Math.min(1,buffer.duration))throw Error('Semak masa mula dan tamat. Pilih sekurang-kurangnya satu saat.')
 stop()
 const a=Math.round(start*rate()),b=Math.min(buffer.length,Math.round(end*rate()))
 const spec=measure(buffer,a,b)
 if(!spec.some(x=>x>0))throw Error('Petikan ini senyap. Pilih bahagian lain.')
 clip={start:a/rate(),end:b/rate()};measured=spec
 // Fade only the loop edges. Avoid copying long full-length songs.
 excerpt=buffer
 if(a||b!==buffer.length){
  excerpt=ctx.createBuffer(buffer.numberOfChannels,b-a,rate())
  for(let c=0;c<buffer.numberOfChannels;c++){
   const data=excerpt.getChannelData(c)
   data.set(buffer.getChannelData(c).subarray(a,b))
   const fade=Math.min(Math.round(.008*rate()),Math.floor(data.length/2))
   for(let i=0;i<fade;i++){
    data[i]*=i/fade;data[data.length-1-i]*=i/fade
   }
  }
 }
 return songInfo()
}
// Rank up to 24 windows by the weakest of five broad regions. Avoid a
// single loud instrument or silent intro winning solely on total energy.
export function suggestClip(){
 if(!buffer)throw Error('Pilih lagu dahulu.')
 const duration=Math.min(15,buffer.duration),span=buffer.duration-duration
 let best=null
 for(let j=0;j<=(span>0?23:0);j++){
  const start=span*j/23
  const spec=measure(buffer,Math.round(start*rate()),Math.round((start+duration)*rate()))
  const bands=[0,0,0,0,0]
  spec.forEach((v,k)=>{
   const f=grid[k]
   if(f<10000)bands[f<105?0:f<250?1:f<1000?2:f<4000?3:4]+=v
  })
  const score=Math.min(...bands)
  if(!best||score>best.score)best={start,end:start+duration,score}
 }
 return selectClip(best.start,best.end)
}
let pendingLoad=0
export async function load(file,saved){
 const id=++pendingLoad
 stop()
 const b=await ctx.decodeAudioData(await file.arrayBuffer())
 if(id!==pendingLoad)return false
 stop();buffer=b;fileKey=file.name+'|'+file.size;clip=null;excerpt=null
 if(saved?.fileKey===fileKey){
  try{selectClip(saved.start,saved.end);return true}catch{}
 }
 selectClip(0,b.duration)
 return true
}

// Count audio-context time only while the selected path is producing samples.
export const minSeconds=1
let watchId=0
export function unwatch(){cancelAnimationFrame(watchId)}
export function heard(callback){
 unwatch()
 if(!route||!source)return
 const path=route,meters=route.meters,samples=new Float32Array(meters[0].fftSize)
 let last=ctx.currentTime,total=0
 function tick(){
  if(path!==route||!source||document.hidden)return
  const now=ctx.currentTime
  if(ctx.state==='running'&&meters.some(m=>{
   m.getFloatTimeDomainData(samples)
   return samples.some(v=>Math.abs(v)>1e-6)
  }))total+=Math.min(.1,now-last)
  last=now
  if(total>=minSeconds)callback(total)
  else watchId=requestAnimationFrame(tick)
 }
 tick()
}
function retire(){
 unwatch()
 if(!route)return
 const {input,gain,src}=route,t=ctx.currentTime
 gain.gain.cancelScheduledValues(t)
 gain.gain.setTargetAtTime(0,t,.008)
 setTimeout(()=>{src.disconnect(input);input.disconnect();gain.disconnect()},120)
 route=null
}
export function stop(){
 ++generation
 retire()
 if(source){source.stop(ctx.currentTime+.12);source=null}
}
export async function play(kind){
 stop()
 const id=generation
 await unlock()
 if(id!==generation||document.hidden)return
 const b=kind==='song'?excerpt:loop(kind)
 if(!b)throw Error('Pilih lagu dahulu.')
 source=ctx.createBufferSource()
 source.buffer=b;source.loop=true;source.start()
}
function chain(filters){
 const freq=Float32Array.from(grid,f=>Math.min(f,rate()*.499))
 const mag=new Float32Array(freq.length),phase=mag.slice(),db=grid.map(()=>0)
 const nodes=filters.map(f=>{
  const n=ctx.createBiquadFilter()
  n.type=f.type;n.frequency.value=Math.min(f.freq,rate()*.48)
  n.Q.value=f.type.endsWith('pass')?0:f.q
  n.gain.value=f.gain||0
  n.getFrequencyResponse(freq,mag,phase)
  mag.forEach((v,i)=>db[i]+=20*Math.log10(Math.max(1e-9,v)))
  return n
 })
 const spec=source.buffer===excerpt?measured:source.buffer===loops.get('pink')?grid.map(()=>1):null
 return {nodes,db,spec}
}
export function listen(options,side,zone){
 if(!source)return
 const paths=options.map(filters=>{
  const ears=['L','R'].map(ear=>chain(filters.filter(f=>!f.channel||f.channel==='both'||f.channel===ear)))
  const [l,r]=ears
  const avg=l.db.map((v,i)=>10*Math.log10((10**(v/10)+10**(r.db[i]/10))/2))
  return {ears,delta:levels(avg,rate(),l.spec).delta,pre:-Math.max(0,...l.db,...r.db)-.5}
 }),chosen=paths[side]
 const common=Math.min(...paths.map(p=>p.pre+p.delta),0)
 const pre=Math.min(chosen.pre,common-chosen.delta)
 if(!Number.isFinite(pre)){stop();throw Error('Semak ukuran bunyi.')}
 retire()
 const input=ctx.createGain(),gain=ctx.createGain()
 gain.gain.value=0
 input.channelCountMode='explicit';input.channelCount=2
 source.connect(input)
 const gates=zone?chain([{type:'highpass',freq:zone[0]},{type:'lowpass',freq:zone[1]}]).nodes:[]
 const splitter=ctx.createChannelSplitter(2),merger=ctx.createChannelMerger(2)
 input.connect(splitter)
 chosen.ears.forEach(({nodes},i)=>{
  const entry=ctx.createGain()
  splitter.connect(entry,i)
  nodes.reduce((node,filter)=>node.connect(filter),entry).connect(merger,0,i)
 })
 let last=merger
 for(const n of gates)last=last.connect(n)
 last.connect(gain).connect(ctx.destination)
 gain.gain.setTargetAtTime(.25*10**(pre/20),ctx.currentTime,.008)
 const meterSplit=ctx.createChannelSplitter(2)
 gain.connect(meterSplit)
 const meters=[0,1].map(i=>{
  const meter=ctx.createAnalyser()
  meterSplit.connect(meter,i)
  return meter
 })
 route={input,gain,src:source,meters}
 return pre
}
