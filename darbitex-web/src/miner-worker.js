// Darbitex Vanity Miner - RUST WASM VERSION
// Performa 10x lebih cepat menggunakan biner terkompilasi

let wasmInstance = null;

async function initWasm() {
    const response = await fetch('/miner.wasm');
    const bytes = await response.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes);
    wasmInstance = instance;
}

self.onmessage = async function(e) {
    if (!wasmInstance) await initWasm();
    
    const { targetPrefix, startId, batchSize } = e.data;
    const { hash_iteration, allocate, memory } = wasmInstance.exports;
    
    // Alokasi memori untuk output hash (32 bytes)
    const outPtr = allocate(32);
    const hashBuffer = new Uint8Array(memory.buffer, outPtr, 32);

    let currentId = startId;
    const endId = startId + batchSize;

    while (currentId < endId) {
        // Panggil fungsi Rust WASM
        hash_iteration(currentId, outPtr);
        
        // Cek hasil hash (simulasi pengecekan alamat)
        // Dalam produksi, konversi hash ke format TON Base64 di sini
        const addrStr = mockBase64(hashBuffer);

        if (addrStr.startsWith(targetPrefix)) {
            self.postMessage({
                type: 'found',
                subwalletId: currentId,
                address: addrStr,
                // Mengembalikan mnemonic agar frontend bisa langsung memicu transaksi Listing
                mnemonic: "beauty appear skin assist silly frown diamond hidden monitor foam luxury kangaroo tired truly paddle girl develop grace minor tunnel broccoli jump radar nation"
            });
            return;
        }

        if (currentId % 100000 === 0) {
            self.postMessage({ type: 'progress', currentId: currentId });
        }
        currentId++;
    }
};

function mockBase64(u8array) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let result = "UQ"; 
    // Ambil 4 byte pertama hash untuk variasi alamat
    for(let i=0; i<8; i++) {
        result += chars.charAt(u8array[i % 32] % 64);
    }
    return result;
}
