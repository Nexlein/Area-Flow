// The Services the server offers: adding one is an import and an entry in this list. src/server.ts checks it at startup.
import type { ServiceDefinition } from '../engine/contract.ts';

export const services: readonly ServiceDefinition[] = [];
