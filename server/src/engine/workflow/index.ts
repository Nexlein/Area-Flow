// The workflow layer: the stored document, and the plain functions that read it (key paths, the condition).
export { checkWorkflow, isStorable, type SaveProblems } from './check.ts';
export {
  Condition,
  KeyRef,
  NodeInstance,
  OPERATORS,
  parseTemplate,
  Workflow,
  type Operator,
  type ParsedTemplate,
  type TemplatePart,
} from './format.ts';
export { lookup, substitute, type Substituted, type Values } from './substitute.ts';
export { evaluate, type Branch } from './condition.ts';
