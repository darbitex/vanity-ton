const { TonClient, WalletContractV5R1, internal, beginCell, Cell } = require("@ton/ton");
const { mnemonicToWalletKey } = require("@ton/crypto");
const fs = require("fs");

async function main() {
    const { getHttpEndpoint } = require("@orbs-network/ton-access");
    const endpoint = await getHttpEndpoint({ network: "testnet" });
    const client = new TonClient({ endpoint });
    const mnemonic = "beauty appear skin assist silly frown diamond hidden monitor foam luxury kangaroo tired truly paddle girl develop grace minor tunnel broccoli jump radar nation";
    const key = await mnemonicToWalletKey(mnemonic.split(" "));
    
    // Deployer = Wallet V5 (W5)
    const wallet = WalletContractV5R1.create({ publicKey: key.publicKey });
    const contract = client.open(wallet);
    
    console.log("Deploying from (V5):", wallet.address.toString());

    // Prepare Marketplace
    const codeBoc = fs.readFileSync("contracts/output/DarbitexMarket.code.boc", "base64");
    const code = Cell.fromBoc(Buffer.from(codeBoc, "base64"))[0];
    const data = beginCell()
        .storeAddress(wallet.address)
        .storeDict(null)
        .storeUint(1, 8)
        .endCell();

    const contractAddress = require("@ton/core").contractAddress(0, { code, data });
    console.log("Marketplace Address:", contractAddress.toString({ testOnly: true }));

    // Cek Saldo V5
    let balance = 0n;
    try {
        balance = await client.getBalance(wallet.address);
    } catch (e) {
        console.log("Wallet V5 not active yet, waiting...");
    }
    console.log("V5 Balance:", balance.toString());

    // Deploy with Retry logic
    let attempts = 5;
    while (attempts > 0) {
        try {
            await contract.sendTransfer({
                seqno: await contract.getSeqno(),
                secretKey: key.secretKey,
                messages: [
                    internal({
                        to: contractAddress,
                        value: "0.05",
                        bounce: false,
                        init: { code, data },
                        body: "Deploy Darbitex Market via V5"
                    })
                ]
            });
            console.log("Deployment SUCCESS via V5!");
            break;
        } catch (e) {
            console.error(`V5 Deploy attempt failed (${attempts} left):`, e.message);
            attempts--;
            await new Promise(r => setTimeout(r, 5000));
        }
    }
}

main().catch(console.error);
