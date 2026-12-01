// HTTP client of the POC server: the types mirror the OpenAPI description, the address is configurable and kept in localStorage.

export type Param = {
  name: string;
  type: 'string' | 'number' | 'secret';
  description: string;
  min?: number;
  pattern?: string;
};
export type NodeDef = { id: string; description: string; params: Param[]; publishes: string[] };
export type Service = {
  id: string;
  name: string;
  oauth2: boolean;
  actions: NodeDef[];
  reactions: NodeDef[];
};
export type About = { version: number; services: Service[] };

export type NodeInput = { type: string; params: Record<string, string | number> };
export type RunResult = { position: number; type: string; status: string; output: string | null };
export type Run = {
  id: number;
  occurrence_id: string;
  status: 'success' | 'failed';
  started_at: string;
  results: RunResult[];
};
export type Workflow = {
  id: number;
  name: string;
  enabled: boolean;
  created_at: string;
  nodes: (NodeInput & { position: number })[];
  runs: Run[];
};
export type SaveError = { path: string; message: string };

const KEY = 'area-flow.server';
// The Android emulator reaches the host's localhost at 10.0.2.2; a phone needs the host's network address.
export const defaultServer =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.MODE === 'mobile' ? 'http://10.0.2.2:8080' : 'http://localhost:8080');
export const getServer = () => localStorage.getItem(KEY) ?? defaultServer;
export const setServer = (url: string) => localStorage.setItem(KEY, url.replace(/\/+$/, ''));

// Throws the server's error list on a 4xx, so forms can show each error next to its field.
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${getServer()}${path}`, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json();
  if (!response.ok) throw (data as { errors: SaveError[] }).errors;
  return data as T;
}

export const api = {
  about: () => call<About>('GET', '/about.json'),
  workflows: () => call<Workflow[]>('GET', '/workflows'),
  create: (name: string, nodes: NodeInput[]) =>
    call<Workflow>('POST', '/workflows', { name, nodes }),
  setEnabled: (id: number, enabled: boolean) =>
    call<Workflow>('PATCH', `/workflows/${id}`, { enabled }),
  remove: (id: number) => call<void>('DELETE', `/workflows/${id}`),
};
