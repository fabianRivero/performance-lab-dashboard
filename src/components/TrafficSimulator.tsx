import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTrafficSimulation } from '../hooks/useTrafficSimulation';
import { formatMs, formatNumber } from './format';

/**
 * Panel de simulacion de trafico concurrente.
 *
 * Es la parte del dashboard que ejecuta trabajo pesado. Por eso el trabajo
 * va a un Web Worker: la interface tiene que seguir respondiendo mientras
 * se generan cientos de peticiones por segundo.
 *
 * El panel muestra el resultado en tres formas:
 *   1. Los percentiles (p50/p95/p99), que es lo que de verdad importa
 *      para el usuario final.
 *   2. Un histograma de latencias, que muestra la FORMA de la
 *      distribucion: un p95 alto con un pico estrecho es distinto de un
 *      p95 alto con una cola larga.
 *   3. Los conteos de completados y fallidos.
 */

const MODE_LABELS: Record<'naive' | 'optimized', string> = {
  naive: 'Naive (301 queries)',
  optimized: 'Optimizado (2 queries)',
};

export function TrafficSimulator(): React.JSX.Element {
  const [mode, setMode] = useState<'naive' | 'optimized'>('optimized');
  const [rps, setRps] = useState(50);
  const [duration, setDuration] = useState(3);
  const [useWorkers, setUseWorkers] = useState(true);

  const { state, result, error, progress, executionMode, start, stop, reset } =
    useTrafficSimulation();

  const running = state === 'running';

  const handleStart = (): void => {
    start({ requestsPerSecond: rps, durationSeconds: duration, mode, useWorkers });
  };

  // Histograma: se agrupan las latencias en diez tramos iguales.
  const histogram = buildHistogram(result?.latencies ?? []);

  return (
    <section className="panel traffic-panel">
      <header className="panel__header">
        <h2 className="panel__title">Simulación de tráfico concurrente</h2>
        <span className="panel__subtitle">
          {executionMode === 'worker' && 'Ejecutándose en un Web Worker'}
          {executionMode === 'main-thread' &&
            'Web Worker no disponible: usando el hilo principal'}
          {executionMode === 'unknown' &&
            (useWorkers ? 'Se usará un Web Worker al simular' : 'Hilo principal (sin Web Worker)')}
        </span>
      </header>

      <div className="traffic-panel__controls">
        <fieldset className="control-group" disabled={running}>
          <legend>Endpoint</legend>
          {(['naive', 'optimized'] as const).map((m) => (
            <label key={m} className="radio">
              <input
                type="radio"
                name="mode"
                value={m}
                checked={mode === m}
                onChange={() => setMode(m)}
              />
              <span>{MODE_LABELS[m]}</span>
            </label>
          ))}
        </fieldset>

        <div className="control-group">
          <label htmlFor="rps">
            Requests por segundo: <strong>{rps}</strong>
          </label>
          <input
            id="rps"
            type="range"
            min={10}
            max={300}
            step={10}
            value={rps}
            disabled={running}
            onChange={(e) => setRps(Number(e.target.value))}
          />
        </div>

        <div className="control-group">
          <label htmlFor="duration">
            Duración: <strong>{duration}s</strong>
          </label>
          <input
            id="duration"
            type="range"
            min={1}
            max={10}
            step={1}
            value={duration}
            disabled={running}
            onChange={(e) => setDuration(Number(e.target.value))}
          />
        </div>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={useWorkers}
            disabled={running}
            onChange={(e) => setUseWorkers(e.target.checked)}
          />
          <span>Usar Web Workers</span>
        </label>

        <div className="traffic-panel__actions">
          {running ? (
            <button type="button" className="button button--danger" onClick={stop}>
              Detener
            </button>
          ) : (
            <button type="button" className="button button--primary" onClick={handleStart}>
              Simular
            </button>
          )}
          {state !== 'idle' && !running && (
            <button type="button" className="button" onClick={reset}>
              Limpiar
            </button>
          )}
        </div>
      </div>

      {running && progress && (
        <div className="traffic-panel__progress" role="status" aria-live="polite">
          <div className="progress-bar">
            <div
              className="progress-bar__fill"
              style={{ width: `${Math.min(100, (progress.completed / Math.max(1, rps * duration)) * 100)}%` }}
            />
          </div>
          <span>
            {formatNumber(progress.completed)} completados · {formatNumber(progress.failed)}{' '}
            fallidos · {progress.achievedRps} req/s
          </span>
        </div>
      )}

      {error && (
        <p className="traffic-panel__error" role="alert">
          {error}
        </p>
      )}

      {result && (
        <div className="traffic-panel__results">
          <div className="percentile-grid">
            <Percentile label="p50" value={result.percentiles.p50} />
            <Percentile label="p95" value={result.percentiles.p95} />
            <Percentile label="p99" value={result.percentiles.p99} />
            <div className="percentile">
              <span className="percentile__label">Completados</span>
              <span className="percentile__value">{formatNumber(result.completed)}</span>
              <span className="percentile__detail">{result.requestsPerSecond} req/s</span>
            </div>
          </div>

          {histogram.length > 0 && (
            <div className="traffic-panel__chart">
              <h3 className="traffic-panel__chart-title">
                Distribución de latencias
              </h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={histogram}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    formatter={(value) => [`${String(value)} requests`, 'frecuencia']}
                    labelFormatter={(label) => `Latencia: ${String(label)}`}
                  />
                  <ReferenceLine y={0} stroke="#9ca3af" />
                  <Bar dataKey="count" fill="#2563eb" radius={[3, 3, 0, 0]}>
                    {histogram.map((entry, index) => (
                      <Cell
                        key={entry.bucket}
                        fill={index >= histogram.length - 2 ? '#dc2626' : '#2563eb'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Percentile({
  label,
  value,
}: {
  label: string;
  value: number;
}): React.JSX.Element {
  return (
    <div className="percentile">
      <span className="percentile__label">{label}</span>
      <span className="percentile__value">{formatMs(value)}</span>
    </div>
  );
}

/**
 * Agrupa las latencias en diez tramos.
 *
 * La ultima barra se pinta de rojo: las dos colas mas altas son las que
 * un usuarioSlow Grosero percibe como lentitud.
 */
function buildHistogram(latencies: number[]): { bucket: string; count: number }[] {
  if (latencies.length === 0) {
    return [];
  }

  const sorted = [...latencies].sort((a, b) => a - b);
  const min = sorted[0] ?? 0;
  const max = sorted[sorted.length - 1] ?? 0;
  const span = max - min || 1;
  const bucketCount = 10;

  const buckets = Array.from({ length: bucketCount }, (_, i) => ({
    from: min + (span * i) / bucketCount,
    to: min + (span * (i + 1)) / bucketCount,
    count: 0,
  }));

  for (const latency of sorted) {
    const index = Math.min(
      bucketCount - 1,
      Math.floor(((latency - min) / span) * bucketCount),
    );
    const bucket = buckets[index];
    if (bucket) {
      bucket.count += 1;
    }
  }

  return buckets.map((b) => ({
    bucket: `${b.from.toFixed(0)}-${b.to.toFixed(0)} ms`,
    count: b.count,
  }));
}
