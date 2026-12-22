import {verified,blind,plan} from './tala-validation.js'
import {grid,normalize,parse,at} from './tala-core.js'
import {active,aggregate,commitTarget,nextVersion,difference,included,pinned} from './tala-model.js'
import {cuts} from './tala-sweep.js'
import * as audio from './tala-audio.js'
import * as out from './tala-export.js'

const $=id=>document.getElementById(id)
export async function previewTake(w,i,t){
 if(!verified(t)||i.is_demo||i.role==='apply')return 'only'
 if(!i.sessions.some(verified)&&!active(w))return 'merge'
 const proposed={...i,active_branch:t.branch_name,sessions:[...i.sessions,{...t,include_in_target:true}]}
 // Preview exactly the rule that will be saved, including a newly pinned take.
 if(i.aggregation_mode==='pinned')proposed.sessions.at(-1).pinned=true
 const candidate=aggregate({...w,iems:w.iems.map(x=>x===i?proposed:x)})
 const sheet=$('diffSheet')
 $('diffSummary').textContent=(active(w)?.version||'')+' · '+difference(active(w),candidate)+' · '+candidate.iem_count+' IEM. Jika digabungkan, cabang '+t.branch_name+' akan digunakan.'
 $('mergeTake').textContent='Jadikan '+nextVersion(w,candidate)+' · Gabung'
 sheet.returnValue=''
 return new Promise(resolve=>{
  sheet.onclose=()=>resolve(sheet.returnValue||'cancel')
  sheet.showModal()
 })
}

function draw(t,fit,custom){
 const c=$('targetChart'),g=c.getContext('2d'),r=devicePixelRatio||1,W=c.clientWidth,H=c.clientHeight-24
 if(!W)return
 c.width=W*r;c.height=(H+24)*r;g.scale(r,r)
 const curves=[t.target_db,t.bounds_low_db,t.bounds_high_db,fit?.raw,fit?.pred,...(custom||[])].filter(Boolean)
 const low=Math.min(-5,...curves.flat())-1,high=Math.max(5,...curves.flat())+1
 const x=f=>Math.log(f/20)/Math.log(1000)*W,y=v=>(high-v)/(high-low)*H
 g.fillStyle='#69492855';g.fillRect(x(4000),0,W-x(4000),H)
 g.fillStyle='#adc6cb';g.fillRect(0,y(0),W,1)
 for(const f of [20,100,1000,4000,20000])g.fillText(f>=1000?f/1000+'k':f,Math.min(W-24,x(f)),H+16)
 for(let v=Math.ceil(low/5)*5;v<high;v+=5)g.fillText(v,2,y(v))
 function line(a,color,b){
  if(!a)return
  g.beginPath()
  grid.forEach((f,j)=>g.lineTo(x(f),y(a[j])))
  if(b){
   for(let j=grid.length-1;j>=0;j--)g.lineTo(x(grid[j]),y(b[j]))
   g.closePath();g.fillStyle=color;g.fill()
  }else{g.strokeStyle=color;g.lineWidth=2;g.stroke()}
 }
 line(t.bounds_low_db,'#83edd036',t.bounds_high_db)
 if(custom)line(custom[0],'#ce9aff42',custom[1])
 line(fit?.raw,'#a4b4ba');line(fit?.pred,'#5aaaff');line(t.target_db,'#83edd0')
 c.onclick=e=>{
  const f=20*1000**((e.clientX-c.getBoundingClientRect().left)/W)
  $('chartText').textContent=Math.round(f)+' Hz · '+at(t.target_db,f).toFixed(2)+' dB'
  draw(t,fit,custom);g.fillStyle='#fff';g.fillRect(x(f),0,1,H)
 }
}

