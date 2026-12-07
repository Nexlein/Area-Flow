// The Services the server offers: adding one is one import and one entry in this list.
import type { ServiceDefinition } from '../engine/contract.ts';
import { createRegistry } from '../engine/registry.ts';

const services: readonly ServiceDefinition[] = [];

export const registry = createRegistry(services);
