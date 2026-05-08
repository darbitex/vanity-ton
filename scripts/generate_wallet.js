const { mnemonicNew, mnemonicToWalletKey }  = require("@ton/crypto");
const { WalletContractV4 }  = require("@ton/ton");

async function main() {
    const mnemonic = await mnemonicNew();
    const key = await mnemonicToWalletKey(mnemonic);
    const wallet = WalletContractV4.create({ publicKey: key.publicKey, workchain: 0 });
    
    console.log("=== NEW DEPLOYER WALLET (TESTNET) ===");
    console.log("Mnemonic:", mnemonic.join(" "));
    console.log("Address:", wallet.address.toString({ testOnly: true }));
    console.log("=====================================");
}

main();
