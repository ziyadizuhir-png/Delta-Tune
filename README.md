# DeltaTune v6 Beta 5

Bandingkan tetapan EQ secara buta menggunakan lagu sendiri. [Buka versi semasa di GitHub Pages](https://ziyadizuhir-png.github.io/Delta-Tune/). Laman ini mengikuti branch `main`.

## Beta 5 · Sine Sweep

Seret skala logaritma 1–12 kHz atau tekan Main untuk sweep 20 saat. Laras dengan « / » dalam langkah 50 Hz. Tandakan T di puncak. S dan E pilihan untuk anggaran lebar. Semak sehingga dua peak dengan tiga nada. Di tepi julat, kedua-dua nada rujukan berada di sebelah yang sama supaya tiada nada keluar daripada julat. Nada kedua sentiasa frekuensi yang sedang diuji. Skala menunjukkan kedudukan nada dan tanda, bukan ukuran respons telinga.

## Test & Learn

1. Di **Sedia**, aktifkan **Test & Learn**. Import FR mentah serta pilih rig 711 atau 5128 untuk belajar daripada sejarah. Tanpa FR, ujian masih menghasilkan delta EQ. Mod biasa dan Slider A/B lama masih tersedia.
2. Muatkan lagu utama. Tambah sehingga tiga lagu serentak atau satu demi satu. Ketik nama lagu untuk menetapkannya sebagai semakan akhir. Secara lalai lagu terakhir digunakan. Ganti atau buang setiap lagu secara individu. Fail tambahan lain tersedia semasa pelarasan. Hanya klip pendek disimpan di memori. Ujian jalur menggunakan lagu utama.
3. Selepas semakan peak, laras tilt, bass, sub-bass, upper mids dan treble. Arah setiap slider diacak. Semua slider bermula di tengah (50%). Ketik peratus untuk memilih tengah. Slider yang dibiarkan tidak menyumbang pilihan kepada model.
4. Ujian buta memeriksa semua enam jalur dan mengutamakan perbandingan bermaklumat. Sehingga 26 pusingan termasuk slider dan semakan akhir. Pilih sama suka atau langkau jika perlu.
5. Di **Hasil → Sesi**, pilih **Gabung sesi layak** untuk memaparkan target peribadi daripada sesi yang layak pada satu rig. Semak dan eksport CSV di Eksport. Menukar pilihan pada graf tidak mengubah sejarah latihan. Gunakan tanda **Guna untuk pembelajaran** pada kad sesi untuk mengecualikan sesi daripada ramalan akan datang.

### Cara ramalan berfungsi

- Mod ini menggunakan model Bayes empirikal dua peringkat dengan pemberat heuristik. Anggaran respons selepas EQ ditetapkan relatif kepada 1 kHz dan dipadankan kepada enam jalur melalui regresi berpenalti pada 30 Hz–10 kHz. Notch sempit dikecualikan. FR seiras berkongsi pemberat. Perbezaan antara sesi mengurangkan pengaruh sejarah, terutama pada treble.
- Hanya sesi penuh yang disokong (guided-6b1 atau learn-1), skor sekurang-kurangnya 65, dua pemerhatian setiap jalur, sekurang-kurangnya satu kawalan lulus, ulangan sah yang sepadan dan pilihan EQ akhir digunakan. Draf, arkib, semakan lanjutan, jawapan berat sebelah, sesi tanpa kepastian dan kawalan berganda yang gagal dikecualikan. Skor ialah heuristik.
- Bagi sesi Test & Learn, model mengira semula anggaran latihan daripada slider disentuh dan undi sah tanpa prior sejarah. Jawapan masih boleh dipengaruhi pasangan yang ditunjukkan. Target eksport menggunakan hasil akhir sesi yang dipilih. Fail tambahan dan kandungan audio tidak ditulis ke simpanan sesi.
- **Semak ramalan** mengetepikan setiap kumpulan FR bergilir dan membandingkan ralat mutlak purata bentuk respons ramalan dengan tanpa EQ. FR berbeza belum tentu model IEM berbeza. Matikan sejarah dan gunakan lagu baharu untuk semakan bebas. Tiada pengelasan genre automatik atau jaminan ketepatan pada telinga sebenar.

## Baharu dalam v6 Beta 3

- **Peak** · Pasang semula IEM, pilih Semak dari atas dan ketik Tanda semasa puncak kedengaran. Sweep pilihan mengambil 3 saat sekitar tanda pertama (±9% dalam julat tersedia). Dua tanda dalam 1/24 oktaf menggunakan purata geometri sebagai titik mula. Jika lebih jauh, ulang atau laras sendiri. Ambang ini heuristik. Semakan tiga nada masih diperlukan untuk menyimpan potongan. Butiran sesi menyimpan pasangan tanda bagi potongan yang diterima.
- **Kelewatan audio** · Paparan sweep mengikut anggaran outputLatency pelayar jika ada, atau 0 ms. Pilihan manual 0–500 ms menggantikan anggaran untuk saringan semasa. Masa tindak balas pendengar tidak diukur.
- **Hasil → Ringkasan → Tetapan graf & pelarasan** · Pilih rig dan import target TXT/CSV (frekuensi Hz dan dB). Garis kuning hanya muncul untuk FR dengan rig 711 atau 5128 yang sepadan. Rujukan sejajar pada 1 kHz dan kekal dalam memori sehingga dibuang atau halaman dimuat semula. Ia tidak memasuki audio, solver atau eksport.
- **Eksperimen** · tests/noisy_probe.py menganggar variasi tenaga sebelum normalisasi untuk jalur segi empat Q30 pada grid Fourier 390 ms. Ini bukan simulasi penuh penapis masa nyata atau ujian pendengar. Nada sempit berhingar belum diaktifkan.

## Baharu dalam v6 Beta 2

Auto-Clip menggunakan Web Worker dan WebAssembly apabila tersedia. Mod Slider A/B ialah pilihan manual. Pembelajaran merentas IEM belum disertakan.

### Slider A/B

Aktifkan **Slider A/B** di Sedia. Selepas ujian empat jalur, laras tilt, bass dan sub-bass sambil mendengar. Ketik peratus untuk kembali ke 50/50. Peratus menunjukkan kedudukan antara dua tetapan EQ. Bass dan sub-bass masing-masing meliputi −6 hingga +6 dB sebelum kesan tilt. Jumlah gain setiap jalur dihadkan kepada ±9 dB.

Bandingkan hasil dengan bunyi asal secara buta. Skor ujian meliputi pilihan automatik. Tetapan manual disimpan bersama sesi dan boleh dilaras melalui graf. Mod ini tiada ujian susulan automatik.

## Baharu dalam v6 Beta 1

- **Sedia** · Mainkan semakan 50 dan 500 Hz secara pilihan. Dengar kestabilan bass selepas memasang semula IEM. Kedua-dua nada boleh berbeza kuat. Jangan naikkan volum untuk menyamakan nada. Semakan subjektif ini tidak mengukur seal atau mengubah skor.
- **Peak** · Semak sehingga dua potongan melalui nada. Pelarasan pertama −2 dB, kemudian langkah 0.5 dB hingga −4 dB. Q asal boleh dipilih semula. Tiada ujian muzik tambahan untuk notch.
- **Dengar** · Sesi baharu menggunakan low shelf 60 Hz. Sesi tanpa metadata menggunakan 45 Hz termasuk semasa pemulihan. Gabungan delta berbeza shelf diasingkan. Sasaran dengan FR yang serasi menggunakan lengkung setiap sesi.
- **Hasil** · Gain dengan kurang daripada dua pemerhatian efektif dikecilkan mengikut jumlah pemberat dibahagi dua. Tiada bukti langsung menghasilkan 0 dB pada parameter tersebut. Filter bersebelahan masih boleh mempengaruhi respons. Posterior mentah dikekalkan. Dengan FR, semakan akhir menggunakan padanan PEQ sesi pada kadar audio semasa. Penukaran rig, intensiti, kadar eksport dan EQ manual selepas ujian boleh mengubah hasil.
- **Pulihkan** · Di Hasil → Sesi, draf terpilih dengan skor 45–54, dua ulangan sepadan, EQ dipilih dan satu jalur kurang liputan boleh diuji semula. Gunakan IEM dan tetapan asal. Sehingga empat perbandingan, satu kawalan dan semakan akhir. Jika gagal draf dikekalkan. Jika berjaya versi asal diarkibkan dan skor hasil dihadkan kepada 74 untuk semakan.
- **Perbandingan sesi** · Sesi bebas yang serasi dibandingkan secara deskriptif menggunakan julat 1.5 dB. Masukkan nama IEM dan catatan eartip/ANC yang konsisten. Aplikasi tidak mengesahkan pemasangan sebenar.
- **Privasi** · Diagnostik dalam JSON menyimpan jawapan, sebab pusingan, masa mendengar, offset dan aras relatif bagi ujian terbaru. Tiada rakaman audio. Gunakan sandaran sebelum menguji beta.

### Nota enjin

Selepas liputan asas, pemilihan jalur muzik mengambil kira maklumat dijangka, kualiti petikan, kontras spektrum, perubahan filter jiran dan kos masa. Mutual information menggabungkan jisim kebarangkalian di luar pasangan gain tanpa menukar grid. AutoEQ antara IEM 5128 mengehadkan Q penapis peaking 100–200 Hz kepada 3. Parameter beta ialah heuristik dan belum disahkan melalui kajian pendengar.

## Mula

1. Matikan EQ lain dan tetapkan volum rendah yang selesa. Kekalkan pemasangan IEM, eartip, ANC dan volum sepanjang ujian.
2. Pilih lagu. Masukkan nama IEM dan import respons frekuensi (FR) jika ingin membina target peribadi. Asingkan ukuran 711 daripada 5128.
3. Mulakan saringan. Tanda puncak dengan T atau gunakan S, T dan E untuk anggaran lebar. Jangan naikkan volum apabila nada hilang. Hentikan jika tidak selesa.
4. Jika semakan A/B/C muncul, cari satu sampel pink noise yang berbeza. Dalam A/B, pilih bunyi kegemaran. Sesetengah sampel sama. Pilih **Sama suka** jika kedua-duanya setara atau **Tak dapat bezakan · Langkau** jika ragu.
5. Semak keputusan. Gunakan **Dengar Target** untuk menguji EQ. Semak preamp sebelum mengeksport.

Jika aplikasi dijeda semasa saringan, tekan main semula. Tanda dan pelarasan kekal selagi halaman masih terbuka. Semak sehingga dua puncak menggunakan tiga nada. Apabila ketiga-tiganya sama kuat, tekan **Sama kuat · Simpan ke graf**. Potongan digunakan semasa ujian pilihan dan dipaparkan dalam graf hasil tanpa A/B muzik berasingan. Semasa memperhalusi sesi, pilih untuk kekalkan, ganti atau buang notch lama. Jika notch berubah, enjin menganggar semula daripada delta terdahulu tanpa membawa kiraan pemerhatian lama.

## Cara membaca hasil

- **Bukti tidak mencukupi** — skor bawah 55. Draf disimpan tanpa mengaktifkan EQ. Buka Sesi dan sahkan pilihan draf untuk melihat graf, menggabung atau mengeksport. Selepas muat semula, pengesahan perlu dibuat semula.
- **Perlu semakan** — skor 55 hingga 74 atau terdapat catatan. Pratonton bermula dengan bunyi asal.
- **Konsisten** — sekurang-kurangnya 75 tanpa amaran. Ini anggaran dalaman. Skor tidak menunjukkan peratus ketepatan pendengaran.

Dua kawalan EQ sama diselitkan dalam ujian biasa. Ujian yang tamat awal mungkin mempunyai kurang kawalan. Pilihan bunyi asal, ulang dengar dan petikan bertindih tidak menurunkan skor dengan sendirinya. Jawapan setara berulang mungkin tidak cukup untuk menentukan arah EQ walaupun bunyi asal memang disukai.

**Target peribadi (APRE)** menggabungkan lengkung FR dan pelarasan sesi. **Ketidakpastian anggaran (SD)** menerangkan sebaran model. **Ralat padanan (RMSE)** menunjukkan perbezaan antara lengkung sasaran dan padanan penapis. Ujian ini bukan pemeriksaan klinikal.

Selepas saringan puncak, ujian bermula dengan A/B. Ujian biasa mempunyai sehingga 28 pusingan termasuk tiga imbangan umum, 12–16 perbandingan jalur, dua kawalan, sehingga dua ulangan, sehingga empat semakan ABC dan satu semakan akhir. Anggaran empat minit termasuk sweep 20 saat. Masa sebenar bergantung pada ulangan, keputusan dan semakan tiga nada.

Jika anda memilih **Tak dapat bezakan** pada jalur individu, enjin mencari petikan alternatif dengan Auto-Clip. Jika klip lemah, enjin melangkau ABC. Jika klip memadai, satu semakan ABC menggunakan sampel pink noise yang sama dengan satu perubahan 3 dB. Jawapan salah atau langkau boleh melebarkan perbandingan seterusnya sehingga ±4.5 dB. ABC tidak menetapkan gain atau mengukur ambang pendengaran. Percubaan semula menggunakan baki bajet jalur dan berhenti selepas dua langkau pada jalur itu. Ujian lanjutan mengekalkan bajet asal.

Enjin menyemak corak jawapan A/B/Sama suka berbanding tekaan sekata selepas sekurang-kurangnya 12 pemerhatian sah dengan pemberat penuh. Jika ramalan lebih lemah daripada tekaan sekata, keputusan juga memerlukan kawalan dan ulangan yang konsisten. Corak yang sukar diramal sahaja tidak menyebabkan draf. Semakan ini ialah anggaran dalaman dan perlu dibaca bersama kawalan dan ulangan.

Jalankan `python tests/compare.py` dengan Playwright. Tetapkan `BASELINE_DIR` kepada salinan Beta 10 (2037dc8) untuk perbandingan simulasi. Model mengandaikan respons terhadap soalan dan tidak mengukur kesan akustik pada pendengar sebenar.

Buka **Bukti setiap jalur** untuk menyambung sesi dengan 2–4 perbandingan terpilih atau menguji butiran treble jika tersedia. Kedua-duanya menggunakan notch asal, diikuti semakan akhir. Profil lama dikekalkan jika bukti tidak cukup atau EQ tidak menang semakan akhir. Versi terdahulu disalin sebelum profil diganti. Untuk menukar notch, gunakan ujian lanjutan penuh.

Pratonton bermula dengan bunyi asal. Tekan **Dengar Target** untuk membandingkan.

Jika storan peranti gagal, gunakan **Cuba lagi** atau **Eksport backup** sebelum menutup aplikasi.

## Pasang pada telefon

Buka laman dalam Chrome Android dengan internet. Tunggu status sedia luar talian dan gunakan menu pemasangan aplikasi. Pada Safari iPhone gunakan Kongsi → Tambah ke Skrin Utama. Selepas kemas kini, tutup semua tab dan buka semula.

## Ujian pembangun

Jalankan dari akar repositori dengan Python, Playwright dan Chromium. Tetapkan pemboleh ubah persekitaran CHROMIUM jika menggunakan binari tersendiri.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/integrity.py
python tests/regression.py
python tests/vocal.py
python tests/engine.py 200
python tests/quality.py
python tests/offline.py
```

Simulasi enjin memintas masa audio dan menggunakan benih rawak 109 secara lalai. Tukar melalui SEED. Output mengikut turutan ialah bilangan draf, jumlah sesi, pusingan maksimum, purata kawalan, ralat mutlak purata dalam dB, bilangan skor sekurang-kurangnya 75 dan bilangan pratonton EQ aktif. Ralat pilihan hanya bermakna bagi simulasi dengan sasaran diketahui.

Fail JS dimuat mengikut turutan dalam index.html dan berkongsi skop skrip klasik. Kekalkan turutan ini. CSS asas sudah dikompilasi. Letak gaya baharu dalam css/interface.css. Senaraikan setiap aset baharu dalam sw.js. Tiada langkah binaan diperlukan.

## Data dan sandaran

Pemprosesan audio berjalan pada peranti. Aplikasi tidak menghantar lagu, FR atau sesi ke pelayan. Hos web menerima permintaan biasa untuk fail aplikasi. Cache luar talian hanya menyimpan fail aplikasi.

Sesi disimpan dalam storan pelayar dan boleh hilang jika data laman dipadam. Fail HTML lama, pelayar lain dan pemasangan baharu mungkin menggunakan storan berlainan. Untuk berpindah, buka versi lama dan pilih **Hasil → Sesi → Simpan & pindah sesi → Eksport JSON**. Simpan salinan peribadi, kemudian gunakan **Import JSON** dalam PWA dan semak sesi sebelum memadam versi lama. Pilih semula lagu jika perlu. Jangan muat naik data peribadi ke repo awam.

## Penerbitan GitHub Pages

Letakkan index.html, manifest.webmanifest, sw.js, folder js dan css, empat fail ikon PNG dan dokumen repo di akar branch main. Di **Settings → Pages**, pilih **Deploy from a branch → main → /(root) → Save**. Tiada proses binaan atau pemasangan npm diperlukan.

Untuk ujian tempatan, jalankan `python -m http.server 8000` dalam folder ini dan buka http://localhost:8000/. Membuka fail terus melalui file:// tidak mengaktifkan service worker.

Setiap kali fail aplikasi berubah, naikkan nombor versi cache dalam sw.js dan terbitkan bersama fail yang berubah. Buka aplikasi dalam talian, selesaikan ujian, tutup semua tab dan tetingkap DeltaTune, kemudian buka semula untuk menggunakan kemas kini.

## Lesen

© 2026 ziyadizuhir-png. [Lesen kegunaan peribadi](LICENSE) membenarkan penggunaan dan pengubahsuaian persendirian tanpa tujuan komersial. Pengedaran semula, pengehosan awam salinan dan penggunaan komersial memerlukan kebenaran bertulis, tertakluk kepada pengecualian dalam lesen. [Tailwind CSS](THIRD_PARTY_NOTICES.md) menggunakan lesen MIT.

## Auto-Clip dalam Web Worker

Pada HTTPS atau localhost, Auto-Clip menghantar sehingga 128 bingkai FFT setiap kelompok ke satu Worker. Audio kekal pada peranti. Menukar lagu menghentikan Worker sebelumnya. Jika WebAssembly disekat, Worker menggunakan FFT JavaScript. Jika Worker gagal atau halaman dibuka melalui file://, analisis berjalan pada halaman seperti dahulu.

Versi ini membetulkan pendaraban kompleks FFT JavaScript untuk Auto-Clip dan penjana pink noise. Pemilihan vokal stereo turut mengambil kira kedudukan suara di tengah pada setengah saat pertama. Klip baharu boleh berbeza daripada versi terdahulu. Sesi lama kekal seperti disimpan.

Fail js/fft-binary.js sudah disediakan untuk penggunaan luar talian. Selepas menyunting dsp/fft.wat, jalankan `sh dsp/build.sh` dengan wat2wasm daripada WABT 1.0.39 dalam PATH. Jalankan `python tests/worker.py` dengan Playwright dan Chromium untuk menyemak spektrum, kesetaraan keputusan, pembatalan dan laluan sandaran.

## Eksperimen 6D

Buka halaman dengan akhiran `#joint6` untuk ujian standard baharu. Buang akhiran untuk kembali kepada model asal. Pilihan dikunci pada permulaan sesi. Test & Learn, Slider A/B dan ujian susulan terus menggunakan model asal. Sesi 6D menyimpan delta, statistik marginal dan anggaran parameter pendengar. Kovarians digunakan semasa ujian sahaja. Ujian susulan penuh bermula daripada delta tanpa mewarisi kovarians. Sesi eksperimen tidak dimasukkan ke dalam latihan Test & Learn.

Dalam eksperimen ini, setiap soalan pilihan mengubah gain satu jalur sahaja. Lima gain lain kekal sama pada A dan B. Tiga soalan macro dilangkau. Ulangan membalikkan pasangan yang sama. Kawalan menggunakan dua bunyi serupa. Semakan akhir profil penuh lawan asal tidak melatih model. Had ujian standard eksperimen ialah 25 pusingan.

Taburan bersama menggunakan 6,000 sampel tetap dengan pemberat yang dinormalkan selepas setiap undi sah. Prior AR(1) mempunyai sisihan piawai 2.4 dB dan korelasi jiran 0.38 sebelum pembundaran 0.25 dB serta had ±9 dB. Respons semua penapis dijumlahkan dalam dB dan dipusatkan dengan menolak purata merentas grid logaritma 20 Hz hingga 20 kHz di bawah Nyquist. Setiap sampel dibandingkan dengan A dan B melalui beza jarak RMS. Skala 0.15 dB RMS bagi satu unit model ialah andaian eksperimen. Anggaran parameter pendengar menggunakan prior sedia ada.

Pemilihan mengira maklumat bersama I(sampel, jawapan) bagi pasangan satu jalur. Untuk mengurangkan pengiraan, pemilihan mengumpulkan beza RMS kepada langkah 0.001 dB. Kemas kini undi menggunakan beza tanpa pembundaran tersebut. Liputan minimum, mutu petikan, soalan kawalan dan pengendalian langkau masih diambil kira. Sampel dan lengkung disimpan dalam memori sahaja. Anggaran boleh kehilangan kepelbagaian apabila pemberat tertumpu pada sedikit sampel.

Jalankan `python tests/listeners.py` dengan Playwright Chromium. Setiap senario menggunakan 48 pendengar sintetik dengan dua ulangan berseed tetap. Lajur mengikut turutan ialah model, senario, ralat mutlak purata terhadap sasaran asal (dB), purata pusingan, beza mutlak purata antara ulangan (dB), jumlah draf dan jumlah pelanggaran syarat satu jalur dalam eksperimen. Semua hasil termasuk draf dikira. Simulasi menggunakan laluan pink noise tanpa memainkan audio.

## Tala Target 3.1 · Mula di sini

[Buka Tala Target](./tala.html) atau pilih **Buka Tala Target 3.1 · Uji IEM** pada skrin Sedia. Hos folder ini melalui HTTPS atau localhost (contohnya `python -m http.server 8000` dan buka `http://localhost:8000/tala.html`). Modul pelayar memerlukan HTTP ketika pemasangan pertama. Selepas cache siap, aplikasi boleh digunakan tanpa internet.

1. Ruang baharu bermula dengan B&K 5128. Ketik **Truthear PURE**, **Moondrop Pudding** atau **7Hz Zero 2** untuk terus menguji. Ketiga-tiga ukuran UsyTrace dibekalkan oleh pemilik projek. Gunakan **Tambah ukuran IEM** untuk model lain. Ukuran yang sepadan dalam ruang lama dikekalkan.
   - Rujukan lalai ialah Headphones.com IEM DF untuk 5128 dan ∆ Headphones.com IEM DF untuk 711. Kedua-duanya sudah mengandungi tilt −0.8 dB/oktaf dan bas +3 dB pada 105 Hz. Pelaras baharu bermula pada sifar. JM-1 dan rujukan sendiri masih boleh dipilih.
   - Menukar alat ukur membuka ruang berasingan. Sesi, draf dan versi bagi kedua-dua alat ukur disertakan dalam sandaran. Ruang 711 bermula dengan contoh DEMO sahaja. Ukuran 5128 tidak digunakan dalam ruang 711.
2. Pilih IEM. Gunakan aras telefon rendah dan lagu rujukan yang sama. Dengar A dan B, kemudian pilih satu atau Sama. Sepuluh keputusan memberi titik mula untuk lima pelaras. Kuiz boleh dilangkau.
3. Tekan lama dan seret graf untuk mendengar zon selama lapan saat. Ketik Aktifkan penapis manual untuk melaras zon itu. Simpan setiap ujian, kemudian muat turun sandaran JSON daripada tab IEM.
4. Data Tala dalam IndexedDB berasingan daripada sesi DeltaTune. Fail audio tidak disimpan. Tunggu mesej pilihan disimpan sebelum menutup tab. Pulihkan sandaran Tala pada skrin IEM. Gunakan DeltaTune asal untuk sandaran lama.

### Sahkan pilihan

- Untuk lagu sendiri, pilih bahagian lagu atau cuba Auto-Clip 15 saat. Ia mencari petikan yang meliputi beberapa jalur bunyi. Ia tidak mengenal pasti penyanyi. Pilih semula fail selepas membuka semula aplikasi.
- Padanan awal menggunakan enam penapis asas dan sehingga empat pembetulan tambahan di bawah atau pada 4 kHz. Kuiz boleh menawarkan sehingga empat soalan tambahan apabila jawapan bercanggah.
- **Sahkan pilihan** menjalankan enam perbandingan buta. Tunggu tanda ✓ pada setiap sisi (sekurang-kurangnya satu saat isyarat dikesan). Pelayar tidak dapat memastikan bunyi sampai ke telinga. Pilih **Sama** jika tiada beza.
- Dua pasangan mempunyai bunyi yang sama. Sekurang-kurangnya satu perlu dijawab Sama. Empat lagi mengulang perbandingan dengan sisi terbalik. Pilihan sendiri perlu menang sekurang-kurangnya tiga kali tanpa kalah. Jika pilihan sudah sama dengan rujukan, semakan menggunakan bunyi asal sekali lagi. Ini syarat semakan aplikasi dan belum ditentukur pada pendengar sebenar.
- **Simpan draf sahaja** mengekalkan rekod tanpa memasukkannya dalam sasaran. Sesi lama masih boleh dibuka dan versi tersimpan kekal. Uji semula rekod yang belum disahkan untuk menyumbang kepada pengiraan baharu.
- Selepas dua IEM disahkan, pilih IEM ketiga dalam **Target** dan tekan **Uji sasaran pada IEM ini**. Ujian membandingkan bunyi asal, rujukan dan sasaran yang dikira tanpa IEM tersebut. Jawapan tidak mengubah sasaran.

## Sweep dan sejarah

- **Ujian** — Buka Catatan dan masukkan jenis getah telinga sebelum menanda puncak. Tukar jenis getah untuk menyahaktifkan potongan yang tidak sepadan.
- **Sweep** — Rendahkan aras telefon dahulu. Pilih dua belah, kiri atau kanan. Sapu bermula pada 500 Hz. Ketik **Ada puncak!** untuk mengulang kawasan itu. Tandakan Mula, Puncak dan Tamat dari rendah ke tinggi. Dengar tiga nada pada A dan B sebelum memilih potongan. Kembali ke Ujian untuk membandingkan muzik dengan dan tanpa potongan. Aras digital tidak mengukur aras bunyi di telinga.
- **Sejarah** — Selepas menyimpan, tanda puncak kekal dalam rekod asal. Uji semula pada hari lain untuk menilai konsistensi. Pilih Cabang baharu pada mana-mana rekod atau sambung daripada hujung cabang. Pelarasan dan jawapan kuiz disalin. Puncak perlu ditanda semula. Tekan Tiada puncak jika saluran itu telah disemak.
- **Banding** — Pilih dua rekod IEM yang sama dalam Sejarah. Graf menunjukkan purata respons penapis kiri dan kanan dalam dB. Main balik menggunakan kedua-dua saluran secara berasingan. Ujian ABX mengira kebarangkalian mendapat sekurang-kurangnya skor tersebut melalui tekaan rawak. Keputusannya tidak melatih model.
- Tanda berulang dalam jarak 1/6 oktaf digunakan untuk semakan. Calon kepekaan memerlukan tiga IEM sebenar dengan saluran yang sama. Ini hanya petunjuk dan tidak dimasukkan ke dalam sasaran peribadi.

## Sasaran dan eksport

**Target** menggabungkan dua atau lebih IEM daripada alat ukur sama. Tiada had bilangan IEM dalam aplikasi. Storan peranti dan memori pelayar masih terhad.

1. Pilih **Belajar** ketika menambah IEM. Satu IEM menghasilkan draf v0.1. Dua IEM dengan pilihan disahkan mengaktifkan v1.0, AutoEQ dan eksport. Contoh DEMO tidak menyumbang. Ruang kerja lama yang sudah digunakan mengekalkan rujukan asal. Pilih Headphones.com di tab IEM jika mahu beralih. Semak pelarasan draf lama dan sifarkan imbangan dan bas tambahan jika perlu. Sesi tersimpan dan versi sasaran kekal.
2. Dalam **Pilih IEM dan ujian**, pilih cabang dan rekod untuk setiap IEM. Median diambil pada setiap frekuensi. Pilihan lain ialah ujian terkini atau sematan terkini antara rekod yang digunakan. Setiap IEM menyumbang satu lengkung dengan berat sama. Potongan puncak saluran tidak termasuk dalam purata. Zon selesa ialah julat minimum hingga maksimum. Beza dan variasi ulangan ialah sisihan RMS dalam dB pada grid logaritma, tanpa skor keyakinan rekaan.
3. Semak perubahan bas, suara dan nada tinggi sebelum menggabungkan ujian. Menyimpan pada cabang sahaja mengecualikan rekod itu. **Versi aktif** memulihkan lengkung, julat dan normalisasi yang dibekukan. Pilihan untuk pengiraan seterusnya kekal berasingan. Sandaran Tala menyertakan versi dan tetapan.
4. Pilih **Gunakan sahaja** untuk IEM baharu yang tidak perlu menyumbang. Pilih IEM itu sebagai destinasi AutoEQ, kira dan dengar. Penapis disesuaikan untuk kadar sampel eksport. Main balik menggunakan kadar peranti. Graf stereo memaparkan purata dua saluran dalam dB. Ralat dipaparkan sebelum potongan sweep tambahan.
5. Eksport CSV atau Equalizer APO. Penapis kiri dan kanan berbeza memerlukan APO. Wavelet perlu contoh GraphicEQ pengguna (127 titik menaik dari 20 hingga 19871 Hz). Semua 127 frekuensi dibandingkan dengan grid daripada fail GraphicEQ AutoEq. Poweramp perlu contoh JSON parametrik dan pengesahan kod secara manual. Uji dahulu pada pemain sebenar. Contoh pemain diproses pada peranti.
