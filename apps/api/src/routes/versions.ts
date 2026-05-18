import { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../index';
import { redis } from '../index';

// Cache key for versions
const VERSIONS_CACHE_KEY = 'minecraft:versions';
const VERSIONS_CACHE_TTL = 3600; // 1 hour

// Fallback versions in case API is down
const fallbackVersions = {
  VANILLA: ['1.21.4', '1.21.3', '1.21.1', '1.20.6', '1.20.4', '1.20.2', '1.20.1', '1.19.4', '1.19.2', '1.18.2', '1.17.1', '1.16.5'],
  PAPER: ['1.21.4', '1.21.3', '1.21.1', '1.20.6', '1.20.4', '1.20.2', '1.20.1', '1.19.4', '1.19.2', '1.18.2', '1.17.1', '1.16.5'],
  PURPUR: ['1.21.4', '1.21.3', '1.21.1', '1.20.6', '1.20.4', '1.20.2', '1.20.1', '1.19.4', '1.19.2', '1.18.2', '1.17.1', '1.16.5'],
  SPIGOT: ['1.21.4', '1.20.6', '1.20.4', '1.19.4', '1.18.2', '1.17.1', '1.16.5'],
  BUKKIT: ['1.21.4', '1.20.6', '1.20.4', '1.19.4', '1.18.2', '1.17.1', '1.16.5'],
  FORGE: ['1.21.3', '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.17.1', '1.16.5'],
  FABRIC: ['1.21.4', '1.21.3', '1.21.1', '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.17.1', '1.16.5'],
};

// Fetch Paper versions from PaperMC API
async function fetchPaperVersions(): Promise<string[]> {
  try {
    const response = await fetch('https://api.papermc.io/v2/projects/paper');
    const data = await response.json() as { versions: string[] };
    return data.versions.reverse().slice(0, 20); // Get latest 20
  } catch (error) {
    console.error('Failed to fetch Paper versions:', error);
    return fallbackVersions.PAPER;
  }
}

// Fetch Vanilla versions from Minecraft API
async function fetchVanillaVersions(): Promise<string[]> {
  try {
    const response = await fetch('https://launchermeta.mojang.com/mc/game/version_manifest.json');
    const data = await response.json() as { versions: Array<{ id: string; type: string }> };
    return data.versions
      .filter(v => v.type === 'release')
      .map(v => v.id)
      .slice(0, 20);
  } catch (error) {
    console.error('Failed to fetch Vanilla versions:', error);
    return fallbackVersions.VANILLA;
  }
}

// Fetch Purpur versions
async function fetchPurpurVersions(): Promise<string[]> {
  try {
    const response = await fetch('https://api.purpurmc.org/v2/purpur');
    const data = await response.json() as { versions: string[] };
    return data.versions.reverse().slice(0, 15);
  } catch (error) {
    console.error('Failed to fetch Purpur versions:', error);
    return fallbackVersions.PURPUR;
  }
}

// Fetch Fabric versions
async function fetchFabricVersions(): Promise<string[]> {
  try {
    const response = await fetch('https://meta.fabricmc.net/v2/versions/game');
    const data = await response.json() as Array<{ version: string; stable: boolean }>;
    return data
      .filter(v => v.stable)
      .map(v => v.version)
      .slice(0, 15);
  } catch (error) {
    console.error('Failed to fetch Fabric versions:', error);
    return fallbackVersions.FABRIC;
  }
}

// Fetch Forge versions (simplified - uses fallback for now)
async function fetchForgeVersions(): Promise<string[]> {
  // Forge API is complex, use fallback with some latest versions
  return fallbackVersions.FORGE;
}

// Main function to fetch all versions
export async function fetchAllVersions(): Promise<Record<string, string[]>> {
  // Check cache first
  const cached = await redis.get(VERSIONS_CACHE_KEY);
  if (cached) {
    return JSON.parse(cached);
  }

  // Fetch all versions in parallel
  const [paper, vanilla, purpur, fabric, forge] = await Promise.all([
    fetchPaperVersions(),
    fetchVanillaVersions(),
    fetchPurpurVersions(),
    fetchFabricVersions(),
    fetchForgeVersions(),
  ]);

  const versions = {
    PAPER: paper,
    VANILLA: vanilla,
    PURPUR: purpur,
    FABRIC: fabric,
    FORGE: forge,
    SPIGOT: paper.slice(0, 10), // Spigot usually follows Paper
    BUKKIT: paper.slice(0, 10), // Bukkit follows Paper
  };

  // Cache for 1 hour
  await redis.setex(VERSIONS_CACHE_KEY, VERSIONS_CACHE_TTL, JSON.stringify(versions));

  return versions;
}

// API Routes
export async function versionRoutes(fastify: FastifyInstance) {
  // Get all available versions
  fastify.get('/minecraft', async () => {
    const versions = await fetchAllVersions();
    return { versions, lastUpdated: new Date().toISOString() };
  });

  // Force refresh versions
  fastify.post('/minecraft/refresh', async (request: FastifyRequest & { user: any }) => {
    // Only admins can refresh
    if (request.user.role !== 'ADMIN') {
      return { error: 'Forbidden' };
    }

    await redis.del(VERSIONS_CACHE_KEY);
    const versions = await fetchAllVersions();
    return { versions, refreshed: true, timestamp: new Date().toISOString() };
  });

  // Get versions for specific type
  fastify.get('/minecraft/:type', async (request: FastifyRequest & { params: { type: string } }, reply) => {
    const { type } = request.params;
    const validTypes = ['VANILLA', 'PAPER', 'SPIGOT', 'BUKKIT', 'FORGE', 'FABRIC', 'PURPUR'];
    
    if (!validTypes.includes(type.toUpperCase())) {
      return reply.status(400).send({ error: 'Invalid server type' });
    }

    const versions = await fetchAllVersions();
    return { type: type.toUpperCase(), versions: versions[type.toUpperCase() as keyof typeof versions] || [] };
  });
}
