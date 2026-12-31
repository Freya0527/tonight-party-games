import { RoomService } from '../server/room-service.mjs'

const EMPTY_STATS = Object.freeze({ rooms: 0, onlineRooms: 0, onlinePlayers: 0 })
const TICK_MS = 250

/**
 * 单例 Durable Object：所有房间都放在这个实例的内存里。
 *
 * 这里是「一局聚会」级别的轻量状态：只要还有玩家连着 WebSocket，DO 就保持活跃、
 * 房间和对局状态都在内存里；最后一根连接断开后停止定时器，把 DO 交给平台回收。
 * 和原来 Node 服务一样，进程/实例重启后房间会清空，客户端走“房间已关闭”的兜底。
 */
export class GameRoom {
  constructor(state, env) {
    this.state = state
    this.env = env
    this.service = null
    this.ticker = null
    this.openSockets = 0
  }

  ensureService() {
    if (!this.service) this.service = new RoomService({ now: Date.now, rng: Math.random })
    return this.service
  }

  startTicker() {
    if (this.ticker) return
    this.ticker = setInterval(() => {
      try {
        if (this.service) this.service.tick()
      } catch (err) {
        console.error('[tick] failed:', err && err.stack ? err.stack : err)
      }
      // 没有任何连接时不再消耗 Durable Object 的计时时长。
      // 这时如果实例被回收，内存里的离线房间也会随之清空（与 Node 服务重启一致）。
      if (this.openSockets <= 0) this.stopTicker()
    }, TICK_MS)
  }

  stopTicker() {
    if (this.ticker) {
      clearInterval(this.ticker)
      this.ticker = null
    }
  }

  async fetch(request) {
    const url = new URL(request.url)

    if (url.pathname === '/__stats') {
      const stats = this.service ? this.service.stats() : { ...EMPTY_STATS }
      return Response.json({ ok: true, stats })
    }

    if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
      return Response.json(
        { ok: false, code: 'UPGRADE_REQUIRED', message: '请使用 WebSocket 连接 /ws' },
        { status: 426 }
      )
    }

    const service = this.ensureService()
    const [client, server] = Object.values(new WebSocketPair())
    server.accept()
    this.openSockets += 1
    this.startTicker()

    let closed = false
    const finish = () => {
      if (closed) return
      closed = true
      this.openSockets = Math.max(0, this.openSockets - 1)
      try {
        service.handleClose(server)
      } catch (err) {
        console.error('[close] failed:', err && err.stack ? err.stack : err)
      }
    }

    server.addEventListener('message', (event) => {
      if (typeof event.data !== 'string') return
      try {
        service.handleMessage(server, event.data)
      } catch (err) {
        // handleMessage 自己会兜底，这里仅防止意外异常打断 DO 事件循环
        console.error('[message] failed:', err && err.stack ? err.stack : err)
      }
    })
    server.addEventListener('close', finish)
    server.addEventListener('error', finish)

    return new Response(null, { status: 101, webSocket: client })
  }
}
