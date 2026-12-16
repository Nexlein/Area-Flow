// Tests of the GitHub Service with GitHub mocked: what each node asks, what it returns, and what fails its step.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type { About } from '../src/api/about.ts';
import { buildApp } from '../src/app.ts';
import { createRegistry, type ReactionContext } from '../src/engine/contract/index.ts';
import { checkOutputs, executeRun, serviceFetch } from '../src/engine/run/index.ts';
import type { Workflow } from '../src/engine/workflow/index.ts';
import { commentIssue } from '../src/services/github/comment_issue.ts';
import { createIssue } from '../src/services/github/create_issue.ts';
import { github } from '../src/services/github/index.ts';
import { newIssue } from '../src/services/github/new_issue.ts';
import { services } from '../src/services/index.ts';
import { createMemoryStore } from './fixtures/memory-store.ts';
import { createTestService } from './fixtures/test-service.ts';

interface Call {
  method: string;
  url: string;
  headers: Headers;
  json: unknown;
}

/** Replaces fetch with a GitHub that answers `answer`; returns the requests it got, in order. */
function fakeGitHub(answer: (call: Call) => Response | Promise<Response>): Call[] {
  const calls: Call[] = [];
  mock.method(globalThis, 'fetch', (input: URL, init: RequestInit) => {
    const call: Call = {
      method: init.method ?? 'GET',
      url: input.href,
      headers: new Headers(init.headers),
      json: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    return Promise.resolve(answer(call));
  });
  return calls;
}

/** What the engine gives a GitHub node: a fetch held to the Service's origins, adding the owner's token. */
function context(): ReactionContext {
  const signal = new AbortController().signal;
  const fetch = serviceFetch(github.origins, signal, () => Promise.resolve('ada-token'));
  const webhook = () => Promise.reject(new Error('GitHub has no webhook'));
  return { fetch, webhook, signal, log: () => {}, idempotencyKey: 'run-1:node_2' };
}

const repository = { owner: 'octocat', repo: 'hello-world' };
const issuesUrl = 'https://api.github.com/repos/octocat/hello-world/issues';

const issue = (number: number, more: object = {}) => ({
  number,
  title: `Issue ${number}`,
  html_url: `https://github.com/octocat/hello-world/issues/${number}`,
  user: { login: 'ada' },
  body: 'Steps to reproduce',
  state: 'open',
  ...more,
});
const pullRequest = (number: number) => issue(number, { pull_request: { url: 'https://…' } });

test('the first poll returns no event, only the newest number as its cursor', async (t) => {
  t.after(() => mock.restoreAll());
  // #9 was moved here from another repository: newest number, older creation date
  let page: object[] = [pullRequest(7), issue(6), issue(9)];
  const calls = fakeGitHub(() => Response.json(page));

  assert.deepEqual(await newIssue.poll(context(), repository, null), { events: [], cursor: '9' });
  assert.equal(calls[0]?.url, `${issuesUrl}?state=all&sort=created&direction=desc&per_page=100`);

  page = [];
  const empty = await newIssue.poll(context(), repository, null);
  assert.deepEqual(empty, { events: [], cursor: '0' }, 'a repository with no issue yet');

  const unknown = await newIssue.poll(context(), repository, 'not-ours');
  assert.deepEqual(unknown, { events: [], cursor: '0' }, 'a cursor it did not write: a first poll');
});

test('a later poll returns the new issues oldest first, without pull requests or issues seen', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeGitHub(() =>
    Response.json([
      issue(10),
      pullRequest(9),
      issue(8, { user: null, body: null }),
      issue(5),
      issue(4),
    ]),
  );

  const { events, cursor } = await newIssue.poll(context(), repository, '5');

  assert.equal(calls[0]?.url, `${issuesUrl}?state=all&sort=created&direction=desc&per_page=100`);
  assert.equal(cursor, '10');
  assert.deepEqual(events, [
    {
      key: '8',
      // No author (a deleted account) and no description: left out, as optional outputs are
      outputs: {
        number: 8,
        title: 'Issue 8',
        url: 'https://github.com/octocat/hello-world/issues/8',
      },
    },
    {
      key: '10',
      outputs: {
        number: 10,
        title: 'Issue 10',
        url: 'https://github.com/octocat/hello-world/issues/10',
        author: 'ada',
        body: 'Steps to reproduce',
      },
    },
  ]);
  for (const event of events) assert.equal(checkOutputs(newIssue.outputs, event.outputs), null);
});

