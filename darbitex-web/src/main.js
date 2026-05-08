import { TonConnectUI } from '@tonconnect/ui';
import { TonClient, fromNano, Address } from '@ton/ton';

// Inisialisasi Telegram WebApp
const tg = window.Telegram.WebApp;
tg.expand();
tg.ready();

// Inisialisasi TON RPC Client (via Orbs TON Access)
const tonClient = new TonClient({
    endpoint: 'https://toncenter.com/api/v2/jsonRPC', // Bisa diganti ke Orbs TON Access atau TonAPI
});

const tonConnectUI = new TonConnectUI({
    manifestUrl: 'http://localhost:5173/tonconnect-manifest.json',
    buttonRootId: 'ton-connect'
});

// Balance Check Logic
const balanceDisplay = document.getElementById('wallet-balance');

tonConnectUI.onStatusChange(async (wallet) => {
    if (wallet) {
        try {
            const address = Address.parse(wallet.account.address);
            const balance = await tonClient.getBalance(address);
            balanceDisplay.innerText = `${parseFloat(fromNano(balance)).toFixed(2)} TON`;
            balanceDisplay.style.display = 'block';
        } catch (err) {
            console.error("Gagal mengambil saldo:", err);
        }
    } else {
        balanceDisplay.style.display = 'none';
    }
});

// Sync dengan Tema Telegram
tg.setHeaderColor('#050505'); // Sesuai dengan --bg-color kita

// Navigation Logic
const navLinks = document.querySelectorAll('.nav-link');
const marketView = document.getElementById('market-view');
const miningView = document.getElementById('mining-view');

navLinks.forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const view = link.getAttribute('data-view');
    
    // Reset active state
    navLinks.forEach(l => l.classList.remove('active'));
    link.classList.add('active');

    if (view === 'mine') {
      marketView.style.display = 'none';
      miningView.classList.add('active');
    } else {
      marketView.style.display = 'block';
      miningView.classList.remove('active');
    }
  });
});

// Mock Listings Data
const listings = [
  { addr: 'UQDesnetMhyXoNlMXPQkPUQUFpGLA5quRVVDpgnY8hUklbM', price: 15, type: 'BROWSER-MINED', listed: '2h ago' },
  { addr: 'UQDarbitex98234jksdf98234jknsdf89234jnsdf98234', price: 50, type: 'EXTERNAL', listed: '1d ago' },
  { addr: 'UQHero2024jksdf89234jksndf98234jnsdf98234jks', price: 5, type: 'BROWSER-MINED', listed: '5h ago' },
  { addr: 'UQTONKeeper89234jksdf89234jknsdf89234jnsdf98', price: 25, type: 'EXTERNAL', listed: '12h ago' },
  { addr: 'UQLucky777jksdf89234jksndf98234jnsdf98234jks', price: 12, type: 'BROWSER-MINED', listed: '3h ago' },
  { addr: 'UQAceHigh89234jksdf89234jknsdf89234jnsdf9823', price: 8, type: 'BROWSER-MINED', listed: '15m ago' },
];

const grid = document.getElementById('listing-grid');

function renderListings() {
  grid.innerHTML = listings.map(l => `
    <div class="card">
      <div class="card-tag">NEW LISTING</div>
      <div class="card-title">${l.addr.slice(2, 8)}</div>
      <div class="card-addr">${l.addr}</div>
      <div class="card-footer">
        <div class="card-price">${l.price} TON</div>
        <a href="#" class="card-btn">Buy Now</a>
      </div>
    </div>
  `).join('');
}

renderListings();

// Mining Integration with Web Worker
const startBtn = document.getElementById('start-mine');
const statusPanel = document.getElementById('mine-status');
const hashCountDisplay = document.getElementById('hash-count');
const hashRateDisplay = document.getElementById('hash-rate');
const targetInput = document.getElementById('mine-input');

let minerWorker = null;
let mining = false;
let totalHashes = 0;
let startTime = 0;

startBtn.addEventListener('click', () => {
    if (mining) {
        // Stop Mining
        minerWorker.terminate();
        mining = false;
        startBtn.innerText = 'Initialize Miner';
        startBtn.style.background = 'var(--accent-primary)';
        tg.HapticFeedback.notificationOccurred('warning');
        return;
    }

    const target = targetInput.value || "VAN";
    if (target.length < 3) {
        tg.showAlert("Target minimal 3 karakter untuk hasil terbaik!");
        return;
    }

    // Start Mining
    mining = true;
    startBtn.innerText = 'Stop Mining';
    startBtn.style.background = '#ff3300';
    statusPanel.style.display = 'block';
    
    totalHashes = 0;
    startTime = Date.now();

    // Inisialisasi Worker
    minerWorker = new Worker(new URL('./miner-worker.js', import.meta.url));
    
    minerWorker.postMessage({
        targetPrefix: target,
        publicKey: '00000000', // Mock public key
        startId: 0,
        batchSize: 10000000
    });

    minerWorker.onmessage = function(e) {
        if (e.data.type === 'progress') {
            totalHashes = e.data.currentId;
            hashCountDisplay.innerText = totalHashes.toLocaleString();
            
            const elapsed = (Date.now() - startTime) / 1000;
            const rate = Math.floor(totalHashes / elapsed);
            hashRateDisplay.innerText = `${rate.toLocaleString()} H/s`;
        }

        if (e.data.type === 'found') {
            mining = false;
            startBtn.innerText = 'Start New Search';
            startBtn.style.background = 'var(--accent-secondary)';
            
            // Telegram Haptic Feedback (Vibration)
            tg.HapticFeedback.notificationOccurred('success');
            
            tg.showPopup({
                title: 'Vanity Found!',
                message: `Berhasil menemukan: ${e.data.address}\nSubwallet ID: ${e.data.subwalletId}`,
                buttons: [{ type: 'ok' }]
            });
        }
    };

    // Telegram Haptic Feedback
    tg.HapticFeedback.impactOccurred('heavy');
});
