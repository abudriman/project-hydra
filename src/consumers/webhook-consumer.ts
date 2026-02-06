import { Worker, Queue } from 'bullmq';
import { redisClient } from '../services/db';
import { Tenant } from '../models';
import { hmacSign } from '../services/crypto';

const webhookQueue = new Queue('queue:webhooks', { connection: redisClient });

export const webhookWorker = new Worker(
    'queue:webhooks',
    async (job) => {
        const { tenantId, payload } = job.data;
        const tenant = await Tenant.findById(tenantId);
        if (!tenant) {
            throw new Error(`Tenant ${tenantId} not found`);
        }

        const signature = hmacSign(JSON.stringify(payload), tenant.webhookSecret);
        const response = await fetch(tenant.webhookUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Signature': signature,
                'X-Tenant-Id': tenantId,
            },
            body: JSON.stringify(payload),
        });

        if (!response.ok) {
            throw new Error(`Webhook failed with status ${response.status}`);
        }
    },
    {
        connection: redisClient,
    }
);

webhookWorker.on('completed', (job) => {
    console.log(`Webhook delivered for tenant ${job.data.tenantId}`);
});

webhookWorker.on('failed', (job, err) => {
    console.error(`Webhook failed for tenant ${job?.data.tenantId}:`, err);
});

export const startWebhookConsumer = () => {
    console.log('Webhook consumer started');
};