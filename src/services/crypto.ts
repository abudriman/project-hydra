import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';
import { encryption } from '../config';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const SALT_LENGTH = 16;
const KEY_LENGTH = 32;

function deriveKey(key: string, salt: Buffer): Buffer {
    return scryptSync(key, salt, KEY_LENGTH);
}

export function encrypt(text: string): { encrypted: string; salt: string; iv: string; tag: string } {
    const salt = randomBytes(SALT_LENGTH);
    const iv = randomBytes(IV_LENGTH);
    const key = deriveKey(encryption.key, salt);

    const cipher = createCipheriv(ALGORITHM, key, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const tag = cipher.getAuthTag();

    return {
        encrypted,
        salt: salt.toString('hex'),
        iv: iv.toString('hex'),
        tag: tag.toString('hex'),
    };
}

export function decrypt(encrypted: string, saltHex: string, ivHex: string, tagHex: string): string {
    const salt = Buffer.from(saltHex, 'hex');
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const key = deriveKey(encryption.key, salt);

    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
}

export function hashApiKey(apiKey: string): string {
    const salt = randomBytes(16);
    const hash = scryptSync(apiKey, salt, 64);
    return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export function verifyApiKey(apiKey: string, storedHash: string): boolean {
    const [saltHex, hashHex] = storedHash.split(':');
    if (!saltHex || !hashHex) return false;
    const salt = Buffer.from(saltHex, 'hex');
    const hash = scryptSync(apiKey, salt, 64);
    return hash.toString('hex') === hashHex;
}

export function hmacSign(payload: string, secret: string): string {
    const hmac = createHmac('sha256', secret);
    hmac.update(payload);
    return hmac.digest('hex');
}

import { createHmac } from 'crypto';