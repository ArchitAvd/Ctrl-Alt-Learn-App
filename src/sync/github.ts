export type SyncErrorKind = 'offline' | 'auth' | 'not-found' | 'conflict' | 'rate-limit' | 'other';
export class SyncError extends Error {
  constructor(public kind: SyncErrorKind, message: string) {
    super(message);
  }
}
export type RemoteFile = { path: string; sha: string };
export interface Remote {
  list(): Promise<RemoteFile[]>;
  read(sha: string): Promise<string>;
  /** Creates the file, or replaces the version `sha`. Fails with "conflict" if it has changed since. */
  write(path: string, text: string, message: string, sha?: string): Promise<string>;
}

export function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += abc[n >> 18] + abc[(n >> 12) & 63] + (i + 1 < bytes.length ? abc[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? abc[n & 63] : '=');
  }
  return out;
}

export const REPO_PATTERN = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

export function github(repo: string, token: string, fetchFn: typeof fetch = fetch): Remote {
  const root = `https://api.github.com/repos/${repo}`;
  const call = async (url: string, init: { method?: string; body?: string; accept?: string } = {}) => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 20000);
    try {
      return await fetchFn(root + url, {
        method: init.method ?? 'GET',
        body: init.body,
        signal: abort.signal,
        headers: {
          Accept: init.accept ?? 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          'Cache-Control': 'no-cache',
        },
      });
    } catch {
      throw new SyncError('offline', 'Could not reach GitHub. Your progress is saved and will sync later.');
    } finally {
      clearTimeout(timer);
    }
  };
  const fail = (res: Response): never => {
    if (res.status === 401) throw new SyncError('auth', 'GitHub rejected the token. It may have expired.');
    if (res.status === 429 || (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0'))
      throw new SyncError('rate-limit', 'GitHub is limiting requests. Try again later.');
    if (res.status === 403) throw new SyncError('auth', 'The token lacks permission. It needs Contents: read and write on this repository.');
    if (res.status === 404) throw new SyncError('not-found', 'Repository not found. Check its name and that the token can access it.');
    if (res.status === 409 || res.status === 422) throw new SyncError('conflict', 'The file changed on GitHub.');
    throw new SyncError('other', `GitHub returned an error (${res.status}).`);
  };
  return {
    async list() {
      const res = await call('/git/trees/HEAD?recursive=1');
      if (res.status === 409) return []; // a repository with no commits yet
      if (!res.ok) fail(res);
      const body = (await res.json()) as { truncated?: boolean; tree: { path: string; type: string; sha: string }[] };
      if (body.truncated) throw new SyncError('other', 'The repository is too large to list.');
      return body.tree.filter((t) => t.type === 'blob').map(({ path, sha }) => ({ path, sha }));
    },
    async read(sha) {
      const res = await call(`/git/blobs/${sha}`, { accept: 'application/vnd.github.raw+json' });
      if (!res.ok) fail(res);
      return res.text();
    },
    async write(path, text, message, sha) {
      const res = await call(`/contents/${path}`, {
        method: 'PUT',
        body: JSON.stringify({ message, content: toBase64(text), ...(sha ? { sha } : {}) }),
      });
      if (!res.ok) fail(res);
      return ((await res.json()) as { content: { sha: string } }).content.sha;
    },
  };
}
