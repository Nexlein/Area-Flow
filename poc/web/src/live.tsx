// Parts shared by the web page and the Android entry: server address form, polled workflow list, workflow card with its runs.
import { createSignal, For, onCleanup, Show } from 'solid-js';
import { api, getServer, setServer, type Workflow } from './api.ts';

// One colour per step position, reused by key chips and run outputs.
export const hue = (position: number) => `var(--node-${position % 4})`;

// Workflows polled every 3 seconds, and whether the server answered the last call.
export function createLive() {
  const [workflows, setWorkflows] = createSignal<Workflow[]>([]);
  const [offline, setOffline] = createSignal(false);
  const refresh = async () => {
    const server = getServer();
    try {
      const list = await api.workflows();
      if (server !== getServer()) return; // answer from an address the user has since changed
      setWorkflows(list);
      setOffline(false);
    } catch {
      if (server === getServer()) setOffline(true);
    }
  };
  const timer = setInterval(refresh, 3000);
  onCleanup(() => clearInterval(timer));
  return { workflows, offline, setOffline, refresh };
}

export function ServerForm(props: { status: string; offline: boolean; onConnect: () => void }) {
  const [server, setServerField] = createSignal(getServer());
  return (
    <form
      class="server"
      onSubmit={(e) => {
        e.preventDefault();
        setServer(server());
        props.onConnect();
      }}
    >
      <label for="server">Server address</label>
      <input
        id="server"
        type="url"
        value={server()}
        onInput={(e) => setServerField(e.currentTarget.value)}
      />
      <button type="submit">Connect</button>
      <span class="state" classList={{ down: props.offline }} role="status">
        {props.status}
      </span>
    </form>
  );
}

export function WorkflowList(props: {
  workflows: Workflow[];
  offline: boolean;
  empty: string;
  onChange: () => Promise<void>;
}) {
  return (
    <>
      <Show when={props.offline}>
        <p class="error">
          Cannot reach {getServer()}. Check the server address, then select Connect.
        </p>
      </Show>
      <Show when={props.workflows.length} fallback={<p class="muted">{props.empty}</p>}>
        <For each={props.workflows}>
          {(w) => <WorkflowCard workflow={w} onChange={props.onChange} />}
        </For>
      </Show>
    </>
  );
}

function WorkflowCard(props: { workflow: Workflow; onChange: () => Promise<void> }) {
  const w = () => props.workflow;

  // Published values of a successful step, or the error message of a failed one.
  const outputText = (output: string | null, status: string) => {
    if (!output || status !== 'success') return output ?? '';
    try {
      return Object.values(JSON.parse(output) as Record<string, string>).join(' ');
    } catch {
      return output;
    }
  };

  return (
    <article class="workflow" classList={{ paused: !w().enabled }}>
      <div class="workflow-head">
        <h3>{w().name}</h3>
        <label class="switch">
          <input
            type="checkbox"
            checked={w().enabled}
            onChange={async (e) => {
              await api.setEnabled(w().id, e.currentTarget.checked);
              await props.onChange();
            }}
          />
          Enabled
        </label>
        <button
          type="button"
          class="quiet"
          aria-label={`Delete ${w().name}`}
          onClick={async () => {
            if (!confirm(`Delete "${w().name}" and its runs?`)) return;
            await api.remove(w().id);
            await props.onChange();
          }}
        >
          Delete
        </button>
      </div>
      <ol class="steps">
        <For each={w().nodes}>{(n) => <li style={{ '--hue': hue(n.position) }}>{n.type}</li>}</For>
      </ol>
      <Show
        when={w().runs.length}
        fallback={<p class="muted">No run yet. The first one starts on the next trigger.</p>}
      >
        <ul class="runs" aria-label={`Last runs of ${w().name}`}>
          <For each={w().runs}>
            {(run) => (
              <li>
                <time datetime={run.started_at}>
                  {new Date(run.started_at).toLocaleTimeString()}
                </time>
                <span class="status" classList={{ failed: run.status === 'failed' }}>
                  {run.status === 'success' ? 'Done' : 'Failed'}
                </span>
                <ul class="outputs">
                  <For each={run.results}>
                    {(r) => (
                      <li
                        style={{ '--hue': hue(r.position) }}
                        classList={{ failed: r.status === 'failed' }}
                      >
                        {outputText(r.output, r.status)}
                      </li>
                    )}
                  </For>
                </ul>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </article>
  );
}
