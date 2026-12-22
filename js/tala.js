import {question,uncertain,blind,plan,passed,equivalent,verified} from './tala-validation.js'
import {reference,referenceLabel} from './tala-reference.js'
import {targetPanel,previewTake,targetChecks} from './tala-target.js'
import {aggregate,commitTarget} from './tala-model.js'
import {setupSweep,cuts,candidates} from './tala-sweep.js'
import {historyPanel} from './tala-history.js'
import {axes,grid,normalize,align,parse,pair,macros,at,clamp,suggest,scores,check} from './tala-core.js'
import {open,persist,valid,device,prepareWorkspace,swapRig,sameModel,switchReference} from './tala-store.js'
import * as audio from './tala-audio.js'

const $=id=>document.getElementById(id)
let w,iem,d,s,baseline,quiz,side=0,heard,zone,inspect,testing=false
const notice=m=>$('notice').textContent=m
const failure=e=>{notice(e.message);$('notice').scrollIntoView()}
const save=()=>persist(w).catch(failure)
const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on))
const rigName=()=>w.rig_type==='bk_5128'?'5128':'711'
const hint=()=>{
 if(!w.dismissed&&(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))$('ios').hidden=false
}
$('ios').onclick=()=>{$('ios').hidden=true;w.dismissed=true;save()}
function checkRig(file){
 const other=w.rig_type==='bk_5128'?/(^|[^0-9])711([^0-9]|$)/:/5128/
 if(other.test(file.name))throw Error('Nama fail menunjukkan alat ukur lain. Semak fail '+rigName()+'.')
}
const get=()=>({w,iem,d})
const target=targetPanel(get,save,failure)
const sweep=setupSweep(get,save,()=>tab(true),failure)
const history=historyPanel(get,save,()=>{bind();tab(true)},failure)
const fields=['eartip','source_dac','ear_state','reference_track','note']
let bypass=false
for(const key of fields)$(key).oninput=()=>{
 d.context[key]=$(key).value
 if(key==='eartip'){d.checked=[];bypass=false;polish();refresh()}
 save()
}
function polish(){
 $('polish').hidden=!cuts(d).length
 $('polish').textContent=bypass?'Guna potongan puncak':'Dengar tanpa potongan'
}
$('polish').onclick=()=>{bypass=!bypass;polish();refresh()}
function bind(){
 iem=w.iems.find(i=>i.id===w.current);d=iem.draft;s=w.settings
 d.context??={};d.sweep_peaks??=[];d.branch_name??='utama'
 for(const k of fields)$(k).value=d.context[k]||''
 $('relative').textContent='Pelarasan tambahan kepada '+referenceLabel(w)+'. Sifar mengekalkan rujukan.'
 const loaded=audio.songInfo()
 if(loaded&&d.clip?.fileKey===loaded.fileKey&&(d.clip.start!==loaded.start||d.clip.end!==loaded.end)){
  try{audio.selectClip(d.clip.start,d.clip.end)}catch(e){failure(e)}
 }
 $('branchLabel').textContent='Catatan · '+d.branch_name
 baseline=align(iem,w.base,s,audio.rate())
 quiz=d.question||null;side=0;heard=new Set()
 zone=inspect=null
 $('rig').value=$('fixture').value=w.rig_type
 $('jm1').hidden=w.base_target_id===reference(w.rig_type,'jm1').id
 $('base').textContent=referenceLabel(w)+' · '+rigName()
 $('builtin').hidden=w.base_target_id===reference(w.rig_type).id
 $('builtin').textContent='Guna '+reference(w.rig_type).name+' sebagai rujukan'
 $('mode').textContent=s.normalization_mode==='range_4oct'?s.normalization_center_hz+' Hz~':'1 kHz'
 $('center').value=s.normalization_center_hz
 $('center').disabled=s.normalization_mode==='point'
 $('precision').value=s.precision_tier
 $('list').replaceChildren()
 for(const i of w.iems){
  const el=document.createElement('button')
  el.textContent=i.name+' · '+i.sessions.length+' ujian'+(i.sessions.length?' · '+(i.sessions.some(verified)?'disahkan':'draf'):'')+(i.fr_curve.channel_imbalance_warn?' · Kiri dan kanan berbeza lebih 3 dB':'')
  pressed(el,i===iem)
  el.onclick=()=>{w.current=i.id;bind();save();tab(true)}
  $('list').append(el)
 }
 $('who').textContent=iem.name+' / '+rigName()+(w.base_target_id==='DEMO'?' · Rujukan DEMO':'')
 render()
}
function tab(on){
 if(!iem)return
 clearTimeout(timeout);stop();sweep.stop();history.reset();testing=on;bypass=false
 target.close();$('target').hidden=true;pressed($('targetTab'),false)
 $('history').hidden=$('sweep').hidden=true
 pressed($('historyTab'),false);pressed($('sweepTab'),false)
 $('gear').hidden=on
 $('test').hidden=$('saveBox').hidden=!on
 pressed($('home'),!on);pressed($('start'),on)
 $('plot').classList.remove('big');$('enlarge').textContent='Besarkan graf'
 zone=null;inspect=null
 if(!on)bind()
 render();window.scrollTo(0,0)
}
function extra(id){
 if(!iem)return
 tab(false)
 $('gear').hidden=$('plot').hidden=true
 $(id).hidden=false;pressed($('home'),false);pressed($(id+'Tab'),true)
 if(id==='history')history.open()
 else if(id==='target')target.open()
 else sweep.open()
}
$('targetTab').onclick=()=>extra('target')
$('historyTab').onclick=()=>extra('history')
$('sweepTab').onclick=()=>extra('sweep')
$('home').onclick=()=>tab(false)
$('start').onclick=()=>tab(true)
$('rig').onchange=()=>{
 if(!confirm('Buka ruang ujian berasingan untuk alat ukur ini? Data semasa kekal tersimpan.')){$('rig').value=w.rig_type;return}
 w=swapRig(w,$('rig').value)
 for(const id of ['left','right','reference','name'])$(id).value=''
 bind();save()
}
$('mode').onclick=()=>{
 s.normalization_mode=s.normalization_mode==='point'?'range_4oct':'point'
 s.normalization_center_hz=1000;bind();save()
}
$('center').onchange=()=>{s.normalization_center_hz=+$('center').value;bind();save()}
function changeBase(id,base){
 if(w.iems.some(i=>i.draft.question))return failure(Error('Selesaikan atau batalkan kuiz dahulu sebelum menukar rujukan.'))
 if(!confirm('Gunakan rujukan ini untuk '+rigName()+'? Sesi tersimpan kekal. Pelarasan draf sedia ada akan ditambah pada rujukan baharu.'))return
 switchReference(w,id,base);bind();save()
}
$('jm1').onclick=()=>{
 const ref=reference(w.rig_type,'jm1')
 changeBase(ref.id,ref.base)
}
$('builtin').onclick=()=>{
 const ref=reference(w.rig_type)
 changeBase(ref.id,ref.base)
}
$('reference').onchange=async()=>{
 const file=$('reference').files[0]
 if(!file)return
 try{
  checkRig(file)
  const owner=w,y=parse(await file.text())
  if(owner!==w)return
  changeBase('custom',y)
 }catch(e){failure(e)}
 $('reference').value=''
}
$('import').onclick=async()=>{
 try{
  const files=[...$('left').files,...$('right').files],name=$('name').value.trim()
  if(!name||!$('left').files.length||files.length>2)throw Error('Masukkan nama dan satu atau dua fail ukuran.')
  if($('fixture').value!==w.rig_type)throw Error('Alat ukur berbeza. Gunakan fail '+rigName()+'.')
  if(w.iems.some(i=>sameModel(i.name,name)))throw Error('Nama sudah ada. Pilih IEM itu untuk menguji semula.')
  files.forEach(checkRig)
  if($('left').files.length===2){
   const ear=f=>f.name.match(/(?:^|[\s_.-])(left|right|l|r)(?=[\s_.-]|$)/i)?.[1][0].toLowerCase()
   if(!ear(files[0])||!ear(files[1])||ear(files[0])===ear(files[1]))throw Error('Pilih fail kiri dan kanan secara berasingan.')
   if(ear(files[0])==='r')files.reverse()
  }
  $('import').disabled=true
  const owner=w
  const fr=pair(...await Promise.all(files.map(async f=>parse(await f.text()))))
  if(owner!==w)return
  const i=device(name,fr,w.rig_type)
  i.role=$('purpose').value
  w.current=i.id;w.iems.push(i)
  $('left').value=$('right').value=$('name').value='';$('add').open=false
  bind();save()
  notice(fr.channel_imbalance_warn?'Kiri dan kanan berbeza lebih 3 dB antara 100 Hz dan 6 kHz. Semak ukuran.':'IEM ditambah.')
 }catch(e){failure(e)}finally{$('import').disabled=false}
}
function download(){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(w)],{type:'application/json'}))
 a.download='Tala-'+Date.now()+'.json';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
