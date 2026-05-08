const { TonClient, WalletContractV5R1, WalletContractV4, internal, beginCell, Cell, Address, toNano } = require("@ton/ton");
const { mnemonicToWalletKey } = require("@ton/crypto");
const { getHttpEndpoint } = require("@orbs-network/ton-access");
const fs = require("fs");

async function main() {
    const endpoint = await getHttpEndpoint({ network: "testnet" });
    const client = new TonClient({ endpoint });
    
    const mnemonic = "beauty appear skin assist silly frown diamond hidden monitor foam luxury kangaroo tired truly paddle girl develop grace minor tunnel broccoli jump radar nation";
    const key = await mnemonicToWalletKey(mnemonic.split(" "));
    
    const v5 = client.open(WalletContractV5R1.create({ publicKey: key.publicKey }));
    const v4 = client.open(WalletContractV4.create({ publicKey: key.publicKey, workchain: 0 }));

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
        let attempts = 10;
        while (attempts > 0) {
            try { return await fn(); } catch (e) {
                console.error(`Attempt failed (${attempts} left):`, e.message);
                attempts--;
                await new Promise(r => setTimeout(r, 20000));
            }
        }
        throw new Error("Action failed after 10 retries");
    }

    const vanityB = Address.parse("EQBdxW9nAcxnofQJWRDkMRIytSNq0YoG2OTeGIu-gwo8Fg6z");

    console.log("[Phase 1] Listing Vanity B for 0.5 TON...");
    await robustCall(async () => {
        await v5.sendTransfer({
            seqno: await v5.getSeqno(),
            secretKey: key.secretKey,
            messages: [internal({
                to: marketAddress,
                value: "0.02",
                body: beginCell().storeUint(0x1234, 32).storeUint(0, 64).storeAddress(vanityB).storeCoins(toNano("0.5")).endCell()
            })]
        });
    });
    console.log("List sent. Waiting 30s for blockchain confirmation...");
    await new Promise(r => setTimeout(r, 30000));

    console.log("[Phase 2] Buyer (V4) purchasing Vanity B...");
    await robustCall(async () => {
        await v4.sendTransfer({
            seqno: await v4.getSeqno(),
            secretKey: key.secretKey,
            messages: [internal({
                to: marketAddress,
                value: toNano("0.55"), // Price + Gas
                body: beginCell().storeUint(0x5678, 32).storeUint(0, 64).storeAddress(vanityB).endCell()
            })]
        });
    });
    console.log("Buy message sent successfully!");
}

main().catch(console.error);
