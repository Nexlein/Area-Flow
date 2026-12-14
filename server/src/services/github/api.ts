// What both GitHub nodes share: the REST API call, a repository's parameters and path, and how an issue is read.
import type { NodeContext, ParamProblem } from '../../engine/contract/index.ts';

const API = 'https://api.github.com';

// GitHub refuses a request with no User-Agent. The version is pinned so a new default never changes the answers;
// 2022-11-28 is supported until 2028-03-10 (docs.github.com/en/rest/about-the-rest-api/api-versions)
const HEADERS = {
  accept: 'application/vnd.github+json',
  'user-agent': 'Area-Flow',
  'x-github-api-version': '2022-11-28',
};

// Loose on purpose: GitHub has the last word on a name. These catch a typo at save, and keep `.` and `..` (which
// encodeURIComponent leaves as they are) from turning the request into one for another path
const OWNER = /^[A-Za-z0-9][A-Za-z0-9_-]{0,38}$/;
const REPO = /^(?!\.\.?$)[A-Za-z0-9._-]{1,100}$/;

/** The repository a node reads or writes; `defineAction` and `defineReaction` type them from this declaration. */
export const repositoryParams = {
  owner: {
    type: 'string',
    required: true,
    label: { en: 'Owner', fr: 'Propriétaire' },
    description: {
      en: 'User or organization, e.g. octocat',
      fr: 'Utilisateur ou organisation, par exemple octocat',
    },
  },
  repo: {
    type: 'string',
    required: true,
    label: { en: 'Repository', fr: 'Dépôt' },
    description: {
      en: 'Name of a public repository, e.g. hello-world',
      fr: 'Nom d’un dépôt public, par exemple hello-world',
    },
  },
} as const;

/** Save check of the names given as constants; a name a key path brings is checked by `repositoryPath` at run time. */
export function checkRepository(params: { owner?: string; repo?: string }): ParamProblem[] {
  const problems: ParamProblem[] = [];
  if (params.owner !== undefined && !OWNER.test(params.owner)) {
    problems.push({ param: 'owner', code: 'invalid_owner' });
  }
  if (params.repo !== undefined && !REPO.test(params.repo)) {
    problems.push({ param: 'repo', code: 'invalid_repository' });
  }
  return problems;
}

/** `/repos/<owner>/<repo>`, each name checked, then encoded as every parameter put in a URL is. */
export function repositoryPath(owner: string, repo: string): string {
  // The value is not repeated: it may come from a key path, an issue's whole text
  if (!OWNER.test(owner)) throw new Error('the owner is not a GitHub user or organization name');
  if (!REPO.test(repo)) throw new Error('the repository is not a GitHub repository name');
  return `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

/** Calls the REST API with the owner's token (added by ctx.fetch); a refusal fails the step with its status only. */
export async function callGitHub(
  ctx: NodeContext,
  method: 'GET' | 'POST',
  path: string,
  json?: Record<string, string>,
): Promise<unknown> {
  const response = await ctx.fetch(`${API}${path}`, {
    method,
    headers: json ? { ...HEADERS, 'content-type': 'application/json' } : HEADERS,
    body: json ? JSON.stringify(json) : null,
    signal: ctx.signal,
  });
  if (!response.ok) {
    // GitHub answers 404, not 403, rather than confirm that a private repository exists
    const hint = response.status === 404 ? ': no such public repository' : '';
    throw new Error(`GitHub answered ${response.status}${hint}`);
  }
  try {
    return await response.json();
  } catch {
    // The parser's own error quotes the start of the body
    throw new Error('GitHub answered with something other than JSON');
  }
}

/** The fields the nodes publish from an issue; anything else GitHub sends is dropped. */
export interface Issue {
  number: number;
  title: string;
  url: string;
  /** Missing for an account GitHub no longer has. */
  author?: string;
  /** Missing when the issue has no description. */
  body?: string;
}

/** An issue from GitHub's answer; the issues list holds pull requests too, which share the issues' numbers. */
export function readIssue(data: unknown): { issue: Issue; pullRequest: boolean } {
  if (typeof data !== 'object' || data === null) throw unexpected();
  const { number, title, html_url, user, body, pull_request } = data as Record<string, unknown>;
  if (typeof number !== 'number' || !Number.isSafeInteger(number) || number < 1) throw unexpected();
  if (typeof title !== 'string' || typeof html_url !== 'string') throw unexpected();
  const login: unknown =
    typeof user === 'object' && user !== null ? (user as Record<string, unknown>).login : undefined;

  return {
    issue: {
      number,
      title,
      url: html_url,
      // Left out, never set to undefined: the engine refuses an output of the wrong type
      ...(typeof login === 'string' && { author: login }),
      ...(typeof body === 'string' && body !== '' && { body }),
    },
    pullRequest: pull_request !== undefined && pull_request !== null,
  };
}

function unexpected(): Error {
  return new Error('GitHub answered without the fields of an issue');
}
