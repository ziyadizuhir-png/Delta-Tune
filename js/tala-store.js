import {builtins} from './tala-iems.js'
import {reference} from './tala-reference.js'
import {validGrid} from './tala-export.js'
import {axes,grid,initial,pair} from './tala-core.js'
export function device(name,fr_curve,rig,demo=false){
 return {id:crypto.randomUUID(),name,source_rig:rig,is_demo:demo,fr_curve,
  active_branch:'utama',aggregation_mode:'median_selected',sessions:[],polish_filters:[],
  draft:{sliders:{...initial},local_offsets:{},quiz_matches:[],bradley_terry_scores:{}}}
}
const modelName=name=>name.toLowerCase().replace(/[\s._-]+/g,'')
export function sameModel(a,b){
 const key=modelName(a)
 return key!==''?key===modelName(b):a.trim()===b.trim()
}
function factoryIems(){
 return builtins.map(({name,key,raw})=>({...device(name,pair(raw.slice()),'bk_5128'),builtin:key}))
}
export function fresh(rig='bk_5128'){
 // Only the three practice IEMs are synthetic.
 const bell=(f,c,w)=>Math.exp(-.5*(Math.log2(f/c)/w)**2)
 const {id,base}=reference(rig)
 const iems=rig==='bk_5128'?factoryIems():['A','B','C'].map((name,i)=>device('DEMO · '+name,pair(grid.map((f,j)=>
   base[j]+[5,2,0][i]*bell(f,70,1.6)+[0,-3,3][i]*bell(f,2600,1)+[2,3,-2][i]*bell(f,7800,.4))),rig,true))
 return {schema_version:'3.0',catalog_version:1,rig_type:rig,base_target_id:id,base,iems,current:iems[0].id,
  settings:{normalization_mode:'range_4oct',normalization_center_hz:1000,precision_tier:'normal',
   max_gain_db:6,default_tilt_db_oct:0,huber_delta_db:1.5,smoothing_mode:'variable',sample_rate_pref:48000,sweep_max_dbfs:-6},
  target_versions:[],active_target_version:null,personal_resonance_candidates:[]}
}
// Do not rebase a quiz, saved take, or user-adjusted draft on startup.
function untouched(i){
 const d=i.draft
 return !i.sessions.length&&!d.question&&!d.quiz_matches.length&&!d.manual&&!d.sweep_peaks?.length&&
  !d.checked?.length&&!Object.values(d.context||{}).some(Boolean)&&!Object.values(d.local_offsets).some(Boolean)&&
  Object.entries(d.sliders).every(([key,value])=>value===(key==='tilt'?-.8:0))
}
export function switchReference(w,id,base){
 const legacy=w.settings.default_tilt_db_oct===-.8
 w.base_target_id=id;w.base=base
 w.settings.default_tilt_db_oct=0
 if(legacy)for(const i of w.iems)if(untouched(i))i.draft.sliders.tilt=0
}
export function upgradeEmptyDemo(w){
 if(w.base_target_id==='DEMO'&&w.settings.default_tilt_db_oct===-.8&&!w.target_versions?.length&&w.iems.every(untouched)){
  const ref=reference(w.rig_type)
  switchReference(w,ref.id,ref.base)
 }
}
function unused(i){
 const d=i.draft
 return !i.sessions.length&&!d.question&&!d.quiz_matches.length&&!d.manual&&!d.sweep_peaks?.length&&
  !d.checked?.length&&!Object.values(d.context||{}).some(Boolean)&&!Object.values(d.local_offsets).some(Boolean)&&
  !Object.values(d.sliders).some(Boolean)
}
// Keep imported measurements, current work and frozen versions. Never mix rigs.
export function prepareWorkspace(w,firstOpen=false){
 w.target_versions??=[];w.active_target_version??=null
 upgradeEmptyDemo(w)
 const blank=!w.catalog_version&&w.iems.every(i=>i.is_demo&&unused(i))&&!w.target_versions.length&&
  w.base_target_id===reference(w.rig_type,'jm1').id
 if(blank){
  if(firstOpen&&!w.otherRig)w.rig_type='bk_5128'
  const ref=reference(w.rig_type)
  switchReference(w,ref.id,ref.base)
  if(w.rig_type==='bk_5128'){w.iems=factoryIems();w.current=w.iems[0].id}
 }
 if(w.rig_type==='bk_5128'){
  const missing=factoryIems().filter(i=>!w.iems.some(x=>x.builtin===i.builtin||sameModel(x.name,i.name)))
  w.iems.unshift(...missing)
  if(missing.length&&w.iems.find(i=>i.id===w.current)?.is_demo&&w.iems.every(unused))w.current=missing[0].id
 }
 w.catalog_version=1
 return w
}
export function swapRig(w,rig){
 if(w.rig_type===rig)return w
 const {otherRig,...previous}=w
 const next=otherRig||fresh(rig)
 if(next.rig_type!==rig)throw Error('Jenis alat ukur tidak sepadan.')
 return prepareWorkspace({...next,otherRig:previous})
}
const curve=a=>Array.isArray(a)&&a.length===grid.length&&a.every(x=>Number.isFinite(x)&&Math.abs(x)<1000)
function validQuiz(d){
 const profile=sliders=>axes.every(([k,,lo,hi])=>Number.isFinite(sliders?.[k])&&sliders[k]>=lo&&sliders[k]<=hi)
 const question=m=>{
  const axis=axes.find(([key])=>key===m?.axis)
  return axis&&['a','b'].every(k=>Number.isFinite(m[k])&&m[k]>=axis[2]&&m[k]<=axis[3]&&m[k+'_id']===m.axis+':'+m[k])
 }
 return Array.isArray(d?.quiz_matches)&&d.quiz_matches.length<=14&&profile(d.sliders)
  &&d.quiz_matches.every(m=>question(m)&&['a','b','same'].includes(m.winner))
  &&(d.extra==null||Array.isArray(d.extra)&&d.extra.length<=4&&d.extra.every(k=>axes.some(a=>a[0]===k)))
  &&(!d.question||(question(d.question)&&profile(d.start)&&d.quiz_matches.length<10+(d.extra?.length||0)))
}
function safeTake(t){
 const filter=f=>['lowshelf','highshelf','peaking'].includes(f?.type)&&Number.isFinite(f.freq)&&f.freq>=10&&f.freq<=20000
  &&Number.isFinite(f.gain)&&Math.abs(f.gain)<=12&&Number.isFinite(f.q)&&f.q>0&&f.q<=100
 return validQuiz(t)&&(t.sample_rate==null||Number.isFinite(t.sample_rate)&&t.sample_rate>=8000&&t.sample_rate<=384000)&&t.local_offsets&&Object.values(t.local_offsets).every(x=>Number.isFinite(x)&&Math.abs(x)<=2)
  &&(!t.manual||filter(t.manual))&&(!t.alignment||(Array.isArray(t.alignment)&&t.alignment.length<=10&&t.alignment.every(filter)))
  &&(!t.checked||(Array.isArray(t.checked)&&t.checked.every(x=>['both','L','R'].includes(x))))
  &&(!t.context||Object.values(t.context).every(x=>typeof x==='string'))
  &&(t.sweep_peaks===undefined||Array.isArray(t.sweep_peaks)&&t.sweep_peaks.every(p=>
    ['L','R','both'].includes(p.channel)&&typeof p.eartip==='string'&&Number.isFinite(p.fc_hz)
    &&20<=p.f1_hz&&p.f1_hz<p.fc_hz&&p.fc_hz<p.f2_hz&&p.f2_hz<=20000
    &&Number.isFinite(p.q)&&p.q>0&&p.q<=100&&Number.isFinite(p.gain_db)&&p.gain_db>=-6&&p.gain_db<=0))
}
function validTargets(w){
 const versions=w.target_versions??[]
 if(!Array.isArray(versions)||new Set(versions.map(t=>t.version)).size!==versions.length)return false
 if(w.active_target_version!=null&&!versions.some(t=>t.version===w.active_target_version))return false
 if(w.waveGrid&&!validGrid(w.waveGrid))return false
 if(w.powerCodes&&![w.powerCodes.types,w.powerCodes.channels].every(a=>Array.isArray(a)&&a.every(Number.isInteger)))return false
 return versions.every(t=>Number.isInteger(t.iem_count)&&t.iem_count>0&&curve(t.target_db)&&curve(t.offset_db)
  &&(t.iem_count===1||curve(t.bounds_low_db)&&curve(t.bounds_high_db))
  &&Array.isArray(t.names)&&t.names.length===t.iem_count&&t.distances?.length===t.iem_count&&t.distances.every(Number.isFinite)
  &&(!t.repeat||Array.isArray(t.repeat)&&t.repeat.every(x=>x==null||Number.isFinite(x)))
  &&[630,1000].includes(t.settings?.normalization_center_hz)&&['range_4oct','point'].includes(t.settings.normalization_mode))
}
export function valid(w){
 return w?.schema_version==='3.0'&&validTargets(w)
  &&(w.otherRig==null||w.otherRig.otherRig==null&&w.otherRig.rig_type!==w.rig_type&&valid(w.otherRig))&&['iec_711_clone','bk_5128'].includes(w.rig_type)&&curve(w.base)
  &&['range_4oct','point'].includes(w.settings?.normalization_mode)&&[630,1000].includes(w.settings.normalization_center_hz)
  &&['coarse','normal','fine'].includes(w.settings.precision_tier)
  &&Array.isArray(w.iems)&&w.iems.some(i=>i.id===w.current)&&new Set(w.iems.map(i=>i.id)).size===w.iems.length
  &&new Set(w.iems.map(i=>String(i.name).trim().toLowerCase())).size===w.iems.length
  &&w.iems.every(i=>i.source_rig===w.rig_type&&typeof i.name==='string'&&typeof i.is_demo==='boolean'
   &&(!i.role||['apply','learn'].includes(i.role))&&curve(i.fr_curve?.raw_db)
   &&[i.fr_curve.left_db,i.fr_curve.right_db].every(c=>c==null||curve(c))
   &&i.fr_curve.freqs?.every((x,j)=>x===grid[j])&&i.fr_curve.freqs.length===grid.length
   &&Array.isArray(i.sessions)&&i.sessions.every(t=>safeTake(t)&&Array.isArray(t.alignment)&&Array.isArray(t.sweep_peaks))&&safeTake(i.draft)
   &&axes.every(([key,,lo,hi])=>{
    const v=i.draft.sliders?.[key],o=i.draft.local_offsets?.[key]??0
    return Number.isFinite(v)&&v>=lo&&v<=hi&&Number.isFinite(o)&&Math.abs(o)<=2
   })&&i.draft.local_offsets&&(!i.draft.manual||['gain','freq','q'].every(k=>Number.isFinite(i.draft.manual[k])
     &&Math.abs(i.draft.manual.gain)<=6&&i.draft.manual.freq>=20&&i.draft.manual.freq<=20000&&i.draft.manual.q>0&&i.draft.manual.q<=6&&i.draft.manual.type==='peaking')))
}
let db,revision=0,queue=Promise.resolve()
export async function open(){
 db=await new Promise((resolve,reject)=>{
  const r=indexedDB.open('tala-target',1)
  r.onupgradeneeded=()=>r.result.createObjectStore('space')
  r.onsuccess=()=>resolve(r.result)
  r.onerror=()=>reject(r.error)
 })
 const row=await new Promise((resolve,reject)=>{
  const r=db.transaction('space').objectStore('space').get('active')
  r.onsuccess=()=>resolve(r.result)
  r.onerror=()=>reject(r.error)
 })
 if(!row)return fresh()
 if(!valid(row.data))throw Error('Ruang kerja tidak sah. Data asal dikekalkan.')
 revision=row.revision
 return row.data
}
export function persist(w){
 const data=structuredClone(w)
 queue=queue.catch(()=>{}).then(()=>new Promise((resolve,reject)=>{
  const tx=db.transaction('space','readwrite'),store=tx.objectStore('space')
  const r=store.get('active')
  let conflict=false
  r.onsuccess=()=>{
   if((r.result?.revision??0)!==revision){conflict=true;tx.abort();return}
   store.put({revision:revision+1,data},'active')
  }
  tx.oncomplete=()=>{revision++;resolve()}
  tx.onabort=()=>reject(Error(conflict?'Tab lain telah menyimpan perubahan. Sandarkan tab ini dan muat semula.':'Gagal menyimpan. Muat turun sandaran.'))
 }))
 return queue
}
