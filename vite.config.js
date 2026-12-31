import { defineConfig } from 'vite'
import uniModule from '@dcloudio/vite-plugin-uni'

// 本项目的 package.json 使用 "type": "module"，CJS 版本的 uni 插件会多包一层 default
const uni = typeof uniModule === 'function' ? uniModule : uniModule.default

// 本地开发：pnpm dev:h5 启动前端 (5173)，pnpm dev:server 启动联机服务 (3000)
// /ws 与 /api 由 Vite 代理到本地 Node 服务，生产环境由 Node 同源托管。
export default defineConfig({
  plugins: [uni()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/ws': { target: 'ws://127.0.0.1:3000', ws: true },
      '/api': { target: 'http://127.0.0.1:3000', changeOrigin: true }
    }
  }
})
