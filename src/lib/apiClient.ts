import { auth, getYouTubeAccessToken } from './firebase.ts';

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google first.');
  }
  const idToken = await user.getIdToken();
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${idToken}`);

  const ytToken = getYouTubeAccessToken();
  if (ytToken) {
    headers.set('X-YouTube-Access-Token', ytToken);
  }

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const resp = await fetch(url, { ...options, headers });
  const text = await resp.text();
  let json: unknown = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { error: text || `HTTP ${resp.status}` };
  }

  if (!resp.ok) {
    const errMsg =
      typeof json === 'object' && json !== null && 'error' in json
        ? String((json as { error: string }).error)
        : `Request failed with status ${resp.status}`;
    throw new Error(errMsg);
  }

  return json as T;
}
