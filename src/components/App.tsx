import { useEffect, useState } from 'react';
import { fetchBenchmarks, fetchHealthSummary } from '../api/client';
import { ModuleCard } from './ModuleCard';
import { TrafficSimulator } from './TrafficSimulator';
import { formatUptime } from './format';
import type { BenchmarksResponse, HealthSummary } from '../types/benchmark';

/**
 * Dashboard del Performance Lab.
 *
 * Muestra tres cosas:
 *   1. El estado del servicio y sus dependencias (cabecera).
 *   2. La comparativa lado a lado de los modulos de benchmark.
 *   3. La simulacion de trafico concurrente.
 *
 * Los datos se recargan con un intervalo porque el dashboard es un
 * observador: el objetivo es que el estado del sistema sea visible sin
 * tener que recargar la pagina a mano.
 */
export function App(): React.JSX.Element {
  const [benchmarks, setBenchmarks] = useState<BenchmarksResponse | null>(null);
  const [health, setHealth] = useState<HealthSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const load = async (): Promise<void> => {
    try {
      // Las dos llamadas en paralelo: el header y las comparativas no
      // dependen entre si.
      const [benchmarksData, healthData] = await Promise.all([
        fetchBenchmarks(),
        fetchHealthSummary(),
      ]);
      setBenchmarks(benchmarksData);
      setHealth(healthData);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!autoRefresh) {
      return;
    }
    const timer = setInterval(() => void load(), 15_000);
    return () => clearInterval(timer);
  }, [autoRefresh]);

  return (
    <div className="app">
      <header className="app__header">
        <div className="app__brand">
          <h1 className="app__title">Performance Lab</h1>
          <p className="app__subtitle">
            Anti-patrones web medidos contra sus soluciones idiomáticas
          </p>
        </div>

        <div className="app__status">
          {health && (
            <>
              <StatusPill
                label="API"
                ok={health.status === 'ok'}
                detail={formatUptime(health.uptimeSeconds)}
              />
              <StatusPill
                label="PostgreSQL"
                ok={health.dependencies.database.ok}
                detail={
                  health.dependencies.database.latencyMs !== null
                    ? `${health.dependencies.database.latencyMs.toFixed(1)} ms`
                    : 'sin respuesta'
                }
              />
              <StatusPill
                label="Redis"
                ok={health.dependencies.redis.ok}
                detail={
                  health.dependencies.redis.latencyMs !== null
                    ? `${health.dependencies.redis.latencyMs.toFixed(1)} ms`
                    : 'sin respuesta'
                }
              />
              <span className="app__dataset">
                {health.dataset.orders} pedidos · {health.dataset.orderItems} items
              </span>
            </>
          )}

          <label className="checkbox">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            <span>Auto-refresh</span>
          </label>

          <button
            type="button"
            className="button"
            onClick={() => void load()}
            disabled={loading}
          >
            {loading ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>
      </header>

      {error && (
        <p className="app__error" role="alert">
          {error}
        </p>
      )}

      <main className="app__main">
        <section className="panel">
          <header className="panel__header">
            <h2 className="panel__title">Comparativa de módulos</h2>
            {benchmarks && (
              <span className="panel__subtitle">
                Medido el {new Date(benchmarks.generatedAt).toLocaleTimeString('es-ES')}
              </span>
            )}
          </header>

          {benchmarks && benchmarks.modules.length > 0 ? (
            <div className="module-grid">
              {benchmarks.modules.map((module) => (
                <ModuleCard key={module.id} module={module} loading={loading} />
              ))}
            </div>
          ) : (
            <p className="panel__empty">
              {loading ? 'Ejecutando los benchmarks...' : 'Sin datos todavía'}
            </p>
          )}
        </section>

        <TrafficSimulator />
      </main>

      <footer className="app__footer">
        <span>
          Cada módulo implementa el mismo caso de uso dos veces: la versión ingenua y la
          solución idiomática. La comparativa es el argumento.
        </span>
      </footer>
    </div>
  );
}

function StatusPill({
  label,
  ok,
  detail,
}: {
  label: string;
  ok: boolean;
  detail: string;
}): React.JSX.Element {
  return (
    <span className={`status-pill${ok ? ' is-ok' : ' is-down'}`}>
      <span className="status-pill__dot" aria-hidden="true" />
      <span className="status-pill__label">{label}</span>
      <span className="status-pill__detail">{detail}</span>
    </span>
  );
}
