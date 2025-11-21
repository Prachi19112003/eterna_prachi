import { delay } from '../utils/helpers.js';

export interface RouteResult {
    dex: 'Raydium' | 'Meteora';
    price: number;
    outputAmount: number;
    txHash: string;
}

export class MockRouter {
    async route(inputMint: string, outputMint: string, amount: number): Promise<RouteResult> {
        const delayMs = Math.floor(Math.random() * 1000) + 2000;
        await delay(delayMs);

        const basePrice = 100 + Math.random() * 10;

        const raydiumVariation = 1 + (Math.random() * 0.03 + 0.02) * (Math.random() > 0.5 ? 1 : -1);
        const raydiumPrice = basePrice * raydiumVariation;
        const raydiumOutput = amount / raydiumPrice;

        const meteoraVariation = 1 + (Math.random() * 0.03 + 0.02) * (Math.random() > 0.5 ? 1 : -1);
        const meteoraPrice = basePrice * meteoraVariation;
        const meteoraOutput = amount / meteoraPrice;

        console.log(`[Router] Raydium: ${raydiumPrice.toFixed(4)} | Meteora: ${meteoraPrice.toFixed(4)}`);

        let result: RouteResult;
        if (raydiumOutput > meteoraOutput) {
            result = {
                dex: 'Raydium',
                price: raydiumPrice,
                outputAmount: raydiumOutput,
                txHash: `MOCK_TX_${Math.random().toString(36).substring(7).toUpperCase()}`
            };
        } else {
            result = {
                dex: 'Meteora',
                price: meteoraPrice,
                outputAmount: meteoraOutput,
                txHash: `MOCK_TX_${Math.random().toString(36).substring(7).toUpperCase()}`
            };
        }

        console.log(`[Router] Winner: ${result.dex} @ ${result.price.toFixed(4)}`);
        return result;
    }
}
