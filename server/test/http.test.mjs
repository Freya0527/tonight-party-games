import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import WebSocket from 'ws'
import { createAppServer, resolveDistDir } from '../index.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FIXTURE_DIST = path.join(__dirname, 'fixtures', 'h5')
const silentLogger = { error() {}, warn() {} }

async function startTestServer() {
  const instance = createAppServer({
    port: 0,
    host: '127.0.0.1',
    distDir: FIXTURE_DIST,
    tickMs: 60_000,
    logger: silentLogger
  })
  const addr = await instance.start()
  return { instance, port: addr.port, base: `http://127.0.0.1:${addr.port}` }
}

test('HTTP：健康检查、安全响应头、静态资源与 SPA 回退', async (t) => {
  const { instance, base } = await startTestServer()
  t.after(() => instance.close())

  const health = await fetch(`${base}/api/health`)
  assert.equal(health.status, 200)
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(health.headers.get('referrer-policy'), 'same-origin')
  assert.equal(health.headers.get('x-powered-by'), null)
  const body = await health.json()
  assert.equal(body.ok, true)
  assert.equal(body.service, 'party-games')
  assert.deepEqual(body.stats, { rooms: 0, onlineRooms: 0, onlinePlayers: 0 })
  assert.ok(!Number.isNaN(Date.parse(body.time)))

  const stats = await fetch(`${base}/api/stats`)
  assert.deepEqual(await stats.json(), { ok: true, stats: { rooms: 0, onlineRooms: 0, onlinePlayers: 0 } })

  const missing = await fetch(`${base}/api/not-found`)
  assert.equal(missing.status, 404)
  assert.deepEqual(await missing.json(), { ok: false, message: 'not found' })

  const home = await fetch(`${base}/`)
  assert.equal(home.status, 200)
  assert.match(home.headers.get('content-type'), /text\/html/)
  assert.equal(home.headers.get('cache-control'), 'no-cache')
  const html = await home.text()
  assert.ok(html.includes('party-games-fixture'))

  // 前端 history 路由的深链接回退到 index.html
  const deep = await fetch(`${base}/pages/room/index?code=ABCD`)
  assert.equal(deep.status, 200)
  assert.equal(deep.headers.get('cache-control'), 'no-cache')
  assert.ok((await deep.text()).includes('party-games-fixture'))

  const asset = await fetch(`${base}/assets/app.js`)
  assert.equal(asset.status, 200)
  assert.match(asset.headers.get('content-type'), /javascript/)
  assert.equal(asset.headers.get('cache-control'), 'public, max-age=0', '静态资源使用默认缓存策略，不套用页面的 no-cache')
  assert.ok((await asset.text()).includes('fixture asset'))
})

test('resolveDistDir：显式目录优先，无效目录返回 null', () => {
  assert.equal(resolveDistDir(FIXTURE_DIST), FIXTURE_DIST)
  assert.equal(resolveDistDir(path.join(__dirname, 'fixtures', 'no-such-dir')), null)
})

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url)
    const inbox = []
    ws.on('message', (data) => inbox.push(JSON.parse(data.toString())))
    ws.once('open', () => resolve({ ws, inbox }))
    ws.once('error', reject)
  })
}

function waitFor(client, predicate, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const existing = client.inbox.find(predicate)
    if (existing) {
      resolve(existing)
      return
    }
    const timer = setTimeout(() => {
      client.ws.off('message', onMessage)
      reject(new Error('等待 WebSocket 消息超时'))
    }, timeoutMs)
    function onMessage(data) {
      let msg
      try {
        msg = JSON.parse(data.toString())
      } catch {
        return
      }
      if (!predicate(msg)) return
      clearTimeout(timer)
      client.ws.off('message', onMessage)
      resolve(msg)
    }
    client.ws.on('message', onMessage)
  })
}

