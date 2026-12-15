// Workflow builder screen: loads the catalogue (about.json) from the server, then hands it to the builder with an empty workflow and the save call.
import { api, call } from '../../shared/api/client.ts';
import { Resource } from '../../shared/api/Resource.tsx';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Builder } from '../builder/Builder.tsx';
import { emptyDraft } from '../builder/model.ts';
import { saveWorkflow } from './workflowsApi.ts';

export function WorkflowBuilder() {
  const { t } = useI18n();

  return (
    <Resource load={() => call(api.GET('/about.json'))}>
      {(about) => (
        <Builder
          about={about}
          initial={emptyDraft()}
          title={t('builder.title.new')}
          save={saveWorkflow}
        />
      )}
    </Resource>
  );
}