export function targetPanel(get,save,error){
 let worker,fit,custom,download,version
 const dest=()=>get().w.iems.find(i=>i.id===$('destination').value)
 function paint(){if(version&&!$('target').hidden)draw(version,fit,custom)}
 new ResizeObserver(paint).observe($('targetChart'))
 function zoom(on){
  $('targetChart').parentElement.classList.toggle('big',on)
  $('zoomTarget').textContent=on?'Kecilkan graf':'Besarkan graf'
  paint()
 }
 $('zoomTarget').onclick=()=>zoom(!$('targetChart').parentElement.classList.contains('big'))
 $('seeTarget').onclick=()=>$('targetChart').scrollIntoView({block:'center'})
 function close(){
  zoom(false)
  worker?.terminate();worker=null;halt();fit=null;version=null;custom=null;download=null
 }
 function clear(){
  worker?.terminate();worker=null;halt();fit=null
  $('fit').disabled=false;$('fitStatus').textContent='';$('fitted').hidden=true
  $('format').value='csv';paint();preview()
 }
 function destination(){
  $('transferResult').textContent=''
  $('extras').replaceChildren(new Option('Tanpa potongan',''))
  for(const [j,t] of (dest()?.sessions||[]).entries()){
   if(cuts(t).length)$('extras').add(new Option('#'+(j+1)+' · '+t.branch_name+' · '+(t.context.eartip||'Tanpa label'),j))
  }
  clear()
 }
 function pending(){
  const {w}=get(),candidate=aggregate(w)
  $('pending').textContent=candidate?candidate.iem_count+' IEM · '+difference(active(w),candidate):'Belum ada ujian yang dipilih.'
  const same=!!candidate&&version&&JSON.stringify(candidate.source_session_ids)===JSON.stringify(version.source_session_ids)
   &&candidate.target_db.every((v,j)=>v===version.target_db[j])&&candidate.offset_db.every((v,j)=>v===version.offset_db[j])
  $('mergeTarget').disabled=!candidate||!!same
  $('mergeTarget').textContent=same?'Sudah disimpan':candidate?'Simpan '+nextVersion(w,candidate):'Simpan versi'
 }
 function members(){
  const {w}=get()
  const opened=new Set(Array.from($('members').querySelectorAll('details[open]'),el=>el.dataset.id))
  $('members').replaceChildren()
  for(const i of w.iems.filter(i=>!i.is_demo)){
   const box=document.createElement('details'),title=document.createElement('summary')
   box.dataset.id=i.id;box.open=opened.has(i.id)
   title.textContent=i.name+' · '+(i.role==='apply'?'Gunakan sahaja':i.active_branch)
   box.append(title);$('members').append(box)
   function choice(key,options){
    const select=document.createElement('select')
    for(const [val,text] of options)select.add(new Option(text,val))
    select.value=i[key]||options[0][0]
    select.onchange=()=>{i[key]=select.value;save();members();pending()}
    box.append(select)
   }
   choice('role',[['learn','Belajar'],['apply','Gunakan sahaja']])
   if(i.role==='apply')continue
   choice('active_branch',[...new Set([i.active_branch,...i.sessions.map(t=>t.branch_name)])].map(k=>[k,k]))
   choice('aggregation_mode',[['median_selected','Median pilihan'],['latest','Pilihan terkini'],['pinned','Sematan terkini']])
   i.sessions.forEach((t,j)=>{
    if(t.branch_name!==i.active_branch)return
    const row=document.createElement('div');row.className='row'
    if(!verified(t)){
     row.textContent='#'+(j+1)+' · Draf. Sahkan semula melalui Sejarah.'
     box.append(row);return
    }
    for(const [key,label,read] of [['include','#'+(j+1)+' Guna',included],['pin','Semat',pinned]]){
     const b=document.createElement('button')
     b.textContent=label;b.setAttribute('aria-pressed',!!read(i,t))
     b.onclick=()=>{
      i.selection??={}
      const flags=i.selection[t.session_id]??={}
      flags[key]=!read(i,t)
      if(key==='pin'&&flags.pin)flags.include=true
      save();members();pending()
     }
     row.append(b)
    }
    box.append(row)
   })
  }
 }
 function open(){
  close()
  const {w,iem}=get()
  version=active(w);$('notice').textContent=''
  members();pending()
  $('sources').open=!version
  $('versions').hidden=!version
  $('targetStatus').textContent=version?version.version+' · '+version.iem_count+' IEM':'Mula dengan dua IEM'
  $('targetNote').textContent=!version?'Pilih ujian untuk membina sasaran.':(version.iem_count===1?'Draf awal. Tambah satu lagi IEM untuk AutoEQ.':'Setiap IEM mempunyai berat sama.')+(version.base_target_id==='DEMO'?' Rujukan DEMO digunakan.':'')
  if(!version)return
  if(!version.validation_version)$('targetNote').textContent='Versi lama tanpa semakan 3.1. Kekal untuk rujukan. Uji semula sebelum menggabungkan.'
  $('version').replaceChildren(...w.target_versions.map(v=>new Option(v.version+' · '+v.iem_count+' IEM',v.version)))
  $('version').value=version.version
  $('usable').hidden=version.iem_count<2
  $('chartText').textContent='Ketik graf untuk lihat nilai.'
  const max=Math.max(...version.distances)
  const repeat=version.repeat||[]
  const summary=version.names.map((n,j)=>n+' · beza '+version.distances[j].toFixed(2)+' dB · '+
   (repeat[j]==null?'belum ada ulangan dipilih':'variasi ulangan '+repeat[j].toFixed(2)+' dB'))
  if(version.iem_count===1)summary.push('Belum ada zon selesa.')
  else if(version.iem_count===2)summary.push('Dua IEM belum cukup untuk menentukan yang mana perlu disemak.')
  else if(max.toFixed(2)!==Math.min(...version.distances).toFixed(2))
   summary.push('Paling jauh daripada sasaran: '+version.names.filter((_,j)=>version.distances[j].toFixed(2)===max.toFixed(2)).join(', ')+'. Semak pemasangan dan uji semula.')
  $('spread').textContent=summary.join('\n')
  $('destination').replaceChildren(...w.iems.filter(i=>!i.is_demo).map(i=>new Option(i.name,i.id)))
  if(!iem.is_demo)$('destination').value=iem.id
  for(const [id,key] of settings)$(id).value=w.settings[key]??(id==='bands'?10:'yes')
  mappings();destination();paint()
 }
 $('mergeTarget').onclick=()=>{const {w}=get();commitTarget(w,aggregate(w));save();open()}
 $('version').onchange=()=>{get().w.active_target_version=$('version').value;save();open()}
 $('destination').onchange=destination
 $('extras').onchange=clear
 const settings=[['smooth','smoothing_mode'],['bands','band_count'],['cap','max_gain_db'],['delta','huber_delta_db'],['sample','sample_rate_pref'],['shelves','shelves']]
 for(const [id,key] of settings)$(id).oninput=()=>{
  clear()
  if($(id).value&&$(id).checkValidity()){
   get().w.settings[key]=['smooth','shelves'].includes(id)?$(id).value:+$(id).value;save()
  }
 }
 $('fit').onclick=()=>{
  clear()
  if(settings.some(([id])=>!$(id).value||!$(id).checkValidity()))return error(Error('Semak had dalam Mod lanjutan.'))
  const raw=normalize(dest().fr_curve.raw_db,version.settings),sr=+$('sample').value
  const input={sr,error:version.target_db.map((x,j)=>x-raw[j]),mode:$('smooth').value,count:+$('bands').value,cap:+$('cap').value,delta:+$('delta').value,shelves:$('shelves').value==='yes'}
  worker=new Worker('./js/tala-fit.js')
  $('fit').disabled=true;$('fitStatus').textContent='Mengira penapis…'
  worker.onerror=()=>{clear();error(Error('Pengiraan gagal. Muat semula aplikasi.'))}
  worker.onmessage=({data})=>{
   worker.terminate();worker=null;$('fit').disabled=false
   const extra=$('extras').value
   const bank=out.rounded([...data.filters,...(extra===''?[]:cuts(dest().sessions[+extra]))])
   const ears=['L','R'].map(side=>out.ear(bank,side))
   const pred=grid.map((f,j)=>raw[j]+ears.reduce((sum,list)=>sum+PEQEngine.evalFiltersDb(f,list,sr)/2,0))
   fit={raw,pred,bank,sr}
   const caution=bank.some(f=>f.freq>4000&&f.q>3.5&&Math.abs(f.gain)>=3)
   $('fitStatus').textContent=bank.length+' penapis · ruang aras '+out.preamp(bank,sr).toFixed(1)+' dB.'+(caution?' Penapis tajam melebihi 4 kHz. Semak pemasangan.':'')+(out.stereo(bank)?' Kiri dan kanan berbeza. Gunakan APO.':'')
   $('metrics').textContent='Tanpa potongan tambahan · RMSE asal '+data.before.toFixed(3)+' → '+data.after.toFixed(3)+' dB · selepas pelicinan '+data.fitRms.toFixed(3)+' dB · Huber '+data.loss.toFixed(4)+'\n'+bank.map(f=>({L:'Kiri',R:'Kanan'}[f.channel]||'Dua belah')+' · '+out.types[f.type]+' '+f.freq+' Hz · '+f.gain+' dB · Q '+f.q).join('\n')
   $('fitted').hidden=false;$('format').value='apo';preview();paint()
  }
  worker.postMessage(input)
 }
 for(const id of ['dry','wet'])$(id).onclick=async()=>{
  try{
   const original=fit
   if(!audio.playing())await audio.play($('kind').value)
   if(original===fit&&fit){
    audio.listen([[],fit.bank],id==='wet'?1:0)
    for(const key of ['dry','wet'])$(key).setAttribute('aria-pressed',key===id)
   }
  }catch(e){audio.stop();error(e)}
 }
 function halt(){
  audio.stop()
  for(const key of ['dry','wet'])$(key).setAttribute('aria-pressed',false)
 }
 $('halt').onclick=halt
 // Recompute from other devices, ignoring the displayed version and all takes
 // of the destination. Fit reference and personal curves with the same solver.
 $('tryTransfer').onclick=async()=>{
  const {w}=get(),i=dest()
  const other=aggregate({...w,iems:w.iems.filter(x=>x.id!==i.id)})
  if(!other||other.iem_count<2)return error(Error('Perlu dua IEM lain dengan ujian disahkan.'))
  halt()
  const sheet=$('blindSheet')
  const local=new Worker('./js/tala-fit.js')
  const owner=version
  $('tryTransfer').disabled=true
  $('transferResult').textContent='Mengira dua padanan…'
  try{
   await audio.unlock()
   const raw=normalize(i.fr_curve.raw_db,w.settings)
   const fitOne=target=>new Promise((resolve,reject)=>{
    local.onerror=()=>reject(Error('Gagal mengira padanan.'))
    local.onmessage=e=>resolve(e.data.filters)
    local.postMessage({sr:audio.rate(),error:target.map((x,j)=>x-raw[j]),mode:w.settings.smoothing_mode,
     count:w.settings.band_count||10,cap:w.settings.max_gain_db,delta:w.settings.huber_delta_db,shelves:w.settings.shelves!=='no'})
   })
   const banks=[[],await fitOne(normalize(w.base,w.settings)),await fitOne(other.target_db)]
   if(owner!==version||dest()!==i||sheet.open)return
   const order=[0,1,2]
   for(let j=2;j>0;j--){
    const k=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*(j+1))
    ;[order[k],order[j]]=[order[j],order[k]]
   }
   const rows=await blind(banks,[{order}],'Uji '+i.name,$('kind').value,w.settings.restartAB)
   if(!rows){$('transferResult').textContent='Dibatalkan.';return}
   const labels=['asal','rujukan','sasaran peribadi'],choice=order[rows[0].answer]
   $('transferResult').textContent=(choice==null?'Sama':('Pilihan kamu · '+labels[choice]))+' — '+
    order.map((k,j)=>'ABC'[j]+' = '+labels[k]).join(' · ')+'. Dibina daripada '+other.names.join(', ')+'.'
   w.transferChecks??=[]
   w.transferChecks.push({date:new Date().toISOString(),iem:i.id,sources:other.source_session_ids,choice:choice??'same',rows})
   save()
  }catch(e){$('transferResult').textContent=e.message}
  finally{local.terminate();$('tryTransfer').disabled=false}
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!$('target').hidden)halt()})
 function upload(id,callback){
  $(id).onchange=async()=>{
   try{if($(id).files[0])callback(await $(id).files[0].text())}
   catch(e){error(e)}finally{$(id).value=''}
  }
 }
 upload('customBand',text=>{
  const rows=text.trim().split(/\r?\n/).map(x=>x.trim().split(/[,;\s]+/)).filter(x=>Number.isFinite(+x[0]))
  if(rows.some(x=>x.length!==3||!x.every(v=>Number.isFinite(+v))||+x[1]>+x[2]))throw Error('Semak tiga lajur julat.')
  custom=[1,2].map(k=>parse(rows.map(x=>x[0]+' '+x[k]).join('\n')))
  paint();$('chartText').textContent='Ungu · julat tambahan'
 })
 $('clearBand').onclick=()=>{custom=null;paint();$('chartText').textContent='Ketik graf untuk lihat nilai.'}
 function mappings(){
  const {w}=get()
  $('waveInfo').textContent=out.matchesGraphicEQ(w.waveGrid)?'Semua 127 frekuensi sepadan dengan AutoEq.':'Eksport Wavelet memerlukan contoh.'
  $('codes').hidden=!w.powerCodes
  if(w.powerCodes)for(const k of ['PK','LSC','HSC','channels']){
   const vals=k==='channels'?w.powerCodes.channels:w.powerCodes.types
   $(k).replaceChildren(new Option('Pilih kod',''),...vals.map(v=>new Option(v,v)))
   $(k).value=w.mapping?.[k]??''
   $(k).onchange=()=>{
    w.mapping??={}
    if($(k).value==='')delete w.mapping[k]
    else w.mapping[k]=+$(k).value
    save();preview()
   }
  }
 }
 upload('waveFile',text=>{get().w.waveGrid=out.extract(text);save();mappings();preview()})
 upload('powerFile',text=>{const {w}=get();w.powerCodes=out.sampleCodes(text);w.mapping={};save();mappings();preview()})
 function preview(){
  const {w}=get()
  if(!version)return
  const format=$('format').value
  const disabled={csv:version.iem_count<2,apo:!fit,wave:!fit||!out.matchesGraphicEQ(w.waveGrid)||out.stereo(fit.bank),power:!fit||!w.powerCodes||out.stereo(fit.bank)}
  for(const option of $('format').options)option.disabled=disabled[option.value]
  download=null
  try{
   if(!disabled[format]){
    const name=dest().name.replace(/[^a-z0-9_-]+/gi,'_')+'_'+version.version
    if(format==='csv')download=['personal_target.csv',out.csv(version)]
    if(format==='apo')download=[name+'_APO.txt',out.apo(fit.bank,fit.sr)]
    if(format==='wave')download=[name+'_GraphicEQ.txt',out.wavelet(fit.bank,fit.sr,w.waveGrid)]
    if(format==='power')download=[name+'.json',out.poweramp(fit.bank,fit.sr,name,w.mapping||{},w.powerCodes)]
   }
   $('preview').textContent=download?.[1]||''
  }catch(e){$('preview').textContent=e.message}
  $('copy').disabled=$('download').disabled=!download
 }
 $('format').onchange=preview
 $('download').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([download[1]],{type:'text/plain;charset=utf-8'}))
  a.download=download[0];a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 $('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(download[1]);$('notice').textContent='Disalin.'}
  catch{error(Error('Tidak dapat menyalin. Gunakan muat turun.'))}
 }
 return {open,close}
}

