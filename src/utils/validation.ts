import { z } from 'zod';

export const OrderSchema = z.object({
    inputMint: z.string().min(1),
    outputMint: z.string().min(1),
    amount: z.number().positive(),
    side: z.enum(['buy', 'sell'] as const),
});

export type OrderInput = z.infer<typeof OrderSchema>;
