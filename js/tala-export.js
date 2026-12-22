import {grid} from './tala-core.js'
export const types={peaking:'PK',lowshelf:'LSC',highshelf:'HSC'}
export const stereo=bank=>bank.some(f=>['L','R'].includes(f.channel))
export const ear=(bank,side)=>bank.filter(f=>!f.channel||f.channel==='both'||f.channel===side)
export function rounded(bank){
 return bank.map(f=>({...f,freq:Math.round(f.freq),gain:Math.round(f.gain*10)/10,q:Math.round(f.q*100)/100})).filter(f=>f.gain)
}
export function preamp(bank,sr){
 let peak=0
 const freq=Array.from({length:2048},(_,i)=>20*1000**(i/2047)).concat(bank.map(f=>f.freq))
 for(const side of ['L','R']){
  const list=ear(bank,side)
  for(const x of freq)if(x<sr/2)peak=Math.max(peak,PEQEngine.evalFiltersDb(x,list,sr))
 }
 return -Math.ceil(10*(peak+.5))/10
}
export const csv=t=>'frequency,raw\n'+grid.map((f,i)=>f.toFixed(4)+','+t.target_db[i].toFixed(6)).join('\n')
export function apo(bank,sr){
 const out=['Preamp: '+preamp(bank,sr).toFixed(1)+' dB']
 let n=0
 for(const side of stereo(bank)?['L','R']:['both']){
  if(side!=='both')out.push('Channel: '+side)
  for(const f of ear(bank,side))out.push('Filter '+(++n)+': ON '+types[f.type]+' Fc '+f.freq+' Hz Gain '+f.gain.toFixed(1)+' dB Q '+f.q.toFixed(2))
 }
 if(stereo(bank))out.push('Channel: all')
 return out.join('\n')
}
export const validGrid=x=>Array.isArray(x)&&x.length===127&&x[0]===20&&x[126]===19871&&x.every((f,i)=>Number.isInteger(f)&&(!i||f>x[i-1]))
export function extract(text){
 const line=text.split(/\r?\n/).find(l=>/^\s*GraphicEQ:/i.test(l))
 const x=line?.split(':').slice(1).join(':').trim().replace(/;$/,'').split(';').map(pair=>{
  const p=pair.trim().split(/\s+/).map(Number)
  return p.length===2&&p.every(Number.isFinite)?p[0]:NaN
 })
 if(!validGrid(x))throw Error('Perlu 127 titik menaik dari 20 hingga 19871 Hz.')
 return x
}
export function wavelet(bank,sr,x){
 if(!validGrid(x)||stereo(bank))throw Error('Perlu contoh Wavelet dan tetapan dua belah yang sama.')
 const values=x.map(f=>PEQEngine.evalFiltersDb(f,bank,sr)),peak=Math.max(...values)
 return 'GraphicEQ: '+x.map((f,i)=>f+' '+(values[i]-peak).toFixed(2)).join('; ')
}
export function sampleCodes(text){
 const preset=JSON.parse(text),p=Array.isArray(preset)?preset[0]:preset
 if(!p?.parametric||!Array.isArray(p.bands)||!p.bands.length||!p.bands.every(b=>Number.isInteger(b.type)&&Number.isInteger(b.channels)))throw Error('Perlu contoh pratetap parametrik Poweramp dengan kod jenis dan saluran.')
 return {types:[...new Set(p.bands.map(b=>b.type))],channels:[...new Set(p.bands.map(b=>b.channels))],array:Array.isArray(preset)}
}
export function poweramp(bank,sr,name,mapping,codes){
 const keys=[...new Set(bank.map(f=>types[f.type]))]
 if(!codes||stereo(bank)||!keys.length||!codes.channels.includes(mapping.channels)||keys.some(k=>!codes.types.includes(mapping[k]))||new Set(keys.map(k=>mapping[k])).size!==keys.length)throw Error('Sahkan kod daripada contoh Poweramp dahulu.')
 const preset={name,preamp:preamp(bank,sr),parametric:true,bands:bank.map(f=>({
  type:mapping[types[f.type]],channels:mapping.channels,frequency:f.freq,q:f.q,gain:f.gain
 }))}
 return JSON.stringify(codes.array?[preset]:preset,null,2)
}
