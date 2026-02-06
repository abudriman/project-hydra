import mongoose from 'mongoose';
import Redis from 'ioredis';
import { mongo, redis } from '../config';

export const connectMongo = async (): Promise<typeof mongoose> => {
    try {
        const conn = await mongoose.connect(mongo.uri, {
            dbName: mongo.dbName,
            maxPoolSize: 10,
        });
        console.log(`MongoDB connected: ${conn.connection.host}`);
        return conn;
    } catch (error) {
        console.error('MongoDB connection error:', error);
        process.exit(1);
    }
};

export const redisClient = new Redis(redis.uri, {
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
        const delay = Math.min(times * 50, 2000);
        return delay;
    },
});

redisClient.on('connect', () => console.log('Redis connected'));
redisClient.on('error', (err) => console.error('Redis error:', err));

export const disconnectAll = async (): Promise<void> => {
    await mongoose.disconnect();
    await redisClient.quit();
};