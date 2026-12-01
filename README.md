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

Perintah tersebut membuat `dist/server/index.js`. Folder `public/` berisi halaman dan aset publik. Folder `private/` berisi halaman pengelola yang dilayani oleh Worker setelah pemeriksaan akses.

Survei menggunakan Cloudflare D1 dengan binding `DB`. Terapkan migrasi di `drizzle/` secara berurutan. Halaman pengelola menggunakan identitas dari platform hosting dan nilai rahasia `SURVEY_ADMIN_EMAIL`. Untuk penerbitan pada domain berbeda, sesuaikan daftar origin situs di `worker.js` dan alamat API untuk halaman publik.

Kode di repositori ini tidak menyertakan token penerbitan atau data jawaban survei.
