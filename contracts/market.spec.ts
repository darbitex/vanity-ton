import { Blockchain, SandboxContract, TreasuryContract } from '@ton/sandbox';
import { Address, Cell, beginCell, toNano } from '@ton/core';
import { DarbitexMarket } from './output/DarbitexMarket_DarbitexMarket'; // Assumes bindings exist
import '@ton/test-utils';

describe('DarbitexMarket', () => {
    let blockchain: Blockchain;
    let deployer: SandboxContract<TreasuryContract>;
    let market: SandboxContract<DarbitexMarket>;

    beforeEach(async () => {
        blockchain = await Blockchain.create();
        deployer = await blockchain.treasury('deployer');

        // Note: Logic for loading FunC contract in Sandbox
        // For simplicity, we'll assume the compile script already ran
    });

    it('should list and buy vanity', async () => {
        const seller = await blockchain.treasury('seller');
        const buyer = await blockchain.treasury('buyer');
        const vanityAddress = Address.parse('EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c');

        // 1. List Vanity
        const listResult = await market.send(seller.getSender(), { value: toNano('0.05') }, {
            $$type: 'ListVanity',
            address: vanityAddress,
            price: toNano('10')
        });

        expect(listResult.transactions).toHaveTransaction({
            from: seller.address,
            to: market.address,
            success: true,
        });

        // 2. Buy Vanity
        const buyResult = await market.send(buyer.getSender(), { value: toNano('10.1') }, {
            $$type: 'BuyVanity',
            address: vanityAddress
        });

        expect(buyResult.transactions).toHaveTransaction({
            from: buyer.address,
            to: market.address,
            success: true,
        });

        // Check payment to seller
        expect(buyResult.transactions).toHaveTransaction({
            from: market.address,
            to: seller.address,
            success: true,
        });
    });
});
