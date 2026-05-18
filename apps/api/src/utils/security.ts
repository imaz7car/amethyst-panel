import crypto from 'crypto';
import CryptoJS from 'crypto-js';

// Encryption key from environment variable
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || crypto.randomBytes(32).toString('hex');
const IV_LENGTH = 16;

/**
 * Encrypt sensitive data using AES-256-GCM
 */
export function encryptData(data: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    Buffer.from(ENCRYPTION_KEY, 'hex'),
    iv
  );
  
  let encrypted = cipher.update(data, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag();
  
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

/**
 * Decrypt sensitive data using AES-256-GCM
 */
export function decryptData(encryptedData: string): string {
  const [ivHex, authTagHex, encrypted] = encryptedData.split(':');
  
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    Buffer.from(ENCRYPTION_KEY, 'hex'),
    iv
  );
  
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}

/**
 * Hash sensitive data (one-way)
 */
export function hashData(data: string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Generate secure random token
 */
export function generateSecureToken(length: number = 32): string {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Hash password with additional pepper
 */
export async function hashPassword(password: string): Promise<string> {
  const bcrypt = await import('bcryptjs');
  const pepper = process.env.PASSWORD_PEPPER || '';
  const pepperedPassword = password + pepper;
  return bcrypt.hash(pepperedPassword, 12);
}

/**
 * Verify password with pepper
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const bcrypt = await import('bcryptjs');
  const pepper = process.env.PASSWORD_PEPPER || '';
  const pepperedPassword = password + pepper;
  return bcrypt.compare(pepperedPassword, hash);
}

/**
 * Sanitize user input to prevent XSS
 */
export function sanitizeInput(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Validate and sanitize file path to prevent directory traversal
 */
export function sanitizePath(path: string): string {
  // Remove null bytes
  path = path.replace(/\0/g, '');
  
  // Normalize path and remove .. sequences
  const normalized = path.replace(/\.\./g, '');
  
  // Ensure path doesn't start with /
  return normalized.replace(/^\//, '');
}

/**
 * Rate limit key generator
 */
export function getRateLimitKey(identifier: string, action: string): string {
  return `ratelimit:${action}:${hashData(identifier)}`;
}

/**
 * Generate CSRF token
 */
export function generateCSRFToken(): string {
  return crypto.randomBytes(32).toString('base64');
}

/**
 * Encrypt database credentials for storage
 */
export function encryptCredentials(credentials: {
  username: string;
  password: string;
  host: string;
  database: string;
}): string {
  const data = JSON.stringify(credentials);
  return encryptData(data);
}

/**
 * Decrypt database credentials
 */
export function decryptCredentials(encryptedData: string): {
  username: string;
  password: string;
  host: string;
  database: string;
} {
  const decrypted = decryptData(encryptedData);
  return JSON.parse(decrypted);
}

/**
 * Mask sensitive data for logs
 */
export function maskSensitiveData(data: string, visibleChars: number = 4): string {
  if (data.length <= visibleChars * 2) {
    return '*'.repeat(data.length);
  }
  return data.substring(0, visibleChars) + '*'.repeat(data.length - visibleChars * 2) + data.substring(data.length - visibleChars);
}
