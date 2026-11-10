# Performance Lab Dashboard

Dashboard de observabilidad del [Performance Lab](https://github.com/fabianarj467/performance-lab):
la comparativa lado a lado de los módulos de benchmark y una simulación de tráfico concurrente.

![Módulos](https://img.shields.io/badge/módulos-5-2563eb) ![Tests](https://img.shields.io/badge/tests-89%20verdes-059669) ![Node](https://img.shields.io/badge/node-22%20LTS-339933)

---

## Qué muestra

### 1. Cabecera de estado

Estado del servicio, latencia real de PostgreSQL y Redis, y volumen del dataset. Los
indicadores de color se usan **solo para estado**, nunca para decoración: si algo está en
verde, funciona.

### 2. Comparativa lado a lado

Cada módulo implementa el mismo caso de uso dos veces: la versión ingenua y la solución
idiomática. El dashboard pone las dos una al lado de la otra con el delta en el medio,
que es más legible que una tabla porque no obliga a memorizar el primer número para
compararlo con el segundo.

| Módulo                  | Ingenuo                   | Optimizado             |
| :---------------------- | :------------------------ | :--------------------- |
| N+1 Query Explosion     | 301 queries               | 2 queries              |
| Carrera de concurrencia | 20 reservas de 5 unidades | 5 reservas, stock en 0 |

### 3. Simulación de tráfico concurrente

Genera hasta 300 peticiones por segundo contra el endpoint naive o el optimizado, y
muestra los percentiles de latencia (p50/p95/p99) más el histograma de distribución.

**El trabajo pesado corre en un Web Worker.** Con Node, el event loop es único: si las
peticiones se dispararan desde el hilo principal, la interfaz se congelaría justo
cuando el usuario quiere ver los números. El worker hace el trabajo fuera del hilo de
render y el hilo principal solo recibe el resultado.

---

## Requisitos

| Herramienta    | Versión                        |
| :------------- | :----------------------------- |
| Node.js        | 22 LTS (el `.nvmrc` lo fija)   |
| Docker Desktop | 4.98+ (para el stack de datos) |

---

## Puesta en marcha

El dashboard necesita la API del Performance Lab corriendo en el puerto 3000.

```bash
# 1. En el repo del backend: levantar el stack de datos
docker compose up -d --wait
npm run migrate
npm run seed

# 2. Levantar la API
npm run dev

# 3. En este repo: levantar el dashboard
npm install
npm run dev
```

El dashboard queda en `http://localhost:5173`. Vite hace proxy de `/api`, `/health` y
`/metrics` al backend, así que no hay configuración de CORS ni URLs que cambiar entre
desarrollo y producción.

---

## Scripts

| Comando                | Qué hace                             |
| :--------------------- | :----------------------------------- |
| `npm run dev`          | Servidor de desarrollo con HMR       |
| `npm run build`        | Compila TypeScript y genera `dist/`  |
| `npm run preview`      | Sirve el build de producción         |
| `npm run typecheck`    | `tsc --noEmit` con tipado estricto   |
| `npm run format`       | Prettier                             |
| `npm run format:check` | Verifica el formato (lo corre la CI) |

---

## Arquitectura

```
src/
  api/client.ts              Cliente HTTP con rutas relativas
  components/
    App.tsx                  Composición, auto-refresh y estado global
    ModuleCard.tsx           Comparativa lado a lado de un módulo
    TrafficSimulator.tsx     Panel de simulación con percentiles e histograma
    format.ts                Formateo compartido
  hooks/
    useTrafficSimulation.ts  Orquestación de la simulación y fallback
  workers/
    traffic.worker.ts        Trabajo pesado fuera del hilo principal
  types/benchmark.ts         Contrato con la API
```

### Decisiones que vale la pena explicar

**CSS puro, sin framework de estilos.** Cero dependencias de runtime, el bundle no crece
por una librería para usar ocho colores y un grid, y los tokens en `:root` hacen que la
paleta se cambie en un solo lugar.

**El Web Worker tiene fallback al hilo principal.** Si los workers están bloqueados por
una política CSP, el botón no se queda sin hacer nada. La interfaz no distingue entre
los dos casos porque recibe los mismos mensajes.

**El estado de ejecución tiene tres valores.** `unknown`, `worker` o `main-thread`. Sin
`unknown`, el dashboard afirmaba _"Web Worker no disponible"_ antes de haber intentado
nada — una afirmación falsa.

**Rutas relativas en el cliente de la API.** En desarrollo Vite hace proxy; en producción
el dashboard se sirve desde el mismo origen que la API. El código no cambia entre
entornos y no hay una URL que se pueda olvidar configurar.

---

## Despliegue

`npm run build` genera `dist/` con assets estáticos. No necesita Node en producción:
se puede servir desde cualquier CDN o hosting estático.

Para que la API y el dashboard compartan origen, sirve el dashboard como `dist/` y la API
como un servicio en `/api`, o configura el proxy del CDN.

---

## Licencia

MIT
