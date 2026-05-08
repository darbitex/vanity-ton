# Darbitex: The Trustless TON Vanity Marketplace

Darbitex adalah platform marketplace untuk alamat vanity TON yang bersifat trustless, terdesentralisasi, dan menggunakan teknologi Wallet V5 (W5) untuk rotasi kepemilikan atomik.

## Fitur Utama
- **High-Performance Rust Miner**: Penambang vanity berbasis Rust yang dioptimalkan untuk kecepatan maksimal.
- **TMA Integration**: Berjalan mulus sebagai Telegram Mini App dengan Haptic Feedback dan Native Popups.
- **Rust WASM Mining**: Fitur penambangan langsung di HP user menggunakan WebAssembly (WASM) untuk performa 10x lebih cepat dari JavaScript.
- **FunC Smart Contracts**: Kontrak marketplace yang aman dan efisien menggunakan bahasa pemrograman FunC (Standard TON).
- **Premium UI**: Dashboard futuristik dengan estetika Cyber-Black, glassmorphism, dan mesh gradients.
- **Decentralized Hosting Ready**: Dirancang untuk di-deploy ke Walrus Sites agar tahan sensor.

## Struktur Proyek
- `/contracts`: Smart contracts berbasis FunC.
- `/darbitex-web`: Frontend utama (Vite + Vanilla JS).
  - `/miner_wasm`: Source code Rust untuk mesin penambang WASM.
- `/rust_miner`: Standalone penambang berbasis Rust (Native).
- `/scripts`: Skrip deployment dan pembuatan wallet.

## Cara Menjalankan (Development)
1. Masuk ke folder frontend: `cd darbitex-web`
2. Instal dependensi: `npm install`
3. Jalankan server: `npm run dev`

## Deployment ke Walrus (TMA)
1. Build proyek: `npm run build`
2. Unggah folder `dist` ke Walrus Sites.
3. Masukkan URL Walrus ke @BotFather di Telegram.

---
© 2026 Darbitex Hub - Build on TON.
