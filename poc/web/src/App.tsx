// The POC page: a builder that assembles a workflow from about.json, and the live list of workflows with their last runs.
import { createSignal, For, Index, onCleanup, Show } from 'solid-js';
import { createStore } from 'solid-js/store';
import {
  api,
  getServer,
  setServer,
  type About,
  type NodeDef,
  type SaveError,
  type Workflow,
} from './api.ts';

type Draft = { name: string; nodes: { type: string; params: Record<string, string> }[] };

// Key path namespace of the node at a position: the subject's `{{ trigger.x }}` and `{{ node_2.y }}`.
const namespace = (position: number) => (position === 0 ? 'trigger' : `node_${position}`);
const hue = (position: number) => `var(--node-${position % 4})`;

export default function App() {
  const [server, setServerField] = createSignal(getServer());
  const [about, setAbout] = createSignal<About>();
  const [workflows, setWorkflows] = createSignal<Workflow[]>([]);
  const [offline, setOffline] = createSignal(false);
  const [draft, setDraft] = createStore<Draft>({ name: '', nodes: [] });
  const [errors, setErrors] = createSignal<SaveError[]>([]);
  const [notice, setNotice] = createSignal('');

  const actions = () =>
    about()?.services.flatMap((s) => s.actions.map((a) => ({ ...a, service: s.name }))) ?? [];
  const reactions = () =>
    about()?.services.flatMap((s) => s.reactions.map((r) => ({ ...r, service: s.name }))) ?? [];
  const defOf = (id: string): NodeDef | undefined =>
    [...actions(), ...reactions()].find((d) => d.id === id);
  const errorsAt = (path: string) => errors().filter((e) => e.path === path);
  const otherErrors = () =>
    errors().filter((e) => !/^(name|nodes\[\d+\]\.(type|params\.\w+))$/.test(e.path));

  const reset = () => {
    setDraft({
      name: '',
      nodes: [
        { type: actions()[0]?.id ?? '', params: {} },
        { type: reactions()[0]?.id ?? '', params: {} },
      ],
    });
  };

  const refresh = async () => {
    try {
      setWorkflows(await api.workflows());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  };

  const connect = async () => {
    try {
      setAbout(await api.about());
      setOffline(false);
      reset();
      await refresh();
    } catch {
      setOffline(true);
    }
  };

  void connect();
  const timer = setInterval(refresh, 3000);
  onCleanup(() => clearInterval(timer));

  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    setNotice('');
    const nodes = draft.nodes.map((node) => ({
      type: node.type,
      params: Object.fromEntries(
        Object.entries(node.params).map(([name, value]) => {
          const param = defOf(node.type)?.params.find((p) => p.name === name);
          return [name, param?.type === 'number' && value !== '' ? Number(value) : value];
        }),
      ),
    }));
    try {
      const created = await api.create(draft.name, nodes);
      setErrors([]);
      setNotice(`Saved "${created.name}". It runs on its next trigger.`);
      reset();
      await refresh();
    } catch (failure) {
      setErrors(
        Array.isArray(failure)
          ? failure
          : [{ path: '', message: 'The server could not be reached' }],
      );
    }
  };

  const insertKey = (position: number, param: string, key: string) =>
    setDraft('nodes', position, 'params', param, (value) => `${value ?? ''}{{ ${key} }}`);

  return (
    <>
      <header class="top">
        <div>
          <h1>Area-Flow</h1>
          <p class="muted">Stack proof of concept: Fastify, Prisma on PostgreSQL, Solid.</p>
        </div>
        <form
          class="server"
          onSubmit={(e) => {
            e.preventDefault();
            setServer(server());
            void connect();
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
          <span class="state" classList={{ down: offline() }} role="status">
            {offline() ? 'Unreachable' : about() ? 'Connected' : 'Connecting'}
          </span>
        </form>
      </header>

      <main class="layout">
        <section aria-labelledby="new-title">
          <h2 id="new-title">New workflow</h2>
          <Show when={about()} fallback={<p class="muted">Waiting for the server catalogue.</p>}>
            <form class="builder" onSubmit={save} novalidate>
              <div class="field">
                <label for="wf-name">Name</label>
                <input
                  id="wf-name"
                  value={draft.name}
                  placeholder="Morning digest"
                  onInput={(e) => setDraft('name', e.currentTarget.value)}
                  aria-invalid={errorsAt('name').length > 0}
                />
                <For each={errorsAt('name')}>{(e) => <p class="error">{e.message}</p>}</For>
              </div>

              <ol class="chain">
                <Index each={draft.nodes}>
                  {(node, position) => {
                    const def = () => defOf(node().type);
                    const options = () => (position === 0 ? actions() : reactions());
                    return (
                      <li class="node" style={{ '--hue': hue(position) }}>
                        <div class="node-head">
                          <label for={`type-${position}`}>{position === 0 ? 'When' : 'Then'}</label>
                          <select
                            id={`type-${position}`}
                            value={node().type}
                            onChange={(e) =>
                              setDraft('nodes', position, {
                                type: e.currentTarget.value,
                                params: {},
                              })
                            }
                          >
                            <For each={options()}>
                              {(o) => (
                                <option value={o.id}>
                                  {o.service}: {o.description}
                                </option>
                              )}
                            </For>
                          </select>
                          <code class="ns">{namespace(position)}</code>
                          <Show when={position > 1}>
                            <button
                              type="button"
                              class="quiet"
                              aria-label={`Remove step ${position}`}
                              onClick={() =>
                                setDraft('nodes', (list) => list.filter((_, i) => i !== position))
                              }
                            >
                              Remove
                            </button>
                          </Show>
                        </div>
                        <For each={errorsAt(`nodes[${position}].type`)}>
                          {(e) => <p class="error">{e.message}</p>}
                        </For>

                        <For each={def()?.params ?? []}>
                          {(param) => {
                            const path = `nodes[${position}].params.${param.name}`;
                            const id = `p-${position}-${param.name}`;
                            return (
                              <div class="field">
                                <label for={id}>{param.description}</label>
                                <input
                                  id={id}
                                  type={
                                    param.type === 'number'
                                      ? 'number'
                                      : param.type === 'secret'
                                        ? 'password'
                                        : 'text'
                                  }
                                  min={param.min}
                                  autocomplete="off"
                                  value={node().params[param.name] ?? ''}
                                  onInput={(e) =>
                                    setDraft(
                                      'nodes',
                                      position,
                                      'params',
                                      param.name,
                                      e.currentTarget.value,
                                    )
                                  }
                                  aria-invalid={errorsAt(path).length > 0}
                                />
                                <Show when={param.type === 'string' && position > 0}>
                                  <div
                                    class="keys"
                                    aria-label="Insert a value from an earlier step"
                                  >
                                    <For each={draft.nodes.slice(0, position)}>
                                      {(earlier, j) => (
                                        <For each={defOf(earlier.type)?.publishes ?? []}>
                                          {(key) => (
                                            <button
                                              type="button"
                                              class="key"
                                              style={{ '--hue': hue(j()) }}
                                              onClick={() =>
                                                insertKey(
                                                  position,
                                                  param.name,
                                                  `${namespace(j())}.${key}`,
                                                )
                                              }
                                            >
                                              {namespace(j())}.{key}
                                            </button>
                                          )}
                                        </For>
                                      )}
                                    </For>
                                  </div>
                                </Show>
                                <For each={errorsAt(path)}>
                                  {(e) => <p class="error">{e.message}</p>}
                                </For>
                              </div>
                            );
                          }}
                        </For>
                      </li>
                    );
                  }}
                </Index>
              </ol>

              <button
                type="button"
                class="add"
                onClick={() =>
                  setDraft('nodes', draft.nodes.length, {
                    type: reactions()[0]?.id ?? '',
                    params: {},
                  })
                }
              >
                Add a step
              </button>

              <For each={otherErrors()}>{(e) => <p class="error">{e.message}</p>}</For>
              <div class="actions">
                <button type="submit" class="primary">
                  Save workflow
                </button>
                <p class="notice" role="status">
                  {notice()}
                </p>
              </div>
            </form>
          </Show>
        </section>

        <section aria-labelledby="list-title">
          <h2 id="list-title">Workflows</h2>
          <Show when={offline()}>
            <p class="error">
              Cannot reach {getServer()}. Check the server address, then select Connect.
            </p>
          </Show>
          <Show
            when={workflows().length}
            fallback={<p class="muted">No workflow yet. Build one on the left.</p>}
          >
            <For each={workflows()}>{(w) => <WorkflowCard workflow={w} onChange={refresh} />}</For>
          </Show>
        </section>
      </main>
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
