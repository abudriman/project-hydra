import { createHash } from 'crypto';
import { redisClient } from './db';
import { config, worker } from '../config';

const RING_SIZE = 2 ** 32; // 2^32 virtual nodes
const HEARTBEAT_KEY_PREFIX = 'workers:active:';
const HEARTBEAT_TTL = 10; // seconds
const OWNERSHIP_TIMEOUT = 15; // seconds

export interface WorkerNode {
    id: string;
    weight: number;
    virtualNodes: number[];
}

export class ConsistentHashRing {
    private ring: Map<number, string> = new Map(); // hash -> workerId
    private nodes: WorkerNode[] = [];

    constructor() { }

    private hash(key: string): number {
        const hash = createHash('md5').update(key).digest('hex');
        return parseInt(hash.slice(0, 8), 16) % RING_SIZE;
    }

    addNode(nodeId: string, weight: number): void {
        const virtualNodes: number[] = [];
        const vnodeCount = weight;

        for (let i = 0; i < vnodeCount; i++) {
            const vnodeKey = `${nodeId}#${i}`;
            const hash = this.hash(vnodeKey);
            this.ring.set(hash, nodeId);
            virtualNodes.push(hash);
        }

        this.nodes.push({ id: nodeId, weight, virtualNodes });
        // Keep ring sorted
        this.ring = new Map([...this.ring.entries()].sort((a, b) => a[0] - b[0]));
    }

    removeNode(nodeId: string): void {
        this.nodes = this.nodes.filter(n => n.id !== nodeId);
        for (const [hash, id] of this.ring.entries()) {
            if (id === nodeId) {
                this.ring.delete(hash);
            }
        }
    }

    getNode(key: string): string | null {
        if (this.ring.size === 0) return null;
        const hash = this.hash(key);
        const sortedHashes = Array.from(this.ring.keys()).sort((a, b) => a - b);
        let selectedHash = sortedHashes.find(h => h >= hash);
        if (!selectedHash) {
            // wrap around
            selectedHash = sortedHashes[0];
        }
        return this.ring.get(selectedHash!)!;
    }

    async rebuildFromRedis(): Promise<void> {
        const keys = await redisClient.keys(`${HEARTBEAT_KEY_PREFIX}*`);
        this.ring.clear();
        this.nodes = [];

        for (const key of keys) {
            const workerId = key.slice(HEARTBEAT_KEY_PREFIX.length);
            const weight = workerId.startsWith('gateway-') ? config.GATEWAY_WEIGHT : config.WORKER_WEIGHT;
            this.addNode(workerId, weight);
        }
    }

    async acquireOwnership(sessionId: string, workerId: string): Promise<boolean> {
        const owner = this.getNode(sessionId);
        if (owner !== workerId) {
            return false;
        }

        // Atomic update: set currentOwnerId if ownerHeartbeat is older than 15s
        const cutoff = new Date(Date.now() - OWNERSHIP_TIMEOUT * 1000);
        const result = await Session.updateOne(
            {
                sessionId,
                $or: [
                    { ownerHeartbeat: { $lt: cutoff } },
                    { ownerHeartbeat: { $exists: false } },
                    { currentOwnerId: { $exists: false } },
                ],
            },
            {
                $set: {
                    currentOwnerId: workerId,
                    ownerHeartbeat: new Date(),
                },
            }
        );

        return result.modifiedCount > 0;
    }

    async releaseOwnership(sessionId: string): Promise<void> {
        await Session.updateOne(
            { sessionId },
            {
                $unset: {
                    currentOwnerId: '',
                    ownerHeartbeat: '',
                },
            }
        );
    }
}

import { Session } from '../models/Session';