// ---------- Init ----------
const reviewBox=uiElement('div','reviewBox');sections[0].prepend(reviewBox);
function renderReview(){
 const chosen=getPersonalTargetSessions();
 const reports=chosen.map(x=>x.review).filter(x=>x&&Array.isArray(x.flags));
 reviewBox.replaceChildren();reviewBox.hidden=!reports.length;if(!reports.length)return;
 const flags=[...new Set(reports.flatMap(x=>x.flags))];
 reviewBox.classList.toggle('warn',chosen.some(needsReview));
 const title=chosen.some(isDraft)?'Bukti tidak mencukupi · Draf':reports.some(d=>d.validation==='unknown')?'EQ belum disahkan':chosen.some(needsReview)?'Perlu semakan':flags.length?'Catatan sesi':reports.some(x=>x.refined)?'Semakan tambahan':'Semakan selesai';
 reviewBox.append(uiElement('strong','',title));
 if(reports.length===1){
   const d=reports[0],outcome=({stock:'Asal dipilih',target:'EQ dipilih',tie:'Setara',unknown:'Tak dapat bezakan'})[d.validation]||'Belum disahkan';
   reviewBox.append(uiElement('p','',(d.rechecked?'Draf dipulihkan · '+d.passed+'/'+d.valid+' ulangan sepadan':d.refined?'Halus lagi':d.valid?d.passed+'/'+d.valid+' ulangan sepadan':'Tiada ulangan sah')+' · '+outcome));
 }else reviewBox.append(uiElement('p','',reports.length+' sesi disemak'));
 if(flags.length)reviewBox.append(uiElement('p','',flags.join('. ')+'.'));
 const info=fold('Butiran semakan',uiElement('p','','Semakan akhir membandingkan profil pilihan dengan bunyi asal. Ia tidak mengesahkan target gabungan atau EQ untuk IEM lain.'));
 for(const d of reports)info.lastChild.append(uiElement('p','',d.n+' pilihan'+(d.evidenceCount<d.n?' ('+d.evidenceCount+' sah)':'')+' · '+d.weak+' bukti terhad · '+d.replayed+' ulang dengar · '+d.hits+'/'+d.probes+' saringan 3 dB betul'));
 for(const session of chosen){
   const d=session.review;if(!d)continue;
   const c=session.confidence;
   if(Array.isArray(session.peakChecks))for(const pair of session.peakChecks){
     if([pair?.first,pair?.second,pair?.frequency].every(Number.isFinite))
       info.lastChild.append(uiElement('p','',session.name+' · Peak '+pair.first+' / '+pair.second+' Hz · Disimpan '+pair.frequency+' Hz'));
   }
   if(session.learning&&finiteArr(session.mix?.positions,5)){
     const l=session.learning;
     reviewBox.append(uiElement('p','',(Array.isArray(session.mix.touched)?session.mix.touched.filter(Boolean).length:0)+' / 5 slider · '+(l.groups?l.groups+' FR terdahulu':'Tanpa sejarah')+(l.independentTrack?' · Lagu semakan berasingan':'')));
     info.lastChild.append(uiElement('p','',session.name+' · '+(learningPool([session],session.measurementRig).length?'Layak untuk pembelajaran.':'Tidak digunakan untuk ramalan seterusnya.')));
   }
   if(finiteArr(session.mix?.positions,3)){
     reviewBox.append(uiElement('p','','Slider asal · '+session.mix.positions.map((x,i)=>['Tilt','Bass','Sub-bass'][i]+' '+(100-x)+'% A / '+x+'% B').join(' · ')));
     info.lastChild.append(uiElement('p','','Skor merujuk kepada empat jalur automatik sahaja.'));
   }
   if(['learn-1','guided-6b1'].includes(session.testEngine)&&session.bandTrialCounts){
     const thin=BANDS.filter((b,i)=>session.bandTrialCounts[i]<2);
     if(thin.length)reviewBox.append(uiElement('p','','Pelarasan terhad · '+thin.map(b=>b.name).join(', ')));
   }
   const controls=Array.isArray(d.controls)?d.controls:[];
   const answered=controls.filter(x=>typeof x==='boolean');
   const extra=c?.method==='evidence-6b2'?controlPlan(controls):0;
   if(extra){
     const note=!verifiedChecks(d)?'Perlu dua kawalan sepadan dan tiga ulangan yang konsisten.':
       extra===2?'Kawalan tambahan dan ulangan sepadan. Skor dihadkan kepada 64 kerana kedua-dua kawalan awal tidak sepadan atau dilangkau.':
       'Kawalan tambahan dan tiga ulangan sepadan.';
     info.lastChild.append(uiElement('p','',note));
   }
   if(Number.isFinite(c?.quality)){
     const prior=d.rechecked&&Number.isFinite(d.previousQuality)?d.previousQuality+' → ':'';
     const note=isDraft(session)?' · Draf':d.rechecked&&extra!==2?' · Maksimum 74 selepas pemulihan':'';
     info.lastChild.append(uiElement('p','',session.name+' · Skor kualiti '+prior+c.quality+'/100'+note));
   }
   if(c){
     const score=d.valid||answered.length?' · Skor semakan '+c.reliability+'/100':' · Tiada semakan konsistensi';
     info.lastChild.append(uiElement('p','',session.name+' · Ketidakpastian anggaran '+c.sd.toFixed(2)+' dB'+(Number.isFinite(c.reliability)?score+' · Kekuatan anggaran '+c.estimate+'/100':'')));
   }
   const desc=d.detailCount?(d.detail?'Pelarasan treble dipilih':'Treble asas dikekalkan'):'Tiada ujian treble tambahan';
   const summary=answered.length?answered.filter(Boolean).length+'/'+answered.length+' sepadan':
     controls.length?'tiada jawapan':d.control==null?'tidak diuji':d.control?'sepadan':'tidak sepadan';
   const skipped=controls.length-answered.length;
   info.lastChild.append(uiElement('p','',session.name+' · '+desc+' · Kawalan EQ sama '+summary+(skipped?', '+skipped+' dilangkau':'')));
   if(session.fine?.some(v=>v))info.lastChild.append(uiElement('p','',DETAIL.map((b,i)=>b.freq+' Hz '+fineOf(session)[i].toFixed(2)+' dB').join(' · ')));
 }
 reviewBox.append(info);
 const s=chosen[0];
 const comparison=chosen.length===1&&comparisonHistory(s);
 if(comparison)reviewBox.append(uiElement('p','',comparison));
 if(chosen.length!==1||getSelectedSessions().length!==1||isDraft(s)||!s.posteriorStats||!s.bandTrialCounts||!validDistributions(s.posteriorDistributions))return;
 const bandPanel=fold('Bukti setiap jalur · Perhalusi',uiElement('p','fineprint','Anggaran model berdasarkan jawapan dan klip. Pilih satu jalur untuk 2–4 perbandingan dan semakan akhir.'));
 const add=(text,mode)=>{
   const button=uiElement('button','bandAction',text);
   button.onclick=()=>{
     if(state.testActive)return showToast('Selesaikan ujian aktif dahulu.','amber');
     state.lastSavedSessionId=s.id;startBlindTest(true,false,mode);
   };
   bandPanel.lastChild.append(button);
 };
 s.posteriorStats.forEach(({sd},i)=>{
   const n=s.bandTrialCounts[i],d=s.review;
   const clean=n-(d?.weakBands?.[i]||0);
   const uncertain=d?.skippedBands?.[i]>0||d?.conflicts?.[i]>0;
   const level=clean<2||sd>1.5?'Terhad':sd<=1&&clean>=3&&!uncertain?'Kukuh':'Sederhana';
   add(BANDS[i].name+' · '+level+' →',i);
 });
 if(s.review?.decisive>=4)add('Uji butiran treble →','detail');
 const out=uiElement('button','jump','Eksport EQ →');out.onclick=()=>showPane(3,true);
 reviewBox.append(bandPanel,out);
}
const passLabel=uiElement('label','passLabel');

passLabel.textContent='Dengar semua sampel, kemudian tukar bebas.';
launch.prepend(uiElement('p','fineprint','Pilih “Setara” jika bunyi sama atau kedua-duanya sama sedap. Pilih “Tak pasti · Langkau” jika belum boleh menilai.'));
options.lastElementChild.prepend(passLabel);
loadSessions();
loadNotches();
loadUiSettings();state.guided=true;
loadExternalTarget();
updateProbeUI();
renderNotchList();
selectSource(state.source);
setAutoBtn(false); setAutoLevelBtn(); updateAudioUI();
goToStep(1);

const talaLink = document.createElement('a');
talaLink.href = 'tala.html';
talaLink.className = 'talaLink';
talaLink.textContent = 'Cuba Tala Target · Kuiz 10 pilihan →';
uiHome.append(talaLink);
