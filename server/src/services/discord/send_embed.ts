// REAction that posts a card (title, text, link) in the Discord channel the user chose when connecting.
import { defineReaction } from '../../engine/contract/index.ts';
import { cut, postToChannel } from './api.ts';

/** Discord's limits on an embed's texts. */
const MAX_TITLE = 256;
const MAX_DESCRIPTION = 4096;

// Discord refuses any other kind of link
const isLink = (url: string) => /^https?:\/\/\S+$/.test(url);

export const sendEmbed = defineReaction({
  name: 'send_embed', // node type id: discord.send_embed
  label: { en: 'Send a card', fr: 'Envoyer une carte' },
  description: {
    en: 'Posts a titled card, with a link, in the channel you chose when connecting Discord',
    fr: 'Publie une carte avec un titre et un lien dans le salon choisi en connectant Discord',
  },
  params: {
    title: {
      type: 'string',
      required: true,
      label: { en: 'Title', fr: 'Titre' },
      description: { en: 'Up to 256 characters', fr: '256 caractères au plus' },
    },
    description: {
      type: 'string',
      required: false,
      label: { en: 'Text', fr: 'Texte' },
      description: { en: 'Text under the title', fr: 'Texte sous le titre' },
    },
    url: {
      type: 'string',
      required: false,
      label: { en: 'Link', fr: 'Lien' },
      description: {
        en: 'Address the title opens, starting with https://',
        fr: 'Adresse ouverte par le titre, commençant par https://',
      },
    },
  },
  outputs: {
    message_id: { type: 'string', label: { en: 'Message id', fr: 'Identifiant du message' } },
    channel_id: { type: 'string', label: { en: 'Channel id', fr: 'Identifiant du salon' } },
  },
  validate: ({ title, url }) => [
    ...(title !== undefined && (title === '' || title.length > MAX_TITLE)
      ? [{ param: 'title', code: 'invalid_title' }]
      : []),
    ...(url !== undefined && url !== '' && !isLink(url)
      ? [{ param: 'url', code: 'invalid_url' }]
      : []),
  ],
  async run(ctx, { title, description, url }) {
    // Checked again: a key path can bring an empty title, or a text that is no link
    if (title === '') throw new Error('the title is empty');
    if (url && !isLink(url)) throw new Error('the link is not an http or https address');
    const embed = {
      title: cut(title, MAX_TITLE),
      ...(description && { description: cut(description, MAX_DESCRIPTION) }),
      ...(url && { url }),
    };
    return postToChannel(ctx, { embeds: [embed] });
  },
});
