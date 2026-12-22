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
// Verified against https://github.com/jaakkopasanen/AutoEq/blob/master/results/oratory1990/over-ear/Sennheiser%20HD%20600/Sennheiser%20HD%20600%20GraphicEQ.txt
// Git blob adad6a1f743253a18a662ea765ea2c5a25dc9117. Keep the user-import gate and validate every frequency.
const graphicHz=[20,21,22,23,24,26,27,29,30,32,34,36,38,40,43,45,48,50,53,56,59,63,66,70,74,78,83,87,92,97,103,109,115,121,128,136,143,151,160,169,178,188,199,210,222,235,248,262,277,292,309,326,345,364,385,406,429,453,479,506,534,565,596,630,665,703,743,784,829,875,924,977,1032,1090,1151,1216,1284,1357,1433,1514,1599,1689,1784,1885,1991,2103,2221,2347,2479,2618,2766,2921,3086,3260,3443,3637,3842,4058,4287,4528,4783,5052,5337,5637,5955,6290,6644,7018,7414,7831,8272,8738,9230,9749,10298,10878,11490,12137,12821,13543,14305,15110,15961,16860,17809,18812,19871]
export const matchesGraphicEQ=x=>validGrid(x)&&x.every((f,i)=>f===graphicHz[i])
export function extract(text){
 const line=text.split(/\r?\n/).find(l=>/^\s*GraphicEQ:/i.test(l))
 const x=line?.split(':').slice(1).join(':').trim().replace(/;$/,'').split(';').map(pair=>{
  const p=pair.trim().split(/\s+/).map(Number)
  return p.length===2&&p.every(Number.isFinite)?p[0]:NaN
 })
 if(!matchesGraphicEQ(x))throw Error('Frekuensi contoh tidak sepadan dengan 127 titik AutoEq.')
 return x
}
export function wavelet(bank,sr,x){
 if(!matchesGraphicEQ(x)||stereo(bank))throw Error('Perlu contoh Wavelet dan tetapan dua belah yang sama.')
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
