import { Queue } from 'bullmq';
import { redis } from '../utils/redis.js';

export const ORDER_QUEUE_NAME = 'order-queue';

export const orderQueue = new Queue(ORDER_QUEUE_NAME, {
    connection: redis,
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 1000,
        },
        removeOnComplete: true,
        removeOnFail: false,
    },
});

export const addOrderToQueue = async (orderId: string, data: any) => {
    return orderQueue.add('execute-order', { orderId, ...data });
};
