// The Services a listed workflow uses, read from its node types: what a workflow card and its details draw as logos.
import type { paths } from '../../shared/api/schema.d.ts';
import { serviceOf, type About } from '../builder/catalogue.ts';
import type { ChainService } from './ServiceChain.tsx';

/** A row of GET /workflows: the summary, its trigger's node type and its REActions'. */
export type WorkflowSummary =
  paths['/workflows']['get']['responses'][200]['content']['application/json'][number];

/** The Service of a node type (`github.new_issue`), named by the catalogue, else by its id. */
export function serviceFor(about: About | null, type: string): ChainService {
  const service = about ? serviceOf(about, type) : undefined;
  const id = type.split('.')[0] ?? type;
  return { id, name: service?.name ?? id };
}

/** The REActions' Services, each once, in run order. */
export function reactionServices(about: About | null, workflow: WorkflowSummary): ChainService[] {
  const services = new Map<string, ChainService>();
  for (const type of workflow.reactions) {
    const service = serviceFor(about, type);
    if (!services.has(service.id)) services.set(service.id, service);
  }
  return [...services.values()];
}

/** Every Service it uses, each once: the trigger's first, then the REActions' in run order. */
export function servicesUsed(about: About | null, workflow: WorkflowSummary): ChainService[] {
  const trigger = serviceFor(about, workflow.trigger);
  return [trigger, ...reactionServices(about, workflow).filter(({ id }) => id !== trigger.id)];
}
