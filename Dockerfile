# Dashboard del Performance Lab.
#
# Build multi-stage: la imagen final solo contiene los assets estaticos que
# genera Vite. No hay Node en produccion, no hay node_modules, no hay
# codigo fuente. Es un conjunto de archivos que nginx puede servir.

# --- Stage 1: build ---
FROM node:22-alpine AS builder

WORKDIR /app

# Primero los manifests: si solo cambian las dependencias, la capa de
# node_modules se reutiliza del cache.
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY index.html ./
COPY src ./src
COPY vite.config.ts ./

RUN npm run build

# --- Stage 2: runtime ---
FROM nginx:1.27-alpine AS runtime

# El nginx.conf del proyecto reemplaza al de la imagen: es el que enruta
# /api hacia el backend y sirve el dashboard.
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/security-headers.conf /etc/nginx/conf.d/security-headers.conf
COPY --from=builder /app/dist /usr/share/nginx/html

# El usuario nginx de la imagen oficial no puede escribir en los paths de
# cache, que es donde nginx guarda los logs de acceso y los temporales.
RUN touch /var/run/nginx.pid \
    && chown -R nginx:nginx /var/run/nginx.pid /var/cache/nginx /usr/share/nginx/html

EXPOSE 80

# 127.0.0.1 y no localhost: en Alpine, localhost resuelve a ::1 (IPv6) y
# wget no intenta IPv4 automaticamente.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q --spider http://127.0.0.1/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
