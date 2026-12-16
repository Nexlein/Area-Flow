// What the Discord nodes share: the headers Discord asks for, how its answers are read and how a message is posted.
import type { ReactionContext } from '../../engine/contract/index.ts';

// Discord requires this form of User-Agent from API clients
export const USER_AGENT = 'DiscordBot (Area-Flow, 1.0)';

/** The JSON of a successful answer; a refusal fails the step with its status only. */
export async function readAnswer(response: Response): Promise<unknown> {
  if (!response.ok) throw new Error(`Discord answered ${response.status}`);
  try {
    return await response.json();
  } catch {
    // The parser's own error quotes the start of the body
    throw new Error('Discord answered with something other than JSON');
  }
}

/** Posts `message` in the channel of the connection's webhook, and returns the ids Discord gave it. */
export async function postToChannel(
  ctx: ReactionContext,
  message: object,
): Promise<{ message_id: string; channel_id: string }> {
  const response = await ctx.webhook(
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': USER_AGENT },
      // No mention pings anyone: the text may come from a stranger (an issue's title)
      body: JSON.stringify({ ...message, allowed_mentions: { parse: [] } }),
    },
    // `wait`: Discord answers with the message instead of an empty 204
    { wait: 'true' },
  );
  const sent = (await readAnswer(response)) as { id?: unknown; channel_id?: unknown } | null;
  if (typeof sent?.id !== 'string' || typeof sent.channel_id !== 'string') {
    throw new Error('Discord answered without the message');
  }
  return { message_id: sent.id, channel_id: sent.channel_id };
}

/** A text over Discord's limit is cut, not refused: a long issue body should still be announced. */
export function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
