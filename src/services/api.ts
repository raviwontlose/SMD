export interface ApiResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

const TOKEN_STORAGE_KEY = 'sevarthi_session_token';

/**
 * Resolves the backend endpoint:
 * - Production / GitHub Pages: VITE_APPS_SCRIPT_URL (deployed Apps Script /exec URL)
 * - Local AI Studio preview: /api/sim (faithful Apps Script & Sheets simulator)
 */
export function getApiEndpoint(): string {
  const configured = import.meta.env.VITE_APPS_SCRIPT_URL;
  if (configured && String(configured).trim().length > 0) {
    return String(configured).trim();
  }
  return '/api/sim';
}

export function isSimulatorMode(): boolean {
  const configured = import.meta.env.VITE_APPS_SCRIPT_URL;
  return !configured || String(configured).trim().length === 0;
}

export function getStoredToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token: string): void {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export async function apiCall<T = unknown>(
  action: string,
  payload: Record<string, unknown> = {},
  tokenOverride?: string
): Promise<ApiResponse<T>> {
  const endpoint = getApiEndpoint();
  const token = tokenOverride !== undefined ? tokenOverride : getStoredToken();

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      // Uses text/plain to avoid CORS preflight with Google Apps Script Web App
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({ action, token, payload }),
    });

    const text = await response.text();
    const parsed = JSON.parse(text) as ApiResponse<T>;
    return parsed;
  } catch {
    return {
      ok: false,
      error: {
        code: 'NETWORK_ERROR',
        message: 'Unable to reach the SEVARTHI backend service. Please verify connectivity.',
      },
    };
  }
}

export async function seedSimulatorDemo(): Promise<boolean> {
  if (!isSimulatorMode()) return false;
  try {
    const res = await fetch('/api/sim/seed-demo', { method: 'POST' });
    const data = (await res.json()) as { ok: boolean };
    return Boolean(data.ok);
  } catch {
    return false;
  }
}

export async function seedSimulatorSchedule(): Promise<boolean> {
  if (!isSimulatorMode()) return false;
  try {
    const res = await fetch('/api/sim/seed-schedule', { method: 'POST' });
    const data = (await res.json()) as { ok: boolean };
    return Boolean(data.ok);
  } catch {
    return false;
  }
}

