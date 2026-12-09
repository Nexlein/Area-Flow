// Server entry point: loads the configuration, serves the HTTP API and runs the hook loop and the run loop.
import { smtpMailer } from './accounts/mail.ts';
import { prismaAccountStore } from './accounts/store.ts';
import { buildApp } from './app.ts';
import { ConfigError, loadConfig, type Config } from './config.ts';
import { createDb } from './db.ts';
import { createEngine, createMemoryStore } from './engine/hooks/index.ts';
import { createRegistry } from './engine/contract/index.ts';
import { services } from './services/index.ts';
import { prismaWorkflowStore } from './workflows/store.ts';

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
  registry,
  logger: true,
  accounts: {
    store: prismaAccountStore(db),
    sendMail: smtpMailer(config.smtpUrl),
    webUrl: config.webUrl,
  },
  workflows: prismaWorkflowStore(db),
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

// The engine's state stays in memory until H1 (#114) and H2 (#119) write the PostgreSQL store
const engine = createEngine({ registry, store: createMemoryStore(), log: app.log });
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
