import { reactive, watch } from 'vue'

const SESSION_KEY = 'pg_room_session_v1'
const NICKNAME_KEY = 'pg_nickname_v1'
const MAX_NICKNAME = 10

function resolveWsUrl() {
  const fromEnv = import.meta.env && import.meta.env.VITE_WS_URL
  if (fromEnv) return fromEnv
  if (typeof window !== 'undefined' && window.location) {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${proto}//${window.location.host}/ws`
  }
  return 'ws://127.0.0.1:3000/ws'
}

const WS_URL = resolveWsUrl()

export const store = reactive({
  /** WebSocket 是否已连接（注意：不代表已经 rejoin 成功） */
  connected: false,
  /** idle | connecting | online | reconnecting | offline */
  connection: 'idle',
  room: null,
  game: null,
  playerId: null,
  joined: false,
  /** 已保存的房间会话（用于首页展示“继续房间”） */
  savedCode: '',
  /** 服务端时间 - 本机时间，用于倒计时对齐 */
  serverOffset: 0,
  latency: null,
  rejoinFailed: ''
})

let ws = null
let wantConnection = false
let session = null
let pending = new Map()
let reqSeq = 0
let reconnectTimer = null
let reconnectAttempts = 0
let pingTimer = null
let lastPingAt = 0
let sessionLoaded = false

function makeError(code, message) {
  const err = new Error(message || '操作失败，请重试')
  err.code = code
  return err
}

function loadSession() {
  if (sessionLoaded) return session
  sessionLoaded = true
  try {
    const raw = uni.getStorageSync(SESSION_KEY)
    const parsed = typeof raw === 'string' && raw ? JSON.parse(raw) : raw
    if (parsed && parsed.code && parsed.playerId && parsed.token) {
      session = { code: String(parsed.code), playerId: String(parsed.playerId), token: String(parsed.token) }
      store.savedCode = session.code
      store.playerId = session.playerId
    }
  } catch {
    session = null
  }
  return session
}

function saveSession(s) {
  session = { code: s.code, playerId: s.playerId, token: s.token }
  sessionLoaded = true
  store.savedCode = session.code
  store.playerId = session.playerId
  try {
    uni.setStorageSync(SESSION_KEY, JSON.stringify(session))
  } catch {
    // 存储失败时，本次打开期间仍可通过内存会话重连
  }
}

function clearSession() {
  session = null
  sessionLoaded = true
  store.savedCode = ''
  store.playerId = null
  try {
    uni.removeStorageSync(SESSION_KEY)
  } catch {
    // ignore
  }
}

export function loadNickname() {
  try {
    const saved = uni.getStorageSync(NICKNAME_KEY)
    return typeof saved === 'string' ? saved : ''
  } catch {
    return ''
  }
}

export function saveNickname(nickname) {
  try {
    uni.setStorageSync(NICKNAME_KEY, String(nickname || '').slice(0, MAX_NICKNAME))
  } catch {
    // ignore
  }
}

export { MAX_NICKNAME }

function rawSend(payload) {
  if (!ws || ws.readyState !== 1) return false
  try {
    ws.send(JSON.stringify(payload))
    return true
  } catch {
    return false
  }
}

function rejectAllPending(err) {
  for (const item of pending.values()) {
    clearTimeout(item.timer)
    item.reject(err)
  }
  pending.clear()
}

function stopPing() {
  if (pingTimer) {
    clearInterval(pingTimer)
    pingTimer = null
  }
}

function startPing() {
  stopPing()
  pingTimer = setInterval(() => {
    if (ws && ws.readyState === 1) {
      lastPingAt = Date.now()
      rawSend({ type: 'ping', t: lastPingAt })
    }
  }, 15000)
}

function scheduleReconnect() {
  if (!wantConnection || reconnectTimer) return
  const delay = Math.min(8000, 1000 * Math.pow(1.6, Math.min(reconnectAttempts, 6)))
  reconnectAttempts += 1
  store.connection = 'reconnecting'
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    if (wantConnection) openSocket()
  }, delay)
}

function handleJoined(msg) {
  saveSession({ code: msg.code, playerId: msg.playerId, token: msg.token })
  store.playerId = msg.playerId
  store.joined = true
  store.rejoinFailed = ''
}

function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return
  switch (msg.type) {
    case 'state': {
      // 如果本地会话已经切到别的房间，忽略旧房间的残留广播
      if (session && msg.room && msg.room.code !== session.code) return
      store.room = msg.room
      store.game = msg.game || null
      if (msg.you && msg.you.playerId) store.playerId = msg.you.playerId
      if (msg.serverTime) store.serverOffset = msg.serverTime - Date.now()
      store.joined = true
      return
    }
    case 'joined': {
      handleJoined(msg)
      const item = pending.get(msg.reqId)
      if (item) {
        pending.delete(msg.reqId)
        clearTimeout(item.timer)
        item.resolve(msg)
      }
      return
    }
    case 'left':
      return
    case 'rejoin_failed': {
      store.rejoinFailed = msg.message || '房间已经关闭了，重新开一局吧'
      clearSession()
      store.room = null
      store.game = null
      store.joined = false
      // 失效会话无需保留长连接；保持 idle，用户回首页重新创建/加入时再连接
      wantConnection = false
      if (reconnectTimer) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
      }
      stopPing()
      const dead = ws
      ws = null
      if (dead) {
        try {
          dead.close(1000, 'session_expired')
        } catch {
          // ignore
        }
      }
      store.connected = false
      store.connection = 'idle'
      return
    }
    case 'pong': {
      if (msg.t) store.latency = Math.max(0, Date.now() - msg.t)
      return
    }
    case 'error': {
      const item = msg.reqId ? pending.get(msg.reqId) : null
      if (item) {
        pending.delete(msg.reqId)
        clearTimeout(item.timer)
        item.reject(makeError(msg.code || 'ERROR', msg.message))
      } else if (msg.message) {
        uni.showToast({ title: msg.message, icon: 'none' })
      }
      return
    }
    default:
      return
  }
}

