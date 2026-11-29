import { useEffect, useState } from 'react';

export const BACKEND_OVERRIDE_STORAGE_KEY = 'playdeck_api_base_url';
const PROBE_TIMEOUT_MS = 2200;

export type BackendConnectionStatus = 'detecting' | 'connected' | 'disconnected';
export type BackendSource = 'same-origin' | 'local-auto' | 'env' | 'custom' | 'none';

export interface BackendConnectionState {
  status: BackendConnectionStatus;
  baseUrl: string;
  customUrl: string;
  source: BackendSource;
  version?: string;
  error?: string;
}

interface HealthPayload {
  status?: string;
  db?: string;
  version?: string;
}

export interface ProbeResult {
  ok: boolean;
  baseUrl: string;
  version?: string;
  latencyMs: number;
  error?: string;
}

/** Normalize a backend base URL so empty string means same-origin and non-empty has scheme + no trailing slash. */
export function normalizeBackendUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  let withScheme = trimmed;
  if (!/^https?:\/\//i.test(withScheme)) {
    withScheme = `http://${withScheme}`;
  }
  return withScheme.replace(/\/+$/, '');
}

function readStoredCustomUrl(): string {
  try {
    return normalizeBackendUrl(window.localStorage.getItem(BACKEND_OVERRIDE_STORAGE_KEY) ?? '');
  } catch {
    return '';
  }
}

