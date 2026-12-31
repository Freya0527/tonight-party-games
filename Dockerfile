# 任意支持 Docker 的云主机 / 容器平台都可用这份文件部署（需要公网 HTTPS/WSS 入口）。
FROM node:22-bookworm-slim

WORKDIR /app
RUN npm install -g pnpm@11.28.5

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# 容器里用不到 wrangler/workerd 和 core-js 的安装脚本；显式跳过，避免 pnpm 11 在 CI 中因“忽略构建脚本”报错
RUN pnpm install --frozen-lockfile --prod=false --ignore-scripts

COPY . .
RUN pnpm build:h5

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/index.mjs"]
