#!/usr/bin/env bun

import { connectMongo, redisClient } from './services/db';
import { WorkerService } from './worker';
import { startWebhookConsumer } from './consumers/webhook-consumer';
import { logConsumer } from './consumers/log-consumer';
import { LoggerService } from './services/logger';
import app from './api';
import { config } from './config';

async function startGateway() {
    const port = parseInt(config.PORT);
    console.log(`Starting Gateway API on port ${port}`);
    Bun.serve({
        port,
        fetch: app.fetch,
    });
}

async function startWorker() {
    const worker = new WorkerService();
    await worker.start();
    console.log('Worker started');

    // Graceful shutdown
    process.on('SIGTERM', async () => {
        console.log('SIGTERM received, shutting down worker...');
        await worker.stop();
        process.exit(0);
    });
}

async function startLogConsumer() {
    await logConsumer.start();
    console.log('Log consumer started');
}

async function main() {
    // Connect to databases
    await connectMongo();
    console.log('MongoDB connected');

    // Determine role
    const role = process.argv[2] || 'worker'; // 'gateway', 'worker', 'log-consumer'

    switch (role) {
        case 'gateway':
            await startGateway();
            break;
        case 'worker':
            await startWorker();
            break;
        case 'log-consumer':
            await startLogConsumer();
            break;
        case 'all':
            await startGateway();
            await startWorker();
            await startLogConsumer();
            break;
        default:
            console.error('Unknown role. Use: gateway, worker, log-consumer, or all');
            process.exit(1);
    }
}

main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
});