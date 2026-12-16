// The Services the server offers: adding one is an import and an entry in this list. src/server.ts checks it at startup.
import type { ServiceDefinition } from '../engine/contract/index.ts';
import { discord } from './discord/index.ts';
import { github } from './github/index.ts';
import { ntfy } from './ntfy/index.ts';
import { timer } from './timer/index.ts';

export const services: readonly ServiceDefinition[] = [timer, github, discord, ntfy];
