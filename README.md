# Uh No!

Game kartu multiplayer di browser untuk 2–20 orang: cocokkan warna atau angka, habiskan kartumu duluan.

## Status

Tahap 6 dari 6, tinggal playtest dengan 10+ orang asli: main online di satu meja (2–10 orang) atau turnamen (11–20 orang), dengan meja 3D atau 2D, timer giliran, sambung ulang otomatis, rebutan, suara, dan gangguan dari penonton.

## Menjalankan

Butuh Node 22.19+ (22.x), 24, atau 26+.

```bash
npm install
npm run dev
```

Supaya HP di WiFi yang sama bisa ikut, jalankan perintah ini lalu buka alamat "Network" yang muncul:

```bash
npm run dev -w apps/web -- --host
```

## Tes

```bash
npm test
npm run typecheck
npm run test:e2e
```

`test:e2e` butuh Google Chrome terpasang.

## Struktur

- `packages/rules`: aturan main dan pembagian meja turnamen dalam TypeScript murni, tanpa UI, jaringan, atau timer. `GameState` memuat kartu semua pemain, jadi jangan dikirim ke client.
- `apps/web/src/worker`: server. Satu room adalah satu Durable Object. Logika room ada di `room.ts`; `viewFor` di file itu satu-satunya jalan keluar data ke client.
- `apps/web/src/client`: tampilan React. Meja 2D dan 3D ada di `board/`; kartu di tangan selalu HTML.
- `apps/web/src/shared`: isi pesan antara client dan server.

## Aturan

Mengikuti [aturan UNO di wikiHow](https://id.wikihow.com/Bermain-UNO): 108 kartu, 7 kartu per orang, dan main beberapa ronde sampai ada yang mencapai 500 poin. Pemenang ronde mendapat nilai semua kartu lawan: angka sesuai angkanya, kartu aksi berwarna 20, kartu pilih warna 50.

Yang tidak disebut di sana, atau sengaja dibuat berbeda:

- Kartu pembuka selalu kartu angka.
- Boleh mengambil kartu walau punya kartu yang cocok. Setelah itu hanya kartu yang baru diambil yang boleh dibuang.
- Tambah Pesanan dan Kompor Meledak tidak bisa ditumpuk atau dibalas.
- Kompor Meledak boleh dibuang kapan saja di giliranmu, sama seperti Koki Pilih.
- Selama sisa 1 kartu dan belum menekan "Siap!", pemain bisa ditangkap kapan saja.
- Efek kartu terakhir tidak dijalankan; pemainnya langsung menang.
- Kalau hanya berdua, Putar Meja melewati lawan.
- Rebutan: kartu dengan warna dan angka (atau aksi) yang persis sama dengan kartu teratas boleh dibuang di luar giliran. Permainan lanjut dari kursi perebut. Kartu pilih warna tidak bisa dipakai merebut.

## Turnamen

Kalau host memulai saat ada 11 orang atau lebih yang tersambung, ronde itu jadi turnamen. Semua mejanya ada di room yang sama.

| Jumlah pemain | Babak pertama | Final |
| --- | --- | --- |
| 11–15 | 3 meja (3–5 orang) | 6 orang |
| 16–20 | 4 meja (4–5 orang) | 8 orang |

- Pemain dibagi acak, dan 2 teratas tiap meja lolos. Final mulai sendiri 15 detik setelah meja terakhir selesai.
- Babak pertama dan final masing-masing satu ronde, paling lama 8 menit. Waktu habis, kartu paling sedikit menang.
- Peringkat: kartu paling sedikit, lalu total nilai kartu paling kecil (nilainya sama dengan skor biasa: aksi 20, pilih warna 50), lalu urutan duduk.
- Meja sendiri selesai: tampil papan semua meja. Yang gugur atau datang terlambat menonton final tanpa melihat kartu siapa pun.
- Skor sampai 500 hanya untuk main satu meja.

## Meja 3D

- Memakai React Three Fiber, dan baru diunduh saat meja dibuka. Nama dan tombol tetap HTML di atas kanvas.
- Kanvas hanya digambar ulang saat ada animasi. Tidak ada bayangan dinamis; meja 10 orang butuh sekitar 33 draw call dan 10 ribu segitiga.
- Kalau animasinya di bawah sekitar 22 fps, resolusinya diturunkan, lalu dipindah ke 2D kalau masih berat. Pemain yang memilih 3D sendiri tidak dipindahkan.
- Tanpa WebGL 2, atau kalau 3D gagal dimuat, meja 2D dipakai.

## Suara dan gangguan penonton

- Semua suara dibuat langsung di browser (`client/sound/synth.ts`), jadi tidak ada file audio. Browser baru mengizinkan suara setelah layar disentuh. Tombol senyap ada di pojok meja dan pilihannya diingat.
- Penonton meja yang sedang main bisa melempar tomat, mengirim asap, atau memukul panci. Semua orang melihat dan mendengarnya, tapi permainan tidak berubah dan tombol tetap bisa disentuh.
- Satu penonton bisa mengganggu tiap 10 detik, dan antar gangguan dari siapa pun ada jeda 3 detik. Jadi hanya satu yang tampil dalam satu waktu.

## Timer dan koneksi

- Satu giliran 20 detik. Lewat dari itu, otomatis ambil 1 kartu dan giliran pindah. Kartu yang baru diambil tidak menambah waktu.
- Pemain yang terputus tetap punya kursi dan kartunya. Gilirannya dilewati timer sampai ia kembali.
- Kalau semua orang pergi, game dijeda, termasuk batas 8 menit turnamen. Room yang kosong 24 jam dihapus.
- Client mengecek koneksi tiap 15 detik dan menyambung ulang sendiri. Server menutup koneksi yang diam lebih dari 90 detik.

Nama di kode sengaja netral supaya tema bisa diganti lewat `apps/web/src/client/text.ts`:

| Kode | Tema dapur |
| --- | --- |
| `green` / `red` / `blue` / `yellow` | Sayur / Daging / Laut / Bumbu |
| `skip` | Kompor Mati |
| `reverse` | Putar Meja |
| `draw2` | Tambah Pesanan |
| `wild` | Koki Pilih |
| `wild4` | Kompor Meledak |
