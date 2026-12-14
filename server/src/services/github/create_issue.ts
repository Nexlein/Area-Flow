// REAction that opens an issue in a public GitHub repository, as the connected user.
import { defineReaction } from '../../engine/contract/index.ts';
import { callGitHub, checkRepository, readIssue, repositoryParams, repositoryPath } from './api.ts';

export const createIssue = defineReaction({
  name: 'create_issue', // node type id: github.create_issue
  label: { en: 'Open an issue', fr: 'Ouvrir un ticket' },
  description: {
    en: 'Opens an issue in a public repository, in your name',
    fr: 'Ouvre un ticket dans un dépôt public, en votre nom',
  },
  params: {
    ...repositoryParams,
    title: {
      type: 'string',
      required: true,
      label: { en: 'Title', fr: 'Titre' },
      description: { en: 'Title of the issue', fr: 'Titre du ticket' },
    },
    body: {
      type: 'string',
      required: false,
      label: { en: 'Description', fr: 'Description' },
      description: { en: 'Text of the issue, in Markdown', fr: 'Texte du ticket, en Markdown' },
    },
  },
  outputs: {
    number: { type: 'number', label: { en: 'Issue number', fr: 'Numéro du ticket' } },
    url: { type: 'string', label: { en: 'Link', fr: 'Lien' } },
  },
  validate: checkRepository,
  async run(ctx, params) {
    // GitHub takes no idempotency key: a retried step could open the issue twice (ENG-RETRY, at the Final)
    const { title, body } = params;
    const path = `${repositoryPath(params.owner, params.repo)}/issues`;
    const answer = await callGitHub(
      ctx,
      'POST',
      path,
      body === undefined ? { title } : { title, body },
    );
    const { issue } = readIssue(answer);
    return { number: issue.number, url: issue.url };
  },
});
