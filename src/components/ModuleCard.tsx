import type { BenchmarkModule } from '../types/benchmark';
import { formatMs, formatNumber, formatRatio, metricImprovement } from './format';

/**
 * Tarjeta de un modulo de benchmark, con la comparativa lado a lado.
 *
 * Es la unidad visual central del dashboard: dos columnas (naive y
 * optimizado) y el delta entre ellas. La comparativa lado a lado es lo que
 * hace legible la diferencia: dos numeros apilados en una tabla obligan a
 * memorizar el primero para comparar con el segundo.
 */

interface ModuleCardProps {
  module: BenchmarkModule;
  /** Si el modulo se esta recargando. */
  loading?: boolean;
}

export function ModuleCard({ module, loading = false }: ModuleCardProps): React.JSX.Element {
  const isInvariant = module.kind === 'invariant';
  const direction = isInvariant ? 'higher-is-better' : 'lower-is-better';
  const improvement = metricImprovement(module.naive.metric, module.optimized.metric, direction);

  const naiveIsBad =
    isInvariant && module.detail.naiveConsistent === false;
  const optimizedIsBad =
    isInvariant && module.detail.optimizedConsistent === false;

  return (
    <article className={`module-card${loading ? ' is-loading' : ''}`}>
      <header className="module-card__header">
        <h3 className="module-card__title">{module.title}</h3>
        <span className="module-card__id">{module.id}</span>
      </header>

      <div className="module-card__comparison">
        <div className={`side side--naive${naiveIsBad ? ' side--broken' : ''}`}>
          <span className="side__label">Naive</span>
          <span className="side__metric">
            {formatNumber(module.naive.metric)}
            <span className="side__unit"> {module.unit}</span>
          </span>
          <span className="side__duration">{formatMs(module.naive.durationMs)}</span>
          {naiveIsBad && (
            <span className="side__verdict side__verdict--bad">
              Invariante rota: stock final {module.detail.naiveFinalStock}
            </span>
          )}
        </div>

        <div className="module-card__delta">
          <span className="delta__value">{formatRatio(improvement)}</span>
          <span className="delta__label">mejor</span>
        </div>

        <div className={`side side--optimized${optimizedIsBad ? ' side--broken' : ''}`}>
          <span className="side__label">Optimizado</span>
          <span className="side__metric">
            {formatNumber(module.optimized.metric)}
            <span className="side__unit"> {module.unit}</span>
          </span>
          <span className="side__duration">{formatMs(module.optimized.durationMs)}</span>
          {optimizedIsBad ? (
            <span className="side__verdict side__verdict--bad">Invariante rota</span>
          ) : (
            <span className="side__verdict side__verdict--ok">Correcto</span>
          )}
        </div>
      </div>

      <footer className="module-card__footer">
        {module.detail.queryReductionPercent !== undefined && (
          <span>
            <strong>{module.detail.queryReductionPercent.toFixed(1)}%</strong> menos queries
          </span>
        )}
        {module.detail.speedup !== undefined && (
          <span>
            <strong>{formatRatio(module.detail.speedup)}</strong> de velocidad
          </span>
        )}
        {module.detail.sameData !== undefined && (
          <span className={module.detail.sameData ? 'ok' : 'bad'}>
            Datos idénticos: <strong>{module.detail.sameData ? 'sí' : 'no'}</strong>
          </span>
        )}
        {module.detail.stock !== undefined && (
          <span>
            <strong>{module.detail.attempts}</strong> intentos por <strong>{module.detail.stock}</strong>{' '}
            unidades
          </span>
        )}
      </footer>
    </article>
  );
}
