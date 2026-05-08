const { TonClient, WalletContractV5R1, internal, beginCell, Cell, Address } = require("@ton/ton");
const { mnemonicToWalletKey } = require("@ton/crypto");
const { getHttpEndpoint } = require("@orbs-network/ton-access");
const fs = require("fs");

async function main() {
    // Multi-provider setup
    const providers = [
        "https://testnet.toncenter.com/api/v2/jsonRPC",
        async () => await getHttpEndpoint({ network: "testnet" })
    ];

    let client;
    async function getClient(idx) {
        const p = providers[idx % providers.length];
        const url = typeof p === "function" ? await p() : p;
        console.log(`Using Provider: ${url.includes("orbs") ? "Orbs" : "Toncenter"}`);
        return new TonClient({ endpoint: url });
    }

    const sleep = (ms) => new Promise(res => setTimeout(res, ms));

    // Wait for network to cool down
    console.log("Cooling down for 15s...");
    await sleep(15000);

    const mnemonic = "beauty appear skin assist silly frown diamond hidden monitor foam luxury kangaroo tired truly paddle girl develop grace minor tunnel broccoli jump radar nation";
    const key = await mnemonicToWalletKey(mnemonic.split(" "));
    
    // Marketplace Address
    const codeBoc = fs.readFileSync("contracts/output/DarbitexMarket.code.boc", "base64");
    const code = Cell.fromBoc(Buffer.from(codeBoc, "base64"))[0];
    const data = beginCell()
        .storeAddress(Address.parse("EQCibWFWnR-iKO3Tv2a2GOHQTi9h36m2fxIfd9_1bTPRomar")) // Admin V5
        .storeDict(null)
        .storeUint(1, 8)
        .endCell();
    const marketAddress = require("@ton/core").contractAddress(0, { code, data });

    console.log("--- SMOKE TEST START ---");
    console.log("Market Address:", marketAddress.toString());

    client = await getClient(0);
    const wallet = client.open(WalletContractV5R1.create({ publicKey: key.publicKey }));

    // Helper for robust calls
    async function robustCall(fn) {
        let attempts = 10;
        while (attempts > 0) {
            try {
                return await fn();
            } catch (e) {
                console.error(`Call failed (${attempts} left):`, e.message);
                attempts--;
                client = await getClient(10 - attempts);
                await sleep(10000);
            }
        }
        throw new Error("All attempts failed after 10 retries");
    }

    // 1. Ensure Deployment
    console.log("Step 1: Deployment");
    await robustCall(async () => {
        await wallet.sendTransfer({
            seqno: await wallet.getSeqno(),
            secretKey: key.secretKey,
            messages: [internal({
                to: marketAddress,
                value: "0.05",
                bounce: false,
                init: { code, data },
                body: "Smoke Test"
            })]
        });
    });
    await sleep(10000);

    // 2. Function Call: List
    console.log("Step 2: List");
    const vanityAddr = Address.parse("EQCibWFWnR-iKO3Tv2a2GOHQTi9h36m2fxIfd9_1bTPRomar");
    await robustCall(async () => {
        await wallet.sendTransfer({
            seqno: await wallet.getSeqno(),
            secretKey: key.secretKey,
            messages: [internal({
                to: marketAddress,
                value: "0.02",
                bounce: false,
                body: beginCell().storeUint(0x1234, 32).storeUint(0, 64).storeAddress(vanityAddr).storeCoins(1000000000n).endCell()
            })]
        });
    });
    await sleep(10000);

    // 3. Function Call: Update Price
    console.log("Step 3: Update Price");
    await robustCall(async () => {
        await wallet.sendTransfer({
            seqno: await wallet.getSeqno(),
            secretKey: key.secretKey,
            messages: [internal({
                to: marketAddress,
                value: "0.02",
                bounce: false,
                body: beginCell().storeUint(0x7777, 32).storeUint(0, 64).storeAddress(vanityAddr).storeCoins(2000000000n).endCell()
            })]
        });
    });
    await sleep(10000);

    // 4. View Call: Verify
    console.log("Step 4: View Verification");
    await robustCall(async () => {
        const addrHash = BigInt("0x" + vanityAddr.hash.toString("hex"));
        const res = await client.runMethod(marketAddress, "get_listing", [{ type: "int", value: addrHash }]);
        const seller = res.stack.readAddress();
        const price = res.stack.readBigNumber();
        console.log("Verified Seller:", seller.toString());
        console.log("Verified Price:", price.toString(), "nanotons");
    });

    console.log("--- SMOKE TEST COMPLETED ---");
}

main().catch(console.error);
