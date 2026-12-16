// Action that fires when the connected user joins a Discord server, or creates one.
import { defineAction } from '../../engine/contract/index.ts';
import { readAnswer, USER_AGENT } from './api.ts';

// One page holds every server: a user can be in 200 at most
const SERVERS_URL = 'https://discord.com/api/v10/users/@me/guilds?limit=200';

export const newServer = defineAction({
  name: 'new_server', // node type id: discord.new_server
  label: { en: 'New server', fr: 'Nouveau serveur' },
  description: {
    en: 'You join or create a Discord server',
    fr: 'Vous rejoignez ou créez un serveur Discord',
  },
  params: {},
  outputs: {
    server_id: { type: 'string', label: { en: 'Server id', fr: 'Identifiant du serveur' } },
    name: { type: 'string', label: { en: 'Name', fr: 'Nom' } },
  },
  async poll(ctx, _params, cursor) {
    const response = await ctx.fetch(SERVERS_URL, {
      headers: { 'user-agent': USER_AGENT },
      signal: ctx.signal,
    });
    const list = await readAnswer(response);
    if (!Array.isArray(list)) throw new Error('Discord answered without a list of servers');
    const servers = list.map((entry: unknown) => {
      const { id, name } = (entry ?? {}) as Record<string, unknown>;
      if (typeof id !== 'string' || typeof name !== 'string') {
        throw new Error('Discord answered without the fields of a server');
      }
      return { server_id: id, name };
    });

    // The cursor is the list of servers at the last poll: ids do not say when the user joined
    const next = JSON.stringify(servers.map((server) => server.server_id));
    const seen = readCursor(cursor);
    if (!seen) return { events: [], cursor: next };
    const events = servers
      .filter((server) => !seen.has(server.server_id))
      .map((server) => ({ key: server.server_id, outputs: server }));
    return { events, cursor: next };
  },
});

/** Null on the first poll, or for a cursor this node did not write. */
function readCursor(cursor: string | null): Set<unknown> | null {
  if (cursor === null) return null;
  try {
    const ids: unknown = JSON.parse(cursor);
    return Array.isArray(ids) ? new Set(ids) : null;
  } catch {
    return null;
  }
}
