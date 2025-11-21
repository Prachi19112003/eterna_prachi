import { Worker, Job } from 'bullmq';
import { redis, redisPublisher } from '../utils/redis.js';
import { prisma } from '../db/prisma.js';
import { MockRouter } from '../router/MockRouter.js';
import { ORDER_QUEUE_NAME } from './OrderQueue.js';
import { delay } from '../utils/helpers.js';

const router = new MockRouter();

const publishStatus = async (orderId: string, status: string, data?: any) => {
    const message = JSON.stringify({ status, ...data });
    await redisPublisher.publish(`order:${orderId}`, message);

    await prisma.userOrder.update({
        where: { id: orderId },
        data: { status },
    });

    await prisma.executionLog.create({
        data: {
            orderId,
            status,
            details: data ? JSON.stringify(data) : null,
        },
    });
};

const processOrder = async (job: Job) => {
    const { orderId, inputMint, outputMint, amount } = job.data;

    try {
        await publishStatus(orderId, 'routing');
        await delay(30000);

        const routeResult = await router.route(inputMint, outputMint, amount);

        await publishStatus(orderId, 'building', { route: routeResult });

        console.log(`[Worker] Preparing accounts for ${inputMint} -> ${outputMint}`);
        await delay(500);

        if (inputMint === 'SOL' || outputMint === 'SOL') {
            console.log(`[Worker] Handling WSOL wrapping/unwrapping...`);
            await delay(500);
        }

        console.log(`[Worker] Applying slippage protection (0.5%)...`);
        await delay(500);

        console.log(`[Worker] Building and signing transaction...`);
        await delay(500);

        await publishStatus(orderId, 'submitted', { txHash: routeResult.txHash });

        await delay(3000);

        await publishStatus(orderId, 'confirmed', {
            txHash: routeResult.txHash,
            outputAmount: routeResult.outputAmount
        });

        await prisma.userOrder.update({
            where: { id: orderId },
            data: {
                status: 'confirmed',
                txHash: routeResult.txHash
            },
        });

    } catch (error: any) {
        console.error(`Order ${orderId} failed:`, error);
        await publishStatus(orderId, 'failed', { error: error.message });
        throw error;
    }
};

export const orderWorker = new Worker(ORDER_QUEUE_NAME, processOrder, {
    connection: redis,
    concurrency: 10,
    limiter: {
        max: 100,
        duration: 60000,
    },
});

orderWorker.on('failed', async (job, err) => {
    if (job && job.attemptsMade >= 3) {
        await publishStatus(job.data.orderId, 'failed', { error: 'Max retries exceeded: ' + err.message });
    }
});
