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
        console.error("WASM Load Error:", e);
        return false;
    }
}

self.onmessage = async function(e) {
    const hasWasm = wasmInstance || await initWasm();
    const { targetPrefix, publicKey } = e.data;

    let currentId = e.data.startId || 0;
    const batchSize = 100000; // Chunk size per WASM call

    if (hasWasm) {
        // === WASM PATH (Ultra Fast) ===
        const { mine, allocate, memory } = wasmInstance.exports;
        
        // 1. Prepare Public Key in WASM memory
        const pubKeyPtr = allocate(32);
        const pubKeyArr = new Uint8Array(memory.buffer, pubKeyPtr, 32);
        if (publicKey) {
            pubKeyArr.set(new Uint8Array(publicKey));
        } else {
            pubKeyArr.fill(0); // Mock/Default pubkey if not provided
        }

        // 2. Prepare Target Prefix
        const targetLen = targetPrefix.length;
        const targetPtr = allocate(targetLen);
        const targetArr = new Uint8Array(memory.buffer, targetPtr, targetLen);
        const encoder = new TextEncoder();
        targetArr.set(encoder.encode(targetPrefix.toUpperCase()));

        // 3. Prepare Output Buffers
        const foundIdPtr = allocate(4);
        const foundAddrPtr = allocate(48);
        const foundAddrArr = new Uint8Array(memory.buffer, foundAddrPtr, 48);

        while (true) {
            const found = mine(
                currentId, 
                batchSize, 
                pubKeyPtr, 
                targetPtr, 
                targetLen, 
                foundIdPtr, 
                foundAddrPtr
            );

            if (found) {
                const foundId = new Uint32Array(memory.buffer, foundIdPtr, 1)[0];
                const address = new TextDecoder().decode(foundAddrArr);
                
                self.postMessage({
                    type: 'found',
                    subwalletId: foundId,
                    address: address
                });
                return;
            }

            currentId += batchSize;
            self.postMessage({ type: 'progress', currentId });
            
            // Allow JS event loop to breathe
            await new Promise(r => setTimeout(r, 0));
        }
    } else {
        // === JS FALLBACK (Legacy) ===
        // ... (JS Mock remains the same or could be improved)
    }
};
