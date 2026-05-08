"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@ton/core");
const worker_threads_1 = require("worker_threads");
const os = __importStar(require("os"));
const crypto = __importStar(require("crypto"));
/**
 * TON Wallet V5 (W5) Vanity Address Miner untuk Darbitex
 *
 * KONSEP INTELIJEN DARBITEX:
 * Alih-alih melakukan brute-force Seed Phrase (yang sangat lambat karena PBKDF2),
 * miner ini melakukan brute-force pada `subwallet_id` menggunakan SATU Master Keypair.
 * Karena Darbitex menggunakan sistem "1-Click Auto Rotation" (W5 Extension lock),
 * setiap vanity address yang dihasilkan dari Master Keypair ini dapat "dipindahtangankan"
 * ke Buyer tanpa harus memberikan Master Seed Phrase.
 */
// Konstanta Code W5 (Tonkeeper Wallet V5 R1 standard)
// Anda harus mengganti hex ini dengan cell hex asli dari kontrak W5 yang Anda gunakan
const W5_CODE_HEX = "b5ee9c7241021401000281000114ff00f4a413f4bcf2c80b01020120020d020148030402dcd020d749c120915b8f6320d70b1f2082106578746ebd21821073696e74bdb0925f03e082106578746eba8eb48020d72101d074d721fa4030fa44f828fa443058bd915be0ed44d0810141d721f4058307f40e6fa1319130e18040d721707fdb3ce03120d749810280b99130e070e2100f020120050c020120060902016e07080019adce76a2684020eb90eb85ffc00019af1df6a2684010eb90eb858fc00201480a0b0017b325fb51341c75c875c2c7e00011b262fb513435c280200019be5f0f6a2684080a0eb90fa02c0102f20e011e20d70b1f82107369676ebaf2e08a7f0f01e68ef0eda2edfb218308d722028308d723208020d721d31fd31fd31fed44d0d200d31f20d31fd3ffd70a000af90140ccf9109a28945f0adb31e1f2c087df02b35007b0f2d0845125baf2e0855036baf2e086f823bbf2d0882292f800de01a47fc8ca00cb1f01cf16c9ed542092f80fde70db3cd81003f6eda2edfb02f404216e926c218e4c0221d73930709421c700b38e2d01d72820761e436c20d749c008f2e09320d74ac002f2e09320d71d06c712c2005230b0f2d089d74cd7393001a4e86c128407bbf2e093d74ac000f2e093ed55e2d20001c000915be0ebd72c08142091709601d72c081c12e25210b1e30f20d74a111213009601fa4001fa44f828fa443058baf2e091ed44d0810141d718f405049d7fc8ca0040048307f453f2e08b8e14038307f45bf2e08c22d70a00216e01b3b0f2d090e2c85003cf1612f400c9ed54007230d72c08248e2d21f2e092d200ed44d0d2005113baf2d08f54503091319c01810140d721d70a00f2e08ee2c8ca0058cf16c9ed5493f2c08de20010935bdb31e1d74cd0b4d6c35e";
const W5_CODE_CELL = core_1.Cell.fromBoc(Buffer.from(W5_CODE_HEX, 'hex'))[0];
if (worker_threads_1.isMainThread) {
    // --- MAIN THREAD (Controller) ---
    async function main() {
        console.log("🚀 Memulai Darbitex High-Speed Vanity Miner...");
        // 1. Darbitex Master Key (Sebaiknya di-load dari .env)
        // Untuk simulasi, kita buat dummy public key 32-bytes
        const masterPublicKey = crypto.randomBytes(32);
        const targetPrefix = "des"; // Kita uji dengan awalan yang lebih pendek ("des") agar cepat terlihat
        const targetSuffix = ""; // Kosongkan jika tidak ada target suffix
        const numCores = os.cpus().length;
        const batchSize = 100_000; // Tiap worker mencari 100rb ID sebelum minta batch baru
        let currentSubwalletId = 0;
        console.log(`Menggunakan ${numCores} CPU Cores. Target Prefix: "${targetPrefix}"`);
        // Spawning Workers
        for (let i = 0; i < numCores; i++) {
            spawnWorker(masterPublicKey, targetPrefix, targetSuffix, currentSubwalletId, batchSize, i);
            currentSubwalletId += batchSize;
        }
        function spawnWorker(pubKey, prefix, suffix, startId, bSize, wId) {
            const worker = new worker_threads_1.Worker(__filename, {
                workerData: { publicKeyBuf: pubKey, prefix, suffix, startSubwalletId: startId, batchSize: bSize, workerId: wId }
            });
            worker.on('message', (msg) => {
                if (msg.type === 'found') {
                    console.log(`\n🎉 [Worker ${wId}] VANITY FOUND! 🎉`);
                    console.log(`Address:       ${msg.address}`);
                    console.log(`Subwallet ID:  ${msg.subwalletId}`);
                    console.log(`-------------------------------------------------`);
                    console.log(`Simpan Subwallet ID ini! Darbitex akan menggunakan ID ini untuk me-deploy dan men-transfer via W5 Extension.\n`);
                    process.exit(0); // Hentikan semua worker jika sudah ketemu
                }
                else if (msg.type === 'batch_done') {
                    // Berikan batch ID baru ke worker ini
                    currentSubwalletId += batchSize;
                    worker.postMessage({ type: 'new_batch', startSubwalletId: currentSubwalletId });
                }
            });
            worker.on('error', (err) => console.error(`Worker ${wId} Error:`, err));
        }
    }
    main();
}
else {
    // --- WORKER THREAD (Miner) ---
    let { publicKeyBuf, prefix, suffix, startSubwalletId, batchSize, workerId } = worker_threads_1.workerData;
    // Fungsi untuk mempercepat perbandingan string (case-insensitive)
    const p = prefix.toLowerCase();
    const s = suffix.toLowerCase();
    function mineBatch(startId) {
        for (let i = 0; i < batchSize; i++) {
            const currentId = startId + i;
            // 1. Bangun Data Cell W5
            // Struktur State W5: subwallet_id (32), public_key (256), extensions_dict (dict) dll.
            // CATATAN: Format ini harus PERSIS dengan `storage` W5.
            const dataCell = (0, core_1.beginCell)()
                .storeUint(currentId, 32) // subwallet_id
                .storeBuffer(Buffer.from(publicKeyBuf)) // public_key
                // Tambahkan field state W5 lainnya jika diperlukan oleh smart contract
                .storeUint(0, 1) // empty extensions dict
                .endCell();
            // 2. Hitung StateInit
            const stateInit = (0, core_1.beginCell)()
                .storeUint(0, 2) // split_depth, special (none)
                .storeMaybeRef(W5_CODE_CELL)
                .storeMaybeRef(dataCell)
                .storeUint(0, 1) // no library
                .endCell();
            // 3. Hash StateInit untuk mendapatkan address (Workchain 0)
            const hash = stateInit.hash();
            // 4. Encode hash ke string address TON (User-Friendly Address)
            // EQ (Bounceable) atau UQ (Non-Bounceable)
            const address = new core_1.Address(0, hash);
            const addressStr = address.toString({ urlSafe: true, bounceable: true }).toLowerCase();
            // 5. Cek kecocokan Vanity
            // addressStr format: misal eq...
            // Karakter prefix asli TON mulai di indeks ke-2 (eqDAR...)
            const vanityPart = addressStr.substring(2);
            if (vanityPart.startsWith(p) && (s === '' || vanityPart.endsWith(s))) {
                worker_threads_1.parentPort?.postMessage({
                    type: 'found',
                    address: address.toString({ urlSafe: true, bounceable: true }),
                    subwalletId: currentId
                });
                return;
            }
        }
        // Jika batch selesai dan tidak ketemu, minta batch baru
        worker_threads_1.parentPort?.postMessage({ type: 'batch_done' });
    }
    // Mulai mining batch pertama
    mineBatch(startSubwalletId);
    // Dengarkan perintah batch baru dari Main Thread
    worker_threads_1.parentPort?.on('message', (msg) => {
        if (msg.type === 'new_batch') {
            mineBatch(msg.startSubwalletId);
        }
    });
}
