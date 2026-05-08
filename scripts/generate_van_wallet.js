const { WalletContractV5R1 } = require("@ton/ton");
const { mnemonicToWalletKey } = require("@ton/crypto");

async function main() {
    const mnemonic = "beauty appear skin assist silly frown diamond hidden monitor foam luxury kangaroo tired truly paddle girl develop grace minor tunnel broccoli jump radar nation";
    const key = await mnemonicToWalletKey(mnemonic.split(" "));
    const subwalletId = 2148222343; // Found by miner
    
    const wallet = WalletContractV5R1.create({
        publicKey: key.publicKey,
        walletId: subwalletId
    });
    
    console.log("=== VAN DEPLOYER WALLET (TESTNET) ===");
    console.log("Subwallet ID:", subwalletId);
    console.log("Address:", wallet.address.toString({ testOnly: true }));
    console.log("=====================================");
}

main();
