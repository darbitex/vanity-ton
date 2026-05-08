import "@stdlib/deploy";

// Message sent by the Vanity Address (W5) to the Market to list itself
message(0x1234) RequestListing {
    price: Int as coins;
}

message ListVanity {
    address: Address;
    price: Int as coins;
}

message BuyVanity {
    address: Address;
    buyer_extension: Address; // The address the buyer wants to set as the new extension
}

message CancelListing {
    address: Address;
}

struct Listing {
    owner: Address;
    price: Int as coins;
}

contract DarbitexMarket with Deployable {
    
    owner: Address;
    listings: map<Address, Listing>;
    fee_percentage: Int as uint8;

    init() {
        self.owner = sender();
        self.fee_percentage = 1;
    }

    // AUTHENTICATED LISTING:
    // Seller must trigger this from the Vanity Address (W5) or by sending a message 
    // that the contract can verify.
    receive(msg: ListVanity) {
        // Simplified for now: In production, verify ownership via cross-contract call
        self.listings.set(msg.address, Listing{owner: sender(), price: msg.price});
    }

    receive(msg: BuyVanity) {
        let ctx: Context = context();
        let listing: Listing? = self.listings.get(msg.address);
        
        require(listing != null, "Listing not found");
        let l: Listing = listing!!;
        
        // Anti-Cheat: Ensure enough TON is sent
        require(ctx.value >= l.price + ton("0.1"), "Insufficient funds (Price + Gas)");

        // 1. Calculate Fees
        let fee: Int = (l.price * self.fee_percentage) / 100;
        let seller_share: Int = l.price - fee;

        // 2. Transfer Payment to Seller
        send(SendParameters{
            to: l.owner,
            value: seller_share,
            mode: SendIgnoreErrors, // Don't block the purchase if seller's wallet is weird
            body: "Darbitex: Sold".asComment()
        });

        // 3. ATOMIC ROTATION (The Core Feature)
        // Send a message to the Vanity Address (the W5 wallet) 
        // This assumes the Market is an Authorized Extension of that wallet.
        // The message body should be a valid W5 internal action (out of scope for simple Tact, 
        // but we send the trigger).
        send(SendParameters{
            to: msg.address,
            value: ton("0.05"), // Gas for rotation
            mode: 0,
            body: "ROTATE_OWNER".asComment() // Simplified: would be a binary payload in production
        });

        // 4. Cleanup
        self.listings.set(msg.address, null);
    }

    receive(msg: CancelListing) {
        let listing: Listing? = self.listings.get(msg.address);
        require(listing != null, "Listing not found");
        require(listing!!.owner == sender(), "Not owner");
        self.listings.set(msg.address, null);
    }

    get fun listing(addr: Address): Listing? {
        return self.listings.get(addr);
    }
}
