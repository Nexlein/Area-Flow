// GitHub: issues of public repositories, acting as the user who connects their account with OAuth2.
import type { ServiceDefinition } from '../../engine/contract/index.ts';
import { commentIssue } from './comment_issue.ts';
import { createIssue } from './create_issue.ts';
import { newIssue } from './new_issue.ts';

export const github: ServiceDefinition = {
  id: 'github', // node type ids github.*; its app: OAUTH_GITHUB_CLIENT_ID and _CLIENT_SECRET
  name: 'GitHub',
  description: {
    en: 'Issues of public repositories',
    fr: 'Les tickets des dépôts publics',
  },
  auth: {
    kind: 'oauth2',
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    // The narrowest scope that writes to public repositories; `repo` would open every private one too. No revokeUrl:
    // GitHub has no RFC 7009 endpoint (docs/plan/features-selection.md, "First OAuth2 Service")
    scopes: ['public_repo'],
    // GitHub documents the app's id and secret as form fields, not HTTP Basic
    clientAuth: 'body',
  },
  origins: ['https://api.github.com'],
  actions: [newIssue],
  reactions: [createIssue, commentIssue],
};
