// Reads and validates the server's settings from the environment, so a missing or invalid value stops the server at startup.

export interface Config {
  /** HTTP port the server listens on (the subject requires 8080 in Docker Compose). */
  port: number;
  /** PostgreSQL connection URL. It holds a password: never log it whole. */
  databaseUrl: string;
}

/** A setting is missing or invalid. The message names the variable, never its value, which may be a secret. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

const DEFAULT_PORT = 8080;

/** Builds the configuration from `env` (the process environment by default), or throws a ConfigError. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return { port: readPort(env.PORT), databaseUrl: readDatabaseUrl(env.DATABASE_URL) };
}

function readPort(raw: string | undefined): number {
  if (raw === undefined || raw === '') return DEFAULT_PORT;
  const port = Number(raw);
  if (!/^\d+$/.test(raw) || port < 1 || port > 65535) {
    throw new ConfigError('PORT must be an integer from 1 to 65535');
  }
  return port;
}

function readDatabaseUrl(raw: string | undefined): string {
  if (raw === undefined || raw === '') throw new ConfigError('DATABASE_URL is required');
  if (!URL.canParse(raw)) throw new ConfigError('DATABASE_URL must be a URL');
  const { protocol } = new URL(raw);
  if (protocol !== 'postgres:' && protocol !== 'postgresql:') {
    throw new ConfigError('DATABASE_URL must start with postgres:// or postgresql://');
  }
  return raw;
}
