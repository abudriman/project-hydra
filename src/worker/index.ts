import { makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } from '@whiskeysockets/baileys';
import { MongoAuthStore } from '../services/mongo-store';
import { ConsistentHashRing, HeartbeatManager, ProxyService } from '../services';
import { Session } from '../models';
import { redisClient } from '../services/db';
import { config, worker as workerConfig } from '../config';
import { Queue, Worker } from 'bullmq';

interface SocketManager {
    sessionId: string;
    socket: ReturnType<typeof makeWASocket> | null;
    isConnected: boolean;
}

export class WorkerService {
    private workerId: string;
    private heartbeat: HeartbeatManager;
    private hashRing: ConsistentHashRing;
    private socketManagers: Map<string, SocketManager> = new Map();
    private rebalanceInterval?: NodeJS.Timeout;
    private messageQueue: Queue;
    private webhookQueue: Queue;

    constructor() {
        this.workerId = workerConfig.id;
        this.heartbeat = new HeartbeatManager(this.workerId);
        this.hashRing = new ConsistentHashRing();
        this.messageQueue = new Queue('queue:worker:' + this.workerId, {
            connection: redisClient,
        });
        this.webhookQueue = new Queue('queue:webhooks', {
            connection: redisClient,
        });
    }

    async start(): Promise<void> {
        console.log(`Starting worker ${this.workerId}`);
        await this.heartbeat.start();
        await this.hashRing.rebuildFromRedis();
        this.hashRing.addNode(this.workerId, workerConfig.weight);

        this.rebalanceInterval = setInterval(() => this.rebalanceLoop(), 10_000);
        this.startQueueConsumers();
        this.startOwnershipAcquisition();
    }

    async stop(): Promise<void> {
        console.log(`Stopping worker ${this.workerId}`);
        if (this.rebalanceInterval) clearInterval(this.rebalanceInterval);
        await this.heartbeat.stop();
        await this.releaseAllSessions();
        await this.messageQueue.close();
        await this.webhookQueue.close();
    }

    private async rebalanceLoop(): Promise<void> {
        await this.hashRing.rebuildFromRedis();
        const sessions = await Session.find({ enabled: true });
        for (const session of sessions) {
            const owner = this.hashRing.getNode(session.sessionId);
            if (owner === this.workerId) {
                await this.acquireSession(session);
            } else {
                await this.releaseSession(session.sessionId);
            }
        }
    }

    private async acquireSession(session: any): Promise<void> {
        const acquired = await this.hashRing.acquireOwnership(session.sessionId, this.workerId);
        if (acquired) {
            console.log(`Acquired session ${session.sessionId}`);
            await this.startSocket(session);
        }
    }

    private async releaseSession(sessionId: string): Promise<void> {
        const manager = this.socketManagers.get(sessionId);
        if (manager?.socket) {
            await manager.socket.end(undefined);
            this.socketManagers.delete(sessionId);
        }
        await this.hashRing.releaseOwnership(sessionId);
    }

    private async startSocket(session: any): Promise<void> {
        const authStore = new MongoAuthStore(session.sessionId);
        const authState = await authStore.getAuthenticationState();

        // Get proxy configuration
        const proxyOptions = ProxyService.getProxyOptions(session.proxyUrl);

        const socketConfig: any = {
            auth: authState,
            printQRInTerminal: true,
            browser: Browsers.ubuntu('Chrome'),
            markOnlineOnConnect: false,
            generateHighQualityLinkPreview: true,
            syncFullHistory: false,
        };

        // Apply proxy configuration if available
        if (proxyOptions) {
            if (proxyOptions.httpAgent) {
                socketConfig.fetchAgent = proxyOptions.httpAgent;
            }
            if (proxyOptions.wsOptions) {
                socketConfig.wsOptions = proxyOptions.wsOptions;
            }
        }

        const socket = makeWASocket(socketConfig);

        socket.ev.on('creds.update', authStore.saveCreds.bind(authStore));
        socket.ev.on('connection.update', (update) => {
            if (update.connection === 'close') {
                const shouldReconnect = (update.lastDisconnect?.error as any)?.output?.statusCode !== DisconnectReason.loggedOut;
                if (shouldReconnect) {
                    setTimeout(() => this.startSocket(session), 5000);
                }
            }
        });

        socket.ev.on('messages.upsert', async ({ messages }) => {
            // Standardize and push to webhook queue
            const event = this.standardizeMessage(messages[0], session.tenantId);
            await this.webhookQueue.add('webhook', event, {
                attempts: 3,
                backoff: { type: 'exponential', delay: 1000 },
            });
        });

        this.socketManagers.set(session.sessionId, {
            sessionId: session.sessionId,
            socket,
            isConnected: true,
        });
    }

    private standardizeMessage(message: any, tenantId: string): any {
        return {
            tenantId,
            messageId: message.key.id,
            from: message.key.remoteJid,
            type: message.message?.conversation ? 'text' : Object.keys(message.message || {})[0],
            body: message.message?.conversation || '',
            timestamp: new Date(message.messageTimestamp * 1000),
            raw: message,
        };
    }

    private async releaseAllSessions(): Promise<void> {
        for (const [sessionId] of this.socketManagers) {
            await this.releaseSession(sessionId);
        }
    }

    private startQueueConsumers(): void {
        const messageWorker = new Worker(
            'queue:worker:' + this.workerId,
            async (job) => {
                const { sessionId, payload } = job.data;
                const manager = this.socketManagers.get(sessionId);
                if (!manager?.socket) {
                    throw new Error(`Socket not found for session ${sessionId}`);
                }
                // Simulate human jitter
                await new Promise(resolve => setTimeout(resolve, Math.random() * 2000 + 1000));
                await manager.socket.sendMessage(payload.to, payload.message);
            },
            { connection: redisClient }
        );

        messageWorker.on('completed', (job) => {
            console.log(`Job ${job.id} completed`);
        });
    }

    private startOwnershipAcquisition(): void {
        // Already handled in rebalanceLoop
    }
}