function openSocket() {
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return
  if (typeof WebSocket === 'undefined') {
    store.connection = 'offline'
    return
  }
  store.connection = reconnectAttempts > 0 || store.savedCode ? 'reconnecting' : 'connecting'

  let socket
  try {
    socket = new WebSocket(WS_URL)
  } catch {
    scheduleReconnect()
    return
  }
  ws = socket

  socket.onopen = () => {
    if (ws !== socket) return
    store.connected = true
    store.connection = 'online'
    reconnectAttempts = 0
    store.latency = null
    startPing()
    // 刷新/断线重连后，凭 token 拿回原来的席位（包括身份、词、投票）
    const saved = loadSession()
    if (saved) {
      rawSend({ type: 'rejoin', code: saved.code, playerId: saved.playerId, token: saved.token })
    }
  }

  socket.onmessage = (event) => {
    if (ws !== socket) return
    let msg
    try {
      msg = JSON.parse(event.data)
    } catch {
      return
    }
    handleMessage(msg)
  }

  socket.onclose = () => {
    if (ws !== socket) return
    ws = null
    store.connected = false
    stopPing()
    rejectAllPending(makeError('CONNECTION_LOST', '连接断开了，请检查网络后重试'))
    if (wantConnection && loadSession()) {
      scheduleReconnect()
    } else {
      wantConnection = false
      store.connection = 'offline'
    }
  }

  socket.onerror = () => {
    // onclose 会接着触发，重连和错误提示都在那里统一处理
  }
}

export function connect() {
  wantConnection = true
  loadSession()
  if (store.rejoinFailed) store.rejoinFailed = ''
  if (reconnectTimer) return
  openSocket()
}

export function ensureConnected(timeoutMs = 7000) {
  if (store.connected && ws && ws.readyState === 1) return Promise.resolve()
  return new Promise((resolve, reject) => {
    let settled = false
    const stop = watch(
      () => store.connected,
      (value) => {
        if (value) finish(null)
      }
    )
    const timer = setTimeout(() => finish(makeError('CONNECT_FAILED', '连接超时，请检查网络后重试')), timeoutMs)
    function finish(err) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      stop()
      if (err) reject(err)
      else resolve()
    }
    connect()
  })
}

function request(payload, timeoutMs = 8000) {
  if (!ws || ws.readyState !== 1) return Promise.reject(makeError('OFFLINE', '还没有连上服务器，请稍后重试'))
  const reqId = ++reqSeq
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(reqId)
      reject(makeError('TIMEOUT', '服务器响应有点慢，请重试'))
    }, timeoutMs)
    pending.set(reqId, { resolve, reject, timer })
    try {
      ws.send(JSON.stringify({ ...payload, reqId }))
    } catch {
      pending.delete(reqId)
      clearTimeout(timer)
      reject(makeError('OFFLINE', '发送失败，请检查网络后重试'))
    }
  })
}

export async function createRoom(nickname) {
  await ensureConnected()
  return request({ type: 'create_room', nickname })
}

export async function joinRoom(code, nickname) {
  await ensureConnected()
  return request({ type: 'join_room', code, nickname })
}

export function sendAction(action, payload) {
  const ok = rawSend({ type: 'game_action', action, payload })
  if (!ok) uni.showToast({ title: '连接断开了，正在重连…', icon: 'none' })
  return ok
}

export function startGame(gameId = 'undercover') {
  const ok = rawSend({ type: 'start_game', gameId })
  if (!ok) uni.showToast({ title: '连接断开了，正在重连…', icon: 'none' })
  return ok
}

export function leaveRoom() {
  wantConnection = false
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  reconnectAttempts = 0
  stopPing()
  const socket = ws
  if (socket && socket.readyState === 1) {
    try {
      socket.send(JSON.stringify({ type: 'leave_room' }))
    } catch {
      // ignore
    }
  }
  ws = null
  rejectAllPending(makeError('LEFT_ROOM', '已离开房间'))
  clearSession()
  store.room = null
  store.game = null
  store.joined = false
  store.connected = false
  store.connection = 'idle'
  store.rejoinFailed = ''
  store.latency = null
  if (socket) {
    try {
      socket.close(1000, 'leave')
    } catch {
      // ignore
    }
  }
}

/** 仅 App 启动/回到前台时调用：有旧会话就静默恢复，没有则什么也不做 */
export function resumeIfNeeded() {
  const saved = loadSession()
  if (saved && !store.connected) connect()
}

/** 清掉失效房间的提示文案（页面处理完后调用） */
export function clearRejoinFailed() {
  store.rejoinFailed = ''
}

export function formatTimeLeft(deadline, offset) {
  const left = Math.max(0, Math.ceil((deadline - (Date.now() + offset)) / 1000))
  return left
}
