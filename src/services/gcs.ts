import { Storage } from '@google-cloud/storage';
import { gcs } from '../config';

export class GcsService {
    private storage: Storage;
    private bucketName: string;

    constructor() {
        if (!gcs.bucketName) {
            throw new Error('GCS bucket name is not configured');
        }
        this.storage = new Storage({
            projectId: gcs.projectId,
            credentials: {
                client_email: gcs.clientEmail,
                private_key: gcs.privateKey?.replace(/\\n/g, '\n'),
            },
        });
        this.bucketName = gcs.bucketName;
    }

    async uploadBuffer(buffer: Buffer, filename: string, contentType: string): Promise<string> {
        const bucket = this.storage.bucket(this.bucketName);
        const file = bucket.file(filename);

        await file.save(buffer, {
            metadata: { contentType },
            resumable: false,
        });

        const [signedUrl] = await file.getSignedUrl({
            action: 'read',
            expires: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
        });

        return signedUrl;
    }

    async uploadFromUrl(url: string, filename: string): Promise<string> {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Failed to fetch ${url}: ${response.statusText}`);
        }
        const buffer = Buffer.from(await response.arrayBuffer());
        const contentType = response.headers.get('content-type') || 'application/octet-stream';
        return this.uploadBuffer(buffer, filename, contentType);
    }

    async downloadToBuffer(filename: string): Promise<Buffer> {
        const bucket = this.storage.bucket(this.bucketName);
        const file = bucket.file(filename);
        const [data] = await file.download();
        return data;
    }

    async deleteFile(filename: string): Promise<void> {
        const bucket = this.storage.bucket(this.bucketName);
        await bucket.file(filename).delete();
    }

    async generateSignedUrl(filename: string, expiresInMs: number = 3600000): Promise<string> {
        const bucket = this.storage.bucket(this.bucketName);
        const file = bucket.file(filename);
        const [url] = await file.getSignedUrl({
            action: 'read',
            expires: Date.now() + expiresInMs,
        });
        return url;
    }
}