$('backup').onclick=download
$('restore').onchange=async()=>{
 try{
  const file=$('restore').files[0]
  if(!file)return
  const next=JSON.parse(await file.text())
  if(!valid(next))throw Error('Sandaran Tala tidak sah. Tiada perubahan.')
  if(!confirm('Muat turun salinan semasa dan gantikan dengan sandaran ini?'))return
  prepareWorkspace(next)
  download();await persist(next);w=next;bind();notice('Sandaran dipulihkan.')
 }catch(e){failure(e)}finally{$('restore').value=''}
}
$('verify').onclick=async()=>{
 $('checks').textContent=check()+' semakan lulus'
 try{$('checks').textContent+=' · Sasaran '+await targetChecks()}
 catch{failure(Error('Semakan sasaran gagal.'))}
}

function filters(v){
 return [...baseline,...macros(v,d.local_offsets),...(d.manual?[d.manual]:[]),...(bypass?[]:cuts(d))]
}
function clipUI(){
 const info=audio.songInfo()
 $('clipTools').hidden=!info||$('kind').value!=='song'
 if(!info)return
 $('from').value=info.start;$('to').value=info.end
 $('clipState').textContent=info.start.toFixed(1)+' – '+info.end.toFixed(1)+' s · '+info.duration.toFixed(1)+' s'
 $('restart').checked=!!s.restartAB
}
function setClip(full){
 stop();heard.clear()
 try{
  const info=audio.songInfo()
  d.clip=audio.selectClip(full?0:+$('from').value,full?info.duration:+$('to').value)
  save();clipUI();refresh()
 }catch(e){failure(e)}
}
$('restart').onchange=()=>{s.restartAB=$('restart').checked;save()}
$('fullSong').onclick=()=>setClip(true)
$('autoExcerpt').onclick=()=>{
 stop();heard.clear()
 try{d.clip=audio.suggestClip();save();clipUI();refresh()}
 catch(e){failure(e)}
}
$('useClip').onclick=()=>setClip(false)
function stop(){
 audio.stop();$('play').textContent='Main';pressed($('a'),false);pressed($('b'),false)
}
async function play(){
 try{
  await audio.play($('kind').value)
  if(!audio.playing())return
  hint();baseline=align(iem,w.base,s,audio.rate())
  $('play').textContent='Jeda'
  refresh()
 }catch(e){stop();$('sounds').open=true;failure(e)}
}
$('play').onclick=()=>audio.playing()?stop():play()
$('kind').onchange=()=>{stop();heard.clear();render()}
$('song').onchange=async()=>{
 const file=$('song').files[0]
 if(!file)return
 stop();$('play').disabled=true
 try{
  await audio.unlock()
  if(await audio.load(file,d.clip)){
   d.clip=audio.songInfo();save()
   $('kind').value='song';$('kind').lastElementChild.textContent=file.name
   heard.clear();render()
  }
 }catch{failure(Error('Lagu tidak dapat dibaca.'))}finally{$('play').disabled=false}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
window.addEventListener('pagehide',stop)
function refresh(){
 if(!$('history').hidden||!$('sweep').hidden||!$('target').hidden)return
 pressed($('a'),side===0&&audio.playing())
 pressed($('b'),side===1&&audio.playing())
 if(audio.playing()){
  const opts=quiz?[quiz.a,quiz.b].map(x=>filters({...d.sliders,[quiz.axis]:x})):[filters(d.sliders)]
  const pre=audio.listen(opts,quiz?side:0,zone)
  $('level').textContent='Pelarasan aras '+pre.toFixed(1)+' dB'
  if(quiz){
   const current=quiz,i=side
   audio.heard(()=>{
    if(quiz!==current)return
    heard.add(i);votes()
   })
  }
 }
 votes();draw()
}
function votes(){
 for(const id of ['winA','tie','winB'])$(id).disabled=heard.size<2
 ;['a','b'].forEach((id,i)=>$(id).textContent=(heard.has(i)?'✓ ':'Dengar ')+id.toUpperCase())
}
async function ask(){
 const n=d.quiz_matches.length
 if(n===10+(d.extra?.length||0)){
  d.sliders=suggest(d.quiz_matches,d.start)
  d.completed=true;quiz=null
 }else quiz=question(d.quiz_matches,d.start,d.extra)
 d.question=quiz;side=0;heard.clear()
 stop()
 $('quiz').inert=true
 $('begin').disabled=true
 notice('Menyimpan pilihan…')
 try{
  await persist(w)
  notice('Pilihan disimpan.')
 }catch(e){failure(e)}
 finally{
  $('quiz').inert=false
  $('begin').disabled=false
  render()
 }
}
$('refine').onclick=()=>{
 d.extra=uncertain(d.quiz_matches);d.completed=false;zone=null;ask()
}
$('begin').onclick=()=>{
 if(d.quiz_matches.length&&!confirm('Mulakan kuiz baharu? Simpan ujian dahulu jika mahu kekalkan jawapan yang belum disimpan.'))return
 d.extra=[];d.start={...d.sliders};d.quiz_matches=[];d.bradley_terry_scores={};d.completed=false
 zone=null;ask()
}
$('cancel').onclick=()=>{stop();quiz=d.question=null;side=0;render();save()}
;['a','b'].forEach((id,i)=>$(id).onclick=()=>{
 side=i
 if(audio.playing()&&!(s.restartAB&&$('kind').value==='song'))refresh()
 else play()
})
for(const [id,winner] of [['winA','a'],['winB','b'],['tie','same']])$(id).onclick=()=>{
 if(!quiz||heard.size<2)return
 d.quiz_matches.push({...quiz,winner})
 d.bradley_terry_scores=scores(d.quiz_matches);ask()
}
function slider(parent,obj,key,label,min,max){
 const line=document.createElement('div')
 line.innerHTML='<label></label><div class="row"><button class="step">−</button><input type="range"><button class="step">+</button></div>'
 const input=line.querySelector('input'),caption=line.firstChild
 Object.assign(input,{min,max,step:'any',value:obj[key]||0})
 input.setAttribute('aria-label',label)
 function show(){caption.textContent=label+'　'+Number(input.value).toFixed(2)+(key==='tilt'?' dB/oktaf':' dB')}
 input.oninput=()=>{obj[key]=+input.value;show();refresh()}
 input.onchange=save
 line.querySelectorAll('button').forEach((b,i)=>{
  b.setAttribute('aria-label',(i?'Tambah ':'Kurangkan ')+label)
  b.onclick=()=>{
   const step={coarse:2,normal:.5,fine:.1}[s.precision_tier]
   input.value=(+input.value+(i?step:-step)).toFixed(2)
   input.oninput();save();navigator.vibrate?.(10)
  }
 })
 show();parent.append(line)
}
$('zeroTone').onclick=()=>{
 d.sliders.tilt=0;d.sliders.bass=0;d.local_offsets.bass=0
 render();save()
}
$('precision').onchange=()=>{s.precision_tier=$('precision').value;save()}
function render(){
 polish();clipUI()
 const extra=d.completed&&d.quiz_matches.length===10&&d.start?uncertain(d.quiz_matches):[]
 $('refine').hidden=!extra.length||!!quiz
 $('refine').textContent='Perhalus · '+extra.length+' pilihan tambahan'
 $('confirmSound').hidden=!!quiz||iem.is_demo||iem.role==='apply'
 $('evidence').textContent=$('confirmSound').hidden?'IEM ini tidak menyumbang kepada sasaran.':'Sahkan pilihan keseluruhan tanpa potongan sweep. Draf boleh disambung melalui Sejarah.'
 $('sounds').open=!quiz
 $('soundTitle').textContent=quiz?$('kind').selectedOptions[0].textContent:'Sumber bunyi'
 $('quiz').hidden=!quiz
 $('begin').hidden=$('tune').hidden=$('save').hidden=!!quiz
 $('progress').textContent=quiz?'Pilihan '+(d.quiz_matches.length+1)+' / '+(10+(d.extra?.length||0)):d.completed?'Titik mula dicadangkan daripada '+d.quiz_matches.length+' pilihan kamu':'Kuiz A/B mula pantas'
 $('plot').hidden=testing&&!!quiz
 $('tools').hidden=!testing
 $('sliders').replaceChildren();$('local').replaceChildren();$('region').replaceChildren()
 for(const [key,label,lo,hi] of axes){
  slider($('sliders'),d.sliders,key,label,lo,hi)
  if(key!=='tilt')slider($('local'),d.local_offsets,key,label,-2,2)
 }
 if(d.manual){
  slider($('region'),d.manual,'gain','Zon '+Math.round(d.manual.freq)+' Hz',-6,6)
  const remove=document.createElement('button')
  remove.textContent='Buang penapis';remove.onclick=()=>{delete d.manual;render();save()}
  $('region').append(remove)
 }
 refresh()
}
$('save').onclick=()=>saveTake(null)
$('confirmSound').onclick=async()=>{
 stop();clearTimeout(timeout);zone=null
 const owner=d
 try{
  await audio.unlock()
  if(owner!==d||!testing||quiz)return
  baseline=align(iem,w.base,s,audio.rate())
  const kind=$('kind').value
  if(kind==='song'&&!audio.songInfo())throw Error('Pilih lagu dahulu.')
  const candidate=[...baseline,...macros(d.sliders,d.local_offsets),...(d.manual?[d.manual]:[])]
  const same=equivalent(candidate,baseline,audio.rate())
  const rows=await blind([candidate,[],baseline],plan(same),'Semak pilihan',kind,s.restartAB)
  if(!rows||owner!==d)return
  if(!passed(rows)){
   const msg=rows.filter(r=>r.label==='control'&&r.answer!==2).length===2?
    'Pilihan bunyi sama bercanggah. Cuba lagi selepas berehat.':'Pilihan akhir belum konsisten. Semak pelarasan atau simpan draf.'
   $('evidence').textContent=msg;notice(msg);return
  }
  await saveTake({version:'3.1',rows,kind,referenceSame:same})
 }catch(e){failure(e)}
}
async function saveTake(validation){
 stop()
 const previous=iem.sessions.filter(t=>t.branch_name===d.branch_name).at(-1)
 const take={...structuredClone(d),session_id:crypto.randomUUID(),parent_session_id:d.parent_session_id||previous?.session_id||null,
  timestamp:new Date().toISOString(),include_in_target:d.branch_name===iem.active_branch,pinned:false,
  settings:{...s},base_target_id:w.base_target_id,base:w.base.slice(),alignment:baseline}
 take.sample_rate=audio.rate()
 take.validation=validation
 if($('kind').value==='song')take.clip=audio.songInfo()
 else delete take.clip
 const choice=verified(take)?await previewTake(w,iem,take):'only'
 if(choice==='cancel')return
 const oldBranch=iem.active_branch,oldVersion=w.active_target_version,oldLength=w.target_versions.length
 if(!iem.is_demo){
  take.include_in_target=choice==='merge'
  if(take.include_in_target){
   iem.active_branch=take.branch_name
   take.pinned=iem.aggregation_mode==='pinned'
  }
 }
 const oldDraft=structuredClone(d)
 const oldCandidates=w.personal_resonance_candidates
 iem.sessions.push(take)
 if(choice==='merge')commitTarget(w,aggregate(w))
 w.personal_resonance_candidates=candidates(w)
 d.parent_session_id=take.session_id
 d.checked=[];d.sweep_peaks=[]
 $('save').disabled=true;document.body.inert=true
 try{await persist(w);notice((validation?'Ujian disahkan · ':'Draf disimpan · ')+iem.name);tab(false)}
 catch(e){iem.active_branch=oldBranch;w.target_versions.length=oldLength;w.active_target_version=oldVersion;iem.sessions.pop();w.personal_resonance_candidates=oldCandidates;iem.draft=d=oldDraft;failure(e)}finally{document.body.inert=false;$('save').disabled=false}
}

const canvas=$('graph'),g=canvas.getContext('2d')
const hz=u=>20*1000**u
function draw(){
 if(!iem||!canvas.clientWidth)return
 const width=canvas.clientWidth,height=canvas.clientHeight,r=devicePixelRatio||1
 canvas.width=width*r;canvas.height=height*r;g.scale(r,r)
 const raw=normalize(iem.fr_curve.raw_db,s)
 const bank=filters(d.sliders)
 const ears=['L','R'].map(side=>bank.filter(p=>!p.channel||p.channel==='both'||p.channel===side))
 const wet=normalize(grid.map((f,i)=>raw[i]+ears.reduce((sum,list)=>sum+PEQEngine.evalFiltersDb(f,list,audio.rate())/2,0)),s)
 const max=Math.ceil(Math.max(10,...raw.map(Math.abs),...wet.map(Math.abs))/5)*5
 const x=f=>width*Math.log(f/20)/Math.log(1000),y=db=>10+(height-40)*(.5-db/(2*max))
 g.fillStyle='#69492845';g.fillRect(x(4000),0,width-x(4000),height-24)
 g.font='12px system-ui'
 for(const f of [20,100,1000,10000,20000]){
  g.fillStyle='#2e4750';g.fillRect(x(f),0,1,height-24)
  g.fillStyle='#aec6c8';g.fillText(f>=1000?f/1000+'k':f,Math.min(width-25,x(f)),height-6)
 }
 for(const db of [-max,0,max]){
  g.fillStyle='#37515c';g.fillRect(0,y(db),width,1)
  g.fillStyle='#aec6c8';g.fillText(db,2,y(db)-1)
 }
 if(zone){g.fillStyle='#82eace30';g.fillRect(x(zone[0]),0,x(zone[1])-x(zone[0]),height-24)}
 for(const [data,color] of [[raw,'#9eacbd'],[wet,'#83edd0']]){
  g.beginPath();g.lineWidth=2;g.strokeStyle=color
  grid.forEach((f,i)=>g.lineTo(x(f),y(data[i])));g.stroke()
 }
 if(inspect){
  g.fillStyle='#fff';g.fillRect(x(inspect),0,1,height-24);g.fillRect(0,y(at(wet,inspect)),width,1)
 }
 $('caption').textContent=iem.name+' · '+(w.base_target_id==='DEMO'?'DEMO':'Anggaran')
 $('read').textContent=zone?zone.map(Math.round).join(' – ')+' Hz':inspect?Math.round(inspect)+' Hz · '+at(wet,inspect).toFixed(1)+' dB':'Kelabu · asal　Hijau · anggaran'
 $('clear').hidden=$('manual').hidden=!zone
}
let drag,timeout
const position=e=>hz(clamp((e.clientX-canvas.getBoundingClientRect().left)/canvas.clientWidth,0,1))
canvas.onpointerdown=e=>{
 if(!e.isPrimary)return
 canvas.setPointerCapture(e.pointerId)
 drag={first:position(e),hold:false}
 if(testing)drag.timer=setTimeout(()=>{drag.hold=true;navigator.vibrate?.(10)},350)
}
canvas.onpointermove=e=>{
 if(!drag?.hold)return
 const f=position(e)
 if(Math.abs(Math.log2(f/drag.first))<1/48)return
 zone=[drag.first,f].sort((a,b)=>a-b);inspect=null;drag.moved=true;draw()
}
function clear(){clearTimeout(timeout);zone=null;refresh()}
canvas.onpointerup=e=>{
 if(!drag)return
 clearTimeout(drag.timer)
 if(drag.moved){
  if(audio.playing())refresh()
  else play()
  clearTimeout(timeout);timeout=setTimeout(clear,8000)
 }else{inspect=position(e);clear()}
 drag=null
}
canvas.onpointercancel=()=>{clearTimeout(drag?.timer);drag=null;clear()}
$('clear').onclick=clear
$('manual').onclick=()=>{
 if(!zone)return
 const [lo,hi]=zone,freq=Math.sqrt(lo*hi)
 d.manual={type:'peaking',freq,q:clamp(freq/(hi-lo),.5,6),gain:0}
 clear();render();save()
}
$('enlarge').onclick=()=>{
 const big=$('plot').classList.toggle('big')
 $('enlarge').textContent=big?'Kecilkan graf':'Besarkan graf';draw()
}
new ResizeObserver(draw).observe(canvas)
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>notice('Sokongan luar talian belum tersedia.'))
try{
 w=prepareWorkspace(await open(),true);await persist(w);$('work').hidden=false;bind();tab(false)
 notice('Data disimpan pada peranti ini.')
}catch(e){failure(e)}
