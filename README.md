# Klepon Enhance — Final project package

## Fitur yang sudah ada
- UI responsif untuk Android/desktop.
- Upload video MP4/MOV/WEBM, batas 200 MB.
- Preview video sebelum proses.
- Output 720p / 1080p / 2K / 4K.
- Filter denoise, sharpening, brightness.
- Backend Node.js + FFmpeg.
- Status progres proses dan unduhan hasil MP4.
- File otomatis dibersihkan setelah sekitar 6 jam.

## Jalankan di server
Butuh Node.js 18+ dan akses terminal:
1. Upload/ekstrak seluruh folder project ke server Node.js.
2. Jalankan `npm install`.
3. Jalankan `npm start`.
4. Buka alamat server pada port 3000 (atau port dari environment `PORT`).

## Deploy ke Render
Project menyertakan `render.yaml`. Push seluruh folder ke repository GitHub, lalu di Render pilih New > Blueprint dan pilih repository tersebut. Render akan membaca konfigurasi. Pastikan layanan memiliki ruang disk cukup; file hasil disimpan sementara dan dibersihkan otomatis. Paket hosting, limit, dan biaya ditentukan oleh provider dan dapat berubah.

## Deploy dengan Docker
`docker build -t klepon-enhance .`
`docker run -p 3000:3000 klepon-enhance`

## Batasan penting
Mesin saat ini adalah pemrosesan FFmpeg konvensional: Lanczos scaling, hqdn3d denoise, unsharp sharpening, dan brightness. Ini BUKAN AI super-resolution dan tidak setara Wink. Upscale ke 2K/4K tidak menjamin detail baru. Untuk AI sungguhan perlu model super-resolution video terlatih, GPU server, antrean job, penyimpanan, dan pengujian kompatibilitas/biaya. Jangan mengiklankan fitur AI tersebut sebagai aktif sebelum integrasi dilakukan.

## Sebelum dibuka untuk umum
Tambahkan autentikasi/rate limiting, kuota pengguna, validasi durasi, penyimpanan object storage, pembatasan concurrency, dan pemantauan biaya. Jangan taruh kredensial di frontend.
