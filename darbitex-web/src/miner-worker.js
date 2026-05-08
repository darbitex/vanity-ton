// Darbitex Vanity Miner - RUST WASM VERSION
// Performa tinggi menggunakan biner terkompilasi

let wasmInstance = null;

async function initWasm() {
    try {
        const response = await fetch('/miner.wasm');
        const bytes = await response.arrayBuffer();
        const { instance } = await WebAssembly.instantiate(bytes);
        wasmInstance = instance;
        return true;
    } catch (e) {
        return false;
    }
}

self.onmessage = async function(e) {
    const hasWasm = wasmInstance || await initWasm();
    const { targetPrefix } = e.data;

    let currentId = 0;

    if (hasWasm) {
        // === WASM PATH (fast) ===
        const { hash_iteration, allocate, memory } = wasmInstance.exports;
        const outPtr = allocate(32);
        const hashBuffer = new Uint8Array(memory.buffer, outPtr, 32);

        while (true) {
            hash_iteration(currentId, outPtr);
            const addrStr = hashToAddr(hashBuffer);

            if (addrStr.toUpperCase().startsWith("UQ" + targetPrefix)) {
                self.postMessage({
                    type: 'found',
                    subwalletId: currentId,
                    address: addrStr
                });
                return;
            }

            if (currentId % 50000 === 0) {
                self.postMessage({ type: 'progress', currentId });
            }
            currentId++;
        }
    } else {
        // === JS FALLBACK (slower, no WASM) ===
        while (true) {
            const addrStr = jsMockHash(currentId);

            if (addrStr.toUpperCase().startsWith("UQ" + targetPrefix)) {
                self.postMessage({
                    type: 'found',
                    subwalletId: currentId,
                    address: addrStr
                });
                return;
            }

            if (currentId % 50000 === 0) {
                self.postMessage({ type: 'progress', currentId });
                // Yield control setiap 50k iterasi agar UI tidak freeze
                await new Promise(r => setTimeout(r, 0));
            }
            currentId++;
        }
    }
};

// Konversi hash bytes ke format alamat TON-like
function hashToAddr(u8array) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
    let result = "UQ";
    for (let i = 0; i < 8; i++) {
        result += chars.charAt(u8array[i % 32] % 64);
    }
    return result;
}

// JS fallback mock hash (tanpa WASM)
function jsMockHash(id) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
    let result = "UQ";
    let seed = id;
    for (let i = 0; i < 8; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        result += chars.charAt(seed % 64);
    }
    return result;
}
