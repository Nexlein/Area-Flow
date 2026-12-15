// Action that fires when a new issue appears in a public GitHub repository.
import { defineAction } from '../../engine/contract/index.ts';
import { callGitHub, checkRepository, readIssue, repositoryParams, repositoryPath } from './api.ts';

// GitHub's largest page. Polled every minute, a repository with more new issues and pull requests in one minute
// loses its oldest ones
const PAGE_SIZE = 100;

export const newIssue = defineAction({
  name: 'new_issue', // node type id: github.new_issue
  label: { en: 'New issue', fr: 'Nouveau ticket' },
  description: {
    en: 'Someone opens an issue in a public repository',
    fr: 'Quelqu’un ouvre un ticket dans un dépôt public',
  },
  params: repositoryParams,
  outputs: {
    number: { type: 'number', label: { en: 'Issue number', fr: 'Numéro du ticket' } },
    title: { type: 'string', label: { en: 'Title', fr: 'Titre' } },
    url: { type: 'string', label: { en: 'Link', fr: 'Lien' } },
    author: { type: 'string', label: { en: 'Author', fr: 'Auteur' }, optional: true },
    body: { type: 'string', label: { en: 'Description', fr: 'Description' }, optional: true },
  },
  validate: checkRepository,
  async poll(ctx, params, cursor) {
    // The cursor is the highest number seen. Issues and pull requests share one sequence, so the newest-first list
    // says how far to read; a number never comes back, even when its issue is deleted
    const seen = cursor === null ? NaN : Number(cursor);
    // First poll (or a cursor this node did not write): no event, only the number that marks now
    const first = !Number.isSafeInteger(seen);
    // A full page on the first poll too: an issue moved here from another repository gets the highest number but
    // keeps its creation date, so it may not come first
    const query = `state=all&sort=created&direction=desc&per_page=${PAGE_SIZE}`;
    const path = `${repositoryPath(params.owner, params.repo)}/issues?${query}`;
    const page = await callGitHub(ctx, 'GET', path);
    if (!Array.isArray(page)) throw new Error('GitHub answered without a list of issues');

    const read = page.map(readIssue);
    const latest = String(Math.max(first ? 0 : seen, ...read.map(({ issue }) => issue.number)));
    if (first) return { events: [], cursor: latest };

    const events = read
      .filter(({ issue, pullRequest }) => issue.number > seen && !pullRequest)
      // Oldest first, so the runs start in the order the issues were opened
      .reverse()
      .map(({ issue }) => ({ key: String(issue.number), outputs: issue }));
    return { events, cursor: latest };
  },
});
