# syntax=docker/dockerfile:1
# 手元でビルドして動かす。置くなら、非公開の ghcr.io だけ(constitution VI、docs/コンテナ.md)。
# 基本イメージは digest で固定する。更新するときは、`node:26-slim` の index の digest を確かめて差し替える。

FROM node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS build
WORKDIR /app
# Node 25 以降は corepack を同梱しないので、packageManager と同じ版の pnpm を入れる
RUN npm install --global pnpm@12.30.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json vite.config.ts ./
COPY src ./src
RUN pnpm run build:server && pnpm run build:web && pnpm prune --prod

FROM node:26-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS runtime
ENV NODE_ENV=production \
    PORT=8080 \
    BIND_HOST=0.0.0.0 \
    TASK_DB_PATH=/data/app.db
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist/server.mjs ./dist/server.mjs
COPY --from=build --chown=node:node /app/dist/web ./dist/web
COPY --from=build --chown=node:node /app/dist/migrations ./dist/migrations
# 名前付きボリュームは、最初のマウントで、このフォルダーの所有者を引き継ぐ。node ユーザーの ID は 1000(数字で書く。DL3066)
RUN mkdir /data && chown node:node /data
USER 1000:1000
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/server.mjs"]
