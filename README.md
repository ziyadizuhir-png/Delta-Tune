# DeltaTune · v5.0 Beta 9 (pembangunan)

Untuk mencuba branch ini, jalankan `python -m http.server 8000` dan buka http://localhost:8000. GitHub Pages menggunakan main. Ujian regresi memerlukan Python, Playwright dan Chromium. Jalankan `python tests/regression.py` dari akar repo.

Auto-Clip v4 memilih fokus pendek dan menyambung muzik untuk pertukaran bebas. Dalam sweep, seret slider dan tandakan T sahaja atau S, T, E mengikut frekuensi menaik. Q automatik ialah anggaran. Saringan terperinci pilihan berada dalam Ringkasan sesi. Ambang hanya indikatif dan belum disahkan secara klinikal.

DeltaTune membantu kau mencari bunyi pilihan sendiri melalui perbandingan A/B. Gunakan beberapa IEM untuk membina satu sasaran peribadi, kemudian padankan IEM lain dengan sasaran itu.

[Alamat aplikasi selepas GitHub Pages diaktifkan](https://ziyadizuhir-png.github.io/Delta-Tune/)

## Pasang pada telefon

1. Buka pautan aplikasi dalam Chrome pada Android ketika ada internet. Tunggu sehingga **Sedia digunakan luar talian** muncul di bawah halaman persediaan.
2. Tekan **Pasang aplikasi** jika tersedia, atau buka menu Chrome dan pilih **Tambah pada skrin utama**. Pada iPhone, buka dalam Safari dan pilih **Kongsi → Tambah ke Skrin Utama**.
3. Buka ikon DeltaTune sekali ketika masih dalam talian. Selepas status sedia muncul, cuba buka semula dalam mod kapal terbang.

## Ujian pertama

- Mula dengan volum rendah yang selesa. Matikan EQ lain dan kekalkan kedudukan IEM, eartip, ANC serta volum sepanjang sesi.
- Pilih sumber audio. Masukkan nama IEM dan fail respons frekuensi (FR) yang sepadan untuk membina sasaran rentas IEM. Gunakan data daripada sistem pengukuran yang sama. Asingkan 711 dan B&K 5128.
1. Pilih lagu yang biasa didengar. Tunggu Auto-Clip siap dan masukkan FR jika mahu membina target rentas IEM.
2. Tekan **Mula saringan · 20 saat**. Kekalkan volum rendah, jangan naikkan volum apabila nada hilang. Tandakan maksimum dua kawasan yang terasa menonjol secara mendadak. Jika tiada tanda, pilih **Teruskan tanpa notch** selepas sweep.
3. Jika ada tanda, pasang semula IEM. Laraskan lokasi dan dengar tiga nada. Tekan **Tengah lebih kuat** hanya jika nada tengah jelas lebih kuat daripada kedua-dua jirannya. Potongan bermula pada −2 dB dan boleh dilaras sehingga −6 dB. Q 3, 5 atau 8 ialah pilihan lebar anggaran. Ini bukan ukuran akustik telinga. Tanda bertindih boleh digabungkan. Jika ragu, abaikan tanda.
4. Dengan fail muzik, dengar A dan B. Satu petikan asal dan satu lagi dengan semua potongan calon. Hanya pilihan yang memihak kepada pembetulan mengaktifkan notch. Setara atau tidak pasti mengekalkan asal. Sumber tanpa fail muzik hanya menggunakan sweep sebagai saringan.
5. Semasa ujian utama, tunggu semua sampel selesai sebelum bertukar bebas. Dalam A/B/C pilih yang berlainan. Dalam A/B pilih yang lebih sedap. **Sama suka** untuk dua pilihan sama disukai. **Tak pasti · Langkau** tidak mengemas kini preference. Selepas dua kali tidak pasti bagi jalur adaptive yang sama, app beralih ke jalur lain.
6. Semakan akhir membandingkan profil sesi termasuk notch dengan bunyi asal. Petikan berbeza diutamakan apabila tersedia. Untuk menilai penapis selepas fitting, pilih **Uji EQ secara buta** dalam AutoEQ. Tiga undian tidak mengubah target. Ujian menggunakan kadar sampel pelayar. Pembundaran eksport dan DSP pemain luar boleh menghasilkan perbezaan kecil.
7. Notch sesi khusus IEM disimpan berasingan daripada CSV target. Notch menambah bilangan penapis PEQ. Semak had pemain sebelum eksport.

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
