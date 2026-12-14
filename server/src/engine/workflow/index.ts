// The workflow layer: the stored document, and the plain functions that read it (key paths, the condition).
export {
  Condition,
  KeyRef,
  NodeInstance,
  OPERATORS,
  parseTemplate,
  STORABLE_TEXT,
  Workflow,
  type Operator,
  type ParsedTemplate,
  type TemplatePart,
} from './format.ts';
export { lookup, substitute, type Substituted, type Values } from './substitute.ts';
export { evaluate, type Branch } from './condition.ts';
export { validateWorkflow, type SaveCheck } from './validate.ts';
