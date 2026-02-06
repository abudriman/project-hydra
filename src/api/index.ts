import { Hono } from 'hono';
import { jwt, sign } from 'hono/jwt';
import { hashApiKey, verifyApiKey, hmacSign } from '../services/crypto';
import { Tenant, Session } from '../models';
import { redisClient } from '../services/db';
import { Queue } from 'bullmq';
import { config } from '../config';

type Variables = {
    tenant: any;
};

const app = new Hono<{ Variables: Variables }>();

// Health check endpoint
app.get('/health', (c) => {
    return c.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Middleware to verify API key
app.use('/api/*', async (c, next) => {
    const apiKey = c.req.header('x-api-key');
    if (!apiKey) {
        return c.json({ error: 'Missing API key' }, 401);
    }

    const tenant = await Tenant.findOne({ apiKey: hashApiKey(apiKey) });
    if (!tenant) {
        return c.json({ error: 'Invalid API key' }, 401);
    }

    c.set('tenant', tenant);
    await next();
});

// Tenant registration
app.post('/admin/tenants', async (c) => {
    const body = await c.req.json();
    const { webhookUrl, webhookSecret, mediaGcsConfig } = body;

    const apiKey = `sk_${Math.random().toString(36).substring(2)}`;
    const hashedKey = hashApiKey(apiKey);

    const tenant = await Tenant.create({
        apiKey: hashedKey,
        webhookUrl,
        webhookSecret,
        mediaGcsConfig,
    });

    return c.json({
        tenantId: tenant._id,
        apiKey, // return plain API key only once
        webhookUrl,
        createdAt: tenant.createdAt,
    });
});

// Create a new session for a tenant
app.post('/api/sessions', async (c) => {
    const tenant = c.get('tenant') as any;
    const { sessionId, proxyUrl } = await c.req.json();

    const session = await Session.create({
        tenantId: tenant._id,
        sessionId,
        proxyUrl,
        enabled: true,
        creds: '', // will be populated after QR scan
    });

    return c.json({
        sessionId: session.sessionId,
        status: 'pending',
        qrUrl: `/api/sessions/${session.sessionId}/qr`,
    });
});

// Get QR for session
app.get('/api/sessions/:sessionId/qr', async (c) => {
    const tenant = c.get('tenant') as any;
    const { sessionId } = c.req.param();

    const session = await Session.findOne({
        tenantId: tenant._id,
        sessionId,
    });
    if (!session) {
        return c.json({ error: 'Session not found' }, 404);
    }

    // In a real implementation, you'd generate QR via Baileys
    return c.json({
        qrCode: 'data:image/png;base64,...',
        sessionId,
    });
});

// Send message via session
app.post('/api/sessions/:sessionId/messages', async (c) => {
    const tenant = c.get('tenant') as any;
    const { sessionId } = c.req.param();
    const { to, message } = await c.req.json();

    const session = await Session.findOne({
        tenantId: tenant._id,
        sessionId,
        enabled: true,
    });
    if (!session) {
        return c.json({ error: 'Session not found or disabled' }, 404);
    }

    // Determine which worker owns this session via consistent hash
    // For simplicity, we'll push to a Redis list keyed by worker
    const workerQueue = `queue:worker:${session.currentOwnerId}`;
    if (!session.currentOwnerId) {
        return c.json({ error: 'Session not assigned to any worker' }, 503);
    }

    const job = {
        sessionId: session.sessionId,
        payload: { to, message },
        timestamp: Date.now(),
    };

    await redisClient.lpush(workerQueue, JSON.stringify(job));

    return c.json({
        messageId: `msg_${Date.now()}`,
        status: 'queued',
        worker: session.currentOwnerId,
    });
});

// Webhook verification endpoint (for clients to verify signature)
app.post('/webhooks/verify', async (c) => {
    const body = await c.req.text();
    const signature = c.req.header('x-signature');
    const tenantId = c.req.header('x-tenant-id');

    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
        return c.json({ error: 'Tenant not found' }, 404);
    }

    const expectedSignature = hmacSign(body, tenant.webhookSecret);
    if (signature !== expectedSignature) {
        return c.json({ error: 'Invalid signature' }, 401);
    }

    return c.json({ verified: true });
});

export default app;