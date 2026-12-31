import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import express from 'express'
import { WebSocketServer } from 'ws'
import { RoomService } from './room-service.mjs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const PROJECT_ROOT = path.resolve(__dirname, '..')

/** 找到 uni-app H5 的构建目录，找不到就返回 null */
export function resolveDistDir(explicit) {
  const candidates = explicit
    ? [path.resolve(explicit)]
    : [
        process.env.H5_DIST,
        path.join(PROJECT_ROOT, 'dist/build/h5'),
        path.join(PROJECT_ROOT, 'dist/h5'),
        path.join(PROJECT_ROOT, 'dist'),
        path.join(PROJECT_ROOT, 'h5')
      ].filter(Boolean)
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) return dir
  }
  return null
}

export function createAppServer({
  port = Number(process.env.PORT) || 3000,
  host = process.env.HOST || '0.0.0.0',
  service = new RoomService(),
  distDir,
  tickMs = 250,
  logger = console
} = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'same-origin')
    next()
  })

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      service: 'party-games',
      time: new Date().toISOString(),
      stats: service.stats()
    })
  })
  app.get('/api/stats', (req, res) => {
    res.json({ ok: true, stats: service.stats() })
  })
  app.use('/api', (req, res) => {
    res.status(404).json({ ok: false, message: 'not found' })
  })

  const resolvedDist = resolveDistDir(distDir)
  if (resolvedDist) {
    app.use(
      express.static(resolvedDist, {
        index: 'index.html',
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache')
        }
      })
    )
    app.get('*', (req, res, next) => {
      if (req.method !== 'GET' || req.path === '/ws') return next()
      res.setHeader('Cache-Control', 'no-cache')
      res.sendFile(path.join(resolvedDist, 'index.html'))
    })
  } else {
    app.get('/', (req, res) => {
      res
        .status(503)
        .type('text/plain; charset=utf-8')
        .send('前端尚未构建。请先在项目目录执行 pnpm build:h5，然后再启动 node server/index.mjs')
    })
  }

  const server = http.createServer(app)
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 })

  server.on('upgrade', (req, socket, head) => {
    let pathname = ''
    try {
      pathname = new URL(req.url, 'http://localhost').pathname
    } catch {
      socket.destroy()
      return
    }
    if (pathname !== '/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req)
    })
  })

  wss.on('connection', (ws) => {
    ws.isAlive = true
    ws.on('pong', () => {
      ws.isAlive = true
    })
    ws.on('message', (raw, isBinary) => {
      if (isBinary) return
      service.handleMessage(ws, raw.toString('utf8'))
    })
    ws.on('close', () => {
      service.handleClose(ws)
    })
    ws.on('error', () => {
      // close 事件会负责清理席位；这里不再重复抛错
    })
  })

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate()
        continue
      }
      ws.isAlive = false
      try {
        ws.ping()
      } catch {
        // ignore
      }
    }
  }, 25_000)
  heartbeat.unref?.()

  const ticker = setInterval(() => {
    try {
      service.tick()
    } catch (err) {
      logger.error?.('[tick] failed:', err)
    }
  }, tickMs)
  ticker.unref?.()

  function start() {
    return new Promise((resolve, reject) => {
      const onError = (err) => reject(err)
      server.once('error', onError)
      server.listen(port, host, () => {
        server.off('error', onError)
        const addr = server.address()
        resolve(addr)
      })
    })
  }

  function close() {
    clearInterval(ticker)
    clearInterval(heartbeat)
    return new Promise((resolve) => {
      for (const ws of wss.clients) {
        try {
          ws.terminate()
        } catch {
          // ignore
        }
      }
      wss.close(() => {
        server.close(() => resolve())
        if (server.closeAllConnections) server.closeAllConnections()
      })
    })
  }

  return { app, server, wss, service, start, close }
}

async function main() {
  if (!resolveDistDir()) {
    console.warn('[startup] 未找到 H5 构建目录（dist/build/h5）。API 与 /ws 仍可用，但网页暂不可访问。')
  }
  const { start } = createAppServer()
  const addr = await start()
  const shownHost = addr.address === '0.0.0.0' || addr.address === '::' ? 'localhost' : addr.address
  console.log(`今晚开局 server listening on http://${shownHost}:${addr.port}  (ws path: /ws)`)
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === pathToFileURL(__filename).href
if (isMain) {
  main().catch((err) => {
    console.error('server failed to start:', err)
    process.exit(1)
  })
}
