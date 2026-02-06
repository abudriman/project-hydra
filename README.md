# Project Hydra - Multi-Tenant WhatsApp Infrastructure

A high-performance, scalable WhatsApp infrastructure built with Bun, Baileys, MongoDB, Redis, BullMQ, and Google Cloud Storage.

## Features

- **Multi-Tenant Architecture**: Isolated sessions per tenant with API key authentication
- **High Availability**: Consistent hashing ring for session distribution across workers
- **Proxy Support**: HTTP/HTTPS and SOCKS proxy support for Baileys sockets
- **Media Pipeline**: Google Cloud Storage integration for media upload/download
- **Event Logging**: Redis-buffered logging with MongoDB persistence
- **Webhook Delivery**: BullMQ-powered reliable webhook delivery with retries
- **Dockerized**: Full Docker Compose setup for easy deployment

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│    Gateway API   │────▶│   Worker Nodes  │────▶│   WhatsApp API  │
│   (Hono + Bun)   │     │  (Baileys +     │     │   (via Baileys) │
│                  │     │   Consistent     │     │                 │
└─────────────────┘     │   Hash Ring)     │     └─────────────────┘
         │               └─────────────────┘               │
         │                         │                       │
         ▼                         ▼                       ▼
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   MongoDB       │◀────│     Redis       │◀────│   BullMQ Queues │
│   (Sessions,    │     │  (State, Pub/Sub)│     │  (Message Jobs) │
│    Tenants)     │     │                  │     │                 │
└─────────────────┘     └─────────────────┘     └─────────────────┘
         │                         │                       │
         ▼                         ▼                       ▼
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   GCS Storage   │     │   Log Consumer   │     │   Webhook       │
│   (Media Files) │     │  (Batch Writer)  │     │   Consumer     │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

## Quick Start

### Prerequisites
- Bun runtime (v1.3.8+)
- MongoDB (v7+)
- Redis (v7+)
- Docker & Docker Compose (optional)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd project-hydra
```

2. Install dependencies:
```bash
bun install
```

3. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

4. Start services with Docker Compose:
```bash
bun run docker:up
```

5. Build and run the application:
```bash
# Build TypeScript
bun run build

# Run all services in one process
bun run all

# Or run services separately:
# Gateway API
bun run gateway

# Worker service
bun run worker

# Log consumer
bun run log-consumer
```

## Configuration

### Environment Variables

See `.env.example` for all available options:

```bash
# Application
NODE_ENV=development
PORT=3000

# MongoDB
MONGO_URI=mongodb://localhost:27017/hydra
MONGO_DB_NAME=hydra

# Redis
REDIS_URI=redis://localhost:6379/0

# Security
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
ENCRYPTION_KEY=32-characters-long-encryption-key-here

# Google Cloud Storage (optional)
GCS_BUCKET_NAME=your-gcs-bucket-name
GCS_PROJECT_ID=your-gcp-project-id
GCS_CLIENT_EMAIL=your-service-account-email@project.iam.gserviceaccount.com
GCS_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# Worker Configuration
WORKER_ID=worker-1
WORKER_WEIGHT=200
GATEWAY_WEIGHT=20

# Proxy Configuration
PROXY_ENABLED=false
PROXY_URL=http://proxy.example.com:8080  # or socks5://socks-proxy.example.com:1080
```

### Docker Compose

The `docker-compose.yml` file includes:
- MongoDB with authentication
- Redis with password protection
- Gateway API service
- Worker service
- Log consumer service

Start all services:
```bash
docker-compose up -d
```

View logs:
```bash
docker-compose logs -f
```

## API Documentation

### Authentication

All API requests require an API key in the `X-API-Key` header.

### Tenant Management

#### Create Tenant
```http
POST /admin/tenants
Content-Type: application/json

{
  "webhookUrl": "https://your-webhook.endpoint",
  "webhookSecret": "your-webhook-secret",
  "mediaGcsConfig": {
    "bucket": "your-bucket",
    "projectId": "your-project"
  }
}
```

Response:
```json
{
  "tenantId": "507f1f77bcf86cd799439011",
  "apiKey": "sk_abc123...",
  "webhookUrl": "https://your-webhook.endpoint",
  "createdAt": "2024-01-01T00:00:00.000Z"
}
```

### Session Management

#### Create Session
```http
POST /api/sessions
X-API-Key: sk_abc123...
Content-Type: application/json

