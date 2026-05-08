const { TonClient, WalletContractV5R1, internal, beginCell, Cell, Address, toNano } = require("@ton/ton");
const { mnemonicToWalletKey } = require("@ton/crypto");
const { getHttpEndpoint } = require("@orbs-network/ton-access");
const fs = require("fs");

async function main() {
    const endpoint = await getHttpEndpoint({ network: "testnet" });
    const client = new TonClient({ endpoint });
    
    const mnemonic = "beauty appear skin assist silly frown diamond hidden monitor foam luxury kangaroo tired truly paddle girl develop grace minor tunnel broccoli jump radar nation";
    const key = await mnemonicToWalletKey(mnemonic.split(" "));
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

    const vanityA = Address.parse("EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c");

    console.log("[Phase 1] Listing Vanity A...");
    await robustCall(async () => {
        await v5.sendTransfer({
            seqno: await v5.getSeqno(),
            secretKey: key.secretKey,
            messages: [internal({
                to: marketAddress,
                value: "0.02",
                body: beginCell().storeUint(0x1234, 32).storeUint(0, 64).storeAddress(vanityA).storeCoins(toNano("1")).endCell()
            })]
        });
    });
    console.log("List sent. Waiting 20s...");
    await new Promise(r => setTimeout(r, 20000));

    console.log("[Phase 2] Cancelling Vanity A...");
    await robustCall(async () => {
        await v5.sendTransfer({
            seqno: await v5.getSeqno(),
            secretKey: key.secretKey,
            messages: [internal({
                to: marketAddress,
                value: "0.02",
                body: beginCell().storeUint(0xabcd, 32).storeUint(0, 64).storeAddress(vanityA).endCell()
            })]
        });
    });
    console.log("Cancel sent successfully!");
}

main().catch(console.error);
