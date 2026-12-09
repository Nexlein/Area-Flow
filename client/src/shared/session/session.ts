// Who is logged in: the server's session token, kept on this device, and a signal every screen and the route guard read.
// Only the token lives here; what the user may see is decided by the server, which answers 401 to a token it refuses.
import { createRoot, createSignal } from 'solid-js';

const STORAGE_KEY = 'area-flow.session';

// Storage can throw (disabled cookies, private mode): the session then lasts until the page reloads
function read(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function write(token: string | null): void {
  try {
    if (token === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, token);
  } catch {
    // Nothing to do: the signal still holds the token for this page
  }
}

// A root of its own, so the signal outlives any component and is never disposed with one
const [token, setToken] = createRoot(() => createSignal<string | null>(read()));

export const session = {
  /** The bearer token to send to the server, or `null` when nobody is logged in. */
  token,
  /** Reactive: the route guard re-evaluates when a login or a 401 changes it. */
  isLoggedIn: (): boolean => token() !== null,
  /** Called by the login screen with the token the server issued. */
  start(newToken: string): void {
    write(newToken);
    setToken(newToken);
  },
  /** Logout, or the server refusing the token (expired, revoked): the guard then sends the user to login. */
  end(): void {
    write(null);
    setToken(null);
  },
};
