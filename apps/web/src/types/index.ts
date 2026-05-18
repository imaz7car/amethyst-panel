export interface User {
  id: string;
  username: string;
  email: string;
  role: 'ADMIN' | 'MODERATOR' | 'USER';
}

export interface Node {
  id: string;
  name: string;
  fqdn: string;
  port: number;
  isOnline: boolean;
  memory: number;
  memoryUsed: number;
  disk: number;
  diskUsed: number;
  cpu: number;
  cpuUsed: number;
}

export interface Server {
  id: string;
  name: string;
  description?: string;
  status: 'INSTALLING' | 'OFFLINE' | 'STARTING' | 'RUNNING' | 'STOPPING' | 'ERROR' | 'MAINTENANCE';
  isInstalling: boolean;
  memory: number;
  cpu: number;
  disk: number;
  version: string;
  type: 'VANILLA' | 'PAPER' | 'SPIGOT' | 'BUKKIT' | 'FORGE' | 'FABRIC' | 'PURPUR';
  port: number;
  domain?: string;
  isPublic: boolean;
  nodeId: string;
  node?: Node;
  createdAt: string;
}

export interface Backup {
  id: string;
  name: string;
  size: number;
  isLocked: boolean;
  createdAt: string;
}

export interface Webhook {
  id: string;
  name: string;
  url: string;
  events: string[];
  isActive: boolean;
  lastTriggeredAt?: string;
}
