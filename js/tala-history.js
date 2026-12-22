import {verified} from './tala-validation.js'
import * as audio from './tala-audio.js'
import {grid,at,macros} from './tala-core.js'
import {cuts,classify} from './tala-sweep.js'

const $=id=>document.getElementById(id)
const coin=()=>crypto.getRandomValues(new Uint8Array(1))[0]&1
export function chance(n,k){
 let total=0,term=1
 for(let i=0;i<=n;i++){
  if(i>=k)total+=term
  term*= (n-i)/(i+1)
 }
 return total/2**n
}
export function fork(t,name){
 const {sliders,local_offsets,manual,quiz_matches,bradley_terry_scores,context,completed}=t
 return structuredClone({clip:t.clip,extra:t.extra,start:t.start,sliders,local_offsets,manual,quiz_matches,bradley_terry_scores,context,completed,
  branch_name:name,parent_session_id:t.session_id,sweep_peaks:[],checked:[],inherited:cuts(t).length>0})
}
const bank=t=>[...t.alignment,...macros(t.sliders,t.local_offsets),...(t.manual?[t.manual]:[]),...cuts(t)]
export function historyPanel(get,save,begin,error){
 let takes,blind=false,swap=0,abx=null,token=0,parent
 const seen=new Set()
 const pair=()=>[$('takeA'),$('takeB')].map(el=>takes[+el.value])
 function plot(){
  if(!takes||takes.length<2||$('history').hidden)return
  const canvas=$('difference'),g=canvas.getContext('2d'),r=devicePixelRatio||1
  const W=canvas.clientWidth,H=canvas.clientHeight
  canvas.width=W*r;canvas.height=H*r;g.scale(r,r)
  const lines=pair().map(t=>{
   const filters=bank(t)
   return grid.map(f=>['L','R'].reduce((sum,side)=>sum+PEQEngine.evalFiltersDb(f,
    filters.filter(x=>!x.channel||x.channel==='both'||x.channel===side),audio.rate())/2,0))
  })
  const max=Math.max(6,...lines.flat().map(Math.abs))
  const x=f=>Math.log(f/20)/Math.log(1000)*W
  g.fillStyle='#59433055';g.fillRect(x(4000),0,W-x(4000),H-25)
  g.fillStyle='#aac8c8';g.fillRect(0,(H-25)/2,W,1)
  for(const f of [20,100,1000,4000,20000])g.fillText(f>=1000?f/1000+'k':f,Math.min(W-24,x(f)),H-6)
  lines.forEach((line,i)=>{
   g.beginPath();g.strokeStyle=i?'#83edd0':'#9eacbd';g.lineWidth=2
   line.forEach((v,j)=>g.lineTo(x(grid[j]),(H-25)*(.5-.48*v/max)));g.stroke()
  })
  $('diffText').textContent='B berbanding A · purata dua telinga · '+[105,3000,8000].map((f,i)=>
   ['Bas','Suara','Tinggi'][i]+' '+(at(lines[1],f)-at(lines[0],f)).toFixed(1)+' dB').join(' · ')
 }
 new ResizeObserver(plot).observe($('difference'))
 function stop(){token++;audio.stop()}
 function controls(){
  $('unknown').hidden=$('answers').hidden=!abx
  $('refA').textContent=blind?'X':'A';$('refB').textContent=blind?'Y':'B'
  $('blind').textContent=blind?'Dedahkan pilihan':'Sembunyi identiti'
  $('blind').hidden=!!abx
  $('abxPanel').hidden=blind
  $('rounds').disabled=$('takeA').disabled=$('takeB').disabled=!!abx||blind
  $('challenge').textContent=abx?'Batalkan ABX':'Mula ABX'
  $('guessA').disabled=$('guessB').disabled=seen.size!==3
  if(abx)$('result').textContent='Pusingan '+(abx.done+1)+' / '+abx.n
 }
 function reset(){
  stop();seen.clear();blind=false;swap=0;abx=null
  $('legend').textContent='Kelabu · A　Hijau · B'
  $('result').textContent='';controls()
 }
 for(const id of ['takeA','takeB'])$(id).onchange=()=>{reset();plot()}
 $('silence').onclick=stop
 async function listen(i){
  if($('takeA').value===$('takeB').value)return error(Error('Pilih dua ujian berbeza.'))
  const current=++token
  try{
   if(!audio.playing())await audio.play($('kind').value)
   if(current!==token||!audio.playing())return
   audio.listen(pair().map(bank),i===2?abx.x:i^swap)
   seen.add(i);controls()
  }catch(e){stop();error(e)}
 }
 ;['refA','refB','unknown'].forEach((id,i)=>$(id).onclick=()=>listen(i))
 $('blind').onclick=()=>{
  stop()
  if(blind){
   $('legend').textContent=swap?'X = B · Y = A':'X = A · Y = B'
   blind=false;swap=0
  }else{blind=true;swap=coin();$('legend').textContent='Identiti disembunyikan'}
  controls()
 }
 $('challenge').onclick=()=>{
  if(abx)return reset()
  if($('takeA').value===$('takeB').value)return error(Error('Pilih dua ujian berbeza.'))
  const n=+$('rounds').value
  if(!Number.isInteger(n)||n<6||n>20)return error(Error('Pilih 6 hingga 20 pusingan.'))
  reset();abx={n,x:coin(),done:0,k:0};controls()
 }
 function guess(i){
  if(!abx||seen.size!==3)return
  abx.k+=Number(i===abx.x);abx.done++
  seen.clear();stop()
  if(abx.done===abx.n){
   const {k,n}=abx;reset()
   $('result').textContent=k+'/'+n+' betul ('+(100*k/n).toFixed(1)+'%). Peluang meneka sekurang-kurangnya sebanyak ini: '+(100*chance(n,k)).toPrecision(3)+'%.'
  }else{abx.x=coin();controls()}
 }
 $('guessA').onclick=()=>guess(0)
 $('guessB').onclick=()=>guess(1)
 $('forkSheet').onclose=()=>{
  if($('forkSheet').returnValue!=='fork'||!parent)return
  const name=$('branchName').value.trim()
  const {iem}=get()
  if(!name||takes.some(t=>t.branch_name===name))return error(Error('Gunakan nama cabang baharu.'))
  iem.draft=fork(parent,name);save();begin()
 }
 function open(){
  reset()
  const {w,iem}=get()
  takes=iem.sessions
  $('historyName').textContent=iem.name
  $('compare').hidden=takes.length<2
  $('legend').textContent='Kelabu · A　Hijau · B'
  $('timeline').replaceChildren()
  $('takeA').replaceChildren();$('takeB').replaceChildren()
  if(!takes.length)$('timeline').textContent='Simpan ujian pertama di tab Ujian.'
  const ids=new Map()
  takes.forEach((t,i)=>{
   const title='#'+(i+1)+' · '+t.branch_name+(verified(t)?' · disahkan':' · draf')
   ids.set(t.session_id,i+1)
   for(const id of ['takeA','takeB'])$(id).add(new Option(title,i))
   const el=document.createElement('article')
   el.className='card'
   el.innerHTML='<b></b><p></p><button>Cabang baharu dari sini</button>'
   el.firstChild.textContent=title+(t.parent_session_id?' ← #'+ids.get(t.parent_session_id):'')
   const info=[new Date(t.timestamp).toLocaleString('ms-MY'),...Object.values(t.context||{})]
   for(const p of t.sweep_peaks||[])info.push(p.channel+' '+Math.round(p.fc_hz)+' Hz · '+classify(w,iem,p))
   const prev=takes[ids.get(t.parent_session_id)-1]
   if(prev?.sweep_peaks.some(p=>p.eartip===(t.context?.eartip||'')&&t.checked?.includes(p.channel)&&!t.sweep_peaks.some(q=>q.channel===p.channel&&Math.abs(Math.log2(p.fc_hz/q.fc_hz))<=1/6)))
    info.push('Puncak tidak berulang. Mungkin telinga letih atau pemasangan berubah.')
   el.querySelector('p').textContent=info.filter(Boolean).join(' · ')
   el.lastChild.onclick=()=>{
    reset();parent=t;$('origin').textContent=title+' · Uji semula puncak pada cabang baharu.'
    $('branchName').value='';$('forkSheet').returnValue='';$('forkSheet').showModal()
   }
   if(!takes.slice(i+1).some(x=>x.branch_name===t.branch_name)){
    const resume=document.createElement('button')
    resume.textContent='Uji semula · '+t.branch_name
    resume.onclick=()=>{
     reset()
     if(!confirm('Muatkan pelarasan ujian ini? Draf semasa akan diganti. Tanda puncak perlu diuji semula.'))return
     iem.draft=fork(t,t.branch_name);save();begin()
    }
    el.append(resume)
   }
   $('timeline').prepend(el)
  })
  if(takes.length>=2){$('takeA').value=takes.length-2;$('takeB').value=takes.length-1;plot()}
 }
 return {open,reset}
}
