/**
 * Web Worker de simulacion de trafico concurrente.
 *
 * POR QUE UN WEB WORKER Y NO SOLO fetch() EN PARALELO
 * -------------------------------------------------
 *(fetch) hace las peticiones, pero la MEDICION del percentil tiene que
 * esperar a que TODAS terminen. En el hilo principal, miles de promesas
 * pendientes compiten con el repintado del dashboard: la interfaz se
 * congela justo cuando el usuario quiere ver los numeros.
 *
 * El worker hace el trabajo pesado FUERA del hilo de render. El hilo
 * principal solo recibe el resultado final. La UI sigue respondiendo
 * durante toda la simulacion.
 *
 * Es la misma razon por la que el modulo M4 del Performance Lab existe: el
 * trabajo pesado no puede ejecutarse donde vive la interaccion.
 *
 * PROTOCOLO
 * ---------
 * El worker recibe un mensaje de inicio y responde con mensajes de
 * progreso. Se usa un protocolo explicito en vez de postMessage directo
 * porque el worker tambien puede ejecutarse en el hilo principal (fallback
 * cuando Web Workers no estan disponibles), y la interfaz no debe
 * distinguir entre los dos.
 */

/** Mensaje que recibe el worker para iniciar. */
export interface StartMessage {
  type: 'start';
  /** URL a golpear. */
  url: string;
  /** Requests por segundo. */
  requestsPerSecond: number;
  /** Duracion maxima, en milisegundos. */
  durationMs: number;
  /** Modo del endpoint. */
  mode: 'naive' | 'optimized';
}

/** Mensaje que el worker envia mientras corre. */
export interface ProgressMessage {
  type: 'progress';
  completed: number;
  failed: number;
  /** Requests por segundo efectivamente logrados hasta ahora. */
  achievedRps: number;
}

/** Mensaje final con los resultados. */
export interface ResultMessage {
  type: 'result';
  completed: number;
  failed: number;
  latencies: number[];
  durationMs: number;
}

/** Mensaje de error. */
export interface ErrorMessage {
  type: 'error';
  message: string;
}

/** Cualquier mensaje que el worker puede enviar. */
export type WorkerOutbound = ProgressMessage | ResultMessage | ErrorMessage;

/**
 * Calcula percentiles a partir de una lista de latencias.
 *
 * Se usa el metodo del intervalo mas cercano: para un conjunto pequeno de
 * muestras, la interpolacion da valores que no corresponden a ninguna
 * medicion real, y eso es peor que un percentil conservador.
 */
export function computePercentiles(latencies: number[]): {
  p50: number;
  p95: number;
  p99: number;
} {
  if (latencies.length === 0) {
    return { p50: 0, p95: 0, p99: 0 };
  }

  const sorted = [...latencies].sort((a, b) => a - b);

  const at = (percentile: number): number => {
    const index = Math.min(sorted.length - 1, Math.ceil((percentile / 100) * sorted.length) - 1);
    return sorted[Math.max(0, index)] ?? 0;
  };

  return { p50: at(50), p95: at(95), p99: at(99) };
}

/**
 * Ejecuta la simulacion.
 *
 * El ritmo se controla con un conjunto de ventanas de 100 ms: en cada
 * ventana se lanzan las peticiones que corresponden a ese tramo de tiempo.
 * Es mas simple y predecible que un planificador por timers, y el error de
 * ritmo es de una ventana, no acumulativo.
 */
async function runSimulation(message: StartMessage): Promise<ResultMessage> {
  const started = Date.now();
  const latencies: number[] = [];
  let completed = 0;
  let failed = 0;

  const windowMs = 100;
  const totalWindows = Math.ceil(message.durationMs / windowMs);
  const requestsPerWindow = Math.max(1, Math.round((message.requestsPerSecond * windowMs) / 1000));

  const url = `${message.url}?mode=${message.mode}&limit=50`;

  for (let w = 0; w < totalWindows; w += 1) {
    const windowStart = Date.now();

    const batch = Array.from({ length: requestsPerWindow }, async () => {
      const requestStart = performance.now();
      try {
        const response = await fetch(url);
        await response.arrayBuffer();
        latencies.push(performance.now() - requestStart);
        completed += 1;
      } catch {
        failed += 1;
      }
    });

    await Promise.all(batch);

    const elapsed = Date.now() - started;
    const achievedRps = elapsed > 0 ? Math.round((completed / elapsed) * 1000) : 0;

    self.postMessage({
      type: 'progress',
      completed,
      failed,
      achievedRps,
    } satisfies ProgressMessage);

    // Se espera al resto de la ventana para mantener el ritmo.
    const windowElapsed = Date.now() - windowStart;
    if (windowElapsed < windowMs) {
      await new Promise((resolve) => setTimeout(resolve, windowMs - windowElapsed));
    }
  }

  return {
    type: 'result',
    completed,
    failed,
    latencies,
    durationMs: Date.now() - started,
  };
}

self.onmessage = (event: MessageEvent<StartMessage>) => {
  const message = event.data;
  if (message?.type !== 'start') {
    return;
  }

  runSimulation(message)
    .then((result) => self.postMessage(result))
    .catch((error: unknown) => {
      self.postMessage({
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
      } satisfies ErrorMessage);
    });
};
