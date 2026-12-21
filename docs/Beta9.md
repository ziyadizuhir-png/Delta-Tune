# DeltaTune v5.0 Beta 9 — pelan pembangunan

Status: binaan pembangunan tersedia dalam index.html, belum dirilis. [Pratonton UI](DeltaTune_Beta8_UI_Preview.html) menggunakan DSP Beta 8. Muat turun dan buka HTML dalam pelayar. Tiada pemasangan PWA untuk pratonton ini.

## Urutan kerja dan kriteria penerimaan

1. **Asas DSP dan sesi.** Satukan sumber EQ graf, playback dan eksport. Uji dua sesi tanpa FR dengan delta bertentangan dan keyakinan berbeza. Kunci nama IEM, FR dan rig semasa mula. Asingkan sambung dan mula semula. Jangan terima undian pada intro senyap walaupun Auto-Clip dimatikan.
2. **Auto-Clip v4.** Imbas seluruh lagu sekali, guna semula spektrum mid/side. Pilih fokus 4–6 s dalam frasa 12–16 s. Nilai kontras EQ selepas padanan aras, liputan, masking, karakter muzik dan kesinambungan (pemberat percubaan 35/25/20/10/10%). Sediakan sehingga dua alternatif. Tanda bukti lemah apabila tiada petikan sesuai. Bandingkan dengan Beta 8 menggunakan trek sama.
3. **Peak screening wajib.** Sweep log 4–12 kHz selama 20 s dengan kawalan manual dua arah, henti dan tamat automatik. Maksimum dua peak. S < T < E, Fc = T, Q anggaran = T/(E−S) dihadkan 2–10, T sahaja Q 5. Semak selepas pasang semula IEM, tiga nada, potongan sehingga 6 dB dan pengesahan muzik buta. Tiada boost dip.
4. **Sensitiviti sebelum macro.** 6–8 soalan A/B/C rawak dengan satu sampel berbeza, 1.5–6 dB. Laraskan jarak perbandingan sahaja. Precision pilihan melalui hasil, filtered pink noise 3-AFC 2-down/1-up. Papar anggaran hanya jika stabil. Simpan konteks IEM dan volum.
5. **Hybrid A/B.** Main A dan B dari titik sama, kemudian teruskan muzik dengan tukar bebas tanpa restart dan butang ulang. Semak crossfade 20–40 ms, aras dan klik. Minimum setiap sampel 3–4 s untuk saringan, 5 s macro, 6 s sub-bass, 5 s bass hingga vokal, 4 s presence dan treble, 6 s akhir.
6. **Preference.** 3 macro, 14–24 adaptive, sehingga 3 semakan dan 4 refinement, satu undian akhir. Had keseluruhan 43 termasuk saringan. Langkau tidak mengundi. Berhenti awal hanya apabila liputan dan keyakinan cukup.
7. **Validasi.** Cari petikan tidak digunakan berdasarkan sejarah playback sebenar. Nyatakan pertindihan jika perlu. Banding EQ akhir dengan asal, jangan tukar target berdasarkan satu undian. Semak notch berganda, pengasingan 711/5128, APRE, sasaran CSV tanpa notch, PEQ 6/10, APO dan Wavelet.
8. **UI dan PWA.** Gabung pratonton ke tiga tab utama. Uji 320–1280 px, Android, undo, latar belakang, JSON lama, cache upgrade dan offline. Banding masa dan memori dengan Beta 8. Kekalkan pemprosesan lokal, satu lagu dan tanpa kebergantungan AI.

Tempoh, had Q dan pemberat ialah parameter awal untuk diuji. Semak keputusan dengan muzik sebenar sebelum keluaran.
