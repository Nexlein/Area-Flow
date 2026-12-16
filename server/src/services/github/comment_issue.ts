// REAction that comments on an issue of a public GitHub repository, as the connected user.
import { defineReaction } from '../../engine/contract/index.ts';
import { callGitHub, checkRepository, repositoryParams, repositoryPath } from './api.ts';

const isIssueNumber = (value: number) => Number.isSafeInteger(value) && value >= 1;

export const commentIssue = defineReaction({
  name: 'comment_issue', // node type id: github.comment_issue
  label: { en: 'Comment on an issue', fr: 'Commenter un ticket' },
  description: {
    en: 'Adds a comment to an issue of a public repository, in your name',
    fr: 'Ajoute un commentaire à un ticket d’un dépôt public, en votre nom',
  },
  params: {
    ...repositoryParams,
    number: {
      type: 'number',
      required: true,
      label: { en: 'Issue number', fr: 'Numéro du ticket' },
      description: {
        en: 'The number after # on the issue',
        fr: 'Le numéro après # sur le ticket',
      },
    },
    body: {
      type: 'string',
      required: true,
      label: { en: 'Comment', fr: 'Commentaire' },
      description: {
        en: 'Text of the comment, in Markdown',
        fr: 'Texte du commentaire, en Markdown',
      },
    },
  },
  outputs: {
    url: { type: 'string', label: { en: 'Link', fr: 'Lien' } },
  },
  validate: (params) => [
    ...checkRepository(params),
    ...(params.number !== undefined && !isIssueNumber(params.number)
      ? [{ param: 'number', code: 'invalid_issue_number' }]
      : []),
  ],
  async run(ctx, { owner, repo, number, body }) {
    // Checked again: a key path can bring any number into the URL
    if (!isIssueNumber(number)) throw new Error('the issue number is not a positive whole number');
    const path = `${repositoryPath(owner, repo)}/issues/${number}/comments`;
    // Like create_issue: a retried step could comment twice (ENG-RETRY, at the Final)
    const answer = await callGitHub(ctx, 'POST', path, { body });
    const { html_url } = (answer ?? {}) as { html_url?: unknown };
    if (typeof html_url !== 'string') throw new Error('GitHub answered without the comment');
    return { url: html_url };
  },
});
