import { getSimulator } from '../lib/simulatorSettings';

/** Empty in development (Vite proxies /api). In production it is the backend's URL. */
export const BASE_URL = import.meta.env.VITE_API_URL ?? '';

/**
 * Every failed request becomes one of these, so the UI can decide what to show from
 * `code` alone: VALIDATION_ERROR, VERSION_CONFLICT, EMAIL_TAKEN, NOT_FOUND, NETWORK_ERROR...
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Per-field messages from the server, for example { email: "Enter a valid email address" }. */
  get fieldErrors(): Record<string, string> {
    const fields = (this.details as { fields?: Record<string, string> } | undefined)?.fields;
    return fields ?? {};
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** Set on the simulator's own requests, so its failures and delays do not apply to them. */
  raw?: boolean;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The simulator's "bad network". Does nothing unless a dial in the simulator panel is
 * turned up. It runs before the real request, so a simulated failure never reaches the
 * server and never half-saves anything.
 */
async function simulateNetwork() {
  const { offline, failRate, failType, latencyMin, latencyMax } = getSimulator();
  if (offline) {
    throw new ApiError(0, 'NETWORK_ERROR', 'You are offline (simulated). Nothing was sent.');
  }
  if (latencyMax > 0) await wait(latencyMin + Math.random() * Math.max(0, latencyMax - latencyMin));
  if (Math.random() >= failRate) return;

  const asNetwork = failType === 'network' || (failType === 'mixed' && Math.random() < 0.5);
  throw asNetwork
    ? new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server (simulated failure).')
    : new ApiError(
        503,
        'SIMULATED_ERROR',
        'The server answered with an error (simulated failure).',
      );
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!options.raw) await simulateNetwork();

  let response: Response;
  try {
    response = await fetch(BASE_URL + path, {
      method: options.method ?? 'GET',
      signal: options.signal,
      ...(options.body !== undefined && {
        body: JSON.stringify(options.body),
        headers: { 'Content-Type': 'application/json' },
      }),
    });
  } catch (error) {
    // A cancelled request is not a failure: let the caller's abort handling see it.
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your connection.');
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'UNKNOWN_ERROR',
      error?.message ?? `The server answered with an error (${response.status}).`,
      error?.details,
    );
  }
  return body as T;
}
