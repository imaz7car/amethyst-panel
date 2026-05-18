# 💎 Amethyst Panel

A modern, beautiful, and secure Minecraft server management panel built with Next.js, TypeScript, and Go.

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)

## ✨ Features

### 🎮 Core Features
- **One-click Server Creation** - Deploy Minecraft servers in seconds
- **Real-time Console** - WebSocket-powered live console access
- **File Manager** - Web-based file management with upload/download
- **Multi-node Support** - Distribute servers across multiple nodes
- **Docker Integration** - Isolated, secure server containers

### 🔒 Security
- **JWT Authentication** with secure token handling
- **AES-256-GCM Encryption** for sensitive data
- **Rate Limiting** with Redis backing
- **Helmet Security Headers**
- **Input Sanitization** to prevent XSS
- **Password Hashing** with bcrypt + pepper
- **API Key Authentication** for external access

### 🎨 User Experience
- **Modern Dark UI** with shadcn/ui components
- **Real-time Stats** - CPU, RAM, TPS monitoring
- **Mobile Responsive** - Manage servers on the go
- **Activity Logging** - Full audit trail

### 🔧 Advanced Features
- **Webhook Support** - Get notified of server events
- **Scheduled Tasks** - Automated backups and restarts
- **Database Management** - MySQL, PostgreSQL integration
- **External API** - Manage servers programmatically
- **Maintenance Mode** - Public status page

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     USER INTERFACE                          │
│              Next.js 15 + TypeScript + Tailwind            │
│                    shadcn/ui Components                     │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    API SERVER (Node.js)                     │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────────┐   │
│  │  REST API   │  │  WebSocket  │  │  Docker Manager  │   │
│  │  (Fastify)  │  │  (Socket.io)│  │  (Portainer SDK) │   │
│  └─────────────┘  └─────────────┘  └──────────────────┘   │
│                                                              │
│  Database: PostgreSQL  │  Cache: Redis  │  Queue: Bull     │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                     AGENT (Go/Rust)                         │
│  ┌─────────────┐  ┌─────────────┐  ┌──────────────────┐   │
│  │  Docker API │  │ File System │  │  Process Manager │   │
│  │   Client    │  │   Watcher   │  │                  │   │
│  └─────────────┘  └─────────────┘  └──────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Go 1.21+
- Docker & Docker Compose
- PostgreSQL 15+
- Redis 7+

### Installation

1. **Clone the repository**
```bash
git clone https://github.com/yourusername/amethyst-panel.git
cd amethyst-panel
```

2. **Install dependencies**
```bash
npm install
```

3. **Setup environment variables**
```bash
# API Server
cp apps/api/.env.example apps/api/.env
# Web Frontend
cp apps/web/.env.example apps/web/.env
# Agent
cp agent/.env.example agent/.env
```

Edit the `.env` files with your configuration.

4. **Start infrastructure**
```bash
docker-compose up -d postgres redis
```

5. **Setup database**
```bash
cd apps/api
npx prisma migrate dev
npx prisma generate
cd ../..
```

6. **Start development servers**
```bash
# Start all services
npm run dev

# Or start individually:
npm run dev --workspace=@amethyst/api
npm run dev --workspace=@amethyst/web
```

7. **Access the panel**
- Web UI: http://localhost:3000
- API: http://localhost:3001

## 📁 Project Structure

```
amethyst-panel/
├── apps/
│   ├── web/                 # Next.js frontend
│   │   ├── src/app/        # App router pages
│   │   ├── src/components/ # React components
│   │   └── public/         # Static assets
│   └── api/                # Fastify API server
│       ├── src/routes/     # API routes
│       ├── src/utils/      # Utilities
│       └── prisma/         # Database schema
├── agent/                  # Go daemon
├── configs/               # Docker configs
└── docker-compose.yml     # Infrastructure
```

## 🔧 Configuration

### Environment Variables

#### API Server (.env)
```env
DATABASE_URL=postgresql://user:pass@localhost:5432/amethyst
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-secret-key
ENCRYPTION_KEY=32-byte-encryption-key
PASSWORD_PEPPER=extra-security-pepper
```

#### Agent (.env)
```env
NODE_ID=node-001
AGENT_TOKEN=token-from-panel
API_URL=http://api:3001
```

## 🔐 Security Features

### Encryption
- **AES-256-GCM** for sensitive data at rest
- **bcrypt + pepper** for password hashing
- **JWT** with secure signing

### API Security
- Rate limiting (100 req/min default)
- CORS configuration
- Helmet security headers
- Input sanitization

### Network Security
- Docker network isolation
- No root containers
- Read-only filesystems where possible

## 📡 API Documentation

### Authentication
```bash
# Login
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"password"}'

# Use the returned token in subsequent requests
curl http://localhost:3001/api/servers \
  -H "Authorization: Bearer <token>"
```

### External API (API Key)
```bash
# Get your API key from the web interface
curl http://localhost:3001/api/v1/servers \
  -H "X-API-Key: your-api-key"
```

### Webhook Events
- `SERVER_CREATED`
- `SERVER_STARTED`
- `SERVER_STOPPED`
- `SERVER_CRASHED`
- `BACKUP_CREATED`
- `MAINTENANCE_STARTED`
- `USER_REGISTERED`

## 🎨 Screenshots

*Coming soon*

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Built with [Next.js](https://nextjs.org/)
- UI components by [shadcn/ui](https://ui.shadcn.com/)
- Inspired by Pterodactyl and PufferPanel

## 📞 Support

- Discord: [Join our server](https://discord.gg/amethyst)
- Issues: [GitHub Issues](https://github.com/yourusername/amethyst-panel/issues)
- Email: support@amethyst-panel.dev

---

Made with 💜 by the Amethyst Team
