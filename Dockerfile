# syntax=docker/dockerfile:1

# ---- build: install with the pinned pnpm, type-check and build the static site ----
FROM node:24-bookworm-slim AS build
ENV CI=true
WORKDIR /app

# Install the exact pnpm from package.json instead of relying on the corepack
# bundled with Node (old corepack cannot fetch pnpm 12).
RUN npm install -g pnpm@12.22.0 && npm cache clean --force

# Dependency layer: only re-runs when the manifest or lockfile changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

# ---- runtime: nginx serving the static output in dist/ ----
FROM nginx:stable-alpine AS runtime
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
