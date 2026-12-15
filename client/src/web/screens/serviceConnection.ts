// The outcome of a connection, handed from the callback screen to the Services screen in the router's history state, never in the address.

/** `code` is null when the account is connected, else the server's error code. */
export interface Connection {
  service: string;
  code: string | null;
}

/** The history state the callback screen navigates with. */
export function connectionState(connection: Connection): { connection: Connection } {
  return { connection };
}

/** The outcome in a history state, or null: the state is whatever the history holds, so its shape is checked. */
export function readConnection(state: unknown): Connection | null {
  if (typeof state !== 'object' || state === null || !('connection' in state)) return null;
  const { connection } = state;
  if (typeof connection !== 'object' || connection === null) return null;
  if (!('service' in connection) || typeof connection.service !== 'string') return null;
  if (!('code' in connection)) return null;
  const { code } = connection;
  if (code !== null && (typeof code !== 'string' || code === '')) return null;
  return { service: connection.service, code };
}
