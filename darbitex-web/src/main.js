import { TonConnectUI } from '@tonconnect/ui';
import { TonClient, fromNano, toNano, Address, beginCell } from '@ton/ton';
import { getHttpEndpoint } from '@orbs-network/ton-access';

// ═══════════════════════════════════════════
// 1. CONFIGURATION (Last Deploy: 2026-05-09)
// ═══════════════════════════════════════════
const MARKET_ADDRESS = "EQCcSi15UKFx0nZcoCw7Um3ouR4yU79kzI0K_FY_vuQojafy";

// Telegram WebApp - Graceful degradation
const tg = window.Telegram?.WebApp;
const isTMA = !!tg?.initData;
if (tg) {
    tg.expand();
    tg.ready?.();
    if (tg.isVersionAtLeast?.('6.1')) tg.setHeaderColor('#030303');
}

function haptic(type = 'light') {
    try { tg?.HapticFeedback?.impactOccurred(type); } catch {}
}

function showAlert(msg) {
    if (isTMA) tg.showAlert(msg);
    else alert(msg);
}

// TON Client with automatic endpoint discovery
let tonClient;
async function initTonClient() {
    try {
        const endpoint = await getHttpEndpoint({ network: 'testnet' });
        tonClient = new TonClient({ endpoint });
        console.log("TON Client initialized with:", endpoint);
    } catch (e) {
        console.error("Failed to init TON client:", e);
        // Last resort fallback
        tonClient = new TonClient({ endpoint: "https://testnet.toncenter.com/api/v2/jsonRPC" });
    }
}
await initTonClient();

// TonConnect - manifest harus URL absolut yang bisa diakses publik
const MANIFEST_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? `${window.location.origin}/tonconnect-manifest.json`
    : 'https://niocoin.wal.app/tonconnect-manifest.json';

let tonConnectUI;
try {
    tonConnectUI = new TonConnectUI({
        manifestUrl: MANIFEST_URL,
        buttonRootId: 'ton-connect'
    });
} catch (e) {
    console.error('TonConnect init error:', e);
    // Fallback: create without manifest (limited functionality)
    tonConnectUI = new TonConnectUI({
        manifestUrl: `${window.location.origin}/tonconnect-manifest.json`,
        buttonRootId: 'ton-connect'
    });
}

// ═══════════════════════════════════════════
// 2. STATE
// ═══════════════════════════════════════════
let connectedAddress = null;
let connectedPublicKey = null; // Store public key for mining
let minedAddresses = []; // Addresses mined in this session

// ═══════════════════════════════════════════
// 3. WALLET & BALANCE
// ═══════════════════════════════════════════
const balanceDisplay = document.getElementById('wallet-balance');
const portfolioAddr = document.getElementById('portfolio-addr');

tonConnectUI.onStatusChange(async (wallet) => {
    if (wallet) {
        connectedAddress = Address.parse(wallet.account.address);
        connectedPublicKey = wallet.account.publicKey; // Hex string from TonConnect
        try {
            const balance = await tonClient.getBalance(connectedAddress);
            balanceDisplay.innerText = `${parseFloat(fromNano(balance)).toFixed(2)} TON`;
            balanceDisplay.style.display = 'block';
        } catch { balanceDisplay.innerText = '— TON'; balanceDisplay.style.display = 'block'; }

        // Show address in portfolio
        portfolioAddr.innerText = connectedAddress.toString();
        portfolioAddr.style.display = 'block';

        // Load portfolio
        loadPortfolio();
    } else {
        connectedAddress = null;
        balanceDisplay.style.display = 'none';
        portfolioAddr.style.display = 'none';
    }
});

// ═══════════════════════════════════════════
// 4. NAVIGATION
// ═══════════════════════════════════════════
const tabs = document.querySelectorAll('.nav-tab');
const views = document.querySelectorAll('.view-section');

tabs.forEach(tab => {
    tab.addEventListener('click', () => {
        const target = tab.getAttribute('data-view');
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        views.forEach(v => v.classList.remove('active'));
        document.getElementById(`view-${target}`).classList.add('active');
        haptic();
    });
});

