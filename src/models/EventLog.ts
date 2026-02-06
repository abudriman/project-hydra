import mongoose, { Schema, Document } from 'mongoose';

export interface IEventLog extends Document {
    tenantId: mongoose.Types.ObjectId;
    sessionId: string;
    eventType: 'message' | 'connection' | 'media' | 'error' | 'webhook' | 'ownership';
    level: 'info' | 'warn' | 'error' | 'debug';
    message: string;
    metadata?: Record<string, any>;
    timestamp: Date;
}

const EventLogSchema = new Schema<IEventLog>(
    {
        tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true },
        sessionId: { type: String, required: true },
        eventType: { type: String, required: true, enum: ['message', 'connection', 'media', 'error', 'webhook', 'ownership'] },
        level: { type: String, required: true, enum: ['info', 'warn', 'error', 'debug'] },
        message: { type: String, required: true },
        metadata: { type: Schema.Types.Mixed },
        timestamp: { type: Date, default: Date.now, index: true },
    },
    { timestamps: true }
);

// TTL index: automatically delete logs older than 30 days
EventLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const EventLog = mongoose.model<IEventLog>('EventLog', EventLogSchema);