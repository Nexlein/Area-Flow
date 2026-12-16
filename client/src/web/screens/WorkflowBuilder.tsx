// Workflow builder screens, new and edit: load the catalogue (about.json), and the stored workflow when editing, and keep the draft for both of the builder's pages (the stack, and a block's own page, its child routes).
import type { RouteSectionProps } from '@solidjs/router';
import { untrack } from 'solid-js';
import { api, call } from '../../shared/api/client.ts';
import { Resource } from '../../shared/api/Resource.tsx';
import { BuilderProvider } from '../builder/BuilderProvider.tsx';
import { emptyDraft, fromDocument } from '../builder/model.ts';
import { createWorkflowSaver } from './workflowsApi.ts';

export const BUILDER_PATH = '/workflows/new';
export const EDIT_ROUTE = '/workflows/:id/edit';

/** The address where the stored workflow with this id is opened again. */
export function editPath(id: string): string {
  return EDIT_ROUTE.replace(':id', id);
}

export function WorkflowBuilder(props: RouteSectionProps) {
  // One per visit of the builder, like the draft: leaving the screen starts a new workflow
  const save = createWorkflowSaver();

  return (
    <Resource load={() => call(api.GET('/about.json'))}>
      {(about) => (
        // The provider sits above the child routes, so the draft survives a trip to a block's page and back
        <BuilderProvider about={about} initial={emptyDraft()} basePath={BUILDER_PATH} save={save}>
          {props.children}
        </BuilderProvider>
      )}
    </Resource>
  );
}

export function WorkflowEditor(props: RouteSectionProps) {
  // Read once: the screen is rebuilt for another workflow
  const id = untrack(() => props.params['id'] ?? '');
  const save = createWorkflowSaver(id);
  const load = () =>
    Promise.all([
      call(api.GET('/about.json')),
      call(api.GET('/workflows/{id}', { params: { path: { id } } })),
    ]);

  return (
    <Resource load={load}>
      {([about, workflow]) => (
        <BuilderProvider
          about={about}
          initial={fromDocument(workflow.name, workflow.document)}
          basePath={editPath(id)}
          save={save}
          editing
        >
          {props.children}
        </BuilderProvider>
      )}
    </Resource>
  );
}
