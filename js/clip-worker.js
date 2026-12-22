// One job per worker. The main thread retains the original AudioBuffer.
importScripts('dsp.js','auto-clip.js');
async function loadFFT(){
  try {
    importScripts('fft-binary.js');
    const bytes=Uint8Array.from(atob(fftBinary),c=>c.charCodeAt(0));
    const {instance}=await WebAssembly.instantiate(bytes);
    const {memory,fft}=instance.exports;
    return n=>{
      if(![8192,16384,32768].includes(n))throw Error('Unsupported FFT size');
      const {bitRev,cos,sin}=getFftTables(n);
      const mem=memory.buffer;
      new Uint32Array(mem,262144,n).set(bitRev);
      new Float32Array(mem,393216,n/2).set(cos);
      new Float32Array(mem,458752,n/2).set(sin);
      return {re:new Float32Array(mem,0,n),im:new Float32Array(mem,131072,n),
              run:()=>fft(n*4)};
    };
  } catch { return null; }
}
self.onmessage=async ({data:buffer})=>{
  try {
    buffer.createFFT=await loadFFT();
    buffer.read=(start,count)=>new Promise(resolve=>{
      self.onmessage=({data})=>resolve(data);
      self.postMessage({type:'read',start,count});
    });
    const result=await analyzeClipsLocal(buffer,p=>self.postMessage({type:'progress',p}));
    self.postMessage({type:'done',result,backend:buffer.createFFT?'wasm':'worker-js'});
  } catch(e){ self.postMessage({type:'error',message:String(e)}); }
};
