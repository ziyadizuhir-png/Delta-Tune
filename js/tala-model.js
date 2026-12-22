import {verified} from './tala-validation.js'
import {grid,at,normalize,macros} from './tala-core.js'

const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
const median=a=>{
 a.sort((x,y)=>x-y)
 return (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2
}
export const included=(i,t)=>i.selection?.[t.session_id]?.include??t.include_in_target
export const pinned=(i,t)=>i.selection?.[t.session_id]?.pin??t.pinned
export const active=w=>w.target_versions.find(t=>t.version===w.active_target_version)
export function selected(i){
 if(i.is_demo||i.role==='apply')return []
 const all=i.sessions.filter(t=>verified(t)&&t.branch_name===i.active_branch&&included(i,t))
 if(i.aggregation_mode==='latest')return all.slice(-1)
 if(i.aggregation_mode==='pinned')return all.filter(t=>pinned(i,t)).slice(-1)
 return all
}
// Local resonance notches stay with the ear and eartip, never in the target.
function curve(i,t,s){
 const filters=[...t.alignment,...macros(t.sliders,t.local_offsets),...(t.manual?[t.manual]:[])]
 return normalize(grid.map((f,j)=>i.fr_curve.raw_db[j]+PEQEngine.evalFiltersDb(f,filters,t.sample_rate||48000)),s)
}
export function aggregate(w){
 const s=w.settings,rows=[],ids=[],names=[],repeat=[]
 for(const i of w.iems){
  const takes=selected(i)
  if(!takes.length)continue
  const curves=takes.map(t=>curve(i,t,s))
  rows.push(normalize(grid.map((_,j)=>median(curves.map(y=>y[j]))),s))
  // Dispersion is descriptive, never an extra weight or a percentage score.
  const rep=rows.at(-1)
  repeat.push(curves.length<2?null:Math.sqrt(mean(curves.map(y=>mean(y.map((v,j)=>(v-rep[j])**2))))))
  for(const t of takes)ids.push(t.session_id)
  names.push(i.name)
 }
 const n=rows.length
 if(!n)return null
 const target=normalize(grid.map((_,j)=>mean(rows.map(r=>r[j]))),s)
 const bound=fn=>n<2?null:grid.map((_,j)=>rows.reduce((v,r)=>fn(v,r[j]),rows[0][j]))
 const base=normalize(w.base,s)
 const distances=rows.map(r=>Math.sqrt(mean(r.map((x,j)=>(x-target[j])**2))))
 return {iem_count:n,validation_version:'3.1',status:n===1?'draft':'verified',source_session_ids:ids,freqs:grid,target_db:target,
  bounds_low_db:bound(Math.min),bounds_high_db:bound(Math.max),offset_db:target.map((x,j)=>x-base[j]),
  settings:{...s},names,distances,repeat,base_target_id:w.base_target_id}
}
export function nextVersion(w,t){
 const major=t.iem_count>=2
 const count=w.target_versions.filter(x=>(x.iem_count>=2)===major).length
 return major?'v1.'+count:'v0.'+(count+1)
}
export function commitTarget(w,t){
 const v={...t,version:nextVersion(w,t),created_at:new Date().toISOString()}
 w.target_versions.push(v);w.active_target_version=v.version
 return v
}
export function difference(old,t){
 if(!old)return 'Sasaran pertama'
 const before=normalize(old.target_db,t.settings)
 return [105,3000,8000].map((f,i)=>{
  const change=at(t.target_db,f)-at(before,f)
  return ['Bas','Suara 3 kHz','Nada tinggi'][i]+' '+(change>0?'+':'')+change.toFixed(2)+' dB'
 }).join(' · ')
}
