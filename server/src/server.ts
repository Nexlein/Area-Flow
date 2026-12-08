// Server entry point: loads the configuration and serves the HTTP API.
import { buildApp } from './app.ts';
import { ConfigError, loadConfig, type Config } from './config.ts';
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

const app = await buildApp({ logger: true });
// Host only: the full URL holds the password
app.log.info({ databaseHost: new URL(config.databaseUrl).host }, 'configuration loaded');
app.log.info({ services: registry.services().map((service) => service.id) }, 'services registered');

// Not localhost: other containers could not reach it
await app.listen({ port: config.port, host: '0.0.0.0' });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void app.close();
  });
}
