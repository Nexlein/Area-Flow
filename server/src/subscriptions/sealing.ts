// Seals the Service tokens at rest with AES-256-GCM, so a database dump shows ciphertext only (SEC-CRYPTO).
// Key provisioning and rotation: docs/security/SEC-CRYPTO.md.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** Layout 1: [layout][key id][IV, 12 bytes][tag, 16 bytes][ciphertext]. */
const LAYOUT = 1;
/** The key of TOKEN_ENCRYPTION_KEY; a rotation brings key 2 and keeps 1 until every token is sealed again. */
const KEY_ID = 1;
/** NIST SP 800-38D: a random 96-bit IV per seal; a key stays safe for 2^32 of them. */
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = 2;
const OVERHEAD = HEADER_BYTES + IV_BYTES + TAG_BYTES;

/** A sealed token that does not open: changed, moved or sealed with another key. Never says which or holds a value. */
export class TamperedError extends Error {
  constructor() {
    super('a stored token failed its integrity check');
    this.name = 'TamperedError';
  }
}

export interface Sealer {
  /** `place` names where the value is stored, e.g. `<user id>/<service id>/access`, and must be given to open it. */
  seal(plain: string, place: string): Buffer<ArrayBuffer>;
  /** The sealed value, or TamperedError when one byte differs or `place` is another one. */
  open(sealed: Uint8Array, place: string): string;
}

export function createSealer(key: Buffer): Sealer {
  if (key.length !== 32) throw new RangeError('AES-256-GCM needs a 32-byte key');
  const header = Buffer.from([LAYOUT, KEY_ID]);
  // The header is authenticated too, and the place: a token copied to another user's row does not open there
  const aad = (place: string) => Buffer.concat([header, Buffer.from(place, 'utf8')]);

  return {
    seal(plain, place) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_BYTES });
      cipher.setAAD(aad(place));
      const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return Buffer.concat([header, iv, cipher.getAuthTag(), body]);
    },

    open(sealed, place) {
      const bytes = Buffer.from(sealed);
      if (bytes.length < OVERHEAD || !bytes.subarray(0, HEADER_BYTES).equals(header)) {
        throw new TamperedError();
      }
      const iv = bytes.subarray(HEADER_BYTES, HEADER_BYTES + IV_BYTES);
      const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_BYTES });
      decipher.setAAD(aad(place));
      decipher.setAuthTag(bytes.subarray(HEADER_BYTES + IV_BYTES, OVERHEAD));
      try {
        return Buffer.concat([
          decipher.update(bytes.subarray(OVERHEAD)),
          decipher.final(),
        ]).toString('utf8');
      } catch {
        // final() throws when the tag does not match: the only cause left after the header check
        throw new TamperedError();
      }
    },
  };
}
