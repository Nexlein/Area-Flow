// Workflow builder screen: loads the catalogue (about.json) from the server and keeps the draft for both of its pages (the stack, and a block's own page, its child routes).
import type { RouteSectionProps } from '@solidjs/router';
import { api, call } from '../../shared/api/client.ts';
import { Resource } from '../../shared/api/Resource.tsx';
import { BuilderProvider } from '../builder/BuilderProvider.tsx';
import { emptyDraft } from '../builder/model.ts';
import { saveWorkflow } from './workflowsApi.ts';

export const BUILDER_PATH = '/workflows/new';

export function WorkflowBuilder(props: RouteSectionProps) {
  return (
    <Resource load={() => call(api.GET('/about.json'))}>
      {(about) => (
        // The provider sits above the child routes, so the draft survives a trip to a block's page and back
        <BuilderProvider
          about={about}
          initial={emptyDraft()}
          basePath={BUILDER_PATH}
          save={saveWorkflow}
        >
          {props.children}
        </BuilderProvider>
      )}
    </Resource>
  );
}
