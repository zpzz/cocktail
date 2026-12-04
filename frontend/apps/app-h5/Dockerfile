# 构建上下文：frontend/（monorepo 根）
# 示例：
#   docker build -f apps/app-h5/Dockerfile -t cocktail-h5 .
#
# 国内镜像加速：DaoCloud 基础镜像 + npm 淘宝 registry

# ---------- build ----------
FROM docker.m.daocloud.io/library/node:22-bookworm-slim AS build
WORKDIR /frontend

RUN corepack enable && corepack prepare pnpm@11.25.0 --activate \
  && pnpm config set registry https://registry.npmmirror.com

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/app-h5/package.json ./apps/app-h5/
COPY packages/shared/package.json ./packages/shared/

RUN pnpm install --frozen-lockfile --filter @cocktail/app-h5...

COPY packages/shared ./packages/shared
COPY apps/app-h5 ./apps/app-h5

# 同域反代时保持空串；需要直连时可 build-arg 注入
ARG UMI_APP_API_BASE_URL=
ARG UMI_APP_MEDIA_BASE_URL=
ENV UMI_APP_API_BASE_URL=$UMI_APP_API_BASE_URL \
    UMI_APP_MEDIA_BASE_URL=$UMI_APP_MEDIA_BASE_URL \
    NODE_OPTIONS=--max-old-space-size=8192

RUN pnpm --filter @cocktail/app-h5 build

# ---------- runtime ----------
# 使用官方 entrypoint：自动把 /etc/nginx/templates/*.template
# envsubst 到 /etc/nginx/conf.d/（勿覆盖 /docker-entrypoint.sh）
FROM docker.m.daocloud.io/library/nginx:1.27-alpine

COPY apps/app-h5/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /frontend/apps/app-h5/dist /usr/share/nginx/html

# 只替换 H5_*，避免把 nginx 的 $host / $uri 等变量误替换掉
ENV NGINX_ENVSUBST_FILTER=H5_ \
    H5_API_UPSTREAM=java-service:8080 \
    H5_MEDIA_UPSTREAM=ai-service:8000

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
