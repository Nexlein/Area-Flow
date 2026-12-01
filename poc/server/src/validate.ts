// Save-time check of a workflow: node kinds, parameters and key paths; returns every error, not only the first.
import { registry, type Params } from './nodes.ts';
import { parseKeyPaths } from './template.ts';

export type WorkflowInput = { name: string; nodes: { type: string; params: Params }[] };
export type SaveError = { path: string; message: string };

export function validateWorkflow(input: WorkflowInput): SaveError[] {
  const errors: SaveError[] = [];
  if (input.nodes.length < 2)
    errors.push({ path: 'nodes', message: 'A workflow needs a trigger and at least one reaction' });

  // Keys published by the nodes already checked: a node may only reference earlier nodes.
  const published: Record<string, string[]> = {};

  for (const [index, node] of input.nodes.entries()) {
    const at = `nodes[${index}]`;
    const def = registry.get(node.type);
    const kind = index === 0 ? 'action' : 'reaction';
    if (!def) {
      errors.push({ path: `${at}.type`, message: `Unknown node type "${node.type}"` });
      continue;
    }
    if (def.kind !== kind) {
      errors.push({ path: `${at}.type`, message: `Position ${index} takes an ${kind}` });
      continue;
    }

    for (const name of Object.keys(node.params)) {
      if (!def.params.some((p) => p.name === name))
        errors.push({ path: `${at}.params.${name}`, message: 'Unknown parameter' });
    }

    for (const param of def.params) {
      const path = `${at}.params.${param.name}`;
      const value = node.params[param.name];
      if (value === undefined || value === '') {
        errors.push({ path, message: 'Required' });
        continue;
      }
      if (param.type === 'number') {
        const number = Number(value);
        if (!Number.isFinite(number) || (param.min !== undefined && number < param.min)) {
          errors.push({
            path,
            message: `A number${param.min !== undefined ? `, ${param.min} or more` : ''}`,
          });
        }
        continue;
      }
      const text = String(value);
      const { paths, malformed } = parseKeyPaths(text);
      if (param.type === 'secret' && (paths.length || malformed.length)) {
        errors.push({ path, message: 'Key paths are not allowed in a secret' });
        continue;
      }
      if (param.pattern && !new RegExp(param.pattern).test(text))
        errors.push({ path, message: 'Wrong format' });
      for (const raw of malformed)
        errors.push({ path, message: `${raw} is not a key path like {{ trigger.time }}` });
      for (const ref of paths) {
        const keys = published[ref.node];
        if (!keys)
          errors.push({ path, message: `${ref.raw}: "${ref.node}" is not an earlier node` });
        else if (!keys.includes(ref.key))
          errors.push({ path, message: `${ref.raw}: ${ref.node} publishes ${keys.join(', ')}` });
      }
    }

    published[index === 0 ? 'trigger' : `node_${index}`] = def.publishes;
  }

  return errors;
}
