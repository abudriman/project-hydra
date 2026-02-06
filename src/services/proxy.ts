import { HttpsProxyAgent } from 'https-proxy-agent';
import { SocksProxyAgent } from 'socks-proxy-agent';
import { proxy as proxyConfig } from '../config';

export interface ProxyOptions {
    httpAgent?: any;
    httpsAgent?: any;
    wsOptions?: any;
}

export class ProxyService {
    static createProxyAgent(proxyUrl?: string): ProxyOptions | undefined {
        const url = proxyUrl || proxyConfig.url;
        if (!url || !proxyConfig.enabled) {
            return undefined;
        }

        try {
            const parsedUrl = new URL(url);

            if (parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:') {
                const agent = new HttpsProxyAgent(url);
                return {
                    httpAgent: agent,
                    httpsAgent: agent,
                    wsOptions: {
                        agent
                    }
                };
            } else if (parsedUrl.protocol === 'socks:' || parsedUrl.protocol === 'socks4:' || parsedUrl.protocol === 'socks5:') {
                const agent = new SocksProxyAgent(url);
                return {
                    httpAgent: agent,
                    httpsAgent: agent,
                    wsOptions: {
                        agent
                    }
                };
            } else {
                console.warn(`Unsupported proxy protocol: ${parsedUrl.protocol}`);
                return undefined;
            }
        } catch (error) {
            console.error('Failed to parse proxy URL:', error);
            return undefined;
        }
    }

    static getProxyOptions(sessionProxyUrl?: string): ProxyOptions | undefined {
        // Use session-specific proxy if available, otherwise use global proxy config
        const proxyUrl = sessionProxyUrl || (proxyConfig.enabled ? proxyConfig.url : undefined);
        return this.createProxyAgent(proxyUrl);
    }
}