function writeStoredCustomUrl(url: string): void {
  try {
    if (url) {
      window.localStorage.setItem(BACKEND_OVERRIDE_STORAGE_KEY, url);
    } else {
      window.localStorage.removeItem(BACKEND_OVERRIDE_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

function getEnvBackendUrl(): string {
  return normalizeBackendUrl((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '');
}

const initialCustom = typeof window !== 'undefined' ? readStoredCustomUrl() : '';
const initialEnv = getEnvBackendUrl();

let currentState: BackendConnectionState = {
  status: 'detecting',
  baseUrl: initialCustom || initialEnv || '',
  customUrl: initialCustom,
  source: initialCustom ? 'custom' : initialEnv ? 'env' : 'none',
};

let inflightDetection: Promise<BackendConnectionState> | null = null;
const listeners = new Set<(state: BackendConnectionState) => void>();

function setState(next: BackendConnectionState): BackendConnectionState {
  currentState = next;
  listeners.forEach((fn) => fn(currentState));
  return currentState;
}

/** Verify a candidate base URL serves an authentic PlayDeck Studio backend (`status === 'ok'` and `db` field). */
export async function probeBackendHealth(candidateBaseUrl: string): Promise<ProbeResult> {
  const normalized = normalizeBackendUrl(candidateBaseUrl);
  const targetUrl = `${normalized}/api/health`;
  const started = performance.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    const resp = await fetch(targetUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    const latencyMs = Math.round(performance.now() - started);

    if (!resp.ok) {
      return {
        ok: false,
        baseUrl: normalized,
        latencyMs,
        error: `HTTP ${resp.status}`,
      };
    }

    const contentType = resp.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        baseUrl: normalized,
        latencyMs,
        error: 'Non-JSON response (static fallback)',
      };
    }

    const payload = (await resp.json()) as HealthPayload;
    if (payload?.status !== 'ok' || typeof payload?.db !== 'string') {
      return {
        ok: false,
        baseUrl: normalized,
        latencyMs,
        error: 'Endpoint is not PlayDeck Studio API',
      };
    }

    return {
      ok: true,
      baseUrl: normalized,
      version: payload.version,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    const msg =
      err instanceof DOMException && err.name === 'AbortError'
        ? 'Connection timed out'
        : err instanceof Error
          ? err.message
          : 'Unreachable';
    return {
      ok: false,
      baseUrl: normalized,
      latencyMs,
      error: msg,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

async function runDetection(): Promise<BackendConnectionState> {
  const customUrl = readStoredCustomUrl();
  const envUrl = getEnvBackendUrl();

  setState({
    ...currentState,
    status: 'detecting',
    customUrl,
    error: undefined,
  });

  if (customUrl) {
    const probe = await probeBackendHealth(customUrl);
    if (probe.ok) {
      return setState({
        status: 'connected',
        baseUrl: customUrl,
        customUrl,
        source: 'custom',
        version: probe.version,
      });
    }
    return setState({
      status: 'disconnected',
      baseUrl: customUrl,
      customUrl,
      source: 'custom',
      error: `Custom backend (${customUrl}) unreachable: ${probe.error ?? 'Failed'}`,
    });
  }

  const candidates: Array<{ url: string; source: BackendSource }> = [];
  if (envUrl) {
    candidates.push({ url: envUrl, source: 'env' });
  }
  candidates.push(
    { url: '', source: 'same-origin' },
    { url: 'http://127.0.0.1:8000', source: 'local-auto' },
    { url: 'http://localhost:8000', source: 'local-auto' }
  );

  let lastError = 'No PlayDeck Studio backend responded.';
  for (const candidate of candidates) {
    const probe = await probeBackendHealth(candidate.url);
    if (probe.ok) {
      return setState({
        status: 'connected',
        baseUrl: candidate.url,
        customUrl: '',
        source: candidate.source,
        version: probe.version,
      });
    }
    lastError = probe.error ?? lastError;
  }

  return setState({
    status: 'disconnected',
    baseUrl: envUrl || 'http://127.0.0.1:8000',
    customUrl: '',
    source: 'none',
    error: `Local backend not detected on same-origin, 127.0.0.1:8000, or localhost:8000 (${lastError}).`,
  });
}

/** Mark backend connected after a successful runtime API request. */
export function markBackendConnected(): void {
  if (currentState.status === 'connected' && !currentState.error) return;
  setState({
    ...currentState,
    status: 'connected',
    error: undefined,
  });
}

/** Mark backend disconnected after a network-level fetch failure. */
export function markBackendDisconnected(reason?: string): void {
  setState({
    ...currentState,
    status: 'disconnected',
    error: reason || currentState.error || 'Unable to reach local backend.',
  });
}

/** Resolve active backend once on startup or when requested, deduplicating concurrent probes. */
export async function ensureBackendReady(): Promise<BackendConnectionState> {
  if (currentState.status === 'connected') {
    return currentState;
  }
  if (!inflightDetection) {
    inflightDetection = runDetection().finally(() => {
      inflightDetection = null;
    });
  }
  return inflightDetection;
}

/** Force a fresh auto-detection probe (optionally clearing any stored custom URL). */
export async function reDetectBackend(clearCustom = false): Promise<BackendConnectionState> {
  if (clearCustom) {
    writeStoredCustomUrl('');
  }
  inflightDetection = runDetection().finally(() => {
    inflightDetection = null;
  });
  return inflightDetection;
}

/** Save or clear a manual backend URL override and immediately probe it. */
export async function setCustomBackendUrl(rawUrl: string): Promise<BackendConnectionState> {
  const normalized = normalizeBackendUrl(rawUrl);
  writeStoredCustomUrl(normalized);
  return reDetectBackend(false);
}

/** Synchronously return the active base URL (empty string means same-origin). */
export function getActiveApiBaseUrl(): string {
  return currentState.baseUrl;
}

/** Build an API or asset URL prefixed with the currently detected/configured backend base URL. */
export function buildApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${currentState.baseUrl}${cleanPath}`;
}

export function getBackendConnectionState(): BackendConnectionState {
  return currentState;
}

export function useBackendConnection(): BackendConnectionState {
  const [state, setLocalState] = useState<BackendConnectionState>(currentState);

  useEffect(() => {
    listeners.add(setLocalState);
    if (currentState.status === 'detecting') {
      void ensureBackendReady();
    } else {
      setLocalState(currentState);
    }
    return () => {
      listeners.delete(setLocalState);
    };
  }, []);

  return state;
}

export function formatBackendLabel(state: BackendConnectionState): string {
  if (state.status === 'detecting') return 'Detecting backend...';
  if (state.status === 'disconnected') return 'Backend offline';
  if (!state.baseUrl) return 'Same Origin API';
  return state.baseUrl.replace(/^https?:\/\//i, '');
}
