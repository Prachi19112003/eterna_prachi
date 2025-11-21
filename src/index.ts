import app from './api/app.js';
import { orderWorker } from './queue/OrderWorker.js';
import dotenv from 'dotenv';
dotenv.config();

const PORT = process.env.PORT || 3000;

const start = async () => {
    try {
        await app.listen({ port: Number(PORT), host: '0.0.0.0' });
        console.log(`Server running on port ${PORT}`);

        console.log(`Worker ${orderWorker.name} started`);
    } catch (err) {
        app.log.error(err);
        process.exit(1);
    }
};

start();
