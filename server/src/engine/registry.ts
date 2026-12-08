// Checks the Service declarations once at startup and answers lookups: the one catalogue about.json, the save checks
// and the executor read. It is built by the entry point and passed to them, so they never import a Service.
import {
  LANGUAGES,
  type NodeType,
  type ParamSpec,
  type ServiceDefinition,
  type Text,
  type Value,
  type ValueType,
} from './contract.ts';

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
    checkService(service);
    if (serviceIds.has(service.id)) fail(`Service ${service.id} is registered twice`);
    serviceIds.add(service.id);

    for (const node of service.nodes) {
      const id = `${service.id}.${node.name}`;
      checkNode(id, node);
      if (nodes.has(id)) fail(`${id} is declared twice`);
      nodes.set(id, { service, node });
    }
  }

  const list = Object.freeze([...services]);
  return { services: () => list, node: (id) => nodes.get(id) };
}

function checkService(service: ServiceDefinition): void {
  if (!NAME.test(service.id)) fail(`Service id ${service.id} must be lowercase`);
  checkText(service.id, 'description', service.description);
  for (const origin of service.origins) {
    // An origin only: no path, so ctx.fetch compares origins and never a prefix that `https://discord.com.evil` passes
    if (
      !URL.canParse(origin) ||
      new URL(origin).origin !== origin ||
      !origin.startsWith('https://')
    ) {
      fail(`${service.id}: origin ${origin} must be https://host, with no path`);
    }
  }
}

function checkNode(id: string, node: NodeType): void {
  if (!NAME.test(node.name)) fail(`${id}: node name must be lowercase`);
  checkText(id, 'label', node.label);
  checkText(id, 'description', node.description);
  for (const [key, param] of Object.entries(node.params)) {
    if (!NAME.test(key)) fail(`${id}: parameter ${key} must be lowercase`);
    checkParam(`${id}.params.${key}`, param);
  }
  for (const [key, output] of Object.entries(node.outputs)) {
    if (!NAME.test(key)) fail(`${id}: output ${key} must be lowercase`);
    checkText(`${id}.outputs.${key}`, 'label', output.label);
  }
}

function checkParam(where: string, param: ParamSpec): void {
  checkText(where, 'label', param.label);
  checkText(where, 'description', param.description);
  for (const choice of param.choices ?? []) {
    if (!isOfType(choice.value, param.type))
      fail(`${where}: choice ${String(choice.value)} is not a ${param.type}`);
    checkText(where, 'choice label', choice.label);
  }
  if (param.default === undefined) return;
  if (!isOfType(param.default, param.type)) fail(`${where}: default is not a ${param.type}`);
  if (param.choices && !param.choices.some((choice) => choice.value === param.default)) {
    fail(`${where}: default is not one of its choices`);
  }
}

function checkText(where: string, field: string, text: Text): void {
  for (const language of LANGUAGES) {
    if (!text[language]?.trim()) fail(`${where}: ${field} has no ${language} text`);
  }
}

function isOfType(value: Value, type: ValueType): boolean {
  return typeof value === type && (type !== 'number' || Number.isFinite(value));
}

function fail(message: string): never {
  throw new RegistryError(message);
}
