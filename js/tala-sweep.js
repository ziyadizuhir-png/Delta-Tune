import {context,unlock,rate} from './tala-audio.js'
import {clamp} from './tala-core.js'

const $=id=>document.getElementById(id)
export const widthQ=(lo,hi)=>Math.sqrt(lo*hi)/(hi-lo)
const near=(a,b)=>a.channel===b.channel&&Math.abs(Math.log2(a.fc_hz/b.fc_hz))<=1/6
const earName={L:'Kiri',R:'Kanan',both:'Dua belah'}
export function classify(w,iem,p){
 const other=w.iems.filter(i=>!i.is_demo&&i!==iem&&i.sessions.some(t=>t.sweep_peaks?.some(x=>near(x,p))))
 if(!iem.is_demo&&other.length>=2)return 'Calon kepekaan telinga · tiga IEM'
 const past=iem.sessions.flatMap(t=>t.sweep_peaks||[]).filter(x=>x.channel===p.channel&&x.id!==p.id)
 if(past.some(x=>near(x,p)&&x.eartip===p.eartip))return 'Tinggi · konsisten'
 if(past.some(x=>x.eartip!==p.eartip&&!near(x,p)))return 'Mungkin kesan getah telinga'
 return 'Perlu ujian semula'
}
export function candidates(w){
 const result=[]
 for(const i of w.iems.filter(x=>!x.is_demo)){
  for(const t of i.sessions)for(const p of t.sweep_peaks){
   if(result.some(x=>near(x,p)))continue
   const ids=w.iems.filter(x=>!x.is_demo&&x.sessions.some(s=>s.sweep_peaks.some(q=>near(q,p)))).map(x=>x.id)
   if(ids.length>=3)result.push({channel:p.channel,fc_hz:p.fc_hz,iem_ids:ids})
  }
 }
 return result
}
export function cuts(t){
 return (t.sweep_peaks||[]).filter(p=>p.eartip===(t.context?.eartip||'')).map(p=>({
  type:'peaking',freq:p.fc_hz,q:p.q,gain:p.gain_db,channel:p.channel
 }))
}
export function setupSweep(get,save,back,error){
 let voice,timer,frame,wake,epoch=0,channel='both',f=500,wide=false,marks=[],a=0,b=3,limit=6,low=0,round=0
 let heard=new Set()
 const bounds=()=>wide?[20,Math.min(20000,rate()*.48)]:[500,Math.min(14000,rate()*.48)]
 const steps=()=>({coarse:[2,3],normal:[.5,12],fine:[.1,48]})[get().w.settings.precision_tier]
 function stop(){
  epoch++;clearTimeout(timer);cancelAnimationFrame(frame)
  wake?.release().catch(()=>{});wake=null
  if(voice){
   const t=context().currentTime
   voice.amp.gain.setTargetAtTime(0,t,.008)
   voice.src.stop(t+.08);voice=null
  }
  $('tone').textContent='Nada'
 }
 function idle(){clearTimeout(timer);timer=setTimeout(stop,30000)}
 function display(){
  const [lo,hi]=bounds()
  f=clamp(f,lo,hi)
  const pos=x=>Math.log(x/lo)/Math.log(hi/lo)
  $('pitch').value=pos(f)
  $('pitch').style.setProperty('--warn',100*pos(4000)+'%')
  $('hz').textContent=Math.round(f)+' Hz'
  $('hz').style.color=f>4000?'#ffcb85':''
  $('db').textContent=Number($('volume').value).toFixed(1)+' dBFS'
 }
 function gain(){
  const v=10**(clamp(+$('volume').value,-60,-6)/20)
  if(voice)voice.amp.gain.setTargetAtTime(v,context().currentTime,.012)
 }
 function tune(hz){
  if(voice)voice.pitch.setTargetAtTime(hz,context().currentTime,.008)
 }
 async function start(mode,cut=0){
  stop()
  if($('toneControls').disabled)return
  const id=epoch
  try{
   await unlock()
   if(epoch!==id||document.hidden)return
   const ctx=context(),noise=$('wave').value==='noise'&&mode!=='compare'
   display()
   const src=noise?ctx.createBufferSource():ctx.createOscillator(),amp=ctx.createGain(),pan=ctx.createStereoPanner()
   pan.pan.value=channel==='both'?0:channel==='L'?-1:1
   amp.gain.value=0
   let out=src
   if(noise){
    const data=ctx.createBuffer(1,rate(),rate())
    data.getChannelData(0).forEach((_,i,x)=>x[i]=Math.random()*2-1)
    src.buffer=data;src.loop=true
    out=ctx.createBiquadFilter();out.type='bandpass';out.Q.value=6;src.connect(out)
   }
   const pitch=out.frequency
   pitch.value=f
   if(mode==='compare'){
    const notch=ctx.createBiquadFilter()
    notch.type='peaking';notch.frequency.value=marks[1]
    notch.Q.value=digitalQ();notch.gain.value=-cut
    out=out.connect(notch)
   }
   out.connect(amp).connect(pan).connect(ctx.destination)
   voice={src,amp,pitch,pan,comparing:mode==='compare'}
   src.start();gain();idle();$('tone').textContent='Jeda'
   navigator.wakeLock?.request('screen').then(lock=>{
    if(epoch===id)wake=lock
    else lock.release()
   }).catch(()=>{})
   const [lo,hi]=bounds(),center=f,t=ctx.currentTime
   function tick(){
    if(epoch!==id)return
    const elapsed=ctx.currentTime-t
    if(mode==='scan'){
     f=Math.min(hi,center*2**(elapsed/4))
     if(f>=hi){display();stop();return}
    }
    if(mode==='loop')f=clamp(center*2**(.5*Math.sin(elapsed*Math.PI/4)),lo,hi)
    if(mode==='compare'){
     f=marks[Math.floor(elapsed*2)%3]
     if(elapsed>=1.5&&!heard.has(cut)){heard.add(cut);showMarks()}
    }
    display()
    const alt=$('wave').value==='alternate'&&mode!=='compare'&&Math.floor(elapsed*2)%2
    tune(alt?f*2**(f*2**(1/6)>hi?-1/6:1/6):f)
    frame=requestAnimationFrame(tick)
   }
   tick()

  }catch(e){stop();error(e)}
 }
 function digitalQ(){
  const warp=x=>Math.tan(Math.PI*x/rate())
  return clamp(widthQ(warp(marks[0]),warp(marks[2])),.1,100)
 }
 function showMarks(){
  Array.from($('marks').children).forEach((el,i)=>{
   el.textContent=['Mula','Puncak','Tamat'][i]+(marks[i]?' '+Math.round(marks[i]):'')
   el.disabled=i>marks.length
  })
  $('bracket').hidden=marks.length!==3
  $('cutInfo').textContent='A −'+a+' dB · B −'+b+' dB. Pilih yang paling sekata.'
  $('chooseLess').disabled=$('chooseMore').disabled=!heard.has(a)||!heard.has(b)||round>=3
  $('less').disabled=$('more').disabled=round>=3
  $('acceptCut').disabled=!round
  $('acceptCut').textContent=round?'Guna −'+winner+' dB':'Banding dahulu'
 }
 let winner=0
 function reset(){
  marks=[];low=0;limit=6;a=0;b=3;round=0;heard.clear();showMarks()
 }
 function list(){
  const {d,w,iem}=get()
  $('cuts').replaceChildren()
  for(const p of d.sweep_peaks){
   const el=document.createElement('button')
   el.textContent=earName[p.channel]+' · '+Math.round(p.fc_hz)+' Hz · '+p.gain_db+' dB · '+classify(w,iem,p)+(p.eartip!==(d.context.eartip||'')?' · getah lain':'')+' · Buang'
   el.onclick=()=>{stop();d.sweep_peaks=d.sweep_peaks.filter(x=>x!==p);save();list()}
   $('cuts').append(el)
  }
 }
 $('ready').onclick=()=>{$('safety').hidden=true;$('toneControls').disabled=false;display()}
 $('tone').onclick=()=>voice?stop():start('tone')
 $('scan').onclick=()=>{f=bounds()[0];start('scan')}
 $('quiet').onclick=stop
 $('focus').onclick=()=>start('loop')
 $('expand').onclick=()=>{stop();wide=!wide;display();$('expand').textContent=wide?'Kembali ke 500 Hz – 14 kHz':'Luaskan ke 20 Hz – 20 kHz'}
 $('wave').onchange=stop
 function move(value){
  if(voice?.comparing)stop()
  cancelAnimationFrame(frame);f=value;display();tune(f);idle()
 }
 $('pitch').oninput=()=>{const [lo,hi]=bounds();move(lo*(hi/lo)**+$('pitch').value)}
 $('lower').onclick=()=>move(f/2**(1/steps()[1]))
 $('higher').onclick=()=>move(f*2**(1/steps()[1]))
 $('volume').oninput=()=>{gain();display();idle()}
 for(const id of ['down','up'])$(id).onclick=()=>{
  $('volume').value=+$('volume').value+steps()[0]*(id==='down'?-1:1);$('volume').oninput()
 }
 function ear(value){
  if(value!==channel){
   if(voice?.comparing)stop()
   reset();channel=value
  }
  for(const el of $('ears').children)el.setAttribute('aria-pressed',el.value===channel)
  voice?.pan.pan.setTargetAtTime(channel==='both'?0:channel==='L'?-1:1,context().currentTime,.015)
 }
 for(const el of $('ears').children)el.onclick=()=>ear(el.value)
 Array.from($('marks').children).forEach((el,i)=>el.onclick=()=>{
  if(i&&f<=marks[i-1])return error(Error('Pilih frekuensi lebih tinggi daripada tanda sebelumnya.'))
  if(voice?.comparing)stop()
  marks.length=i;marks.push(f);round=0;heard.clear();low=a=0;b=3;limit=6
  if(i===2)stop()
  showMarks()
 })
 $('resetMarks').onclick=()=>{stop();reset()}
 $('less').onclick=()=>start('compare',a)
 $('more').onclick=()=>start('compare',b)
 function choose(right){
  if(!heard.has(a)||!heard.has(b))return error(Error('Dengar A dan B dahulu.'))
  stop();heard.clear();round++
  winner=right?b:a
  if(right)low=a
  else limit=b
  if(round===1&&right){a=4.5;b=6}
  else if(round===1){a=0;b=1.5}
  else if(round===2){const midpoint=(a+b)/2;a=right?midpoint:winner;b=right?winner:midpoint}
  else{a=winner;b=winner;low=limit=winner}
  showMarks()
  if(low===limit)$('cutInfo').textContent='Selesai. Guna pilihan atau tanda semula.'
 }
 $('chooseLess').onclick=()=>choose(false)
 $('chooseMore').onclick=()=>choose(true)
 $('acceptCut').onclick=()=>{
  stop()
  const {d}=get(),[f1_hz,fc_hz,f2_hz]=marks
  const duplicate=d.sweep_peaks.find(p=>p.channel===channel&&p.eartip===(d.context.eartip||'')&&Math.abs(Math.log2(p.fc_hz/fc_hz))<=1/6)
  if(winner&&duplicate)return error(Error('Puncak berhampiran sudah ada. Buang potongan lama dahulu.'))
  if(winner)d.sweep_peaks.push({id:crypto.randomUUID(),channel,fc_hz,f1_hz,f2_hz,q:digitalQ(),gain_db:-winner,eartip:d.context.eartip||''})
  d.checked=[...new Set([...(d.checked||[]),channel])]
  save();reset();list()
 }
 $('noneFound').onclick=()=>{
  stop()
  const {d}=get()
  if(cuts(d).some(p=>p.channel===channel))return error(Error('Buang potongan saluran ini dahulu.'))
  d.checked=[...new Set([...(d.checked||[]),channel])]
  reset();save();$('sweepName').textContent=get().iem.name+' · '+earName[channel]+' disemak'
 }
 $('musicCheck').onclick=back
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 window.addEventListener('pagehide',stop)
 return {stop,open(){
  stop();reset();ear('both');f=500;wide=false;$('volume').value=-20
  $('expand').textContent='Luaskan ke 20 Hz – 20 kHz'
  $('safety').hidden=false;$('toneControls').disabled=true
  $('sweepName').textContent=get().iem.name
  list();display()
 }}
}
