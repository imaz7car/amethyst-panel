#!/bin/bash

set -e

echo "💎 Amethyst Panel Setup Script"
echo "==============================="
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if running as root
if [ "$EUID" -eq 0 ]; then 
   echo -e "${RED}Please do not run as root${NC}"
   exit 1
fi

# Check prerequisites
echo "Checking prerequisites..."

# Check Node.js
if ! command -v node &> /dev/null; then
    echo -e "${RED}Node.js is not installed. Please install Node.js 18+${NC}"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo -e "${RED}Node.js version must be 18 or higher${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Node.js $(node -v)${NC}"

# Check Docker
if ! command -v docker &> /dev/null; then
    echo -e "${RED}Docker is not installed. Please install Docker${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Docker$(docker -v | cut -d' ' -f3)${NC}"

# Check Docker Compose
if ! command -v docker-compose &> /dev/null; then
    echo -e "${RED}Docker Compose is not installed${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Docker Compose${NC}"

# Check Go
if ! command -v go &> /dev/null; then
    echo -e "${YELLOW}⚠ Go is not installed. Agent compilation will be skipped${NC}"
    SKIP_AGENT=true
else
    echo -e "${GREEN}✓ Go $(go version | cut -d' ' -f3)${NC}"
    SKIP_AGENT=false
fi

echo ""
echo "Setting up Amethyst Panel..."
echo ""

# Install dependencies
echo "Installing dependencies..."
npm install

# Setup environment files
echo ""
echo "Setting up environment files..."

if [ ! -f "apps/api/.env" ]; then
    cp apps/api/.env.example apps/api/.env
    echo -e "${YELLOW}⚠ Please edit apps/api/.env with your configuration${NC}"
fi

if [ ! -f "apps/web/.env" ]; then
    cp apps/web/.env.example apps/web/.env
    echo -e "${YELLOW}⚠ Please edit apps/web/.env with your configuration${NC}"
fi

if [ ! -f "agent/.env" ]; then
    cp agent/.env.example agent/.env
    echo -e "${YELLOW}⚠ Please edit agent/.env with your configuration${NC}"
fi

# Start infrastructure
echo ""
echo "Starting infrastructure services..."
docker-compose up -d postgres redis

# Wait for PostgreSQL
echo "Waiting for PostgreSQL to be ready..."
sleep 5

# Setup database
echo ""
echo "Setting up database..."
cd apps/api
npx prisma generate
npx prisma db push --accept-data-loss

# Create admin user
echo ""
echo "Creating admin user..."
node -e "
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();

async function main() {
    const existing = await prisma.user.findFirst({ where: { email: 'admin@amethyst.local' } });
    if (existing) {
        console.log('Admin user already exists');
        return;
    }
    
    const hashedPassword = await bcrypt.hash('admin123', 10);
    await prisma.user.create({
        data: {
            username: 'admin',
            email: 'admin@amethyst.local',
            password: hashedPassword,
            role: 'ADMIN'
        }
    });
    console.log('Admin user created:');
    console.log('  Email: admin@amethyst.local');
    console.log('  Password: admin123');
    console.log('  ⚠ Please change the password after first login!');
}

main()
    .catch(console.error)
    .finally(() => prisma.\$disconnect());
"

cd ../..

# Build agent if Go is available
if [ "$SKIP_AGENT" = false ]; then
    echo ""
    echo "Building agent..."
    cd agent
    go mod download
    go build -o amethyst-agent main.go
    cd ..
    echo -e "${GREEN}✓ Agent built successfully${NC}"
fi

echo ""
echo "==============================="
echo -e "${GREEN}Setup Complete!${NC}"
echo "==============================="
echo ""
echo "To start the development environment:"
echo "  npm run dev"
echo ""
echo "Or start services individually:"
echo "  npm run dev --workspace=@amethyst/api"
echo "  npm run dev --workspace=@amethyst/web"
echo ""
echo "Default admin credentials:"
echo "  Email: admin@amethyst.local"
echo "  Password: admin123"
echo ""
echo -e "${YELLOW}⚠ Important: Change the admin password after first login!${NC}"
echo ""
echo "Access the panel at: http://localhost:3000"
echo ""