test('真实 WebSocket 链路：建房 → 三人加入 → 非房主被拒 → 房主开局 → 各自收到私有视图', async (t) => {
  const { instance, base } = await startTestServer()
  const clients = []
  t.after(async () => {
    for (const c of clients) c.ws.terminate()
    await instance.close()
  })
  const wsUrl = `${base.replace('http', 'ws')}/ws`
  const open = async () => {
    const c = await connect(wsUrl)
    clients.push(c)
    return c
  }

  const host = await open()
  host.ws.send(JSON.stringify({ type: 'create_room', nickname: '网络房主', reqId: 1 }))
  const joinedHost = await waitFor(host, (m) => m.type === 'joined' && m.reqId === 1)
  assert.match(joinedHost.code, /^[A-Z2-9]{4}$/)
  assert.ok(joinedHost.playerId && joinedHost.token)
  const initial = await waitFor(host, (m) => m.type === 'state' && m.room.code === joinedHost.code)
  assert.equal(initial.room.status, 'lobby')
  assert.equal(initial.you.playerId, joinedHost.playerId)
  assert.equal(initial.room.players.length, 1)

  const guests = []
  for (const [index, nickname] of ['网络甲', '网络乙', '网络丙'].entries()) {
    const c = await open()
    c.ws.send(JSON.stringify({ type: 'join_room', code: joinedHost.code, nickname, reqId: index + 10 }))
    const joined = await waitFor(c, (m) => m.type === 'joined' && m.reqId === index + 10)
    guests.push({ client: c, ...joined, nickname })
  }
  // 房主最终看到 4 人全部在线
  await waitFor(host, (m) => m.type === 'state' && m.room.players.length === 4 && m.room.players.every((p) => p.online))

  const health = await (await fetch(`${base}/api/health`)).json()
  assert.deepEqual(health.stats, { rooms: 1, onlineRooms: 1, onlinePlayers: 4 })

  // 非房主开局：收到 NOT_HOST 错误，房间仍在等待
  guests[0].client.ws.send(JSON.stringify({ type: 'start_game', gameId: 'undercover' }))
  const denied = await waitFor(guests[0].client, (m) => m.type === 'error')
  assert.equal(denied.code, 'NOT_HOST')
  assert.equal(denied.message, '只有房主可以开始游戏')

  // 房主开局
  host.ws.send(JSON.stringify({ type: 'start_game', gameId: 'undercover' }))
  const hostGame = await waitFor(host, (m) => m.type === 'state' && m.game && m.game.phase === 'reveal')
  assert.equal(hostGame.room.status, 'playing')
  // 随机种子来自 crypto/Math.random，不能假设房主身份，只校验“恰好一名卧底、词不同、互不泄露”
  const allStates = [{ client: host, state: hostGame, token: joinedHost.token }]
  for (const g of guests) {
    const st = await waitFor(g.client, (m) => m.type === 'state' && m.game && m.game.phase === 'reveal')
    assert.equal(st.you.playerId, g.playerId)
    assert.ok(['spy', 'civilian'].includes(st.game.you.role))
    allStates.push({ client: g.client, state: st, token: g.token })
  }
  const spyState = allStates.find((x) => x.state.game.you.role === 'spy')
  const civilianStates = allStates.filter((x) => x.state.game.you.role === 'civilian')
  assert.ok(spyState, '必须恰好有一名卧底')
  assert.equal(civilianStates.length, 3)
  const spyWord = spyState.state.game.you.word
  const civilianWord = civilianStates[0].state.game.you.word
  assert.notEqual(spyWord, civilianWord)
  for (const { state, token } of allStates) {
    const raw = JSON.stringify(state)
    assert.ok(!raw.includes('"spyId"'))
    assert.ok(!raw.includes(token), '广播中不应带玩家令牌')
    assert.equal(state.you.playerId === spyState.state.you.playerId, state.game.you.role === 'spy')
    if (state.game.you.role === 'spy') {
      assert.ok(!raw.includes(civilianWord), '卧底下发内容不应出现平民词')
      assert.equal(state.game.you.word, spyWord)
    } else {
      assert.ok(!raw.includes(spyWord), '平民下发内容不应出现卧底词')
      assert.equal(state.game.you.word, civilianWord)
    }
  }

  // 原始 ping/pong 与未知消息错误
  host.ws.send(JSON.stringify({ type: 'ping', t: 12345 }))
  const pong = await waitFor(host, (m) => m.type === 'pong')
  assert.equal(typeof pong.t, 'number')
  host.ws.send(JSON.stringify({ type: 'not_supported' }))
  const bad = await waitFor(host, (m) => m.type === 'error' && m.code === 'BAD_MESSAGE')
  assert.equal(bad.message, '不支持的消息类型')
})

test('WebSocket 入口只接受 /ws 路径，非 /ws 升级会被拒绝', async (t) => {
  const { instance, base } = await startTestServer()
  t.after(() => instance.close())
  const badUrl = `${base.replace('http', 'ws')}/not-ws`
  const error = await new Promise((resolve) => {
    const ws = new WebSocket(badUrl)
    ws.once('open', () => resolve(null))
    ws.once('error', (err) => resolve(err))
    ws.once('close', () => resolve(new Error('closed')))
  })
  assert.ok(error instanceof Error, '非 /ws 的升级请求不应建立连接')
})
