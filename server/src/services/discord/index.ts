// Discord: messages to a channel through its webhook, and the servers of the user who connects with OAuth2.
import type { ServiceDefinition } from '../../engine/contract/index.ts';
import { newServer } from './new_server.ts';
import { sendEmbed } from './send_embed.ts';
import { sendMessage } from './send_message.ts';

export const discord: ServiceDefinition = {
  id: 'discord', // node type ids discord.*; its app: OAUTH_DISCORD_CLIENT_ID and _CLIENT_SECRET
  name: 'Discord',
  description: {
    en: 'Messages in a channel, and the servers you join',
    fr: 'Des messages dans un salon, et les serveurs que vous rejoignez',
  },
  auth: {
    kind: 'oauth2',
    authorizeUrl: 'https://discord.com/oauth2/authorize',
    tokenUrl: 'https://discord.com/api/oauth2/token',
    revokeUrl: 'https://discord.com/api/oauth2/token/revoke',
    // `webhook.incoming`: the user picks one channel on the consent page. `guilds`: the list of their servers
    scopes: ['guilds', 'webhook.incoming'],
    webhook: { urlPrefix: 'https://discord.com/api/webhooks/' },
  },
  origins: ['https://discord.com'],
  actions: [newServer],
  reactions: [sendMessage, sendEmbed],
};
