# Floodora Balikpapan

Dashboard prototipe pemantauan ketinggian air dan peringatan dini banjir di Balikpapan. Proyek ini juga memuat survei minat beli untuk mata kuliah Kewirausahaan Berbasis Teknologi.

- [Website Floodora](https://floodora-balikpapan-itk.deed.page/)
- [Rekap survei](https://floodora-balikpapan-itk.deed.page/#rekap-survei)

## Fitur

- Dashboard, riwayat data, ambang peringatan, dan panduan prototipe.
- Survei pilihan Iya atau Tidak dengan nama panggilan opsional.
- Rekap publik berisi jumlah dan persentase jawaban aktif.
- Halaman pengelola untuk meninjau, mengeluarkan, dan memulihkan jawaban.

## Build

Jalankan perintah berikut dengan Node.js.

```sh
node scripts/build.mjs
```

Perintah tersebut membuat `dist/server/index.js`. Folder `public/` berisi dashboard, formulir masuk pengelola, dan asetnya. Worker memeriksa sesi pengelola sebelum mengirim daftar respons.

Survei menggunakan Cloudflare D1 dengan binding `DB`. Terapkan migrasi di `drizzle/` secara berurutan. Halaman pengelola menggunakan kode akses Floodora. Simpan verifikasi kode di variabel rahasia `SURVEY_ADMIN_CODE_PROOF`. Sesi pengelola disimpan sebagai hash di D1 dan otomatis kedaluwarsa. Untuk penerbitan pada domain berbeda, sesuaikan daftar origin di `worker.js`, atribut `data-survey-origin` untuk halaman yang memakai API, serta Content Security Policy di `public/kelola-survei.html`.

Kode di repositori ini tidak menyertakan token penerbitan atau data jawaban survei.
