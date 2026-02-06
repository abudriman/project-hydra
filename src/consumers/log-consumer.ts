import { redisClient } from '../services/db';
import { EventLog } from '../models';

const LOG_BUFFER_KEY = 'list:logs:buffer';
const BATCH_SIZE = 500;
const BATCH_INTERVAL = 10_000; // 10 seconds

export class LogConsumer {
    private interval?: NodeJS.Timeout;

    async start(): Promise<void> {
        this.interval = setInterval(() => this.processBatch(), BATCH_INTERVAL);
        console.log('Log consumer started');
    }

    async stop(): Promise<void> {
        if (this.interval) {
            clearInterval(this.interval);
        }
        await this.processBatch(); // flush remaining logs
    }

    private async processBatch(): Promise<void> {
        const logs = await redisClient.lrange(LOG_BUFFER_KEY, 0, BATCH_SIZE - 1);
        if (logs.length === 0) return;

        const parsed = logs.map(log => JSON.parse(log));
        try {
            await EventLog.insertMany(parsed);
            await redisClient.ltrim(LOG_BUFFER_KEY, logs.length, -1);
            console.log(`Inserted ${logs.length} logs into MongoDB`);
        } catch (error) {
            console.error('Failed to insert logs:', error);
        }
    }
}

export const logConsumer = new LogConsumer();