const { TonClient, WalletContractV4, internal } = require("@ton/ton");
const { mnemonicToWalletKey } = require("@ton/crypto");

async function main() {
    const { getHttpEndpoint } = require("@orbs-network/ton-access");
    const endpoint = await getHttpEndpoint({ network: "testnet" });
    const client = new TonClient({ endpoint });
    const mnemonic = "beauty appear skin assist silly frown diamond hidden monitor foam luxury kangaroo tired truly paddle girl develop grace minor tunnel broccoli jump radar nation";
    const key = await mnemonicToWalletKey(mnemonic.split(" "));
    
    const v4 = client.open(WalletContractV4.create({ publicKey: key.publicKey, workchain: 0 }));
    const v5Address = "kQCibWFWnR-iKO3Tv2a2GOHQTi9h36m2fxIfd9_1bTPRot0h";

    let balance = 0n;
    let attempts = 5;
    
    while (attempts > 0) {
        try {
            balance = await v4.getBalance();
            console.log("V4 Balance:", balance.toString());
            break;
        } catch (e) {
            console.log("Failed to fetch balance, retrying...");
            attempts--;
            await new Promise(r => setTimeout(r, 3000));
        }
    }

    if (balance > 100000000n) {
        console.log("Migrating funds to V5...");
        let success = false;
        attempts = 5;
        while (attempts > 0 && !success) {
            try {
                await v4.sendTransfer({
                    secretKey: key.secretKey,
                    seqno: await v4.getSeqno(),
                    messages: [
                        internal({
                            to: v5Address,
                            value: "1.9",
                            bounce: false,
                            body: "Migration to Wallet V5"
                        })
                    ]
                });
                success = true;
                console.log("Migration sent successfully!");
            } catch (e) {
                console.error(`Migration attempt failed (${attempts} left):`, e.message);
                attempts--;
                await new Promise(r => setTimeout(r, 5000));
            }
        }
    }
}

main().catch(console.error);
