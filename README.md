# DeltaTune v5.0 Beta 11

Bandingkan tetapan EQ secara buta menggunakan lagu sendiri. [Buka versi semasa di GitHub Pages](https://ziyadizuhir-png.github.io/Delta-Tune/). Laman ini mengikuti branch `main`.

## Mula

1. Matikan EQ lain dan tetapkan volum rendah yang selesa. Kekalkan pemasangan IEM, eartip, ANC dan volum sepanjang ujian.
2. Pilih lagu. Masukkan nama IEM dan import respons frekuensi (FR) jika ingin membina target peribadi. Asingkan ukuran 711 daripada 5128.
3. Mulakan saringan. Tanda puncak dengan T atau gunakan S, T dan E untuk anggaran lebar. Jangan naikkan volum apabila nada hilang. Hentikan jika tidak selesa.
4. Jika semakan A/B/C muncul, cari satu sampel pink noise yang berbeza. Dalam A/B, pilih bunyi kegemaran. Sesetengah sampel sama. Pilih **Sama suka** jika kedua-duanya setara atau **Tak dapat bezakan · Langkau** jika ragu.
5. Semak keputusan. Gunakan **Dengar Target** untuk menguji EQ. Semak preamp sebelum mengeksport.

Jika aplikasi dijeda semasa saringan, tekan main semula. Tanda dan pelarasan kekal selagi halaman masih terbuka. Dua notch diuji satu demi satu menggunakan muzik. Semasa memperhalusi sesi, pilih untuk kekalkan, ganti atau buang notch lama. Jika notch berubah, enjin menganggar semula daripada delta terdahulu tanpa membawa kiraan pemerhatian lama.

## Cara membaca hasil

- **Bukti tidak mencukupi** — skor bawah 55. Draf disimpan tanpa mengaktifkan EQ. Buka Sesi dan sahkan pilihan draf untuk melihat graf, menggabung atau mengeksport. Selepas muat semula, pengesahan perlu dibuat semula.
- **Perlu semakan** — skor 55 hingga 74 atau terdapat catatan. Pratonton bermula dengan bunyi asal.
- **Konsisten** — sekurang-kurangnya 75 tanpa amaran. Ini anggaran dalaman. Skor tidak menunjukkan peratus ketepatan pendengaran.

Dua kawalan EQ sama diselitkan dalam ujian biasa. Ujian yang tamat awal mungkin mempunyai kurang kawalan. Pilihan bunyi asal, ulang dengar dan petikan bertindih tidak menurunkan skor dengan sendirinya. Jawapan setara berulang mungkin tidak cukup untuk menentukan arah EQ walaupun bunyi asal memang disukai.

**Target peribadi (APRE)** menggabungkan lengkung FR dan pelarasan sesi. **Ketidakpastian anggaran (SD)** menerangkan sebaran model. **Ralat padanan (RMSE)** menunjukkan perbezaan antara lengkung sasaran dan padanan penapis. Ujian ini bukan pemeriksaan klinikal.

Selepas saringan puncak, ujian bermula dengan A/B. Ujian biasa mempunyai sehingga 28 pusingan termasuk tiga imbangan umum, 12–16 perbandingan jalur, dua kawalan, sehingga dua ulangan, sehingga empat semakan ABC dan satu semakan akhir. Anggaran empat minit termasuk sweep 20 saat. Masa sebenar bergantung pada ulangan, keputusan dan pengesahan notch.

Jika anda memilih **Tak dapat bezakan** pada jalur individu, enjin mencari petikan alternatif dengan Auto-Clip. Jika klip lemah, enjin melangkau ABC. Jika klip memadai, satu semakan ABC menggunakan sampel pink noise yang sama dengan satu perubahan 3 dB. Jawapan salah atau langkau boleh melebarkan perbandingan seterusnya sehingga ±4.5 dB. ABC tidak menetapkan gain atau mengukur ambang pendengaran. Percubaan semula menggunakan baki bajet jalur dan berhenti selepas dua langkau pada jalur itu. Ujian lanjutan mengekalkan bajet asal.

Enjin menyemak corak jawapan A/B/Sama suka berbanding tekaan sekata selepas sekurang-kurangnya 12 pemerhatian sah dengan pemberat penuh. Corak yang sukar diramal sahaja tidak menyebabkan draf. Semakan ini ialah anggaran dalaman dan perlu dibaca bersama kawalan dan ulangan.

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
