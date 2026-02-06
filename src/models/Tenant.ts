import mongoose, { Schema, Document } from 'mongoose';

export interface ITenant extends Document {
    apiKey: string; // hashed
    webhookUrl: string;
    webhookSecret: string;
    mediaGcsConfig?: {
        bucketName: string;
        projectId: string;
        clientEmail: string;
        privateKey: string;
    };
    createdAt: Date;
    updatedAt: Date;
}

const TenantSchema = new Schema<ITenant>(
    {
        apiKey: { type: String, required: true, unique: true },
        webhookUrl: { type: String, required: true },
        webhookSecret: { type: String, required: true },
        mediaGcsConfig: {
            bucketName: String,
            projectId: String,
            clientEmail: String,
            privateKey: String,
        },
    },
    { timestamps: true }
);

export const Tenant = mongoose.model<ITenant>('Tenant', TenantSchema);