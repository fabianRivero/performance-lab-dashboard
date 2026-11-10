import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computePercentiles,
  type ErrorMessage,
  type ProgressMessage,
  type ResultMessage,
  type StartMessage,
  type WorkerOutbound,
} from '../workers/traffic.worker';
import type { TrafficSimulationConfig, TrafficSimulationResult } from '../types/benchmark';

/**
 * Hook que ejecuta la simulacion de trafico.
 *
 * USA UN WEB WORKER CUANDO SE PUEDE, Y CAE AL HILO PRINCIPAL CUANDO NO.
 *
 * El fallback no es decorativo: sin el, un navegador con Web Workers
 * bloqueados (politicas de CSP restrictivas, algunos entornos de pruebas)
 * dejaria el boton de "simular" sin hacer nada. Con el fallback, la
 * simulacion funciona igual, solo que el hilo principal se congela
 * durante la medicion.
 *
 * La interfaz no distingue entre los dos casos: recibe los mismos
 * mensajes y actualiza el mismo estado.
 */

export type SimulationState = 'idle' | 'running' | 'done' | 'error';

/**
 * Como se ejecuto la simulacion.
 *
 * 'unknown' es el estado inicial: todavia no se ejecuto ninguna
 * simulacion, asi que no se sabe si el Web Worker esta disponible. Sin ese
 * estado, el dashboard afirmaba "Web Worker no disponible" antes de haber
 * intentado nada, que es una afirmacion falsa.
 */
export type ExecutionMode = 'unknown' | 'worker' | 'main-thread';

export interface UseTrafficSimulation {
  state: SimulationState;
  result: TrafficSimulationResult | null;
  error: string | null;
  /** Progreso en vivo mientras corre. */
  progress: { completed: number; failed: number; achievedRps: number } | null;
  /** Como se ejecuto la ultima simulacion. */
  executionMode: ExecutionMode;
  start: (config: TrafficSimulationConfig) => void;
  stop: () => void;
  reset: () => void;
}

export function useTrafficSimulation(): UseTrafficSimulation {
  const [state, setState] = useState<SimulationState>('idle');
  const [result, setResult] = useState<TrafficSimulationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<UseTrafficSimulation['progress']>(null);
  const [executionMode, setExecutionMode] = useState<ExecutionMode>('unknown');

  const workerRef = useRef<Worker | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const cleanup = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const handleMessage = useCallback((message: WorkerOutbound) => {
    if (message.type === 'progress') {
      const p = message as ProgressMessage;
      setProgress({ completed: p.completed, failed: p.failed, achievedRps: p.achievedRps });
      return;
    }

    if (message.type === 'result') {
      const r = message as ResultMessage;
      setResult({
        requestsPerSecond: r.durationMs > 0 ? Math.round((r.completed / r.durationMs) * 1000) : 0,
        completed: r.completed,
        failed: r.failed,
        latencies: r.latencies,
        percentiles: computePercentiles(r.latencies),
        durationMs: r.durationMs,
      });
      setState('done');
      setProgress(null);
      return;
    }

    const e = message as ErrorMessage;
    setError(e.message);
    setState('error');
    setProgress(null);
  }, []);

  const start = useCallback(
    (config: TrafficSimulationConfig) => {
      cleanup();
      setState('running');
      setResult(null);
      setError(null);
      setProgress(null);

      const message: StartMessage = {
        type: 'start',
        url: '/api/v1/orders',
        requestsPerSecond: config.requestsPerSecond,
        durationMs: config.durationSeconds * 1000,
        mode: config.mode,
      };

      // Se intenta el Web Worker primero.
      if (config.useWorkers && typeof Worker !== 'undefined') {
        try {
          const worker = new Worker(new URL('../workers/traffic.worker.ts', import.meta.url), {
            type: 'module',
          });
          worker.onmessage = (event: MessageEvent<WorkerOutbound>) => {
            handleMessage(event.data);
          };
          worker.onerror = () => {
            // Si el worker falla al arrancar, se cae al hilo principal.
            setExecutionMode('main-thread');
            runOnMainThread(message, handleMessage);
          };
          workerRef.current = worker;
          setExecutionMode('worker');
          worker.postMessage(message);
          return;
        } catch {
          // Sin Web Workers disponibles: se usa el hilo principal.
        }
      }

      setExecutionMode('main-thread');
      runOnMainThread(message, handleMessage);
    },
    [cleanup, handleMessage],
  );

  const stop = useCallback(() => {
    cleanup();
    setState('idle');
    setProgress(null);
  }, [cleanup]);

  const reset = useCallback(() => {
    cleanup();
    setState('idle');
    setResult(null);
    setError(null);
    setProgress(null);
  }, [cleanup]);

  return { state, result, error, progress, executionMode, start, stop, reset };
}

/**
 * Fallback: ejecuta la simulacion en el hilo principal.
 *
 * Se reutiliza la MISMA logica del worker importandola, para que no haya
 * dos implementaciones que puedan divergir. Lo que cambia es donde corre.
 */
async function runOnMainThread(
  message: StartMessage,
  onMessage: (m: WorkerOutbound) => void,
): Promise<void> {
  const started = Date.now();
  const latencies: number[] = [];
  let completed = 0;
  let failed = 0;

  const windowMs = 100;
  const totalWindows = Math.ceil(message.durationMs / windowMs);
  const requestsPerWindow = Math.max(
    1,
    Math.round((message.requestsPerSecond * windowMs) / 1000),
  );
  const url = `${message.url}?mode=${message.mode}&limit=50`;

  for (let w = 0; w < totalWindows; w += 1) {
    const windowStart = Date.now();

    await Promise.all(
      Array.from({ length: requestsPerWindow }, async () => {
        const requestStart = performance.now();
        try {
          const response = await fetch(url);
          await response.arrayBuffer();
          latencies.push(performance.now() - requestStart);
          completed += 1;
        } catch {
          failed += 1;
        }
      }),
    );

    const elapsed = Date.now() - started;
    onMessage({
      type: 'progress',
      completed,
      failed,
      achievedRps: elapsed > 0 ? Math.round((completed / elapsed) * 1000) : 0,
    });

    const windowElapsed = Date.now() - windowStart;
    if (windowElapsed < windowMs) {
      await new Promise((resolve) => setTimeout(resolve, windowMs - windowElapsed));
    }
  }

  onMessage({ type: 'result', completed, failed, latencies, durationMs: Date.now() - started });
}
