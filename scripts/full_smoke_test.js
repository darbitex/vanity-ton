const { TonClient, WalletContractV5R1, WalletContractV4, internal, beginCell, Cell, Address, toNano } = require("@ton/ton");
const { mnemonicToWalletKey } = require("@ton/crypto");
const { getHttpEndpoint } = require("@orbs-network/ton-access");
const fs = require("fs");

async function main() {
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
    const mnemonic = "beauty appear skin assist silly frown diamond hidden monitor foam luxury kangaroo tired truly paddle girl develop grace minor tunnel broccoli jump radar nation";
    const key = await mnemonicToWalletKey(mnemonic.split(" "));
    
    client = await getClient(0);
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
                console.error(`Call failed (${attempts} left):`, e.message);
                attempts--;
                client = await getClient(10 - attempts);
                await sleep(30000);
            }
        }
        throw new Error("E2E Test failed after 10 retries with long sleeps");
    }

    console.log("--- FULL E2E SMOKE TEST ---");
    console.log("Marketplace:", marketAddress.toString());

    // --- TEST 1: LIST & CANCEL ---
    console.log("\n[Test 1] List & Cancel");
    const vanityA = Address.parse("EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c");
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
    console.log("List A sent. Waiting...");
    await sleep(15000);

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
    console.log("Cancel A sent. Waiting...");
    await sleep(15000);

    // --- TEST 2: LIST & BUY ---
    console.log("\n[Test 2] List & Buy");
    const vanityB = Address.parse("EQBdxW9nAcxnofQJWRDkMRIytSNq0YoG2OTeGIu-gwo8Fg6z");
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
    console.log("List B (0.5 TON) sent. Waiting...");
    await sleep(15000);

    console.log("Buyer (V4) buying Vanity B...");
    await robustCall(async () => {
        await v4.sendTransfer({
            seqno: await v4.getSeqno(),
            secretKey: key.secretKey,
            messages: [internal({
                to: marketAddress,
                value: toNano("0.55"),
                body: beginCell().storeUint(0x5678, 32).storeUint(0, 64).storeAddress(vanityB).endCell()
            })]
        });
    });
    console.log("Buy message sent. Waiting...");
    await sleep(20000);

    // --- TEST 3: WITHDRAW ---
    console.log("\n[Test 3] Admin Withdraw");
    const balanceBefore = await robustCall(async () => await client.getBalance(v5.address));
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
    console.log("Withdrawal sent. Waiting...");
    await sleep(20000);
    const balanceAfter = await robustCall(async () => await client.getBalance(v5.address));
    console.log("Admin Balance Change:", (balanceAfter - balanceBefore).toString(), "nanotons");

    console.log("\n--- FULL E2E SMOKE TEST COMPLETED ---");
}

main().catch(console.error);
