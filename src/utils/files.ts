import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { BuildlogFile, BuildlogFileSchema } from '../types/index.js';

// ============================================================================
// File Operations
// ============================================================================

export async function readBuildlog(filePath: string): Promise<BuildlogFile> {
  const absolutePath = path.resolve(filePath);

  try {
    const content = await fs.readFile(absolutePath, 'utf-8');
    const data = JSON.parse(content);
    const result = BuildlogFileSchema.safeParse(data);

    if (!result.success) {
      throw new Error(`Invalid buildlog format: ${result.error.message}`);
    }

    return result.data;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`File not found: ${filePath}`);
    }
    throw err;
  }
}

export async function writeBuildlog(filePath: string, buildlog: BuildlogFile): Promise<void> {
  const absolutePath = path.resolve(filePath);
  const content = JSON.stringify(buildlog, null, 2);
  await fs.writeFile(absolutePath, content, 'utf-8');
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function getFileSize(filePath: string): Promise<number> {
  const stats = await fs.stat(filePath);
  return stats.size;
}

// ============================================================================
// Config File Management
// ============================================================================

const CONFIG_DIR = path.join(os.homedir(), '.buildlog');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');
const AUTH_FILE = path.join(CONFIG_DIR, 'auth.json');

export interface Config {
  defaultAuthor?: {
    name: string;
    email?: string;
    url?: string;
  };
  apiEndpoint?: string;
  theme?: string;
}

export interface AuthConfig {
  token?: string;
  email?: string;
  expiresAt?: string;
}

async function ensureConfigDir(): Promise<void> {
  try {
    await fs.mkdir(CONFIG_DIR, { recursive: true });
  } catch {
    // Directory exists
  }
}

export async function readConfig(): Promise<Config> {
  try {
    const content = await fs.readFile(CONFIG_FILE, 'utf-8');
    return JSON.parse(content);
  } catch {
    return {};
  }
}

export async function writeConfig(config: Config): Promise<void> {
  await ensureConfigDir();
  await fs.writeFile(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
}

export async function readAuth(): Promise<AuthConfig> {
  try {
    const content = await fs.readFile(AUTH_FILE, 'utf-8');
    return JSON.parse(content);
  } catch {
    return {};
  }
}

export async function writeAuth(auth: AuthConfig): Promise<void> {
  await ensureConfigDir();
  await fs.writeFile(AUTH_FILE, JSON.stringify(auth, null, 2), 'utf-8');
}

export async function clearAuth(): Promise<void> {
  try {
    await fs.unlink(AUTH_FILE);
  } catch {
    // File doesn't exist
  }
}

export async function isAuthenticated(): Promise<boolean> {
  const auth = await readAuth();
  if (!auth.token) return false;

  if (auth.expiresAt) {
    const expiresAt = new Date(auth.expiresAt);
    if (expiresAt < new Date()) {
      await clearAuth();
      return false;
    }
  }

  return true;
}

// ============================================================================
// Path Utilities
// ============================================================================

export function getDefaultOutputPath(inputPath: string, extension: string, suffix?: string): string {
  const parsed = path.parse(inputPath);
  const baseName = suffix ? `${parsed.name}${suffix}` : parsed.name;
  return path.join(parsed.dir, `${baseName}.${extension}`);
}

export function ensureExtension(filePath: string, extension: string): string {
  if (!filePath.endsWith(`.${extension}`)) {
    return `${filePath}.${extension}`;
  }
  return filePath;
}
