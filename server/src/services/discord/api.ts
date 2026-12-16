// What both Discord nodes share: the headers Discord asks for and how its answers are read.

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
