// Timer: starts workflows at fixed times, with no account and no call to any site.
import type { ServiceDefinition } from '../../engine/contract/index.ts';
import { every } from './every.ts';

export const timer: ServiceDefinition = {
  id: 'timer',
  name: 'Timer',
  description: {
    en: 'Start a workflow at fixed times',
    fr: 'Lancer un workflow à heures fixes',
  },
  auth: { kind: 'none' },
  origins: [],
  actions: [every],
  reactions: [],
};
