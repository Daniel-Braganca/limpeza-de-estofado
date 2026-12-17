const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3001/api/v1').replace(/\/$/, '');

export const API_ORIGIN = API_URL.replace(/\/api\/v\d+\/?$/, '');

type Tokens = { accessToken: string; refreshToken: string };

const TOKENS_KEY = 'estofaflow_tokens';

/** Resolve caminhos relativos devolvidos pela API (ex.: /uploads/foto.jpg). */
export function assetUrl(path?: string | null) {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return `${API_ORIGIN}${path.startsWith('/') ? path : `/${path}`}`;
}

export function getTokens(): Tokens | null {
  const raw = localStorage.getItem(TOKENS_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export function setTokens(tokens: Tokens) {
  localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
}

export function clearTokens() {
  localStorage.removeItem(TOKENS_KEY);
}

export async function apiFetch<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const tokens = getTokens();
  const headers = new Headers(init.headers || {});
  headers.set('Content-Type', 'application/json');
  if (tokens?.accessToken) headers.set('Authorization', `Bearer ${tokens.accessToken}`);

  const res = await fetch(`${API_URL}${path.startsWith('/') ? path : `/${path}`}`, { ...init, headers });

  if (res.status === 401 && retry && tokens?.refreshToken) {
    const refreshed = await tryRefresh(tokens.refreshToken);
    if (refreshed) {
      return apiFetch<T>(path, init, false);
    }
    clearTokens();
    window.location.href = '/login';
    throw new Error('Sessão expirada');
  }

  if (!res.ok) {
    let message = 'Erro na requisição.';
    try {
      const body = await res.json();
      message = Array.isArray(body.message) ? body.message.join(' ') : body.message || message;
    } catch {}
    throw new Error(message);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

async function tryRefresh(refreshToken: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    return true;
  } catch {
    return false;
  }
}

export async function apiBlob(path: string, retry = true): Promise<Blob> {
  const tokens = getTokens();
  const headers = new Headers();
  if (tokens?.accessToken) headers.set('Authorization', `Bearer ${tokens.accessToken}`);

  const res = await fetch(`${API_URL}${path.startsWith('/') ? path : `/${path}`}`, { headers });

  if (res.status === 401 && retry && tokens?.refreshToken) {
    const refreshed = await tryRefresh(tokens.refreshToken);
    if (refreshed) return apiBlob(path, false);
    clearTokens();
    window.location.href = '/login';
    throw new Error('Sessão expirada');
  }

  if (!res.ok) {
    let message = 'Não foi possível gerar o arquivo.';
    try {
      const body = await res.json();
      message = Array.isArray(body.message) ? body.message.join(' ') : body.message || message;
    } catch {}
    throw new Error(message);
  }

  return res.blob();
}

/** Upload multipart (FormData). Não define Content-Type para o browser incluir o boundary. */
export async function apiUpload<T>(path: string, formData: FormData, retry = true): Promise<T> {
  const tokens = getTokens();
  const headers = new Headers();
  if (tokens?.accessToken) headers.set('Authorization', `Bearer ${tokens.accessToken}`);

  const res = await fetch(`${API_URL}${path.startsWith('/') ? path : `/${path}`}`, {
    method: 'POST',
    body: formData,
    headers,
  });

  if (res.status === 401 && retry && tokens?.refreshToken) {
    const refreshed = await tryRefresh(tokens.refreshToken);
    if (refreshed) return apiUpload<T>(path, formData, false);
    clearTokens();
    window.location.href = '/login';
    throw new Error('Sessão expirada');
  }

  if (!res.ok) {
    let message = 'Não foi possível enviar o arquivo.';
    try {
      const body = await res.json();
      message = Array.isArray(body.message) ? body.message.join(' ') : body.message || message;
    } catch {}
    throw new Error(message);
  }

  return res.json();
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const api = {
  get: <T>(path: string) => apiFetch<T>(path),
  post: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) }),
  patch: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  del: <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};