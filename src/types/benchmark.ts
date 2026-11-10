/**
 * Tipos que consume el dashboard.
 *
 * Reflejan el contrato de la API del Performance Lab (/api/v1/benchmarks y
 * /api/v1/health-summary). Son la frontera entre lo que el backend expone
 * y lo que el frontend dibuja: si el contrato cambia, el dashboard tiene que
 * saberlo en la compilacion, no en produccion.
 */

/** Modo de comparacion de un modulo de benchmark. */
export type BenchmarkKind = 'queries' | 'invariant';

/** Metrica medida de un modo. */
export interface BenchmarkSide {
  /** El valor de la metrica: queries, reservas exitosas, milisegundos. */
  metric: number;
  /** Duracion de la operacion, en milisegundos. */
  durationMs: number;
}

/** Detalle especifico de cada modulo. */
export interface BenchmarkDetail {
  /** Consultas SQL de la operacion completa del modulo. */
  queries?: number;
  queryReductionPercent?: number;
  speedup?: number;
  sameData?: boolean;
  stock?: number;
  attempts?: number;
  naiveFinalStock?: number;
  naiveConsistent?: boolean;
  optimizedFinalStock?: number;
  optimizedConsistent?: boolean;
}

/** Un modulo de benchmark con sus dos modos. */
export interface BenchmarkModule {
  id: string;
  title: string;
  kind: BenchmarkKind;
  naive: BenchmarkSide;
  optimized: BenchmarkSide;
  unit: string;
  detail: BenchmarkDetail;
}

/** Respuesta de /api/v1/benchmarks. */
export interface BenchmarksResponse {
  generatedAt: string;
  modules: BenchmarkModule[];
}

/** Estado de una dependencia. */
export interface DependencyCheck {
  ok: boolean;
  latencyMs: number | null;
}

/** Resumen del estado, para la cabecera. */
export interface HealthSummary {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  dependencies: {
    database: DependencyCheck;
    redis: DependencyCheck;
  };
  dataset: {
    orders: number;
    orderItems: number;
  };
}

/** Resultado de una simulacion de trafico concurrente. */
export interface TrafficSimulationResult {
  /** Requests lanzados por segundo. */
  requestsPerSecond: number;
  /** Requests que completar. */
  completed: number;
  /** Requests que fallaron. */
  failed: number;
  /** Latencias observadas, en milisegundos. */
  latencies: number[];
  /** p50, p95 y p99 calculados. */
  percentiles: {
    p50: number;
    p95: number;
    p99: number;
  };
  /** Duracion total de la simulacion. */
  durationMs: number;
}

/** Configuracion de una simulacion. */
export interface TrafficSimulationConfig {
  /** Requests por segundo a simular. */
  requestsPerSecond: number;
  /** Duracion maxima de la simulacion, en segundos. */
  durationSeconds: number;
  /** Modo del endpoint a golpear. */
  mode: 'naive' | 'optimized';
  /** Si se debe usar la simulacion de Web Workers. */
  useWorkers: boolean;
}
