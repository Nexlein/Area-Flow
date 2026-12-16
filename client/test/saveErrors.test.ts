// Tests of the sentences of a refused save: a code the client knows has its own, any other the general one.
import { describe, expect, it } from 'vitest';
import { en } from '../src/shared/i18n/en.ts';
import { saveErrorKey } from '../src/web/builder/saveErrors.ts';

describe('the sentence of a save error', () => {
  it('words a bad ntfy topic, and falls back for an unknown code', () => {
    expect(en[saveErrorKey('invalid_topic')]).toContain('topic');
    expect(saveErrorKey('something_new')).toBe('builder.error.unknown');
  });
});
