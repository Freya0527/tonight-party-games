import {
  RULES as UNDERCOVER_RULES,
  createUndercover,
  viewFor,
  advance as advanceUndercover,
  markReady,
  speakDone,
  castVote,
  GameError
} from './games/undercover.mjs'

export const LIMITS = Object.freeze({
  minPlayers: UNDERCOVER_RULES.minPlayers,
  maxPlayers: UNDERCOVER_RULES.maxPlayers
})

const AVATARS = ['🦊', '🐼', '🐸', '🐵', '🐯', '🐰', '🐨', '🐷', '🐙', '🦄', '🐳', '🦁', '🐮', '🐧', '🐝', '🦖']
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 4
const NICKNAME_MAX = 10

const OFFLINE_REMOVE_MS = 45_000
const HOST_OFFLINE_TRANSFER_MS = 15_000
const EMPTY_ROOM_TTL_MS = 30 * 60_000

// 使用 Web Crypto（Node 22 与 Cloudflare Workers 都内置），不再依赖 node:crypto。
function secureRandomInt(max) {
  if (!Number.isInteger(max) || max <= 0 || max > 0x100000000) throw new RangeError('invalid random range')
  const limit = Math.floor(0x100000000 / max) * max
  const buf = new Uint32Array(1)
  let value
  do {
    globalThis.crypto.getRandomValues(buf)
    value = buf[0]
  } while (value >= limit)
  return value % max
}

function secureToken(bytes = 18) {
  const buf = new Uint8Array(bytes)
  globalThis.crypto.getRandomValues(buf)
  let binary = ''
  for (const b of buf) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export class ServiceError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'ServiceError'
    this.code = code
  }
}

function sendJson(ws, payload) {
  if (!ws) return
  try {
    if (ws.readyState === 1) ws.send(JSON.stringify(payload))
  } catch (err) {
    // 连接可能刚断开，close 事件会负责离线处理
    console.warn('[send] failed:', err.message)
  }
}

/**
 * 房间服务：管理房间、玩家连接、谁是卧底对局和离线清理。
 * 状态全部放在内存里，适合一次聚会/一天的轻量使用；重启进程后房间会清空。
 * 网络层只负责把 ws 消息交给 handleMessage，以及把 tick 定时调用。
 */
export class RoomService {
  constructor({ now = Date.now, rng = Math.random } = {}) {
    this.rooms = new Map()
    this.bindings = new WeakMap()
    this.now = now
    this.rng = rng
  }

  // ---------- 连接绑定 ----------

  getContext(ws) {
    const binding = ws ? this.bindings.get(ws) : null
    if (!binding) return null
    const room = this.rooms.get(binding.roomCode)
    if (!room) return null
    const player = room.players.get(binding.playerId)
    if (!player) return null
    if (player.ws && player.ws !== ws) return null
    return { room, player }
  }

  requireContext(ws) {
    const ctx = this.getContext(ws)
    if (!ctx) throw new ServiceError('NOT_IN_ROOM', '你还没有加入房间，请返回首页重新进入')
    return ctx
  }

  attach(ws, room, player) {
    this.bindings.set(ws, { roomCode: room.code, playerId: player.id })
    player.ws = ws
    player.online = true
    player.offlineAt = null
  }

  detachBinding(ws) {
    if (!ws) return
    this.bindings.delete(ws)
  }

  // ---------- 房间/玩家辅助 ----------

  stats() {
    let onlinePlayers = 0
    let onlineRooms = 0
    for (const room of this.rooms.values()) {
      let hasOnline = false
      for (const player of room.players.values()) {
        if (player.online) {
          onlinePlayers += 1
          hasOnline = true
        }
      }
      if (hasOnline) onlineRooms += 1
    }
    return { rooms: this.rooms.size, onlineRooms, onlinePlayers }
  }

  cleanNickname(raw) {
    if (typeof raw !== 'string') throw new ServiceError('INVALID_NICKNAME', '先给自己起个昵称吧')
    const nickname = raw.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
    const length = Array.from(nickname).length
    if (length === 0) throw new ServiceError('INVALID_NICKNAME', '先给自己起个昵称吧')
    if (length > NICKNAME_MAX) throw new ServiceError('INVALID_NICKNAME', `昵称最多 ${NICKNAME_MAX} 个字`)
    return nickname
  }

