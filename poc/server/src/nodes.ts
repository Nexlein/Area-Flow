// Registry of the Services, Actions and REActions: about.json, the save check, the hook loop and the engine all read this one list.

export type Values = Record<string, string>;
export type Params = Record<string, string | number>;
export type Occurrence = { id: string; data: Values };

export type Param = {
  name: string;
  // A secret is kept on the server: never returned to a client, never accepts key paths.
  type: 'string' | 'number' | 'secret';
  description: string;
  min?: number;
  pattern?: string;
};

type Common = { id: string; description: string; params: Param[]; publishes: string[] };
export type ActionDef = Common & {
  kind: 'action';
  poll: (params: Params, now: Date) => Occurrence[];
};
export type ReactionDef = Common & { kind: 'reaction'; run: (params: Values) => Promise<Values> };
export type NodeDef = ActionDef | ReactionDef;
export type ServiceDef = { id: string; name: string; oauth2: boolean; nodes: NodeDef[] };

const timerEvery: ActionDef = {
  kind: 'action',
  id: 'timer.every',
  description: 'Fires once every N seconds.',
  params: [{ name: 'seconds', type: 'number', description: 'Period in seconds', min: 10 }],
  publishes: ['time', 'tick'],
  // The occurrence id is the index of the current period: the same period always gives the same id.
  poll(params, now) {
    const period = Number(params.seconds) * 1000;
    const tick = Math.floor(now.getTime() / period);
    return [
      {
        id: String(tick),
        data: { time: new Date(tick * period).toISOString(), tick: String(tick) },
      },
    ];
  },
};

const logWrite: ReactionDef = {
  kind: 'reaction',
  id: 'log.write',
  description: 'Writes a line to the run log shown in the clients.',
  params: [{ name: 'message', type: 'string', description: 'Text of the line' }],
  publishes: ['line'],
  async run(params) {
    return { line: params.message ?? '' };
  },
};

const discordSend: ReactionDef = {
  kind: 'reaction',
  id: 'discord.send',
  description: 'Posts a message to a Discord channel through a channel webhook.',
  params: [
    {
      name: 'webhook_url',
      type: 'secret',
      description: 'Channel webhook URL (channel settings, Integrations)',
      pattern: '^https://(discord|discordapp)\\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$',
    },
    { name: 'content', type: 'string', description: 'Message text, cut at 2000 characters' },
  ],
  publishes: ['message_id'],
  async run(params) {
    const response = await fetch(`${params.webhook_url}?wait=true`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // No @everyone or role pings, whatever the substituted data contains.
      body: JSON.stringify({
        content: (params.content ?? '').slice(0, 2000),
        allowed_mentions: { parse: [] },
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Discord answered ${response.status}`);
    const message = (await response.json()) as { id: string };
    return { message_id: message.id };
  },
};

export const services: ServiceDef[] = [
  { id: 'timer', name: 'Timer', oauth2: false, nodes: [timerEvery] },
  { id: 'log', name: 'Run log', oauth2: false, nodes: [logWrite] },
  { id: 'discord', name: 'Discord', oauth2: false, nodes: [discordSend] },
];

export const registry = new Map<string, NodeDef>(
  services.flatMap((s) => s.nodes.map((n) => [n.id, n])),
);
