// Checks the Service declarations once at startup and answers lookups; the one catalogue the API, the save checks and the executor read.
import type { NodeType, ServiceDefinition } from './contract.ts';

/** A Service id, node name, parameter, published key or node instance id: a lowercase letter, then lowercase letters, digits or `_`. */
export const NAME = /^[a-z][a-z0-9_]*$/;

export class RegistryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RegistryError';
  }
}

export interface Registry {
  /** In declaration order, for `about.json`. */
  services(): readonly ServiceDefinition[];
  /** By node type id, `<service id>.<name>`. */
  node(id: string): { service: ServiceDefinition; node: NodeType } | undefined;
}

/** Throws on the first invalid declaration, naming it, so a broken Service stops the server from starting. */
export function createRegistry(services: readonly ServiceDefinition[]): Registry {
  const serviceIds = new Set<string>();
  const nodes = new Map<string, { service: ServiceDefinition; node: NodeType }>();

  for (const service of services) {
    if (!NAME.test(service.id))
      throw new RegistryError(`Service id ${service.id} must be lowercase`);
    if (serviceIds.has(service.id))
      throw new RegistryError(`Service ${service.id} is registered twice`);
    serviceIds.add(service.id);

    for (const node of service.nodes) {
      const id = `${service.id}.${node.name}`;
      if (!NAME.test(node.name)) throw new RegistryError(`${id}: node name must be lowercase`);
      if (nodes.has(id)) throw new RegistryError(`${id} is declared twice`);
      for (const key of [...Object.keys(node.params), ...Object.keys(node.outputs)]) {
        if (!NAME.test(key)) throw new RegistryError(`${id}: ${key} must be lowercase`);
      }
      nodes.set(id, { service, node });
    }
  }

  const list = Object.freeze([...services]);
  return { services: () => list, node: (id) => nodes.get(id) };
}
