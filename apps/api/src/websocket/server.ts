import { FastifyInstance, FastifyRequest } from 'fastify';
import { authenticate } from './auth';
import Docker from 'dockerode';
import { redis } from '../index';

const docker = new Docker();

// Store active connections
const connections = new Map<string, any>();

export async function setupWebSocketServer(fastify: FastifyInstance) {
  
  // Console WebSocket
  fastify.get('/ws/console/:serverId', { 
    websocket: true 
  }, async (connection, req: FastifyRequest & { user: any, params: { serverId: string } }) => {
    try {
      // Verify JWT
      await authenticate(req, null as any);
    } catch (err) {
      connection.socket.close();
      return;
    }

    const { serverId } = req.params;
    const userId = req.user.userId;
    const connId = `${userId}:${serverId}`;

    console.log(`[WS] User ${userId} connected to console for server ${serverId}`);

    // Store connection
    connections.set(connId, connection);

    // Get recent logs from Redis
    const logs = await redis.lrange(`console:${serverId}`, 0, 999);
    logs.reverse().forEach(log => {
      connection.socket.send(JSON.stringify({ type: 'console', data: log }));
    });

    // Send ready message
    connection.socket.send(JSON.stringify({
      type: 'system',
      message: 'Connected to console'
    }));

    // Handle commands
    connection.socket.on('message', async (message: string) => {
      try {
        const data = JSON.parse(message);
        
        if (data.type === 'command') {
          console.log(`[WS] Command from ${userId}: ${data.command}`);
          
          // Send command to Docker container
          try {
            const containerName = `amethyst-server-${serverId}`;
            const container = docker.getContainer(containerName);
            
            const exec = await container.exec({
              Cmd: ['sh', '-c', `echo '${data.command}' > /server/input`],
              AttachStdin: true,
              AttachStdout: true,
              AttachStderr: true,
              Tty: false,
            });
            
            await exec.start({ hijack: true, stdin: true });
            
          } catch (err) {
            console.error('Failed to send command:', err);
            connection.socket.send(JSON.stringify({
              type: 'error',
              message: 'Failed to send command. Is the server running?'
            }));
          }
        }
      } catch (err) {
        console.error('[WS] Invalid message:', err);
      }
    });

    // Handle disconnect
    connection.socket.on('close', () => {
      console.log(`[WS] User ${userId} disconnected from server ${serverId}`);
      connections.delete(connId);
    });
  });

  // Stats WebSocket
  fastify.get('/ws/stats/:serverId', {
    websocket: true
  }, async (connection, req: FastifyRequest & { user: any, params: { serverId: string } }) => {
    try {
      await authenticate(req, null as any);
    } catch (err) {
      connection.socket.close();
      return;
    }

    const { serverId } = req.params;
    
    const interval = setInterval(async () => {
      try {
        // Get real stats from Docker
        const containerName = `amethyst-server-${serverId}`;
        const container = docker.getContainer(containerName);
        const stats = await container.stats({ stream: false });
        
        const memoryUsage = stats.memory_stats?.usage || 0;
        const memoryLimit = stats.memory_stats?.limit || 1;
        const cpuDelta = stats.cpu_stats?.cpu_usage?.total_usage - (stats.precpu_stats?.cpu_usage?.total_usage || 0);
        const systemDelta = stats.cpu_stats?.system_cpu_usage - (stats.precpu_stats?.system_cpu_usage || 0);
        const cpuPercent = systemDelta > 0 ? (cpuDelta / systemDelta) * 100 : 0;

        if (connection.socket.readyState === 1) {
          connection.socket.send(JSON.stringify({
            type: 'stats',
            data: {
              cpu: Math.round(cpuPercent * 100) / 100,
              memory: Math.round(memoryUsage / 1024 / 1024),
              memoryLimit: Math.round(memoryLimit / 1024 / 1024),
              players: Math.floor(Math.random() * 20), // TODO: Parse from logs
              maxPlayers: 20,
              tps: 20 - Math.random() * 2,
            }
          }));
        }
      } catch (err) {
        // Server might not be running
        if (connection.socket.readyState === 1) {
          connection.socket.send(JSON.stringify({
            type: 'stats',
            data: { cpu: 0, memory: 0, memoryLimit: 0, players: 0, maxPlayers: 20, tps: 20 }
          }));
        }
      }
    }, 2000);

    connection.socket.on('close', () => {
      clearInterval(interval);
    });
  });

  // Export broadcast function
  (fastify as any).broadcastToServer = (serverId: string, message: any) => {
    connections.forEach((conn, connId) => {
      if (connId.endsWith(`:${serverId}`) && conn.socket.readyState === 1) {
        conn.socket.send(JSON.stringify(message));
      }
    });
  };

  // Export function to log console output
  (fastify as any).logConsoleOutput = async (serverId: string, data: string) => {
    // Store in Redis (keep last 1000 lines)
    await redis.lpush(`console:${serverId}`, data);
    await redis.ltrim(`console:${serverId}`, 0, 999);
    
    // Broadcast to all connected clients
    connections.forEach((conn, connId) => {
      if (connId.endsWith(`:${serverId}`) && conn.socket.readyState === 1) {
        conn.socket.send(JSON.stringify({ type: 'console', data }));
      }
    });
  };
}
