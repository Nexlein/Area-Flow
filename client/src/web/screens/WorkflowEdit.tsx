// Screen of the workflow builder: loads what the builder needs (the catalogue of nodes, and the workflow when editing one).
// Serves `/workflows/new` and `/workflows/:id`.
import { useParams } from '@solidjs/router';
import { api, call } from '../../shared/api/client.ts';
import { Resource } from '../../shared/api/Resource.tsx';
import { useI18n } from '../../shared/i18n/i18n.tsx';
import { Page } from '../../shared/ui/Page.tsx';
import { WorkflowBuilder } from '../builder/WorkflowBuilder.tsx';

export function WorkflowEdit() {
  const { t } = useI18n();
  const params = useParams();

  // The route is fixed while the screen lives: moving to another workflow mounts the screen again
  const load = async () => {
    const id = params['id'];
    const [about, workflow] = await Promise.all([
      call(api.GET('/about.json')),
      id === undefined ? undefined : call(api.GET('/workflows/{id}', { params: { path: { id } } })),
    ]);
    return { about, workflow };
  };

  return (
    <Page title={params['id'] === undefined ? t('builder.titleNew') : t('builder.titleEdit')}>
      <p>{t('builder.intro')}</p>
      <Resource load={load}>
        {({ about, workflow }) => <WorkflowBuilder about={about} saved={workflow} />}
      </Resource>
    </Page>
  );
}
