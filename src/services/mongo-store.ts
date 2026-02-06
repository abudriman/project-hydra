import type { AuthenticationCreds, AuthenticationState, SignalDataTypeMap, SignalDataSet } from '@whiskeysockets/baileys';
import { Session, SessionKey } from '../models';
import { encrypt, decrypt } from './crypto';

export class MongoAuthStore {
    private sessionId: string;

    constructor(sessionId: string) {
        this.sessionId = sessionId;
    }

    async loadCreds(): Promise<AuthenticationCreds | null> {
        const session = await Session.findOne({ sessionId: this.sessionId });
        if (!session || !session.creds) return null;

        const { creds: encryptedCreds } = session;
        // Assume encryption metadata stored alongside (salt, iv, tag) in separate fields
        // For simplicity, we'll store them together in a JSON string.
        const { encrypted, salt, iv, tag } = JSON.parse(encryptedCreds);
        const decrypted = decrypt(encrypted, salt, iv, tag);
        return JSON.parse(decrypted);
    }

    async saveCreds(creds: Partial<AuthenticationCreds>): Promise<void> {
        const existingCreds = await this.loadCreds();
        const mergedCreds = existingCreds ? { ...existingCreds, ...creds } : creds as AuthenticationCreds;
        const credsString = JSON.stringify(mergedCreds);
        const { encrypted, salt, iv, tag } = encrypt(credsString);
        const encryptedCreds = JSON.stringify({ encrypted, salt, iv, tag });

        await Session.updateOne(
            { sessionId: this.sessionId },
            { $set: { creds: encryptedCreds } },
            { upsert: true }
        );
    }

    async clearCreds(): Promise<void> {
        await Session.updateOne(
            { sessionId: this.sessionId },
            { $unset: { creds: '' } }
        );
    }

    async loadKey(keyId: string, keyType: 'pre-key' | 'sender-key' | 'app-state-sync-key' | 'signal-identity') {
        const key = await SessionKey.findOne({
            sessionId: this.sessionId,
            keyType,
            keyId,
        });
        return key?.data ?? null;
    }

    async saveKey(keyId: string, keyType: 'pre-key' | 'sender-key' | 'app-state-sync-key' | 'signal-identity', data: Uint8Array) {
        await SessionKey.updateOne(
            { sessionId: this.sessionId, keyType, keyId },
            { $set: { data: Buffer.from(data) } },
            { upsert: true }
        );
    }

    async removeKey(keyId: string, keyType: 'pre-key' | 'sender-key' | 'app-state-sync-key' | 'signal-identity') {
        await SessionKey.deleteOne({ sessionId: this.sessionId, keyType, keyId });
    }

    async loadKeys(keyType: 'pre-key' | 'sender-key' | 'app-state-sync-key' | 'signal-identity') {
        const keys = await SessionKey.find({ sessionId: this.sessionId, keyType });
        const result: Record<string, Uint8Array> = {};
        keys.forEach(k => {
            if (k.data) {
                result[k.keyId] = k.data;
            }
        });
        return result;
    }

    async clearKeys(keyType?: 'pre-key' | 'sender-key' | 'app-state-sync-key' | 'signal-identity') {
        const filter: any = { sessionId: this.sessionId };
        if (keyType) filter.keyType = keyType;
        await SessionKey.deleteMany(filter);
    }

    async getAuthenticationState(): Promise<AuthenticationState> {
        const creds = await this.loadCreds();
        if (!creds) {
            throw new Error(`No credentials found for session ${this.sessionId}`);
        }
        return {
            creds,
            keys: {
                get: async (type, ids) => {
                    const result: any = {};
                    for (const id of ids) {
                        const data = await this.loadKey(id, type as any);
                        if (data) {
                            result[id] = data;
                        }
                    }
                    return result;
                },
                set: async (data) => {
                    for (const [type, idValMap] of Object.entries(data)) {
                        for (const [id, val] of Object.entries(idValMap as Record<string, any>)) {
                            await this.saveKey(id, type as any, val as Uint8Array);
                        }
                    }
                },
            },
        };
    }
}