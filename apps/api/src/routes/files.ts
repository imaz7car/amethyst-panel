import { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../index';
import { redis } from '../index';
import Docker from 'dockerode';
import path from 'path';

const docker = new Docker();

// Get container file system
async function getContainerFiles(serverId: string, filePath: string = '/') {
  try {
    const containerName = `amethyst-server-${serverId}`;
    const container = docker.getContainer(containerName);
    
    // Use exec to list files
    const exec = await container.exec({
      Cmd: ['ls', '-la', filePath || '/server'],
      AttachStdout: true,
      AttachStderr: true,
    });
    
    const stream = await exec.start({ hijack: true, stdin: false });
    
    return new Promise<Array<{ name: string; type: 'file' | 'directory'; size: string; modified: string; permissions: string }>>((resolve) => {
      let output = '';
      stream.on('data', (data: Buffer) => {
        output += data.toString();
      });
      stream.on('end', () => {
        const lines = output.split('\n').slice(1); // Skip first line (total)
        const files: Array<{ name: string; type: 'file' | 'directory'; size: string; modified: string; permissions: string }> = [];
        
        for (const line of lines) {
          const parts = line.trim().split(/\s+/);
          if (parts.length >= 9 && parts[8] !== '.' && parts[8] !== '..') {
            files.push({
              permissions: parts[0],
              type: parts[0].startsWith('d') ? 'directory' : 'file',
              size: parts[4],
              modified: `${parts[5]} ${parts[6]} ${parts[7]}`,
              name: parts[8],
            });
          }
        }
        
        resolve(files);
      });
    });
  } catch (error) {
    console.error('Failed to get files:', error);
    return [];
  }
}

// Read file content
async function readFile(serverId: string, filePath: string): Promise<string> {
  try {
    const containerName = `amethyst-server-${serverId}`;
    const container = docker.getContainer(containerName);
    
    const exec = await container.exec({
      Cmd: ['cat', filePath],
      AttachStdout: true,
      AttachStderr: true,
    });
    
    const stream = await exec.start({ hijack: true, stdin: false });
    
    return new Promise((resolve, reject) => {
      let output = '';
      stream.on('data', (data: Buffer) => {
        output += data.toString();
      });
      stream.on('end', () => resolve(output));
      stream.on('error', reject);
    });
  } catch (error) {
    throw error;
  }
}

// Write file content
async function writeFile(serverId: string, filePath: string, content: string) {
  try {
    const containerName = `amethyst-server-${serverId}`;
    const container = docker.getContainer(containerName);
    
    // Use echo to write file (simple approach)
    const escaped = content.replace(/'/g, "'\"'\"'");
    const exec = await container.exec({
      Cmd: ['sh', '-c', `echo '${escaped}' > ${filePath}`],
      AttachStdout: true,
      AttachStderr: true,
    });
    
    const stream = await exec.start({ hijack: true, stdin: false });
    
    return new Promise((resolve, reject) => {
      stream.on('end', resolve);
      stream.on('error', reject);
    });
  } catch (error) {
    throw error;
  }
}

// Delete file/directory
async function deleteFile(serverId: string, filePath: string) {
  try {
    const containerName = `amethyst-server-${serverId}`;
    const container = docker.getContainer(containerName);
    
    const exec = await container.exec({
      Cmd: ['rm', '-rf', filePath],
      AttachStdout: true,
      AttachStderr: true,
    });
    
    const stream = await exec.start({ hijack: true, stdin: false });
    
    return new Promise((resolve, reject) => {
      stream.on('end', resolve);
      stream.on('error', reject);
    });
  } catch (error) {
    throw error;
  }
}

// Create directory
async function createDirectory(serverId: string, dirPath: string) {
  try {
    const containerName = `amethyst-server-${serverId}`;
    const container = docker.getContainer(containerName);
    
    const exec = await container.exec({
      Cmd: ['mkdir', '-p', dirPath],
      AttachStdout: true,
      AttachStderr: true,
    });
    
    const stream = await exec.start({ hijack: true, stdin: false });
    
    return new Promise((resolve, reject) => {
      stream.on('end', resolve);
      stream.on('error', reject);
    });
  } catch (error) {
    throw error;
  }
}

// Rename file
async function renameFile(serverId: string, oldPath: string, newPath: string) {
  try {
    const containerName = `amethyst-server-${serverId}`;
    const container = docker.getContainer(containerName);
    
    const exec = await container.exec({
      Cmd: ['mv', oldPath, newPath],
      AttachStdout: true,
      AttachStderr: true,
    });
    
    const stream = await exec.start({ hijack: true, stdin: false });
    
    return new Promise((resolve, reject) => {
      stream.on('end', resolve);
      stream.on('error', reject);
    });
  } catch (error) {
    throw error;
  }
}

export async function fileRoutes(fastify: FastifyInstance) {
  
  // Get files in directory
  fastify.get('/:serverId/list', async (request: FastifyRequest & { user: any, query: { path?: string }, params: { serverId: string } }, reply) => {
    const { serverId } = request.params;
    const { path: filePath = '/server' } = request.query;

    const server = await prisma.server.findFirst({
      where: { id: serverId, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      const files = await getContainerFiles(serverId, filePath);
      return { files, path: filePath };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to list files' });
    }
  });

  // Read file content
  fastify.get('/:serverId/read', async (request: FastifyRequest & { user: any, query: { path: string }, params: { serverId: string } }, reply) => {
    const { serverId } = request.params;
    const { path: filePath } = request.query;

    if (!filePath) {
      return reply.status(400).send({ error: 'Path is required' });
    }

    const server = await prisma.server.findFirst({
      where: { id: serverId, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      const content = await readFile(serverId, filePath);
      return { content };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to read file' });
    }
  });

  // Write file content
  fastify.post('/:serverId/write', async (request: FastifyRequest & { user: any, body: { path: string; content: string }, params: { serverId: string } }, reply) => {
    const { serverId } = request.params;
    const { path: filePath, content } = request.body;

    if (!filePath || content === undefined) {
      return reply.status(400).send({ error: 'Path and content are required' });
    }

    const server = await prisma.server.findFirst({
      where: { id: serverId, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      await writeFile(serverId, filePath, content);
      
      await prisma.auditLog.create({
        data: {
          userId: request.user.userId,
          serverId: serverId,
          action: 'file_write',
          details: { path: filePath },
        },
      });

      return { success: true };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to write file' });
    }
  });

  // Delete file
  fastify.delete('/:serverId/delete', async (request: FastifyRequest & { user: any, query: { path: string }, params: { serverId: string } }, reply) => {
    const { serverId } = request.params;
    const { path: filePath } = request.query;

    if (!filePath) {
      return reply.status(400).send({ error: 'Path is required' });
    }

    const server = await prisma.server.findFirst({
      where: { id: serverId, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      await deleteFile(serverId, filePath);
      
      await prisma.auditLog.create({
        data: {
          userId: request.user.userId,
          serverId: serverId,
          action: 'file_delete',
          details: { path: filePath },
        },
      });

      return { success: true };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to delete file' });
    }
  });

  // Create directory
  fastify.post('/:serverId/mkdir', async (request: FastifyRequest & { user: any, body: { path: string }, params: { serverId: string } }, reply) => {
    const { serverId } = request.params;
    const { path: dirPath } = request.body;

    if (!dirPath) {
      return reply.status(400).send({ error: 'Path is required' });
    }

    const server = await prisma.server.findFirst({
      where: { id: serverId, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      await createDirectory(serverId, dirPath);
      return { success: true };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to create directory' });
    }
  });

  // Rename file
  fastify.post('/:serverId/rename', async (request: FastifyRequest & { user: any, body: { oldPath: string; newPath: string }, params: { serverId: string } }, reply) => {
    const { serverId } = request.params;
    const { oldPath, newPath } = request.body;

    if (!oldPath || !newPath) {
      return reply.status(400).send({ error: 'Old and new paths are required' });
    }

    const server = await prisma.server.findFirst({
      where: { id: serverId, userId: request.user.userId },
    });

    if (!server) {
      return reply.status(404).send({ error: 'Server not found' });
    }

    try {
      await renameFile(serverId, oldPath, newPath);
      return { success: true };
    } catch (error) {
      return reply.status(500).send({ error: 'Failed to rename file' });
    }
  });
}
