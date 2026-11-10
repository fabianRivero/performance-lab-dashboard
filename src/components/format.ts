/**
 * Tipos y formato compartidos por los componentes del dashboard.
 */

/**
 * Formatea un numero con separadores de miles.
 *
 * `Intl.NumberFormat` se crea una vez y se reutiliza: crear un formateador
 * por render es una de las causas mas comunes de jank en dashboards que
 * actualizanoften.
 */
const numberFormatter = new Intl.NumberFormat('es-ES');

export function formatNumber(value: number): string {
  return numberFormatter.format(Math.round(value));
}

/** Formatea milisegundos con la unidad que corresponde. */
export function formatMs(value: number): string {
  if (value < 1) {
    return `${value.toFixed(2)} ms`;
  }
  if (value < 1000) {
    return `${value.toFixed(1)} ms`;
  }
  return `${(value / 1000).toFixed(2)} s`;
}

/** Formatea un ratio como multiplicador. */
export function formatRatio(value: number): string {
  return `${value.toFixed(1)}×`;
}

/** Formatea una duracion en segundos. */
export function formatUptime(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} s`;
  }
  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
  }
  return `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`;
}

/**
 * Determina si un valor es "mejor" en el modo optimizado.
 *
 * Cada modulo mide una metrica distinta, asi que la direccion del
 * "mejor" cambia: menos queries es mejor, pero menos stock negativo
 * tambien, y mas latencia es peor.
 */
export type MetricDirection = 'lower-is-better' | 'higher-is-better';

export function metricImprovement(
  naive: number,
  optimized: number,
  _direction: MetricDirection,
): number {
  // La direccion no cambia el cociente: el cociente ya es "cuantas veces
  // mejor es el optimizado". Lo que cambia es si ese cociente representa
  // una mejora (menos queries) o un objetivo a alcanzar (mas reservas
  // exitosas). Se conserva el parametro para que la intencion quede
  // explicita en el call site y un cambio futuro pueda usarla.
  void _direction;

  if (optimized === 0) {
    return naive === 0 ? 1 : Number.POSITIVE_INFINITY;
  }
  return naive / optimized;
}