test('a poll with nothing new keeps its cursor; a pull request alone moves it', async (t) => {
  t.after(() => mock.restoreAll());
  let page: object[] = [issue(10)];
  fakeGitHub(() => Response.json(page));

  assert.deepEqual(await newIssue.poll(context(), repository, '10'), { events: [], cursor: '10' });

  page = [pullRequest(11), issue(10)];
  assert.deepEqual(await newIssue.poll(context(), repository, '10'), { events: [], cursor: '11' });
});

test('opening an issue posts its title and description, and returns its number and link', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeGitHub(() => Response.json(issue(12), { status: 201 }));

  const params = { ...repository, title: 'Weekly review', body: 'What moved this week?' };
  const outputs = await createIssue.run(context(), params);

  assert.deepEqual(outputs, {
    number: 12,
    url: 'https://github.com/octocat/hello-world/issues/12',
  });
  assert.equal(calls[0]?.method, 'POST');
  assert.equal(calls[0]?.url, issuesUrl);
  assert.equal(calls[0]?.headers.get('content-type'), 'application/json');
  assert.deepEqual(calls[0]?.json, { title: 'Weekly review', body: 'What moved this week?' });

  await createIssue.run(context(), { ...repository, title: 'No description' });
  assert.deepEqual(calls[1]?.json, { title: 'No description' }, 'no empty description sent');
});

test('every request carries the owner’s token, the pinned API version and a User-Agent', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeGitHub(() => Response.json([]));

  await newIssue.poll(context(), repository, null);

  const headers = calls[0]?.headers;
  assert.equal(headers?.get('authorization'), 'Bearer ada-token');
  assert.equal(headers?.get('accept'), 'application/vnd.github+json');
  assert.equal(headers?.get('x-github-api-version'), '2022-11-28');
  assert.equal(headers?.get('user-agent'), 'Area-Flow');
});

test('a refusal or an unexpected answer fails the step, naming the status and never the body', async (t) => {
  t.after(() => mock.restoreAll());
  let answer = () => new Response('{"message":"Not Found"}', { status: 404 });
  fakeGitHub(() => answer());
  const poll = () => newIssue.poll(context(), repository, '1');
  const open = () => createIssue.run(context(), { ...repository, title: 'Hi' });

  await assert.rejects(poll(), { message: 'GitHub answered 404: no such public repository' });
  answer = () => new Response('{"message":"Validation Failed"}', { status: 422 });
  await assert.rejects(open(), { message: 'GitHub answered 422' });
  answer = () => new Response('<html>rate limited</html>', { status: 200 });
  await assert.rejects(poll(), { message: 'GitHub answered with something other than JSON' });
  answer = () => Response.json({ message: 'not a list' });
  await assert.rejects(poll(), { message: 'GitHub answered without a list of issues' });
  answer = () => Response.json({ number: 3 }, { status: 201 });
  await assert.rejects(open(), { message: 'GitHub answered without the fields of an issue' });
});

test('a malformed repository name is refused at save, and at run time before any request', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeGitHub(() => Response.json([]));

  assert.deepEqual(newIssue.validate?.({ owner: 'octo cat', repo: '..' }), [
    { param: 'owner', code: 'invalid_owner' },
    { param: 'repo', code: 'invalid_repository' },
  ]);
  // A parameter holding a key path is left out of the save check: known at run time only
  assert.deepEqual(createIssue.validate?.({ owner: 'octocat' }), []);
  assert.deepEqual(createIssue.validate?.({ owner: 'my-org_ab', repo: 'site.github.io' }), []);

  for (const repo of ['..', '.', 'a/b', 'a?b', '']) {
    await assert.rejects(newIssue.poll(context(), { owner: 'octocat', repo }, '1'), {
      message: 'the repository is not a GitHub repository name',
    });
  }
  await assert.rejects(createIssue.run(context(), { owner: '../x', repo: 'r', title: 't' }), {
    message: 'the owner is not a GitHub user or organization name',
  });
  assert.deepEqual(calls, []);
});

