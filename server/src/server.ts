// Entry point: loads the configuration from the environment, then serves the HTTP API on PORT until SIGINT or SIGTERM.
import { buildApp } from './app.ts';
import { ConfigError, loadConfig, type Config } from './config.ts';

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

const app = buildApp({ logger: true });
// Only the host is logged: the full URL carries the database password
app.log.info({ databaseHost: new URL(config.databaseUrl).host }, 'configuration loaded');

// 0.0.0.0, not localhost: inside a container, localhost is unreachable from the other services
await app.listen({ port: config.port, host: '0.0.0.0' });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    // Finishes the requests in flight, then the process exits on its own
    void app.close();
  });
}
