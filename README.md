# DeltaTune · v5.0 Beta 7

DeltaTune membantu kau mencari bunyi pilihan sendiri melalui perbandingan A/B. Gunakan beberapa IEM untuk membina satu sasaran peribadi, kemudian padankan IEM lain dengan sasaran itu.

[Alamat aplikasi selepas GitHub Pages diaktifkan](https://ziyadizuhir-png.github.io/Delta-Tune/)

## Pasang pada telefon

1. Buka pautan aplikasi dalam Chrome pada Android ketika ada internet. Tunggu sehingga **Sedia digunakan luar talian** muncul di bawah halaman persediaan.
2. Tekan **Pasang aplikasi** jika tersedia, atau buka menu Chrome dan pilih **Tambah pada skrin utama**. Pada iPhone, buka dalam Safari dan pilih **Kongsi → Tambah ke Skrin Utama**.
3. Buka ikon DeltaTune sekali ketika masih dalam talian. Selepas status sedia muncul, cuba buka semula dalam mod kapal terbang.

## Ujian pertama

- Mula dengan volum rendah yang selesa. Matikan EQ lain dan kekalkan kedudukan IEM, eartip, ANC serta volum sepanjang sesi.
- Pilih sumber audio. Masukkan nama IEM dan fail respons frekuensi (FR) yang sepadan untuk membina sasaran rentas IEM. Gunakan data daripada sistem pengukuran yang sama. Asingkan 711 dan B&K 5128.
- Tekan **Mula ujian**. Baca **Sedang diuji**, dengar kedua-dua sampel dan pilih yang kau suka. Dengar A dan B hingga selesai. Dalam saringan A/B/C cari satu yang berbeza. Selepas pusingan pertama, ketik kad untuk membandingkan semula. Pilih **Setara** apabila kedua-duanya sama disukai. Pilih **Tak dapat bezakan** jika bunyi sukar dibezakan. Jawapan ini tidak mengubah anggaran pilihan. Gunakan **Undur** jika tersalah tekan.
- Selepas ujian, semak hasil dan simpan sesi. Ulang dengan IEM lain. Sebelum menggunakan EQ baharu, semak FR IEM destinasi dan nilai preamp.
- Ujian ini menganggar pilihan bunyi pada keadaan pendengaran semasa. Ia tidak mengukur HRTF sebenar atau mendiagnosis pendengaran. Berhenti jika rasa tidak selesa.

## Data dan sandaran

Pemprosesan audio berjalan pada peranti. Aplikasi tidak menghantar lagu, FR atau sesi ke pelayan. Hos web menerima permintaan biasa untuk fail aplikasi. Cache luar talian hanya menyimpan fail aplikasi.

Sesi disimpan dalam storan pelayar dan boleh hilang jika data laman dipadam. Fail HTML lama, pelayar lain dan pemasangan baharu mungkin menggunakan storan berlainan. Untuk berpindah, buka versi lama dan pilih **Hasil → Sesi → Simpan & pindah sesi → Eksport JSON**. Simpan salinan peribadi, kemudian gunakan **Import JSON** dalam PWA dan semak sesi sebelum memadam versi lama. Pilih semula lagu jika perlu. Jangan muat naik data peribadi ke repo awam.

## Penerbitan GitHub Pages

Letakkan index.html, manifest.webmanifest, sw.js, empat fail ikon PNG dan dokumen repo di akar branch main. Di **Settings → Pages**, pilih **Deploy from a branch → main → /(root) → Save**. Tiada proses binaan atau pemasangan npm diperlukan.

Untuk ujian tempatan, jalankan `python -m http.server 8000` dalam folder ini dan buka http://localhost:8000/. Membuka fail terus melalui file:// tidak mengaktifkan service worker.

Setiap kali fail aplikasi berubah, naikkan nombor versi cache dalam sw.js dan terbitkan bersama fail yang berubah. Buka aplikasi dalam talian, selesaikan ujian, tutup semua tab dan tetingkap DeltaTune, kemudian buka semula untuk menggunakan kemas kini.

## Lesen

© 2026 ziyadizuhir-png. [Lesen kegunaan peribadi](LICENSE) membenarkan penggunaan dan pengubahsuaian persendirian tanpa tujuan komersial. Pengedaran semula, pengehosan awam salinan dan penggunaan komersial memerlukan kebenaran bertulis, tertakluk kepada pengecualian dalam lesen. [Tailwind CSS](THIRD_PARTY_NOTICES.md) menggunakan lesen MIT.
