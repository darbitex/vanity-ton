const { TonClient, WalletContractV5R1, internal, beginCell, Cell } = require("@ton/ton");
const { mnemonicToWalletKey } = require("@ton/crypto");
const { getHttpEndpoint } = require("@orbs-network/ton-access");
const fs = require("fs");

async function main() {
    const providers = [
        "https://testnet.toncenter.com/api/v2/jsonRPC",
        "https://testnet.tonapi.io/v2/jsonRPC", // Tambahan TonAPI
        async () => await getHttpEndpoint({ network: "testnet" })
    ];

    let client;
    async function getClient(idx) {
        const p = providers[idx % providers.length];
        const url = typeof p === "function" ? await p() : p;
        console.log(`Using Provider: ${url}`);
        return new TonClient({ endpoint: url });
    }

    const sleep = (ms) => new Promise(res => setTimeout(res, ms));
    const mnemonic = "beauty appear skin assist silly frown diamond hidden monitor foam luxury kangaroo tired truly paddle girl develop grace minor tunnel broccoli jump radar nation";
    const key = await mnemonicToWalletKey(mnemonic.split(" "));
    
    client = await getClient(0);
    const v5 = client.open(WalletContractV5R1.create({ publicKey: key.publicKey }));

    // Marketplace Address
    const codeBoc = fs.readFileSync("contracts/output/DarbitexMarket.code.boc", "base64");
    const code = Cell.fromBoc(Buffer.from(codeBoc, "base64"))[0];
    const data = beginCell()
        .storeAddress(v5.address)
        .storeDict(null)
        .storeUint(1, 8)
        .endCell();
    const marketAddress = require("@ton/core").contractAddress(0, { code, data });

    async function robustCall(fn) {
        let attempts = 15; // Lebih banyak percobaan
        while (attempts > 0) {
            try { return await fn(); } catch (e) {
                console.error(`Attempt failed (${attempts} left):`, e.message);
                attempts--;
                client = await getClient(15 - attempts);
                await sleep(20000); // Jeda 20 detik
            }
        }
    }

    console.log("[Phase 3] Admin (V5) withdrawing fees from contract...");
    await robustCall(async () => {
        await v5.sendTransfer({
            seqno: await v5.getSeqno(),
            secretKey: key.secretKey,
            messages: [internal({
                to: marketAddress,
                value: "0.02",
                body: beginCell().storeUint(0x9999, 32).storeUint(0, 64).endCell()
            })]
        });
    });
    console.log("Withdrawal command sent successfully!");
}

main().catch(console.error);
