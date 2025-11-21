import fastify from 'fastify';
import websocket from '@fastify/websocket';
import { OrderSchema } from '../utils/validation.js';
import { prisma } from '../db/prisma.js';
import { addOrderToQueue } from '../queue/OrderQueue.js';
import { redis, redisSubscriber } from '../utils/redis.js';

const app = fastify({ logger: true });

app.register(websocket);

app.register(async (fastify) => {
    fastify.get('/api/orders/execute', { websocket: true }, (socket: any, req) => {
        let sub: any = null;
        let orderId: string | null = null;

        app.log.info('WebSocket connection established for order execution');

        socket.on('message', async (message: any) => {
            try {
                const data = JSON.parse(message.toString());
                const validation = OrderSchema.safeParse(data);

                if (!validation.success) {
                    socket.send(JSON.stringify({ status: 'failed', error: validation.error }));
                    return;
                }

                const { inputMint, outputMint, amount, side } = validation.data;

                const order = await prisma.userOrder.create({
                    data: {
                        inputMint,
                        outputMint,
                        amount,
                        side,
                        status: 'pending',
                    },
                });

                orderId = order.id;
                app.log.info(`Order created: ${orderId}`);

                socket.send(JSON.stringify({ status: 'pending', orderId: order.id }));

                try {
                    if (redis.status !== 'ready') {
                        throw new Error('Redis is not connected. Please start Redis with: docker-compose up -d');
                    }

                    sub = redisSubscriber.duplicate();

                    await new Promise<void>((resolve, reject) => {
                        const timeout = setTimeout(() => reject(new Error('Redis connection timeout')), 5000);
                        sub.on('ready', () => {
                            clearTimeout(timeout);
                            resolve();
                        });
                        sub.on('error', (err: any) => {
                            clearTimeout(timeout);
                            reject(err);
                        });
                    });

                    sub.on('error', (err: any) => {
                        app.log.error(`Redis subscription error (order:${order.id}): ${err.message}`);
                    });

                    await sub.subscribe(`order:${order.id}`);
                    app.log.info(`Subscribed to order:${order.id}`);

                    sub.on('message', (channel: string, msg: string) => {
                        if (channel === `order:${order.id}`) {
                            try {
                                socket.send(msg);
                                const parsed = JSON.parse(msg);
                                if (parsed.status === 'confirmed' || parsed.status === 'failed') {
                                    app.log.info(`Order ${order.id} completed with status: ${parsed.status}`);
                                    setTimeout(() => {
                                        if (sub) {
                                            sub.unsubscribe();
                                            sub.quit();
                                            sub = null;
                                        }
                                    }, 500);
                                }
                            } catch (err: any) {
                                app.log.error(`Error sending message: ${err.message}`);
                            }
                        }
                    });

                    sub.on('error', (err: any) => {
                        app.log.error(`Redis subscription error: ${err.message}`);
                    });

                } catch (err: any) {
                    app.log.error(`Failed to subscribe to Redis: ${err.message}`);
                    socket.send(JSON.stringify({
                        status: 'failed',
                        error: `Failed to setup real-time updates: ${err.message}`
                    }));
                    socket.close();
                    return;
                }

                await addOrderToQueue(order.id, { inputMint, outputMint, amount, side });

            } catch (error: any) {
                app.log.error(`WebSocket message error: ${error.message}`);
                socket.send(JSON.stringify({ status: 'failed', error: error.message }));
            }
        });

        socket.on('close', () => {
            app.log.info(`WebSocket connection closed${orderId ? ` for order: ${orderId}` : ''}`);
            if (sub) {
                sub.unsubscribe();
                sub.quit();
                sub = null;
            }
        });

        socket.on('error', (err: any) => {
            app.log.error(`WebSocket error: ${err.message}`);
            if (sub) {
                sub.unsubscribe();
                sub.quit();
                sub = null;
            }
        });
    });

    fastify.get('/api/orders/:orderId', { websocket: true }, async (socket: any, req) => {
        const { orderId } = req.params as { orderId: string };
        let sub: any = null;

        app.log.info(`WebSocket connection established for order: ${orderId}`);

        try {
            const order = await prisma.userOrder.findUnique({
                where: { id: orderId }
            });

            if (!order) {
                socket.send(JSON.stringify({
                    status: 'failed',
                    error: `Order ${orderId} not found`
                }));
                socket.close();
                return;
            }

            socket.send(JSON.stringify({
                status: order.status,
                orderId: order.id,
                txHash: order.txHash
            }));

            if (order.status === 'confirmed' || order.status === 'failed') {
                app.log.info(`Order ${orderId} already completed with status: ${order.status}`);
                return;
            }

            try {
                if (redis.status !== 'ready') {
                    throw new Error('Redis is not connected');
                }

                sub = redisSubscriber.duplicate();

                await new Promise<void>((resolve, reject) => {
                    const timeout = setTimeout(() => reject(new Error('Redis connection timeout')), 5000);
                    sub.on('ready', () => {
                        clearTimeout(timeout);
                        resolve();
                    });

                    sub.on('error', (err: any) => {
                        app.log.error(`Redis subscription error (monitor:${orderId}): ${err.message}`);
                    });
                    sub.on('error', (err: any) => {
                        clearTimeout(timeout);
                        reject(err);
                    });
                });

                await sub.subscribe(`order:${orderId}`);
                app.log.info(`Subscribed to updates for order: ${orderId}`);

                sub.on('message', (channel: string, msg: string) => {
                    if (channel === `order:${orderId}`) {
                        try {
                            socket.send(msg);
                            const parsed = JSON.parse(msg);
                            if (parsed.status === 'confirmed' || parsed.status === 'failed') {
                                app.log.info(`Order ${orderId} completed with status: ${parsed.status}`);
                                setTimeout(() => {
                                    if (sub) {
                                        sub.unsubscribe();
                                        sub.quit();
                                        sub = null;
                                    }
                                }, 500);
                            }
                        } catch (err: any) {
                            app.log.error(`Error sending message: ${err.message}`);
                        }
                    }
                });

                sub.on('error', (err: any) => {
                    app.log.error(`Redis subscription error: ${err.message}`);
                });

            } catch (err: any) {
                app.log.error(`Failed to subscribe to Redis: ${err.message}`);
                socket.send(JSON.stringify({
                    status: 'failed',
                    error: `Failed to setup real-time updates: ${err.message}`
                }));
                socket.close();
            }

        } catch (error: any) {
            app.log.error(`Error setting up order monitoring: ${error.message}`);
            socket.send(JSON.stringify({
                status: 'failed',
                error: error.message
            }));
            socket.close();
        }

        socket.on('close', () => {
            app.log.info(`WebSocket connection closed for order: ${orderId}`);
            if (sub) {
                sub.unsubscribe();
                sub.quit();
                sub = null;
            }
        });

        socket.on('error', (err: any) => {
            app.log.error(`WebSocket error for order ${orderId}: ${err.message}`);
            if (sub) {
                sub.unsubscribe();
                sub.quit();
                sub = null;
            }
        });
    });
});

app.post('/api/orders/execute', async (req, reply) => {
    const validation = OrderSchema.safeParse(req.body);
    if (!validation.success) {
        return reply.status(400).send({ error: validation.error });
    }

    const { inputMint, outputMint, amount, side } = validation.data;
    const order = await prisma.userOrder.create({
        data: { inputMint, outputMint, amount, side, status: 'pending' },
    });

    await addOrderToQueue(order.id, { inputMint, outputMint, amount, side });

    return {
        orderId: order.id,
        status: 'pending',
        message: `Order created. For real-time updates, connect to ws://localhost:3000/api/orders/${order.id}`
    };
});

export default app;