  normalizeCode(raw) {
    if (typeof raw !== 'string') throw new ServiceError('INVALID_CODE', '请输入 4 位房号')
    const code = raw.trim().toUpperCase()
    if (code.length !== CODE_LENGTH || [...code].some((ch) => !CODE_ALPHABET.includes(ch))) {
      throw new ServiceError('INVALID_CODE', '房号是 4 位字母或数字哦')
    }
    return code
  }

  generateCode() {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = ''
      for (let i = 0; i < CODE_LENGTH; i++) {
        code += CODE_ALPHABET[secureRandomInt(CODE_ALPHABET.length)]
      }
      if (!this.rooms.has(code)) return code
    }
    throw new ServiceError('CODE_EXHAUSTED', '房间太多了，稍后再试')
  }

  makePlayer(room, nickname) {
    const used = new Set([...room.players.values()].map((p) => p.avatar))
    const available = AVATARS.filter((a) => !used.has(a))
    const pool = available.length > 0 ? available : AVATARS
    const avatar = pool[Math.floor(this.rng() * pool.length)]
    const now = this.now()
    return {
      id: globalThis.crypto.randomUUID(),
      token: secureToken(18),
      nickname,
      avatar,
      online: true,
      ws: null,
      offlineAt: null,
      joinedAt: now
    }
  }

  transferHost(room) {
    const players = [...room.players.values()]
    const candidate = players.find((p) => p.online) || players[0]
    if (!candidate) return false
    if (room.hostId === candidate.id) return false
    room.hostId = candidate.id
    return true
  }

  removePlayer(room, playerId) {
    const player = room.players.get(playerId)
    if (!player) return
    if (player.ws) {
      this.detachBinding(player.ws)
      player.ws = null
    }
    room.players.delete(playerId)
    if (room.hostId === playerId) this.transferHost(room)
  }

  /** 清掉房间里已经离线的玩家（只在大厅/开局前/重开时使用） */
  purgeOffline(room) {
    let removed = 0
    for (const player of [...room.players.values()]) {
      if (!player.online) {
        this.removePlayer(room, player.id)
        removed += 1
      }
    }
    return removed
  }

  // ---------- 广播 ----------

  broadcast(room) {
    const now = this.now()
    const players = [...room.players.values()].map((p) => ({
      id: p.id,
      nickname: p.nickname,
      avatar: p.avatar,
      online: p.online
    }))
    const roomView = {
      code: room.code,
      hostId: room.hostId,
      status: room.status,
      gameId: room.gameId,
      players,
      minPlayers: LIMITS.minPlayers,
      maxPlayers: LIMITS.maxPlayers
    }
    for (const player of room.players.values()) {
      if (!player.ws || !player.online) continue
      let gameView = null
      if (room.game) {
        try {
          gameView = viewFor(room.game, player.id)
        } catch (err) {
          console.error('[broadcast] viewFor failed:', err.message)
          gameView = null
        }
      }
      sendJson(player.ws, {
        type: 'state',
        serverTime: now,
        room: roomView,
        game: gameView,
        you: { playerId: player.id }
      })
    }
  }

  // ---------- 消息入口 ----------

  handleMessage(ws, raw) {
    let msg
    if (typeof raw === 'string') {
      try {
        msg = JSON.parse(raw)
      } catch {
        return
      }
    } else {
      msg = raw
    }
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return

    try {
      switch (msg.type) {
        case 'ping':
          sendJson(ws, { type: 'pong', t: this.now() })
          return
        case 'create_room':
          this.createRoom(ws, msg)
          return
        case 'join_room':
          this.joinRoom(ws, msg)
          return
        case 'rejoin':
          this.rejoin(ws, msg)
          return
        case 'leave_room':
          this.leaveRoom(ws)
          return
        case 'start_game':
          this.startGame(ws, msg)
          return
        case 'game_action':
          this.gameAction(ws, msg)
          return
        default:
          throw new ServiceError('BAD_MESSAGE', '不支持的消息类型')
      }
    } catch (err) {
      if (err instanceof ServiceError || err instanceof GameError) {
        if (msg.type === 'rejoin') {
          sendJson(ws, { type: 'rejoin_failed', code: err.code || 'REJOIN_FAILED', message: err.message })
        } else {
          sendJson(ws, {
            type: 'error',
            reqId: msg.reqId,
            code: err.code || 'INVALID_ACTION',
            message: err.message
          })
        }
      } else {
        console.error('[message] unexpected error:', err)
        sendJson(ws, {
          type: 'error',
          reqId: msg.reqId,
          code: 'SERVER_ERROR',
          message: '服务器开小差了，请稍后再试'
        })
      }
    }
  }

  // ---------- 操作实现 ----------

  createRoom(ws, msg) {
    const nickname = this.cleanNickname(msg.nickname)
    if (this.bindings.has(ws)) this.leaveRoom(ws, { notify: false })

    const code = this.generateCode()
    const now = this.now()
    const room = {
      code,
      hostId: null,
      status: 'lobby',
      gameId: null,
      game: null,
      players: new Map(),
      createdAt: now
    }
    const player = this.makePlayer(room, nickname)
    room.players.set(player.id, player)
    room.hostId = player.id
    this.rooms.set(code, room)
    this.attach(ws, room, player)

    sendJson(ws, { type: 'joined', reqId: msg.reqId, code, playerId: player.id, token: player.token })
    this.broadcast(room)
  }

  joinRoom(ws, msg) {
    const nickname = this.cleanNickname(msg.nickname)
    const code = this.normalizeCode(msg.code)
    const room = this.rooms.get(code)
    if (!room) throw new ServiceError('ROOM_NOT_FOUND', '房间不存在，再核对一下房号吧')
    if (room.status !== 'lobby') throw new ServiceError('GAME_STARTED', '游戏已经开始啦，等下一局再加入吧')
    if ([...room.players.values()].some((p) => p.nickname.toLowerCase() === nickname.toLowerCase())) {
      throw new ServiceError('NICKNAME_TAKEN', '这个昵称房间里已经有人用了，换一个吧')
    }
    if (room.players.size >= LIMITS.maxPlayers) {
      throw new ServiceError('ROOM_FULL', `房间满了，最多 ${LIMITS.maxPlayers} 人`)
    }

    if (this.bindings.has(ws)) this.leaveRoom(ws, { notify: false })
    const player = this.makePlayer(room, nickname)
    room.players.set(player.id, player)
    this.attach(ws, room, player)

    sendJson(ws, { type: 'joined', reqId: msg.reqId, code, playerId: player.id, token: player.token })
    this.broadcast(room)
  }

  rejoin(ws, msg) {
    const code = this.normalizeCode(msg.code)
    const room = this.rooms.get(code)
    if (!room) throw new ServiceError('SESSION_EXPIRED', '房间已经关闭了，重新开一局吧')
    const player = room.players.get(msg.playerId)
    if (!player || typeof msg.token !== 'string' || player.token !== msg.token) {
      throw new ServiceError('SESSION_EXPIRED', '房间信息已失效，请重新加入')
    }
    if (this.bindings.has(ws)) this.leaveRoom(ws, { notify: false })

    const old = player.ws
    if (old && old !== ws) {
      this.detachBinding(old)
      try {
        old.close(4001, 'replaced')
      } catch {
        // ignore
      }
    }
    this.attach(ws, room, player)
    this.broadcast(room)
  }

  leaveRoom(ws, { notify = true } = {}) {
    const ctx = this.getContext(ws)
    this.detachBinding(ws)
    if (!ctx) {
      if (notify) sendJson(ws, { type: 'left' })
      return
    }
    const { room, player } = ctx
    const now = this.now()
    let changed = false

    if (room.status === 'playing') {
      // 对局进行中：为了不影响其他人继续玩，保留玩家席位并标记离线；
      // 他的发言/投票等到超时会自动跳过。
      if (player.ws === ws) {
        player.ws = null
        player.online = false
        player.offlineAt = now
        changed = true
      }
    } else {
      if (player.ws === ws) {
        player.ws = null
        player.online = false
      }
      this.removePlayer(room, player.id)
      changed = true
    }

    if (notify) sendJson(ws, { type: 'left' })
    if (changed && this.rooms.has(room.code)) {
      if (room.players.size === 0) {
        this.rooms.delete(room.code)
      } else {
        this.broadcast(room)
      }
    }
  }

  handleClose(ws) {
    const ctx = this.getContext(ws)
    this.detachBinding(ws)
    if (!ctx) return
    const { room, player } = ctx
    if (player.ws !== ws) return
    player.ws = null
    player.online = false
    player.offlineAt = this.now()
    this.broadcast(room)
  }

  startGame(ws, msg) {
    const { room, player } = this.requireContext(ws)
    if (room.hostId !== player.id) throw new ServiceError('NOT_HOST', '只有房主可以开始游戏')
    if (room.status !== 'lobby') throw new ServiceError('ALREADY_STARTED', '游戏已经在进行中啦')
    const gameId = msg.gameId || 'undercover'
    if (gameId !== 'undercover') throw new ServiceError('UNKNOWN_GAME', '暂时还没有这款联机游戏')

    this.purgeOffline(room)
    if (room.players.size < LIMITS.minPlayers) {
      this.broadcast(room)
      throw new ServiceError('NOT_ENOUGH_PLAYERS', `至少需要 ${LIMITS.minPlayers} 位在线玩家才能开始`)
    }
    if (room.players.size > LIMITS.maxPlayers) {
      throw new ServiceError('TOO_MANY_PLAYERS', `最多 ${LIMITS.maxPlayers} 位玩家`)
    }

    room.status = 'playing'
    room.gameId = 'undercover'
    room.game = createUndercover([...room.players.keys()], { rng: this.rng, now: this.now() })
    this.broadcast(room)
  }

  gameAction(ws, msg) {
    const { room, player } = this.requireContext(ws)
    if (room.status !== 'playing' || !room.game) {
      throw new ServiceError('NO_GAME', '现在没有进行中的游戏')
    }
    const game = room.game
    const now = this.now()
    const action = msg.action
    const payload = msg.payload && typeof msg.payload === 'object' ? msg.payload : {}

    switch (action) {
      case 'ready':
        markReady(game, player.id, now)
        break
      case 'speak_done':
        speakDone(game, player.id, now)
        break
      case 'vote':
        castVote(game, player.id, typeof payload.targetId === 'string' ? payload.targetId : '', now)
        break
      case 'restart': {
        if (room.hostId !== player.id) throw new ServiceError('NOT_HOST', '只有房主可以开始新的一局')
        if (game.phase !== 'over') throw new ServiceError('INVALID_ACTION', '这一局还没结束呢')
        this.purgeOffline(room)
        if (room.players.size < LIMITS.minPlayers) {
          this.broadcast(room)
          throw new ServiceError('NOT_ENOUGH_PLAYERS', `至少需要 ${LIMITS.minPlayers} 位在线玩家才能再来一局`)
        }
        room.status = 'playing'
        room.gameId = 'undercover'
        room.game = createUndercover([...room.players.keys()], { rng: this.rng, now })
        break
      }
      case 'back_to_lobby': {
        if (room.hostId !== player.id) throw new ServiceError('NOT_HOST', '只有房主可以回到大厅')
        if (game.phase !== 'over') throw new ServiceError('INVALID_ACTION', '这一局还没结束呢')
        this.purgeOffline(room)
        room.status = 'lobby'
        room.gameId = null
        room.game = null
        if (!room.players.has(room.hostId)) this.transferHost(room)
        break
      }
      default:
        throw new ServiceError('UNKNOWN_ACTION', '不支持的操作')
    }
    this.broadcast(room)
  }

  // ---------- 定时驱动：超时推进 + 离线清理 ----------

  tick() {
    const now = this.now()
    for (const [code, room] of [...this.rooms.entries()]) {
      let changed = false

      if (room.game && room.game.phase !== 'over' && room.game.deadline && now >= room.game.deadline) {
        try {
          if (advanceUndercover(room.game, now)) changed = true
        } catch (err) {
          console.error('[tick] advance failed:', err.message)
        }
      }

      if (room.status === 'lobby') {
        for (const player of [...room.players.values()]) {
          if (!player.online && player.offlineAt && now - player.offlineAt > OFFLINE_REMOVE_MS) {
            this.removePlayer(room, player.id)
            changed = true
          }
        }
      }

      const host = room.players.get(room.hostId)
      if (host && !host.online && host.offlineAt && now - host.offlineAt > HOST_OFFLINE_TRANSFER_MS) {
        if (this.transferHost(room)) changed = true
      }

      if (room.players.size === 0) {
        this.rooms.delete(code)
        continue
      }

      const anyoneOnline = [...room.players.values()].some((p) => p.online)
      if (!anyoneOnline) {
        const lastSeen = Math.max(room.createdAt, ...[...room.players.values()].map((p) => p.offlineAt || 0))
        if (now - lastSeen > EMPTY_ROOM_TTL_MS) {
          this.rooms.delete(code)
          continue
        }
      }

      if (changed) this.broadcast(room)
    }
  }
}

export { sendJson }
