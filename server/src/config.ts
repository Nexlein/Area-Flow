// Reads and validates the server's settings from the environment.

export interface Config {
  port: number;
  databaseUrl: string;
  /** Where the server's own emails go: smtp://mailpit:1025 in Docker Compose. */
  smtpUrl: string;
  /** The web client's address, for the links in emails and the end of an OAuth2 connection. */
  webUrl: string;
  /** The server's public address: an OAuth2 provider sends the user back to its callback there. */
  apiUrl: string;
  /** The AES-256-GCM key of the Service tokens at rest; outside the repository and the database (SEC-CRYPTO). */
  tokenKey: Buffer;
}

/** An app registered with an OAuth2 provider; its secret never leaves the server. */
export interface OAuthClient {
  clientId: string;
  clientSecret: string;
}

/** Names the variable, never its value: it may hold a password. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

const DEFAULT_PORT = 8080;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: readPort(env.PORT),
    databaseUrl: readUrl('DATABASE_URL', env.DATABASE_URL, ['postgres:', 'postgresql:']),
    smtpUrl: readUrl('SMTP_URL', env.SMTP_URL, ['smtp:', 'smtps:']),
    webUrl: readUrl('WEB_URL', env.WEB_URL, ['http:', 'https:']),
    apiUrl: readUrl('API_URL', env.API_URL, ['http:', 'https:']),
    tokenKey: readKey('TOKEN_ENCRYPTION_KEY', env.TOKEN_ENCRYPTION_KEY),
  };
}

/** The app of each OAuth2 Service, from `OAUTH_<SERVICE ID>_CLIENT_ID` and `OAUTH_<SERVICE ID>_CLIENT_SECRET`. */
export function loadOAuthClients(
  serviceIds: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): ReadonlyMap<string, OAuthClient> {
  return new Map(
    serviceIds.map((id) => {
      const prefix = `OAUTH_${id.toUpperCase()}_`;
      const clientId = env[`${prefix}CLIENT_ID`];
      const clientSecret = env[`${prefix}CLIENT_SECRET`];
      if (!clientId) throw new ConfigError(`${prefix}CLIENT_ID is required`);
      if (!clientSecret) throw new ConfigError(`${prefix}CLIENT_SECRET is required`);
      return [id, { clientId, clientSecret }];
    }),
  );
}

function readPort(raw: string | undefined): number {
  if (raw === undefined || raw === '') return DEFAULT_PORT;
  const port = Number(raw);
  if (!/^\d+$/.test(raw) || port < 1 || port > 65535) {
    throw new ConfigError('PORT must be an integer from 1 to 65535');
  }
  return port;
}

const KEY_HINT = 'generate one with: openssl rand -base64 32';

function readKey(name: string, raw: string | undefined): Buffer {
  if (raw === undefined || raw === '') throw new ConfigError(`${name} is required; ${KEY_HINT}`);
  // Strict: Buffer.from skips characters that are not base64, so a typo could still decode to 32 bytes
  if (!/^[A-Za-z0-9+/]{43}=$/.test(raw)) {
    throw new ConfigError(`${name} must be 32 bytes in base64; ${KEY_HINT}`);
  }
  return Buffer.from(raw, 'base64');
}

function readUrl(name: string, raw: string | undefined, protocols: string[]): string {
  if (raw === undefined || raw === '') throw new ConfigError(`${name} is required`);
  if (!URL.canParse(raw)) throw new ConfigError(`${name} must be a URL`);
  if (!protocols.includes(new URL(raw).protocol)) {
    const schemes = protocols.map((protocol) => `${protocol}//`).join(' or ');
    throw new ConfigError(`${name} must start with ${schemes}`);
  }
  return raw;
}
