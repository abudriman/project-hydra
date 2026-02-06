import { redisClient } from './db';
import { worker } from '../config';

const HEARTBEAT_KEY_PREFIX = 'workers:active:';
const HEARTBEAT_TTL = 10; // seconds
const REBALANCE_INTERVAL = 10_000; // 10 seconds

export class HeartbeatManager {
    private workerId: string;
    private interval?: NodeJS.Timeout;

    constructor(workerId: string = worker.id) {
        this.workerId = workerId;
    }

    async start(): Promise<void> {
        await this.beat();
        this.interval = setInterval(() => this.beat(), HEARTBEAT_TTL * 1000);
    }

    async stop(): Promise<void> {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = undefined;
        }
        await redisClient.del(`${HEARTBEAT_KEY_PREFIX}${this.workerId}`);
    }

    private async beat(): Promise<void> {
        const key = `${HEARTBEAT_KEY_PREFIX}${this.workerId}`;
        await redisClient.setex(key, HEARTBEAT_TTL, Date.now().toString());
    }

    async getActiveWorkers(): Promise<string[]> {
        const keys = await redisClient.keys(`${HEARTBEAT_KEY_PREFIX}*`);
        return keys.map(k => k.slice(HEARTBEAT_KEY_PREFIX.length));
    }

    async isAlive(workerId: string): Promise<boolean> {
        const key = `${HEARTBEAT_KEY_PREFIX}${workerId}`;
        const exists = await redisClient.exists(key);
        return exists === 1;
    }
}