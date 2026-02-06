import pino from 'pino';
import { redisClient } from './db';
import { EventLog } from '../models';

const LOG_BUFFER_KEY = 'list:logs:buffer';
const PUBSUB_CHANNEL_PREFIX = 'logs:stream:';

const pinoLogger = pino({
    level: process.env.LOG_LEVEL || 'info',
    transport: process.env.NODE_ENV === 'development' ? {
        target: 'pino-pretty',
        options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
        },
    } : undefined,
});

export class LoggerService {
    private static pino = pinoLogger;

    static getLogger() {
        return this.pino;
    }

    static async log(
        tenantId: string,
        sessionId: string,
        eventType: 'message' | 'connection' | 'media' | 'error' | 'webhook' | 'ownership',
        level: 'info' | 'warn' | 'error' | 'debug',
        message: string,
        metadata?: Record<string, any>
    ): Promise<void> {
        const logEntry = {
            tenantId,
            sessionId,
            eventType,
            level,
            message,
            metadata,
            timestamp: new Date(),
        };

        // Log via Pino
        this.pino[level]({ ...logEntry, message: undefined }, message);

        // Push to Redis buffer for MongoDB persistence
        await redisClient.lpush(LOG_BUFFER_KEY, JSON.stringify(logEntry));

        // Publish to Pub/Sub for real‑time streaming
        const channel = `${PUBSUB_CHANNEL_PREFIX}${sessionId}`;
        await redisClient.publish(channel, JSON.stringify(logEntry));
    }

    static async flushBuffer(): Promise<void> {
        const logs = await redisClient.lrange(LOG_BUFFER_KEY, 0, -1);
        if (logs.length === 0) return;

        const parsed = logs.map(log => JSON.parse(log));
        try {
            await EventLog.insertMany(parsed);
            await redisClient.del(LOG_BUFFER_KEY);
            this.pino.info(`Flushed ${logs.length} logs to MongoDB`);
        } catch (error) {
            this.pino.error(error, 'Failed to flush logs');
        }
    }
}