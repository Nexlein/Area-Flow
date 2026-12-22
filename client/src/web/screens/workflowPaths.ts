// Addresses of the workflow builder, in one place for the screens that lead to it and the builder that serves them.

/** The builder on a new, empty workflow. */
export const BUILDER_PATH = '/workflows/new';

/** The builder on a saved workflow. */
export function editPath(id: string): string {
  return `/workflows/${id}/edit`;
}