{
  "sessionId": "user-session-1",
  "proxyUrl": "http://proxy.example.com:8080"  # optional
}
```

#### Get QR Code
```http
GET /api/sessions/{sessionId}/qr
X-API-Key: sk_abc123...
```

#### Send Message
```http
POST /api/sessions/{sessionId}/messages
X-API-Key: sk_abc123...
Content-Type: application/json

{
  "to": "1234567890@s.whatsapp.net",
  "message": {
    "text": "Hello from Project Hydra!"
  }
}
```

## Proxy Support

Project Hydra supports both HTTP/HTTPS and SOCKS proxies for Baileys connections:

### Configuration
1. Enable proxy in environment:
```bash
PROXY_ENABLED=true
PROXY_URL=socks5://proxy.example.com:1080
```

2. Or set per-session proxy:
```json
{
  "sessionId": "user-session-1",
  "proxyUrl": "http://user:pass@proxy.example.com:8080"
}
```

### Supported Proxy Types
- HTTP/HTTPS: `http://proxy.example.com:8080`
- SOCKS4: `socks4://proxy.example.com:1080`
- SOCKS5: `socks5://proxy.example.com:1080`

## Development

### Project Structure
```
src/
├── api/              # Hono API gateway
├── config/          # Configuration and environment validation
├── consumers/       # BullMQ consumers (webhooks, logs)
├── models/         # Mongoose schemas
│   ├── Tenant.ts
│   ├── Session.ts
│   ├── SessionKey.ts
│   └── EventLog.ts
├── services/        # Core services
│   ├── db.ts       # Database connections
│   ├── crypto.ts   # Encryption utilities
│   ├── mongo-store.ts # Baileys auth store
│   ├── hash-ring.ts # Consistent hashing
│   ├── heartbeat.ts # Worker health checks
│   ├── proxy.ts    # Proxy configuration
│   ├── gcs.ts      # Google Cloud Storage
│   └── logger.ts   # Pino logging with Redis buffering
└── worker/         # Worker service for session management
```

### Building
```bash
# TypeScript compilation
bun run build

# Development with hot reload
bun run dev
```

### Testing
```bash
# Run tests
bun test

# Type checking
bun tsc --noEmit
```

## Deployment

### Production Deployment

1. Set up environment variables for production
2. Build the Docker image:
```bash
docker build -t project-hydra .
```

3. Deploy with Docker Compose:
```bash
docker-compose -f docker-compose.prod.yml up -d
```

### Scaling Workers

To scale horizontally:
1. Deploy multiple worker instances with unique `WORKER_ID`
2. Each worker automatically joins the hash ring
3. Sessions are automatically redistributed based on worker weights

### Monitoring

- **Health Check**: `GET /health` endpoint
- **Logs**: Structured JSON logs via Pino
- **Metrics**: Redis metrics for queue lengths and worker heartbeats

## Security Considerations

1. **API Keys**: Store hashed API keys only (HMAC-SHA256)
2. **Credentials**: Encrypt Baileys credentials with AES-256-GCM
3. **Webhooks**: Sign webhook payloads with HMAC-SHA256
4. **Environment Variables**: Never commit secrets to version control
5. **Proxy Credentials**: Store proxy credentials securely, not in code

## Troubleshooting

### Common Issues

1. **MongoDB Connection Failed**
   - Check `MONGO_URI` environment variable
   - Verify MongoDB is running and accessible

2. **Redis Connection Failed**
   - Check `REDIS_URI` environment variable
   - Verify Redis is running and accessible

3. **QR Code Not Generating**
   - Check session credentials in MongoDB
   - Verify proxy configuration if using proxy
   - Check Baileys connection logs

4. **Webhook Delivery Failing**
   - Verify webhook URL is reachable
   - Check webhook secret matches
   - Review BullMQ queue status

### Logs

All services output structured JSON logs. Enable debug logging:
```bash
LOG_LEVEL=debug bun run gateway
```

## License

MIT
