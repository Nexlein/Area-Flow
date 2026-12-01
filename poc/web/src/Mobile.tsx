// Android entry: the server address and the workflow list with enable switches and runs; workflows are built on the web only.
import { createLive, ServerForm, WorkflowList } from './live.tsx';

export default function Mobile() {
  const { workflows, offline, refresh } = createLive();
  void refresh();
  return (
    <>
      <header class="top">
        <h1>Area-Flow</h1>
        <ServerForm
          offline={offline()}
          status={offline() ? 'Unreachable' : 'Connected'}
          onConnect={() => void refresh()}
        />
      </header>
      <main class="mobile">
        <h2>Workflows</h2>
        <WorkflowList
          workflows={workflows()}
          offline={offline()}
          empty="No workflow yet. Build one in the web client."
          onChange={refresh}
        />
      </main>
    </>
  );
}
