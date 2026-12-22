import * as audio from './tala-audio.js'
import {axes,grid,clamp,suggest} from './tala-core.js'

const $=id=>document.getElementById(id)
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296
function shuffle(list,rng){
 for(let i=list.length-1;i>0;i--){
  const j=Math.floor(rng()*(i+1))
  ;[list[i],list[j]]=[list[j],list[i]]
 }
 return list
}
// Refine axes with opposing directions or an inconclusive response.
export function uncertain(rows){
 return axes.map(([axis])=>axis).filter(axis=>{
  const choices=rows.filter(m=>m.axis===axis).map(m=>m.winner==='same'?0:Math.sign(m.a-m.b)*(m.winner==='a'?1:-1))
  return choices.length===2&&choices[0]!==choices[1]
 }).slice(0,4)
}
export function question(rows,start,extra=[],rng=random){
 const n=rows.length
 const [axis,,lo,hi]=n<10?axes[n%5]:axes.find(x=>x[0]===extra[n-10])
 const center=suggest(rows,start)[axis]
 const width=(hi-lo)/(n<5?4:n<10?8:16)
 const choices=[clamp(center-width,lo,hi),clamp(center+width,lo,hi)]
 if(rng()<.5)choices.reverse()
 const [a,b]=choices
 return {axis,a,b,a_id:axis+':'+a,b_id:axis+':'+b}
}
export function plan(referenceSame,rng=random){
 const make=(label,other)=>{
  const order=rng()<.5?[0,other]:[other,0]
  return [{label,order},{label,order:order.slice().reverse()}]
 }
 const [a,b]=make('stock',1),[c,d]=make('final',referenceSame?1:2)
 const control=()=>({label:'control',order:[0,0]})
 return [...shuffle([a,c,control()],rng),...shuffle([b,d,control()],rng)]
}
export function passed(rows){
 if(!Array.isArray(rows)||rows.length!==6||!rows.every(r=>r&&Array.isArray(r.seconds)&&r.seconds.length===2&&
   r.seconds.every(x=>Number.isFinite(x)&&x>=audio.minSeconds)&&[0,1,2].includes(r.answer)&&
   Array.isArray(r.order)&&r.order.length===2))return false
 const controls=rows.filter(r=>r.label==='control')
 if(controls.length!==2||!controls.every(r=>r.order.every(x=>x===0))||!controls.some(r=>r.answer===2))return false
 let wins=0
 for(const label of ['stock','final']){
  const pair=rows.filter(r=>r.label===label)
  if(pair.length!==2)return false
  const [x,y]=pair
  if(!x.order.includes(0)||!x.order.includes(1)&&!(label==='final'&&x.order.includes(2))||
     x.order[0]!==y.order[1]||x.order[1]!==y.order[0])return false
  const decisive=pair.filter(r=>r.answer!==2)
  if(!decisive.length||decisive.some(r=>r.order[r.answer]!==0))return false
  wins+=decisive.length
 }
 return wins>=3
}
export const verified=t=>t.validation?.version==='3.1'&&passed(t.validation.rows)
// Shared blind player for the confirmation and the independent third IEM.
export function blind(banks,rounds,title,kind,replay=false){
 const dialog=$('blindSheet')
 let index=0,run=0,seconds=[],results=[],side=0
 const n=rounds[0].order.length
 function locked(){
  const waiting=rounds[index].order.some((_,i)=>!seconds[i])
  for(const b of $('vote').children)b.disabled=waiting
 }
 function pause(){
  run++;audio.stop()
  for(const b of $('audition').children)b.setAttribute('aria-pressed',false)
 }
 function render(){
  pause();seconds=[];side=0
  $('blindHeading').textContent=title+' · '+(index+1)+' / '+rounds.length
  $('audition').replaceChildren();$('vote').replaceChildren()
  for(let i=0;i<=n;i++){
   const name='ABC'[i]
   if(i<n){
    const b=document.createElement('button')
    b.textContent='Dengar '+name
    b.onclick=()=>listen(i)
    $('audition').append(b)
   }
   const vote=document.createElement('button')
   vote.textContent=i===n?'Sama':name
   vote.onclick=()=>{
    if(vote.disabled)return
    results.push({...rounds[index],seconds,answer:i})
    if(++index===rounds.length){pause();dialog.close('done')}
    else render()
   }
   $('vote').append(vote)
  }
  locked()
 }
 async function listen(i,restart=false){
  const token=++run
  try{
   if(restart||replay&&kind==='song'||!audio.playing())await audio.play(kind)
   if(token!==run||!dialog.open||!audio.playing())return
   side=i
   const pair=rounds[index].order.map(k=>banks[k])
   audio.listen(pair,i)
   Array.from($('audition').children).forEach((b,j)=>b.setAttribute('aria-pressed',i===j))
   audio.heard(t=>{
    if(run!==token)return
    seconds[i]=t
    $('audition').children[i].textContent='✓ '+ 'ABC'[i]
    locked()
   })
  }catch(e){pause();$('blindNote').textContent=e.message}
 }
 $('blindNote').textContent='Dengar setiap bunyi sehingga bertanda ✓. Pilih yang lebih selesa. Pilih Sama jika tiada beza.'
 $('again').onclick=()=>listen(side,true)
 $('pauseBlind').onclick=pause
 $('exitBlind').onclick=()=>dialog.close('cancel')
 dialog.returnValue='';render();dialog.showModal()
 const hide=()=>{if(document.hidden)pause()}
 document.addEventListener('visibilitychange',hide)
 return new Promise(resolve=>{
  dialog.onclose=()=>{
   pause();document.removeEventListener('visibilitychange',hide)
   resolve(dialog.returnValue==='done'?results:null)
  }
 })
}
export function equivalent(a,b,sr){
 return grid.every(f=>Math.abs(PEQEngine.evalFiltersDb(f,a,sr)-PEQEngine.evalFiltersDb(f,b,sr))<.01)
}
