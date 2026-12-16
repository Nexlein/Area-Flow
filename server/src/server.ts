// Server entry point: loads the configuration, serves the HTTP API and runs the hook loop and the run loop.
import { smtpMailer } from './accounts/mail.ts';
import { prismaAccountStore } from './accounts/store.ts';
import { buildApp } from './app.ts';
import {
  ConfigError,
  loadConfig,
  loadOAuthClients,
  type Config,
  type OAuthClient,
} from './config.ts';
import { createDb } from './db.ts';
import { createEngine } from './engine/hooks/index.ts';
import { createRegistry } from './engine/contract/index.ts';
import { loggerOptions } from './logger.ts';
import { prismaRunHistory } from './runs/history.ts';
import { prismaEngineStore } from './runs/store.ts';
import { services } from './services/index.ts';
import { createConnections, isOAuth2Service } from './subscriptions/connections.ts';
import { createCredentials, createWebhooks } from './subscriptions/credentials.ts';
import { createSealer } from './subscriptions/sealing.ts';
import { prismaSubscriptionStore } from './subscriptions/store.ts';
import { prismaWorkflowStore } from './workflows/store.ts';

// Before anything listens: a broken Service declaration stops the server here, naming it (ADR 0005)
const registry = createRegistry(services);

let config: Config;
let oauthClients: ReadonlyMap<string, OAuthClient>;
try {
  config = loadConfig();
  // Every OAuth2 Service needs its app now, not at the first connection
  oauthClients = loadOAuthClients(
    registry
      .services()
      .filter(isOAuth2Service)
      .map((service) => service.id),
  );
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(`Configuration error: ${error.message}`);
    process.exit(1);
  }
  throw error;
}

const db = createDb(config.databaseUrl);
const subscriptionDeps = {
  store: prismaSubscriptionStore(db),
  sealer: createSealer(config.tokenKey),
  clients: oauthClients,
  // Called only once the app below exists
  log: { warn: (details: object, message: string) => app.log.warn(details, message) },
};
const connections = createConnections({ ...subscriptionDeps, webUrl: config.webUrl });
const app = await buildApp({
  registry,
  logger: loggerOptions(),
  accounts: {
    store: prismaAccountStore(db),
    sendMail: smtpMailer(config.smtpUrl),
    webUrl: config.webUrl,
  },
  subscriptions: { connections },
  workflows: { store: prismaWorkflowStore(db) },
  runs: { history: prismaRunHistory(db) },
});
// Hosts only: the full URLs hold passwords
app.log.info(
  {
    databaseHost: new URL(config.databaseUrl).host,
    smtpHost: new URL(config.smtpUrl).host,
  },
  'configuration loaded',
);

// Fails at startup, not on the first request, when the database is unreachable
try {
  await db.$queryRaw`SELECT 1`;
} catch (error) {
  app.log.fatal(
    { databaseHost: new URL(config.databaseUrl).host, reason: (error as Error).name },
    'database unreachable',
  );
  process.exit(1);
}
app.addHook('onClose', () => db.$disconnect());
app.log.info({ services: registry.services().map((service) => service.id) }, 'services registered');

const engine = createEngine({
  registry,
  store: prismaEngineStore(db),
  log: app.log,
  credentials: createCredentials(subscriptionDeps),
  webhooks: createWebhooks(subscriptionDeps),
});
// Before the database disconnects: a clean stop lets the run in progress finish
app.addHook('preClose', () => engine.stop());

// Not localhost: other containers could not reach it
await app.listen({ port: config.port, host: '0.0.0.0' });
// Hooks run with no client open, from the moment the server is up
await engine.start();

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close();
  });
}
