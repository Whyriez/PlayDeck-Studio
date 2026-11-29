import {
  buildApiUrl,
  ensureBackendReady,
  markBackendConnected,
  markBackendDisconnected,
} from './backendConfig';
import type {
  AnalyzeDeckPayload,
  AnalyzeProgressEvent,
  AuthStatusResponse,
  AuthTokenResponse,
  Deck,
  GeneratedAsset,
  ProjectDetail,
  ProjectListItem,
  ProvidersResponse,
  ProvidersUpdatePayload,
  ProviderTestResponse,
  S3SyncResponse,
  Screenshot,
  Slide,
  SlideCopyOption,
} from '../types/studio';

const AUTH_TOKEN_KEY = 'playdeck_auth_token';
const unauthorizedListeners = new Set<() => void>();

export function getAuthToken(): string | null {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    window.localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearAuthToken(): void {
  try {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function subscribeUnauthorized(cb: () => void): () => void {
  unauthorizedListeners.add(cb);
  return () => {
    unauthorizedListeners.delete(cb);
  };
}

function notifyUnauthorized(): void {
  clearAuthToken();
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

function buildAuthHeaders(existing?: HeadersInit): Headers {
  const headers = new Headers(existing);
  const token = getAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return headers;
}

interface ApiErrorShape {
  error?: {
    code?: string;
    message?: string;
  };
  detail?: string;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  await ensureBackendReady();
  const targetUrl = buildApiUrl(url);
  let resp: Response;
  try {
    resp = await fetch(targetUrl, {
      ...init,
      headers: buildAuthHeaders(init?.headers),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach backend';
    markBackendDisconnected(msg);
    throw new Error(`Backend unreachable (${targetUrl}): ${msg}`);
  }
  markBackendConnected();
  if (!resp.ok) {
    if (resp.status === 401 && url !== '/api/auth/login' && url !== '/api/auth/setup') {
      notifyUnauthorized();
    }
    let message = `Request failed (${resp.status})`;
    try {
      const data = (await resp.json()) as ApiErrorShape;
      message = data.error?.message || data.detail || message;
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(message);
  }
  if (resp.status === 204) {
    return undefined as T;
  }
  return (await resp.json()) as T;
}

export function extractFilesFromDataTransfer(dt: DataTransfer | null): File[] {
  if (!dt) return [];
  const direct = Array.from(dt.files ?? []);
  if (direct.length > 0) return direct;
  const fromItems: File[] = [];
  for (const item of Array.from(dt.items ?? [])) {
    if (item.kind === 'file') {
      const f = item.getAsFile();
      if (f) fromItems.push(f);
    }
  }
  return fromItems;
}

export const api = {
  getAuthStatus: () => requestJson<AuthStatusResponse>('/api/auth/status'),

  setupInitialAdmin: (payload: { username: string; password: string }) =>
    requestJson<AuthTokenResponse>('/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  login: (payload: { username: string; password: string }) =>
    requestJson<AuthTokenResponse>('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  logout: () => requestJson<void>('/api/auth/logout', { method: 'POST' }),

  changePassword: (payload: { current_password: string; new_password: string }) =>
    requestJson<{ ok: boolean; message: string }>('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listProjects: () => requestJson<ProjectListItem[]>('/api/projects'),

  createProject: (payload: { name: string; pitch: string; category: string }) =>
    requestJson<ProjectDetail>('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getProject: (projectId: string) => requestJson<ProjectDetail>(`/api/projects/${projectId}`),

  updateProject: (projectId: string, payload: { name?: string; pitch?: string; category?: string }) =>
    requestJson<ProjectDetail>(`/api/projects/${projectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  duplicateProject: (projectId: string) =>
    requestJson<ProjectDetail>(`/api/projects/${projectId}/duplicate`, { method: 'POST' }),

  deleteProject: (projectId: string) =>
    requestJson<void>(`/api/projects/${projectId}`, { method: 'DELETE' }),

  uploadScreenshots: async (
    projectId: string,
    files: File[],
    hints?: string[],
    locale?: string
  ) => {
    if (files.length === 0) {
      throw new Error('No image files selected.');
    }
    const form = new FormData();
    if (locale) {
      form.append('locale', locale);
    }
    files.forEach((file, idx) => {
      form.append('files', file);
      if (hints && hints[idx] !== undefined) {
        form.append('hints', hints[idx]);
      }
    });
    return requestJson<{ screenshots: Screenshot[]; extracted_palette: string[] }>(
      `/api/projects/${projectId}/screenshots`,
      { method: 'POST', body: form }
    );
  },

  batchLocalizeScreenshots: async (projectId: string, locale: string, files: File[]) => {
    if (files.length === 0) {
      throw new Error('No image files selected.');
    }
    const form = new FormData();
    form.append('locale', locale);
    files.forEach((file) => form.append('files', file));
    return requestJson<{ screenshots: Screenshot[]; extracted_palette: string[] }>(
      `/api/projects/${projectId}/screenshots/localize`,
      { method: 'POST', body: form }
    );
  },

  updateScreenshot: (
    projectId: string,
    screenshotId: string,
    payload: { user_hint?: string; sort_order?: number }
  ) =>
    requestJson<Screenshot>(`/api/projects/${projectId}/screenshots/${screenshotId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  replaceScreenshot: (projectId: string, screenshotId: string, file: File, locale?: string) => {
    const form = new FormData();
    form.append('file', file);
    const qs = locale ? `?locale=${encodeURIComponent(locale)}` : '';
    return requestJson<{ screenshots: Screenshot[]; extracted_palette: string[] }>(
      `/api/projects/${projectId}/screenshots/${screenshotId}/replace${qs}`,
      { method: 'PUT', body: form }
    );
  },

  deleteScreenshotLocale: (projectId: string, screenshotId: string, locale: string) =>
    requestJson<Screenshot>(
      `/api/projects/${projectId}/screenshots/${screenshotId}/locale/${encodeURIComponent(locale)}`,
      { method: 'DELETE' }
    ),

  deleteScreenshot: (projectId: string, screenshotId: string) =>
    requestJson<void>(`/api/projects/${projectId}/screenshots/${screenshotId}`, {
      method: 'DELETE',
    }),

  updateDeck: (
    deckId: string,
    payload: Partial<
      Pick<Deck, 'name' | 'language' | 'canvas_preset' | 'tone' | 'visual_style' | 'theme' | 'feature_graphic' | 'aso_copy'>
    >
  ) =>
    requestJson<Deck>(`/api/decks/${deckId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteDeck: (deckId: string) =>
    requestJson<void>(`/api/decks/${deckId}`, { method: 'DELETE' }),

  reorderSlides: (deckId: string, slideIds: string[]) =>
    requestJson<Deck>(`/api/decks/${deckId}/reorder`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slide_ids: slideIds }),
    }),

  addSlide: (
    deckId: string,
    payload: {
      duplicate_slide_id?: string;
      screenshot_id?: string | null;
      layout_variant?: string;
      badge_text?: string;
      headline?: string;
      subheadline?: string;
    }
  ) =>
    requestJson<Slide>(`/api/decks/${deckId}/slides`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateSlide: (
    slideId: string,
    payload: Partial<
      Pick<
        Slide,
        | 'screenshot_id'
        | 'secondary_screenshot_id'
        | 'layout_variant'
        | 'badge_text'
        | 'headline'
        | 'subheadline'
        | 'config'
      >
    > & { clear_secondary_screenshot?: boolean }
  ) =>
    requestJson<Slide>(`/api/slides/${slideId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteSlide: (slideId: string) =>
    requestJson<void>(`/api/slides/${slideId}`, { method: 'DELETE' }),

  regenerateSlideCopy: (slideId: string) =>
    requestJson<{ options: SlideCopyOption[] }>(`/api/slides/${slideId}/regenerate-copy`, {
      method: 'POST',
    }),

  translateDeck: (deckId: string, targetLanguage: string) =>
    requestJson<Deck>(`/api/decks/${deckId}/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_language: targetLanguage }),
    }),

  generateSlideBackground: (
    slideId: string,
    payload: { prompt: string; provider: 'auto' | 'cloudflare'; width?: number; height?: number }
  ) =>
    requestJson<{ asset: GeneratedAsset; slide: Slide }>(`/api/slides/${slideId}/generate-bg`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  generateFeatureBackground: (
    deckId: string,
    payload: { prompt: string; provider: 'auto' | 'cloudflare'; width?: number; height?: number }
  ) =>
    requestJson<{ asset: GeneratedAsset; deck: Deck }>(`/api/decks/${deckId}/generate-feature-bg`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  uploadCustomBackground: (projectId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return requestJson<GeneratedAsset>(`/api/projects/${projectId}/backgrounds/upload`, {
      method: 'POST',
      body: form,
    });
  },

  getProviders: () => requestJson<ProvidersResponse>('/api/settings/providers'),

  updateProviders: (payload: ProvidersUpdatePayload) =>
    requestJson<ProvidersResponse>('/api/settings/providers', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  testProvider: (provider: 'gemini' | 'cloudflare' | 's3') =>
    requestJson<ProviderTestResponse>('/api/settings/providers/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider }),
    }),

  syncS3Storage: () =>
    requestJson<S3SyncResponse>('/api/settings/s3/sync', {
      method: 'POST',
    }),

  calibrateSmartFrameFit: (projectId: string, locale?: string) => {
    const qs = locale ? `?locale=${encodeURIComponent(locale)}` : '';
    return requestJson<Screenshot[]>(`/api/projects/${projectId}/smart-frame-fit${qs}`, {
      method: 'POST',
    });
  },
};

export async function analyzeProjectStream(
  projectId: string,
  payload: AnalyzeDeckPayload,
  callbacks: {
    onProgress: (ev: AnalyzeProgressEvent) => void;
    onWarning: (message: string) => void;
  }
): Promise<Deck> {
  await ensureBackendReady();
  const targetUrl = buildApiUrl(`/api/projects/${projectId}/analyze`);
  let resp: Response;
  try {
    resp = await fetch(targetUrl, {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach backend';
    markBackendDisconnected(msg);
    throw new Error(`Backend unreachable (${targetUrl}): ${msg}`);
  }
  markBackendConnected();

  if (!resp.ok || !resp.body) {
    if (resp.status === 401) {
      notifyUnauthorized();
    }
    let msg = `Analysis failed (${resp.status})`;
    try {
      const errBody = (await resp.json()) as ApiErrorShape;
      msg = errBody.error?.message || errBody.detail || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let completedDeck: Deck | null = null;

  const processBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    const rawJson = dataLines.join('\n');
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;

    if (eventName === 'progress') {
      callbacks.onProgress(parsed as unknown as AnalyzeProgressEvent);
    } else if (eventName === 'warning') {
      callbacks.onWarning(String(parsed.message ?? 'Warning during generation'));
    } else if (eventName === 'error') {
      throw new Error(String(parsed.message ?? 'Gemini analysis failed'));
    } else if (eventName === 'completed') {
      completedDeck = parsed.deck as Deck;
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n\r?\n/);
    buffer = parts.pop() ?? '';
    for (const part of parts) {
      if (part.trim()) {
        processBlock(part);
      }
    }
  }
  if (buffer.trim()) {
    processBlock(buffer);
  }

  if (!completedDeck) {
    throw new Error('Analysis stream ended without a completed deck.');
  }
  return completedDeck;
}
