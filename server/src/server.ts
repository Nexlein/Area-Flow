// Server entry point: loads the configuration and serves the HTTP API.
import { smtpMailer } from './accounts/mail.ts';
import { prismaAccountStore } from './accounts/store.ts';
import { buildApp } from './app.ts';
import { ConfigError, loadConfig, type Config } from './config.ts';
import { createDb } from './db.ts';
import { createRegistry } from './engine/registry.ts';
import { services } from './services/index.ts';

let config: Config;
try {
  config = loadConfig();
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(`Configuration error: ${error.message}`);
    process.exit(1);
  }
  throw error;
}

// Before anything listens: a broken Service declaration stops the server here, naming it (ADR 0005)
const registry = createRegistry(services);

const db = createDb(config.databaseUrl);
const app = await buildApp({
  logger: true,
  accounts: {
    store: prismaAccountStore(db),
    sendMail: smtpMailer(config.smtpUrl),
    webUrl: config.webUrl,
  },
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

// Not localhost: other containers could not reach it
await app.listen({ port: config.port, host: '0.0.0.0' });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close();
  });
}
