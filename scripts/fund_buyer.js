const { TonClient, WalletContractV5R1, internal } = require("@ton/ton");
const { mnemonicToWalletKey } = require("@ton/crypto");
const { getHttpEndpoint } = require("@orbs-network/ton-access");

async function main() {
    const endpoint = await getHttpEndpoint({ network: "testnet" });
    const client = new TonClient({ endpoint });
    const mnemonic = "beauty appear skin assist silly frown diamond hidden monitor foam luxury kangaroo tired truly paddle girl develop grace minor tunnel broccoli jump radar nation";
    const key = await mnemonicToWalletKey(mnemonic.split(" "));
    
    const v5 = client.open(WalletContractV5R1.create({ publicKey: key.publicKey }));
    const v4Address = "kQBdxW9nAcxnofQJWRDkMRIytSNq0YoG2OTeGIu-gwo8FrU5";

    console.log("Sending 1.2 TON to V4 (Buyer entity)...");
    await v5.sendTransfer({
        secretKey: key.secretKey,
        seqno: await v5.getSeqno(),
        messages: [
            internal({
                to: v4Address,
                value: "1.2",
                bounce: false,
                body: "Funding Buyer for Smoke Test"
            })
        ]
    });
    console.log("Funding sent!");
}

main().catch(console.error);