// ═══════════════════════════════════════════
// 5. MARKETPLACE: FETCH & RENDER FROM CHAIN
// ═══════════════════════════════════════════
const marketGrid = document.getElementById('market-grid');
const searchInput = document.getElementById('search-input');

let allListings = []; // Cache listings from chain

async function fetchListingsFromChain() {
    marketGrid.innerHTML = '<div class="empty-state"><div class="empty-icon">⏳</div><p>Loading from blockchain...</p></div>';

    try {
        const marketAddr = Address.parse(MARKET_ADDRESS);
        const state = await tonClient.getContractState(marketAddr);

        if (!state.data) {
            allListings = [];
            renderMarket();
            return;
        }

        // Parse contract data: [admin_address, listings_dict, fee_percentage]
        const { Cell, Dictionary, Slice } = await import('@ton/core');
        const dataCell = Cell.fromBoc(state.data)[0];
        const ds = dataCell.beginParse();
        ds.loadAddress(); // skip admin
        const dictCell = ds.loadMaybeRef(); // listings dict
        // ds.loadUint(8); // skip fee

        if (!dictCell) {
            allListings = [];
            renderMarket();
            return;
        }

        // Parse dictionary: key=256bit addr_hash, value=slice(seller_addr, price)
        const dict = Dictionary.loadDirect(
            Dictionary.Keys.BigUint(256),
            Dictionary.Values.Cell(),
            dictCell
        );

        const listings = [];
        for (const [key, valueCell] of dict) {
            try {
                const vs = valueCell.beginParse();
                const seller = vs.loadAddress();
                const price = vs.loadCoins();
                // Reconstruct address from hash (workchain 0)
                const addrHex = key.toString(16).padStart(64, '0');
                const addrRaw = `0:${addrHex}`;
                const addr = Address.parseRaw(addrRaw);

                listings.push({
                    addr: addr.toString(),
                    addrHash: addrHex,
                    seller: seller.toString(),
                    price: fromNano(price),
                    prefix: addr.toString().slice(2, 6).toUpperCase()
                });
            } catch {}
        }

        allListings = listings;
        renderMarket();
    } catch (e) {
        console.error('Failed to fetch listings:', e);
        // Retry with alternate endpoint
        currentEndpoint = (currentEndpoint + 1) % RPC_ENDPOINTS.length;
        tonClient = new TonClient({ endpoint: RPC_ENDPOINTS[currentEndpoint] });
        marketGrid.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><p>Network error. <a href="#" id="retry-fetch" style="color: var(--accent-primary)">Retry</a></p></div>`;
        document.getElementById('retry-fetch')?.addEventListener('click', (ev) => {
            ev.preventDefault();
            fetchListingsFromChain();
        });
    }
}

function renderMarket(filter = '') {
    const items = filter
        ? allListings.filter(i => i.addr.toLowerCase().includes(filter.toLowerCase()) || i.prefix.toLowerCase().includes(filter.toLowerCase()))
        : allListings;

    if (items.length === 0 && !filter) {
        marketGrid.innerHTML = '<div class="empty-state"><div class="empty-icon">📭</div><p>No listings on marketplace yet.<br>Be the first to <strong>Forge</strong> one!</p></div>';
        document.getElementById('stat-listed').textContent = '0';
        document.getElementById('stat-floor').textContent = '—';
        document.getElementById('stat-volume').textContent = '0';
        return;
    }

    if (items.length === 0 && filter) {
        marketGrid.innerHTML = '<div class="empty-state"><div class="empty-icon">🔍</div><p>No results for "' + filter + '"</p></div>';
        return;
    }

    marketGrid.innerHTML = items.map(item => `
        <div class="card">
            <div class="card-tag">VANITY</div>
            <div class="card-title">${item.prefix}</div>
            <div class="card-addr">${item.addr}</div>
            <div class="card-footer">
                <div class="card-price">${parseFloat(item.price).toFixed(2)} TON</div>
                <button class="card-btn" data-addr="${item.addr}" data-price="${item.price}">Buy Now</button>
            </div>
        </div>
    `).join('');

    // Attach buy handlers
    marketGrid.querySelectorAll('.card-btn').forEach(btn => {
        btn.addEventListener('click', () => handleBuy(btn.dataset.addr, btn.dataset.price));
    });

    // Update stats
    document.getElementById('stat-listed').textContent = items.length;
    document.getElementById('stat-floor').textContent = Math.min(...items.map(i => parseFloat(i.price))).toFixed(2);
    document.getElementById('stat-volume').textContent = items.reduce((s, i) => s + parseFloat(i.price), 0).toFixed(1);
}

searchInput.addEventListener('input', () => renderMarket(searchInput.value));

// Fetch on load
fetchListingsFromChain();

// ═══════════════════════════════════════════
// 6. BUY HANDLER
// ═══════════════════════════════════════════
async function handleBuy(addr, price) {
    if (!tonConnectUI.connected) { showAlert("Connect your wallet first!"); return; }
    haptic('medium');

    try {
        const vanityAddr = Address.parse(addr);
        const body = beginCell()
            .storeUint(0x5678, 32)
            .storeUint(0, 64)
            .storeAddress(vanityAddr)
            .endCell();

        const tx = {
            validUntil: Math.floor(Date.now() / 1000) + 600,
            messages: [{
                address: MARKET_ADDRESS,
                amount: toNano((parseFloat(price) + 0.05).toString()).toString(),
                payload: body.toBoc().toString('base64')
            }]
        };

        await tonConnectUI.sendTransaction(tx);
        haptic('heavy');
        showAlert(`Purchase of ${price} TON sent! Check portfolio.`);
    } catch (e) {
        showAlert("Transaction failed: " + e.message);
    }
}

// ═══════════════════════════════════════════
// 7. FORGE: IMPORT PRIVATE KEY
// ═══════════════════════════════════════════
const btnImport = document.getElementById('btn-import');
const inputPrivkey = document.getElementById('import-privkey');
const inputAddress = document.getElementById('import-address');
const inputPrice = document.getElementById('import-price');

btnImport.addEventListener('click', async () => {
    if (!tonConnectUI.connected) { showAlert("Connect your wallet first!"); return; }

    const privkey = inputPrivkey.value.trim();
    const addrStr = inputAddress.value.trim();

    // Validate private key (hex, 64 chars)
    if (!/^[0-9a-fA-F]{64}$/.test(privkey)) {
        showAlert("Invalid private key! Must be 64 hex characters.");
        return;
    }

    // Validate vanity address
    try {
        Address.parse(addrStr);
    } catch {
        showAlert("Invalid TON address format!");
        return;
    }

    const price = parseFloat(inputPrice.value);
    if (!price || price < 0.1) {
        showAlert("Price must be at least 0.1 TON");
        return;
    }

    haptic('medium');
    btnImport.textContent = 'Listing...';

    try {
        await handleListVanity(addrStr, price.toString());
        btnImport.textContent = '⚡ Verify & List';
        inputPrivkey.value = '';
        inputAddress.value = '';
    } catch (e) {
        showAlert("Error: " + e.message);
        btnImport.textContent = '⚡ Verify & List';
    }
});

// ═══════════════════════════════════════════
// 8. FORGE: MINING
// ═══════════════════════════════════════════
const startBtn = document.getElementById('start-mine');
const statusPanel = document.getElementById('mine-status');
const hashCountDisplay = document.getElementById('hash-count');
const hashRateDisplay = document.getElementById('hash-rate');
const mineStatusText = document.getElementById('mine-status-text');
const targetInput = document.getElementById('mine-input');

let minerWorker = null;
let mining = false;

startBtn.addEventListener('click', () => {
    if (mining) {
        minerWorker.terminate();
        mining = false;
        startBtn.innerText = '⛏ Start Mining';
        mineStatusText.textContent = 'Stopped';
        mineStatusText.classList.remove('mining-active');
        return;
    }

    const target = targetInput.value.toUpperCase() || "VAN";
    if (target.length < 2) { showAlert("Prefix must be at least 2 characters."); return; }

    mining = true;
    startBtn.innerText = '⏹ Stop Mining';
    statusPanel.style.display = 'block';
    mineStatusText.textContent = 'Mining...';
    mineStatusText.classList.add('mining-active');
    haptic('heavy');

    let totalHashes = 0;
    const startTime = Date.now();

    // Convert hex public key to Uint8Array
    let pubKeyBuf = null;
    if (connectedPublicKey) {
        pubKeyBuf = new Uint8Array(connectedPublicKey.match(/.{1,2}/g).map(byte => parseInt(byte, 16)));
    } else {
        // Fallback: Use a random/dummy key if not connected (for demo purposes)
        pubKeyBuf = new Uint8Array(32).fill(0);
    }

    minerWorker = new Worker(new URL('./miner-worker.js', import.meta.url));
    minerWorker.postMessage({ 
        targetPrefix: target, 
        publicKey: pubKeyBuf,
        startId: Math.floor(Math.random() * 1000000) // Start at a random offset
    });

    minerWorker.onmessage = (e) => {
        if (e.data.type === 'progress') {
            totalHashes = e.data.currentId;
            hashCountDisplay.innerText = totalHashes.toLocaleString();
            const elapsed = (Date.now() - startTime) / 1000;
            hashRateDisplay.innerText = `${Math.floor(totalHashes / elapsed).toLocaleString()} H/s`;
        }

        if (e.data.type === 'found') {
            mining = false;
            startBtn.innerText = '⛏ Start Mining';
            mineStatusText.textContent = 'Found!';
            mineStatusText.classList.remove('mining-active');
            haptic('heavy');

            // Save to mined list
            minedAddresses.push({
                addr: e.data.address,
                mnemonic: e.data.mnemonic,
                subwalletId: e.data.subwalletId,
                foundAt: new Date().toISOString()
            });
            renderMinedSection();

            if (isTMA) {
                tg.showPopup({
                    title: '🎉 Vanity Found!',
                    message: `Address: ${e.data.address}\n\nList it on the marketplace?`,
                    buttons: [
                        { id: 'list', type: 'default', text: 'List Now' },
                        { id: 'save', type: 'default', text: 'Save for Later' },
                        { type: 'cancel' }
                    ]
                }, (btnId) => {
                    if (btnId === 'list') {
                        const price = prompt("Sale price (TON):", "1.0");
                        if (price) handleListVanity(e.data.address, price);
                    }
                });
            } else {
                const price = prompt(`Vanity Found: ${e.data.address}\n\nEnter sale price (TON):`, "1.0");
                if (price) handleListVanity(e.data.address, price);
            }
        }
    };
});

// ═══════════════════════════════════════════
// 9. LIST TO CONTRACT
// ═══════════════════════════════════════════
async function handleListVanity(vanityAddrStr, priceTON) {
    if (!tonConnectUI.connected) { showAlert("Connect your wallet first!"); return; }

    try {
        const vanityAddr = Address.parse(vanityAddrStr);

        const body = beginCell()
            .storeUint(0x1234, 32) // op::list
            .storeUint(0, 64)
            .storeAddress(vanityAddr)
            .storeCoins(toNano(priceTON))
            .endCell();

        const tx = {
            validUntil: Math.floor(Date.now() / 1000) + 600,
            messages: [{
                address: MARKET_ADDRESS,
                amount: toNano("0.05").toString(),
                payload: body.toBoc().toString('base64')
            }]
        };

        await tonConnectUI.sendTransaction(tx);
        haptic('heavy');
        showAlert(`Listed for ${priceTON} TON! 🚀`);
    } catch (e) {
        showAlert("Listing failed: " + e.message);
    }
}

// ═══════════════════════════════════════════
// 10. PORTFOLIO
// ═══════════════════════════════════════════
async function loadPortfolio() {
    if (!connectedAddress) return;

    const myListingsDiv = document.getElementById('my-listings');
    const myCollectionDiv = document.getElementById('my-collection');

    // Filter active listings for connected wallet from cached chain data
    const myActiveListings = allListings.filter(item => item.seller === connectedAddress.toString());

    if (myActiveListings.length > 0) {
        myListingsDiv.innerHTML = '<div class="grid">' + myActiveListings.map(item => `
            <div class="card">
                <div class="card-tag" style="background: var(--accent-secondary);">YOUR LISTING</div>
                <div class="card-title">${item.prefix}</div>
                <div class="card-addr">${item.addr}</div>
                <div class="card-footer">
                    <div class="card-price">${item.price} TON</div>
                    <div style="display: flex; gap: 6px;">
                        <button class="card-btn cancel" data-addr="${item.addr}">Cancel</button>
                        <button class="card-btn" data-addr="${item.addr}" data-price="${item.price}">Edit Price</button>
                    </div>
                </div>
            </div>
        `).join('') + '</div>';

        // Cancel handlers
        myListingsDiv.querySelectorAll('.card-btn.cancel').forEach(btn => {
            btn.addEventListener('click', () => handleCancel(btn.dataset.addr));
        });

        // Edit price handlers
        myListingsDiv.querySelectorAll('.card-btn:not(.cancel)').forEach(btn => {
            btn.addEventListener('click', () => handleUpdatePrice(btn.dataset.addr, btn.dataset.price));
        });
    }
}

async function handleCancel(addr) {
    if (!tonConnectUI.connected) return;
    haptic('medium');

    try {
        const vanityAddr = Address.parse(addr);
        const body = beginCell()
            .storeUint(0xabcd, 32) // op::cancel
            .storeUint(0, 64)
            .storeAddress(vanityAddr)
            .endCell();

        await tonConnectUI.sendTransaction({
            validUntil: Math.floor(Date.now() / 1000) + 600,
            messages: [{
                address: MARKET_ADDRESS,
                amount: toNano("0.02").toString(),
                payload: body.toBoc().toString('base64')
            }]
        });
        showAlert("Cancel request sent!");
    } catch (e) { showAlert("Cancel failed: " + e.message); }
}

async function handleUpdatePrice(addr, currentPrice) {
    const newPrice = prompt(`Current: ${currentPrice} TON\nNew price:`, currentPrice);
    if (!newPrice || isNaN(parseFloat(newPrice))) return;
    haptic('medium');

    try {
        const vanityAddr = Address.parse(addr);
        const body = beginCell()
            .storeUint(0x7777, 32) // op::update_price
            .storeUint(0, 64)
            .storeAddress(vanityAddr)
            .storeCoins(toNano(newPrice))
            .endCell();

        await tonConnectUI.sendTransaction({
            validUntil: Math.floor(Date.now() / 1000) + 600,
            messages: [{
                address: MARKET_ADDRESS,
                amount: toNano("0.02").toString(),
                payload: body.toBoc().toString('base64')
            }]
        });
        showAlert(`Price updated to ${newPrice} TON!`);
    } catch (e) { showAlert("Update failed: " + e.message); }
}

// ═══════════════════════════════════════════
// 11. MINED SECTION RENDER
// ═══════════════════════════════════════════
function renderMinedSection() {
    const minedDiv = document.getElementById('my-mined');
    if (minedAddresses.length === 0) return;

    minedDiv.innerHTML = '<div class="grid">' + minedAddresses.map((item, i) => `
        <div class="card">
            <div class="card-tag" style="background: #ffcc00; color: #000;">MINED</div>
            <div class="card-title">${item.addr.slice(0, 8)}</div>
            <div class="card-addr">${item.addr}</div>
            <div class="card-footer">
                <div class="card-price" style="font-size: 0.8rem; color: var(--text-muted);">Subwallet: ${item.subwalletId}</div>
                <button class="card-btn" data-idx="${i}">List Now</button>
            </div>
        </div>
    `).join('') + '</div>';

    minedDiv.querySelectorAll('.card-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.idx);
            const item = minedAddresses[idx];
            const price = prompt("Sale price (TON):", "1.0");
            if (price) handleListVanity(item.addr, price);
        });
    });
}
