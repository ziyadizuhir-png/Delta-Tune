(() => {
 const panel=document.createElement('div');
 panel.id='pwaPanel';
 panel.innerHTML='<span role="status">Menyediakan akses luar talian…</span><button type="button" hidden>Pasang aplikasi</button>';
 document.getElementById('step-1').append(panel);
 const [status,btn]=panel.children;
 let promptEvent;
 window.addEventListener('beforeinstallprompt',event=>{
   event.preventDefault();
   promptEvent=event;
   btn.hidden=matchMedia('(display-mode: standalone)').matches;
 });
 btn.onclick=async()=>{
   const event=promptEvent;
   btn.hidden=true;
   promptEvent=null;
   if(event)await event.prompt();
 };
 window.addEventListener('appinstalled',()=>{btn.hidden=true;promptEvent=null});
 const show=text=>{status.textContent=text};
 if(!window.isSecureContext || !('serviceWorker' in navigator) || location.protocol==='file:'){
   show('Buka laman HTTPS untuk memasang DeltaTune.');
   return;
 }
 navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{
   function watch(){
     const worker=reg.installing;
     if(worker)worker.addEventListener('statechange',()=>{
       if(worker.state==='redundant'&&!reg.active)show('Cache gagal. Muat semula dengan internet.');
       if(worker.state==='installed'&&reg.active)show('Versi baharu tersedia. Selesai ujian, tutup semua tab DeltaTune dan buka semula.');
     });
   }
   watch();
   reg.addEventListener('updatefound',watch);
   return navigator.serviceWorker.ready;
 }).then(reg=>show(reg.waiting?'Versi baharu tersedia. Tutup semua tab selepas ujian dan buka semula.':'Sedia digunakan luar talian')).catch(()=>show('Akses luar talian belum tersedia.'));
})();