// Runs only on explicit request. Synthetic checks never enter the workspace.
export async function targetChecks(){
 const worker=new Worker('./js/tala-fit.js')
 try{
  const {widths,loss}=await new Promise((resolve,reject)=>{
   worker.onmessage=e=>resolve(e.data)
   worker.onerror=reject
   worker.postMessage({check:true})
  })
  const settings={normalization_mode:'range_4oct',normalization_center_hz:1000}
  const base=grid.map(()=>0)
  const example=(n,db)=>({name:String(n),active_branch:'utama',fr_curve:{raw_db:grid.map(f=>f<100?db:0)},
   sessions:Array.from({length:n},(_,j)=>({session_id:n+'-'+j,branch_name:'utama',include_in_target:true,
    validation:{version:'3.1',rows:plan(false).map(r=>({...r,seconds:[1,1],answer:r.label==='control'?2:r.order.indexOf(0)}))},alignment:[],sliders:{tilt:0,bass:0,warmth:0,vocal:0,treble:0}}))})
  const t=aggregate({settings,base,iems:[example(4,8),example(1,0)]})
  const bank=[{freq:1000,gain:3,type:'peaking',q:1}]
  const tests=[widths.every((x,j)=>Math.abs(x-[1/48,1/6,1/3][j])<1e-10),
   loss[0]===.5&&loss[1]===3.375,t.target_db[0]===4,out.preamp(bank,48000)<=-3.5,
   out.apo(bank,48000).includes('Filter 1: ON PK')]
  tests.forEach((v,j)=>console.assert(v,'Target',j))
  return tests.filter(Boolean).length+'/'+tests.length
 }finally{worker.terminate()}
}
