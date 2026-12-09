// Stand-in for the profile endpoint the component gallery calls: a module of its own, so tests replace it the way they will replace the real API client.

/** The server's answer: error codes, which the screen turns into texts in the current language. */
export interface SaveAnswer {
  errors: { field: 'name'; code: 'nameMissing' }[];
}

/** Long enough to see the busy state in the browser. */
export const SERVER_DELAY_MS = 400;

/** Validation belongs to the server; this stand-in only answers like one, to show the busy and error states. */
export async function saveProfile(profile: { name: string }): Promise<SaveAnswer> {
  await new Promise((resolve) => setTimeout(resolve, SERVER_DELAY_MS));
  return { errors: profile.name.trim() === '' ? [{ field: 'name', code: 'nameMissing' }] : [] };
}
