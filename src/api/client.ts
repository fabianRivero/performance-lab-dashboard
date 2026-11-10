import type { BenchmarksResponse, HealthSummary } from '../types/benchmark';

/**
 * Cliente de la API del Performance Lab.
 *
 * Las rutas son RELATIVAS a proposito: en desarrollo, Vite hace proxy al
 * backend (ver vite.config.ts); en produccion, el dashboard se sirve desde
 * el mismo origen que la API. Asi el codigo no cambia entre entornos y no
 * hay configuracion de URL que se pueda olvidar.
 */

const BASE = '';

/** Error de la API, con el codigo HTTP para poder distinguir. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    // `signal ?? null` y no `signal`: con exactOptionalPropertyTypes, pasar
    // `undefined` a una propiedad opcional es un error de tipos. `null` es
    // el valor explicito de "sin senal de aborto".
    signal: signal ?? null,
    headers: { accept: 'application/json' },
  });

  if (!response.ok) {
    // El cuerpo del error puede no ser texto (por ejemplo, un 502 de un
    // proxy), asi que se lee de forma tolerante.
    const detail = await response.text().catch(() => '');
    throw new ApiError(
      response.status,
      `GET ${path} fallo con ${response.status}${detail ? `: ${detail.slice(0, 120)}` : ''}`,
    );
  }

  return (await response.json()) as T;
}

/**
 * Trae la comparativa de todos los modulos de benchmark.
 *
 * Esta llamada es la que tarda: mide concurrencia de verdad. Por eso
 * acepta una senal de aborto, para que el usuario pueda cancelar.
 */
export function fetchBenchmarks(signal?: AbortSignal): Promise<BenchmarksResponse> {
  return request<BenchmarksResponse>('/api/v1/benchmarks', signal);
}

/** Trae el resumen de estado para la cabecera. */
export function fetchHealthSummary(signal?: AbortSignal): Promise<HealthSummary> {
  return request<HealthSummary>('/api/v1/health-summary', signal);
}

/** Trae la comparativa de un modulo especifico. */
export function fetchCompare(limit = 100, signal?: AbortSignal): Promise<unknown> {
  return request<unknown>(`/api/v1/compare?limit=${limit}`, signal);
}
