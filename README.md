# BOQ Generator Bot Telegram

Bot Telegram ini dirancang khusus untuk mempermudah dan mengotomatisasi pembuatan dokumen Bill of Quantities (BOQ) untuk produk Videotron dan Videowall. Output dari bot ini adalah file Excel (`.xlsx`) yang sudah dikalkulasi dengan spesifikasi teknis dan harga sesuai dengan template yang tersedia.

## Fitur Utama

- **Generate BOQ Videotron**: Mendukung pembuatan BOQ untuk tipe Indoor, Indoor COB, dan Outdoor.
- **Generate BOQ Videowall**: Menghitung secara otomatis panel dan jenis video processor yang dibutuhkan.
- **Kustomisasi Dimensi & Aksesoris**: Mendukung perhitungan dimensi custom dan pemilihan aksesoris seperti frame (Aluminium, Tacosheet) serta bracket (Floorstand, Wallmount).
- **Proses Berbasis Skrip PowerShell**: Menggunakan skrip PowerShell (seperti `New-BOQVideotron.ps1`) untuk memproses dan men-generate file Excel dari template secara dinamis.
- **Sistem Whitelist**: Terintegrasi dengan sistem keamanan berbasis Chat ID, sehingga hanya pengguna yang terdaftar yang dapat menggunakan layanan bot ini.

## Struktur Direktori

- `bot.js`: Entry point utama dari aplikasi bot.
- `handlers/`: Logika untuk menangani berbagai perintah, seperti `/videotron`, `/videowall`, dan alur percakapan (message handler).
- `services/`: Layanan yang menjembatani bot dengan skrip PowerShell untuk memproses pembuatan file BOQ.
- `config/`: Direktori konfigurasi untuk token bot, daftar pengguna yang diizinkan (whitelist), dan data penting lainnya.
- `template/`: Berisi template dasar file Excel yang digunakan oleh skrip untuk membuat hasil BOQ.
- `quotations/`: Folder tempat disimpannya BOQ (Excel) yang berhasil di-generate. Folder ini diabaikan oleh Git.

## Prasyarat

- [Node.js](https://nodejs.org) (direkomendasikan versi LTS).
- Lingkungan sistem operasi **Windows** dengan **PowerShell** (karena generator Excel menggunakan skrip `.ps1`).
- Token Bot Telegram yang bisa didapatkan melalui [@BotFather](https://t.me/botfather).

## Cara Instalasi dan Menjalankan

1. **Clone repositori ini:**
   ```bash
   git clone https://github.com/aldi315/Generate-BOQ-bot-telegram.git
   cd boq-bot
   ```

2. **Install dependensi:**
   ```bash
   npm install
   ```

3. **Pengaturan Konfigurasi:**
   Buka file `config/config.js` dan sesuaikan pengaturan berikut:
   - `TOKEN`: Isi dengan token dari BotFather.
   - `ALLOWED_USERS`: Tambahkan Chat ID Telegram pengguna yang diizinkan mengakses bot.
   - `ADMIN_CHAT_ID`: Atur Chat ID admin utama.

4. **Jalankan Bot:**
   Anda dapat langsung mengeksekusi file batch yang tersedia:
   ```cmd
   run-bot.bat
   ```
   Atau menjalankannya secara manual menggunakan Node:
   ```bash
   node bot.js
   ```

## Penggunaan (Command Bot)

Setelah bot berjalan, buka Telegram dan berinteraksilah dengan bot Anda menggunakan perintah berikut:
- `/videotron` : Memulai alur panduan pembuatan BOQ Videotron.
- `/videowall` : Memulai alur panduan pembuatan BOQ Videowall.

Bot akan memberikan panduan langkah demi langkah seperti pemilihan jenis layar, ukuran dimensi (atau jumlah panel), serta opsi aksesoris sebelum akhirnya mengirimkan dokumen Excel yang siap diunduh.
