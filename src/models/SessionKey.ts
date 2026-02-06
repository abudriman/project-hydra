import mongoose, { Schema, Document } from 'mongoose';

export interface ISessionKey extends Document {
    sessionId: string; // references Session.sessionId
    keyType: 'pre-key' | 'sender-key' | 'app-state-sync-key' | 'signal-identity';
    keyId: string;
    data: Buffer;
    createdAt: Date;
}

const SessionKeySchema = new Schema<ISessionKey>(
    {
        sessionId: { type: String, required: true, index: true },
        keyType: { type: String, required: true, enum: ['pre-key', 'sender-key', 'app-state-sync-key', 'signal-identity'] },
        keyId: { type: String, required: true },
        data: { type: Buffer, required: true },
    },
    { timestamps: true }
);

SessionKeySchema.index({ sessionId: 1, keyType: 1, keyId: 1 }, { unique: true });

export const SessionKey = mongoose.model<ISessionKey>('SessionKey', SessionKeySchema);