/** Runs a workflow of the test trigger, then the REAction with a title from the trigger, as the run loop will. */
async function runWorkflow(timeoutMs?: number) {
  const registry = createRegistry([createTestService().service, github]);
  const document: Workflow = {
    version: 1,
    trigger: { id: 'trigger', type: 'test.tick', params: {} },
    steps: [
      {
        id: 'node_2',
        type: 'github.create_issue',
        params: { ...repository, title: 'Mail: {{ trigger.subject }}' },
      },
    ],
    condition: null,
  };
  const store = createMemoryStore();
  store.putWorkflow('wf', document);
  const event = { key: 'e', outputs: { subject: 'Invoice', size: 1 } };
  const [workflow] = await store.enabledWorkflows();
  assert.ok(workflow);
  await store.recordEvents(workflow, [event], '1');
  const queued = await store.takeWaitingRun();
  assert.ok(queued);
  const credentials = () => Promise.resolve('ada-token');
  const failure = await executeRun(queued, { registry, store, credentials, timeoutMs });
  return { failure, step: store.runs()[0]?.steps[1] };
}

test('in a workflow, the REAction opens the issue with a value from the trigger', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeGitHub(() => Response.json(issue(42), { status: 201 }));

  const { failure, step } = await runWorkflow();

  assert.equal(failure, null);
  assert.deepEqual(calls[0]?.json, { title: 'Mail: Invoice' });
  assert.deepEqual(step?.outputs, {
    number: 42,
    url: 'https://github.com/octocat/hello-world/issues/42',
  });
});

test('a GitHub that never answers fails the step at the engine’s deadline', async (t) => {
  t.after(() => mock.restoreAll());
  fakeGitHub(() => new Promise<Response>(() => {}));

  const { failure } = await runWorkflow(20);

  assert.deepEqual(
    { code: failure?.code, node: failure?.node },
    {
      code: 'node_timeout',
      node: 'node_2',
    },
  );
});

test('about.json lists both nodes, under a Service the user connects', async () => {
  const app = await buildApp({ registry: createRegistry(services) });
  const response = await app.inject({ method: 'GET', url: '/about.json' });
  await app.close();

  const service = response.json<About>().services.find((s) => s.id === 'github');
  assert.equal(service?.auth, 'oauth2');
  assert.deepEqual(
    service?.actions.map((a) => a.id),
    ['github.new_issue'],
  );
  assert.deepEqual(
    service?.reactions.map((r) => r.id),
    ['github.create_issue', 'github.comment_issue'],
  );
});

test('commenting posts the text on the issue, and returns the comment’s link', async (t) => {
  t.after(() => mock.restoreAll());
  const url = 'https://github.com/octocat/hello-world/issues/12#issuecomment-1';
  const calls = fakeGitHub(() => Response.json({ html_url: url }, { status: 201 }));

  const params = { ...repository, number: 12, body: 'Seen' };
  const outputs = await commentIssue.run(context(), params);

  assert.deepEqual(outputs, { url });
  assert.equal(calls[0]?.method, 'POST');
  assert.equal(calls[0]?.url, `${issuesUrl}/12/comments`);
  assert.deepEqual(calls[0]?.json, { body: 'Seen' });
});

test('a number that is no issue number is refused at save, and at run time before any request', async (t) => {
  t.after(() => mock.restoreAll());
  const calls = fakeGitHub(() => Response.json({}));

  for (const number of [0, -1, 1.5]) {
    assert.deepEqual(commentIssue.validate?.({ ...repository, number }), [
      { param: 'number', code: 'invalid_issue_number' },
    ]);
    await assert.rejects(commentIssue.run(context(), { ...repository, number, body: 'x' }), {
      message: 'the issue number is not a positive whole number',
    });
  }
  assert.deepEqual(calls, []);
});
