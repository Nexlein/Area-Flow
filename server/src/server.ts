// Server entry point: loads the configuration, serves the HTTP API and runs the hook loop and the run loop.
import { buildApp } from './app.ts';
import { ConfigError, loadConfig, type Config } from './config.ts';
import { createDb } from './db.ts';
import { createEngine } from './engine/hooks.ts';
import { createMemoryStore } from './engine/memory-store.ts';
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

const app = await buildApp({ registry, logger: true });
// Host only: the full URL holds the password
app.log.info({ databaseHost: new URL(config.databaseUrl).host }, 'configuration loaded');

// Fails at startup, not on the first request, when the database is unreachable
const db = createDb(config.databaseUrl);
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
