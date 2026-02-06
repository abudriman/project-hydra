import mongoose, { Schema, Document } from 'mongoose';

export interface ISession extends Document {
    tenantId: mongoose.Types.ObjectId;
    sessionId: string; // unique identifier for the WhatsApp session
    proxyUrl?: string;
    enabled: boolean;
    creds: string; // AES-256-GCM encrypted credentials JSON
    currentOwnerId?: string; // worker ID that currently owns this session
    ownerHeartbeat?: Date; // last heartbeat timestamp from owner
    createdAt: Date;
    updatedAt: Date;
}

const SessionSchema = new Schema<ISession>(
    {
        tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true },
        sessionId: { type: String, required: true, unique: true },
        proxyUrl: String,
        enabled: { type: Boolean, default: true },
        creds: { type: String, required: true },
        currentOwnerId: String,
        ownerHeartbeat: Date,
    },
    { timestamps: true }
);

SessionSchema.index({ tenantId: 1 });
SessionSchema.index({ currentOwnerId: 1 });
SessionSchema.index({ ownerHeartbeat: 1 });

export const Session = mongoose.model<ISession>('Session', SessionSchema);