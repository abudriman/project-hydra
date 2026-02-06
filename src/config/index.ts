import { z } from 'zod';

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.string().default('3000'),
    MONGO_URI: z.string().min(1),
    MONGO_DB_NAME: z.string().default('hydra'),
    REDIS_URI: z.string().default('redis://localhost:6379'),
    JWT_SECRET: z.string().min(16),
    ENCRYPTION_KEY: z.string().length(32), // 32 bytes for AES-256
    GCS_BUCKET_NAME: z.string().optional(),
    GCS_PROJECT_ID: z.string().optional(),
    GCS_CLIENT_EMAIL: z.string().optional(),
    GCS_PRIVATE_KEY: z.string().optional(),
    WORKER_ID: z.string().optional(),
    WORKER_WEIGHT: z.coerce.number().int().positive().default(200),
    GATEWAY_WEIGHT: z.coerce.number().int().positive().default(20),
    PROXY_ENABLED: z.coerce.boolean().default(false),
    PROXY_URL: z.string().optional(),
});

export type Config = z.infer<typeof envSchema>;

export const config: Config = envSchema.parse({
    NODE_ENV: process.env.NODE_ENV,
    PORT: process.env.PORT,
    MONGO_URI: process.env.MONGO_URI,
    MONGO_DB_NAME: process.env.MONGO_DB_NAME,
    REDIS_URI: process.env.REDIS_URI,
    JWT_SECRET: process.env.JWT_SECRET,
    ENCRYPTION_KEY: process.env.ENCRYPTION_KEY,
    GCS_BUCKET_NAME: process.env.GCS_BUCKET_NAME,
    GCS_PROJECT_ID: process.env.GCS_PROJECT_ID,
    GCS_CLIENT_EMAIL: process.env.GCS_CLIENT_EMAIL,
    GCS_PRIVATE_KEY: process.env.GCS_PRIVATE_KEY,
    WORKER_ID: process.env.WORKER_ID,
    WORKER_WEIGHT: process.env.WORKER_WEIGHT,
    GATEWAY_WEIGHT: process.env.GATEWAY_WEIGHT,
    PROXY_ENABLED: process.env.PROXY_ENABLED,
    PROXY_URL: process.env.PROXY_URL,
});

export const mongo = {
    uri: config.MONGO_URI,
    dbName: config.MONGO_DB_NAME,
};

export const redis = {
    uri: config.REDIS_URI,
};

export const encryption = {
    key: config.ENCRYPTION_KEY,
    algorithm: 'aes-256-gcm' as const,
};

export const gcs = {
    bucketName: config.GCS_BUCKET_NAME,
    projectId: config.GCS_PROJECT_ID,
    clientEmail: config.GCS_CLIENT_EMAIL,
    privateKey: config.GCS_PRIVATE_KEY,
};

export const worker = {
    id: config.WORKER_ID || `worker-${Date.now()}-${Math.random().toString(36).substring(2)}`,
    weight: config.WORKER_WEIGHT,
    gatewayWeight: config.GATEWAY_WEIGHT,
};

export const proxy = {
    enabled: config.PROXY_ENABLED,
    url: config.PROXY_URL,
};