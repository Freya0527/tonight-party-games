import test from 'node:test'
import assert from 'node:assert/strict'
import { RoomService, ServiceError } from '../room-service.mjs'

const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/

function makeHarness({ rng = 0.2 } = {}) {
  let now = 1_000_000
  const service = new RoomService({ now: () => now, rng: () => rng })

  function open() {
    const ws = {
      readyState: 1,
      sent: [],
      closed: null,
      send(payload) {
        this.sent.push(JSON.parse(payload))
      },
      close(code, reason) {
        this.closed = { code, reason }
        this.readyState = 3
      }
    }
    return ws
  }

  function send(ws, message) {
    const before = ws.sent.length
    service.handleMessage(ws, JSON.stringify(message))
    return ws.sent.slice(before)
  }

  function last(ws, type, predicate = () => true) {
    for (let i = ws.sent.length - 1; i >= 0; i--) {
      const msg = ws.sent[i]
      if (msg.type === type && predicate(msg)) return msg
    }
    return null
  }

  function state(ws) {
    return last(ws, 'state')
  }

  function create(nickname) {
    const ws = open()
    const out = send(ws, { type: 'create_room', nickname, reqId: 1 })
    const joined = out.find((msg) => msg.type === 'joined')
    assert.ok(joined, `创建房间应返回 joined：${JSON.stringify(out)}`)
    return { ws, code: joined.code, playerId: joined.playerId, token: joined.token, nickname }
  }

  function join(code, nickname) {
    const ws = open()
    const out = send(ws, { type: 'join_room', code, nickname, reqId: 2 })
    const joined = out.find((msg) => msg.type === 'joined')
    assert.ok(joined, `加入房间应返回 joined：${JSON.stringify(out)}`)
    return { ws, code: joined.code, playerId: joined.playerId, token: joined.token, nickname }
  }

  function action(player, action, payload = {}) {
    return send(player.ws, { type: 'game_action', action, payload })
  }

  function close(ws) {
    ws.readyState = 3
    service.handleClose(ws)
  }

  return {
    service,
    open,
    send,
    last,
    state,
    create,
    join,
    action,
    close,
    get now() {
      return now
    },
    advance(ms) {
      now += ms
    },
    tick() {
      service.tick()
    }
  }
}

function errorOf(messages) {
  return messages.find((msg) => msg.type === 'error')
}

/** 建一个 4 人房并正常开始一局（rng=0.2 时房主恰好是卧底） */
function startFourPlayerGame(h) {
  const host = h.create('房主')
  const guests = ['小明', '小红', '小刚'].map((name) => h.join(host.code, name))
  const players = [host, ...guests]
  h.send(host.ws, { type: 'start_game', gameId: 'undercover' })
  const st = h.state(host.ws)
  assert.equal(st.room.status, 'playing')
  assert.equal(st.game.phase, 'reveal')
  return { host, guests, players, st }
}

test('创建房间：返回房号/身份令牌，房主收到干净的大厅状态', () => {
  const h = makeHarness()
  const host = h.create('房主')
  assert.match(host.code, CODE_RE)
  assert.ok(host.playerId)
  assert.ok(host.token.length >= 16)
  const st = h.state(host.ws)
  assert.equal(st.room.code, host.code)
  assert.equal(st.room.status, 'lobby')
  assert.equal(st.room.hostId, host.playerId)
  assert.equal(st.room.gameId, null)
  assert.equal(st.room.minPlayers, 4)
  assert.equal(st.room.maxPlayers, 10)
  assert.equal(st.you.playerId, host.playerId)
  assert.equal(st.game, null)
  assert.equal(st.room.players.length, 1)
  assert.equal(st.room.players[0].nickname, '房主')
  assert.equal(st.room.players[0].online, true)
  assert.ok(st.room.players[0].avatar)
  const text = JSON.stringify(st)
  assert.ok(!text.includes('token'))
  assert.ok(!text.includes(host.token))
  assert.equal(Object.keys(st.room.players[0]).includes('ws'), false)
  assert.match(st.you.playerId, /^[0-9a-f-]{36}$/)
  assert.deepEqual(h.service.stats(), { rooms: 1, onlineRooms: 1, onlinePlayers: 1 })
})

test('加入房间：房号大小写/首尾空格容错、昵称清洗、头像不重复', () => {
  const h = makeHarness()
  const host = h.create('Alice')
  const guest = h.join(` ${host.code.toLowerCase()} `, '  小\n明  ')
  assert.equal(guest.code, host.code)
  assert.equal(guest.playerId === host.playerId, false)
  assert.equal(guest.token === host.token, false)
  const hostState = h.state(host.ws)
  assert.equal(hostState.room.players.length, 2)
  assert.equal(hostState.room.hostId, host.playerId)
  assert.equal(hostState.room.players[0].nickname, 'Alice')
  assert.equal(hostState.room.players[1].nickname, '小明')
  assert.notEqual(hostState.room.players[0].avatar, hostState.room.players[1].avatar)
  const guestState = h.state(guest.ws)
  assert.equal(guestState.you.playerId, guest.playerId)
  assert.equal(guestState.room.players.length, 2)
  assert.ok(!JSON.stringify(hostState).includes(guest.token))
  assert.equal(h.service.stats().onlinePlayers, 2)
  // 同名（大小写不敏感）
  const dup = h.open()
  const err = errorOf(h.send(dup, { type: 'join_room', code: host.code, nickname: 'alice', reqId: 9 }))
  assert.equal(err.code, 'NICKNAME_TAKEN')
  assert.equal(err.reqId, 9)
  assert.equal(h.state(host.ws).room.players.length, 2)
})

test('加入房间校验：非法房号/不存在房间/非法昵称/房间满员', () => {
  const h = makeHarness()
  const host = h.create('房主')
  const badCode = h.open()
  assert.equal(errorOf(h.send(badCode, { type: 'join_room', code: '12', nickname: '甲' })).code, 'INVALID_CODE')
  assert.equal(errorOf(h.send(badCode, { type: 'join_room', code: 'I0O1', nickname: '甲' })).code, 'INVALID_CODE')
  h.service.rooms.delete('AAAA')
  assert.equal(errorOf(h.send(badCode, { type: 'join_room', code: 'AAAA', nickname: '甲' })).code, 'ROOM_NOT_FOUND')
  assert.equal(errorOf(h.send(badCode, { type: 'join_room', code: host.code, nickname: '   ' })).code, 'INVALID_NICKNAME')
  assert.equal(errorOf(h.send(badCode, { type: 'join_room', code: host.code, nickname: '一二三四五六七八九十甲' })).code, 'INVALID_NICKNAME')
  assert.equal(badCode.sent.length, 5)
  assert.equal(h.state(host.ws).room.players.length, 1)
  // 4 字节以内的 emoji 昵称按字符计数，10 个字符是允许的
  const emojiJoin = h.join(host.code, '😀😀😀😀😀😀😀😀😀😀')
  assert.equal(h.state(emojiJoin.ws).room.players[1].nickname.length, 20)
  // 继续补到 10 人
  for (let i = 2; i <= 9; i++) h.join(host.code, `玩家${i}`)
  assert.equal(h.state(host.ws).room.players.length, 10)
  const overflow = h.open()
  const err = errorOf(h.send(overflow, { type: 'join_room', code: host.code, nickname: '第11人' }))
  assert.equal(err.code, 'ROOM_FULL')
  assert.equal(h.state(host.ws).room.players.length, 10)
})

test('匿名连接不能直接开局或操作游戏', () => {
  const h = makeHarness()
  const ws = h.open()
  assert.equal(errorOf(h.send(ws, { type: 'start_game' })).code, 'NOT_IN_ROOM')
  assert.equal(errorOf(h.send(ws, { type: 'game_action', action: 'ready' })).code, 'NOT_IN_ROOM')
  assert.equal(errorOf(h.send(ws, { type: 'create_room', nickname: '' })).code, 'INVALID_NICKNAME')
  // 不支持的消息和坏 JSON 不应导致崩溃
  assert.equal(errorOf(h.send(ws, { type: 'hack' })).code, 'BAD_MESSAGE')
  h.service.handleMessage(ws, '{not json')
  h.service.handleMessage(ws, 'null')
  const pongBefore = ws.sent.length
  h.send(ws, { type: 'ping', t: 123 })
  assert.equal(ws.sent[pongBefore].type, 'pong')
})

test('开局限制：仅房主、至少 4 人、未知玩法与进行中不可加入', () => {
  const h = makeHarness()
  const host = h.create('房主')
  const g1 = h.join(host.code, '甲')
  const g2 = h.join(host.code, '乙')

  assert.equal(errorOf(h.send(g1.ws, { type: 'start_game', gameId: 'undercover' })).code, 'NOT_HOST')
  assert.equal(errorOf(h.send(host.ws, { type: 'start_game', gameId: 'undercover' })).code, 'NOT_ENOUGH_PLAYERS')
  assert.equal(h.service.rooms.get(host.code).status, 'lobby')
  assert.equal(h.state(host.ws).room.status, 'lobby')

  const g3 = h.join(host.code, '丙')
  assert.equal(errorOf(h.send(host.ws, { type: 'start_game', gameId: 'werewolf' })).code, 'UNKNOWN_GAME')
  assert.equal(h.service.rooms.get(host.code).status, 'lobby')

  h.send(host.ws, { type: 'start_game', gameId: 'undercover' })
  const room = h.service.rooms.get(host.code)
  assert.equal(room.status, 'playing')
  assert.equal(room.gameId, 'undercover')
  assert.equal(room.players.size, 4)
  assert.equal(h.state(g3.ws).game.phase, 'reveal')
  assert.equal(errorOf(h.send(host.ws, { type: 'start_game', gameId: 'undercover' })).code, 'ALREADY_STARTED')
  const late = h.open()
  assert.equal(errorOf(h.send(late, { type: 'join_room', code: host.code, nickname: '迟到' })).code, 'GAME_STARTED')
  assert.ok(g1 && g2)
})

test('开局广播：每个玩家只拿到自己的词与身份，不泄露他人秘密', () => {
  const h = makeHarness()
  const { host, guests, players } = startFourPlayerGame(h)
  const room = h.service.rooms.get(host.code)
  const game = room.game
  assert.equal(game.spyId, host.playerId)
  const hostView = h.state(host.ws).game
  assert.equal(hostView.you.role, 'spy')
  assert.equal(hostView.you.word, game.spyWord)
  assert.ok(!JSON.stringify(hostView).includes('"role":"civilian"'))
  for (const guest of guests) {
    const view = h.state(guest.ws).game
    const raw = JSON.stringify(view)
    assert.equal(view.you.role, 'civilian')
    assert.equal(view.you.word, game.civilianWord)
    assert.ok(!raw.includes(game.spyWord), '平民视图不应出现卧底词')
    assert.ok(!raw.includes('"spyId"'))
    assert.ok(!raw.includes('"role":"spy"'))
    assert.equal(view.winner, null)
    assert.equal(view.reveal, null)
  }
  for (const p of players) {
    const st = h.state(p.ws)
    assert.equal(st.you.playerId, p.playerId)
    assert.equal(st.room.status, 'playing')
    assert.ok(!JSON.stringify(st).includes('token'))
    assert.equal(st.game.deadline > h.now, true)
  }
})

test('完整对局：准备 → 描述 → 投票 → 结果 → 揭晓 → 房主重开', () => {
  const h = makeHarness()
  const { host, guests, players } = startFourPlayerGame(h)
  const byId = new Map(players.map((p) => [p.playerId, p]))
  const room = h.service.rooms.get(host.code)

  // 非当前阶段发言
  assert.equal(errorOf(h.action(players[1], 'speak_done')).code, 'INVALID_ACTION')
  // 准备（重复准备安全）
  h.action(players[0], 'ready')
  h.action(players[0], 'ready')
  for (const p of players.slice(1)) h.action(p, 'ready')
  let view = h.state(players[0].ws).game
  assert.equal(view.phase, 'describe')
  assert.ok(view.order.includes(players[0].playerId))
  assert.equal(view.speakerId, view.order[0])

  // 按顺序发言，非发言人操作被拒绝
  for (let i = 0; i < view.order.length; i++) {
    const speaker = byId.get(view.order[i])
    const other = players.find((p) => p.playerId !== speaker.playerId)
    const err = errorOf(h.action(other, 'speak_done'))
    if (other.playerId !== speaker.playerId) assert.equal(err.message, '还没轮到你发言')
    h.action(speaker, 'speak_done')
    view = h.state(players[0].ws).game
  }
  assert.equal(view.phase, 'vote')
  assert.equal(view.speakerId, null)

  // 投票：不能投自己/出局者；房主(卧底)投平民，其余三人投房主
  const spyId = host.playerId
  const someGuest = guests[0]
  assert.equal(errorOf(h.action(host, 'vote', { targetId: host.playerId })).message, '不能投自己哦')
  assert.equal(errorOf(h.action(guests[0], 'vote', { targetId: 'ghost' })).message, '只能投给场上还在的玩家')
  h.action(host, 'vote', { targetId: guests[1].playerId })
  h.action(guests[0], 'vote', { targetId: spyId })
  // 改票仍然有效
  h.action(guests[0], 'vote', { targetId: spyId })
  assert.equal(h.state(host.ws).game.phase, 'vote')
  h.action(guests[1], 'vote', { targetId: spyId })
  h.action(guests[2], 'vote', { targetId: spyId })
  view = h.state(host.ws).game
  assert.equal(view.phase, 'result')
  assert.equal(view.lastResult.type, 'eliminated')
  assert.equal(view.lastResult.eliminatedId, spyId)
  assert.equal(view.lastResult.eliminatedRole, 'spy')
  assert.equal(view.winner, null, '结果展示期间先不揭晓')
  assert.equal(view.reveal, null)
  assert.equal(room.game.winner, 'civilian')
  assert.equal(room.game.alive.includes(spyId), false)
  assert.equal(h.state(someGuest.ws).game.lastResult.eliminatedRole, 'spy')

  // 到点自动揭晓
  h.advance(room.game.deadline - h.now)
  h.tick()
  for (const p of players) {
    const over = h.state(p.ws).game
    assert.equal(over.phase, 'over')
    assert.equal(over.winner, 'civilian')
    assert.equal(over.reveal.length, 4)
    assert.equal(over.reveal.find((x) => x.id === spyId).role, 'spy')
    assert.equal(over.you.alive, p.playerId !== spyId)
  }
  assert.equal(errorOf(h.action(guests[0], 'ready')).code, 'INVALID_ACTION')
  assert.equal(errorOf(h.action(guests[0], 'restart')).code, 'NOT_HOST')

  // 房主重开，进入全新的对局
  const oldGame = room.game
  h.action(host, 'restart')
  assert.notEqual(room.game, oldGame)
  assert.equal(room.status, 'playing')
  const fresh = h.state(host.ws).game
  assert.equal(fresh.phase, 'reveal')
  assert.equal(fresh.round, 1)
  assert.equal(fresh.reveal, null)
  assert.equal(fresh.lastResult, null)
  assert.equal(room.game.alive.length, 4)
})

test('结果阶段结束后回到大厅：仅房主可操作，清空对局', () => {
  const h = makeHarness()
  const { host, guests } = startFourPlayerGame(h)
  const room = h.service.rooms.get(host.code)
  // 本用例只验证“结束后回大厅”，直接把对局置为已揭晓
  room.game.phase = 'over'
  room.game.deadline = null
  room.game.winner = 'civilian'
  h.service.broadcast(room)
  assert.equal(errorOf(h.action(guests[0], 'back_to_lobby')).code, 'NOT_HOST')
  h.action(host, 'back_to_lobby')
  assert.equal(room.status, 'lobby')
  assert.equal(room.game, null)
  assert.equal(room.gameId, null)
  const st = h.state(guests[0].ws)
  assert.equal(st.room.status, 'lobby')
  assert.equal(st.game, null)
})

test('断线重连：带令牌恢复原席位和身份，旧连接被关闭，错误令牌被拒', () => {
  const h = makeHarness()
  const { host, guests } = startFourPlayerGame(h)
  const guest = guests[0]
  const oldView = h.state(guest.ws).game
  h.close(guest.ws)
  const offlineState = h.state(host.ws)
  assert.equal(offlineState.room.players.find((p) => p.id === guest.playerId).online, false)
  assert.equal(offlineState.room.status, 'playing')
  assert.equal(h.service.rooms.get(host.code).game.alive.includes(guest.playerId), true)

  // 错误 token
  const bad = h.open()
  const badOut = h.send(bad, { type: 'rejoin', code: host.code, playerId: guest.playerId, token: 'wrong-token' })
  assert.equal(badOut[0].type, 'rejoin_failed')
  assert.equal(badOut[0].code, 'SESSION_EXPIRED')
  assert.equal(bad.readyState, 1)
  assert.equal(h.state(host.ws).room.players.find((p) => p.id === guest.playerId).online, false)

  // 正确 token
  const next = h.open()
  const out = h.send(next, { type: 'rejoin', code: host.code, playerId: guest.playerId, token: guest.token })
  assert.equal(errorOf(out), undefined)
  const back = h.state(next)
  assert.equal(back.you.playerId, guest.playerId)
  assert.equal(back.room.players.find((p) => p.id === guest.playerId).online, true)
  assert.equal(back.game.you.role, oldView.you.role)
  assert.equal(back.game.you.word, oldView.you.word)
  // 重连后旧 ws 被替换，不能再用旧连接操作
  assert.equal(h.service.getContext(guest.ws), null)
  // 新连接可以正常操作
  h.action({ ws: next }, 'ready')
  assert.ok(h.state(host.ws).game.ready.includes(guest.playerId))
  // 房间不存在 / 令牌丢失
  const ghost = h.open()
  const gone = h.send(ghost, { type: 'rejoin', code: 'AAAA', playerId: guest.playerId, token: guest.token })
  assert.equal(gone[0].type, 'rejoin_failed')
  assert.equal(gone[0].code, 'SESSION_EXPIRED')
})

test('对局中主动离开：保留席位并标记离线；新连接重连被替换的旧连接', () => {
  const h = makeHarness()
  const { host, guests, players } = startFourPlayerGame(h)
  const leaver = guests[0]
  const out = h.send(leaver.ws, { type: 'leave_room' })
  assert.equal(out[0].type, 'left')
  assert.equal(h.service.getContext(leaver.ws), null)
  let st = h.state(host.ws)
  assert.equal(st.room.players.length, 4)
  assert.equal(st.room.players.find((p) => p.id === leaver.playerId).online, false)
  assert.ok(st.game.alive.includes(leaver.playerId))
  // 离线玩家仍会被算入发言顺序；轮到他时可以超时跳过
  h.close(leaver.ws)
  const room = h.service.rooms.get(host.code)
  for (const p of players.filter((p) => p.playerId !== leaver.playerId)) h.action(p, 'ready')
  h.advance(Math.max(0, room.game.deadline - h.now))
  h.tick()
  st = h.state(host.ws)
  assert.equal(st.game.phase, 'describe')
  while (room.game.phase === 'describe') {
    h.advance(Math.max(0, room.game.deadline - h.now))
    h.tick()
  }
  assert.equal(room.game.phase, 'vote')
  assert.equal(room.game.alive.length, 4)
  // 大厅中离开则立即移除
  const lobbyHost = h.create('新大厅房主')
  const lobbyGuest = h.join(lobbyHost.code, '路人')
  h.send(lobbyGuest.ws, { type: 'leave_room' })
  assert.equal(h.state(lobbyHost.ws).room.players.length, 1)
})

test('离线清理：房主离线 15 秒转交，大厅离线 45 秒移除，全员离线 30 分钟回收空房', () => {
  const h = makeHarness()
  const host = h.create('房主')
  const a = h.join(host.code, '甲')
  const b = h.join(host.code, '乙')
  h.close(host.ws)
  h.advance(14_000)
  h.tick()
  assert.equal(h.state(a.ws).room.hostId, host.playerId, '15 秒内不移交')
  h.advance(1_001)
  h.tick()
  assert.equal(h.state(a.ws).room.hostId, a.playerId, '房主离线超时后交给下一位在线玩家')
  assert.equal(h.state(a.ws).room.players.length, 3)

  h.close(a.ws)
  h.close(b.ws)
  h.advance(16_000)
  h.tick()
  // 全员离线：30 分钟内房间仍在等待重连
  assert.ok(h.service.rooms.has(host.code))
  h.advance(30 * 60_000)
  h.tick()
  assert.equal(h.service.rooms.has(host.code), false)
  assert.equal(h.service.stats().rooms, 0)
})

test('大厅中非房主离线超过 45 秒会被移除；房主离开会立即转交', () => {
  const h = makeHarness()
  const host = h.create('房主')
  const a = h.join(host.code, '甲')
  const b = h.join(host.code, '乙')
  h.close(a.ws)
  h.advance(45_001)
  h.tick()
  let st = h.state(host.ws)
  assert.equal(st.room.players.length, 2)
  assert.equal(st.room.players.some((p) => p.id === a.playerId), false)
  h.send(host.ws, { type: 'leave_room' })
  st = h.state(b.ws)
  assert.equal(st.room.players.length, 1)
  assert.equal(st.room.hostId, b.playerId)
  assert.equal(st.you.playerId, b.playerId)
  // 重名检测不应再受已离开玩家影响
  assert.ok(h.join(b.code, '甲').playerId)
})

test('ServiceError 结构与非法入参处理', () => {
  const err = new ServiceError('X', 'hello')
  assert.equal(err.name, 'ServiceError')
  assert.equal(err.code, 'X')
  assert.equal(err.message, 'hello')
  const h = makeHarness()
  const ws = h.open()
  assert.equal(errorOf(h.send(ws, { type: 'join_room', code: 123, nickname: '甲' })).code, 'INVALID_CODE')
  assert.equal(errorOf(h.send(ws, { type: 'join_room', code: 'ABCD', nickname: 99 })).code, 'INVALID_NICKNAME')
  assert.equal(errorOf(h.send(ws, { type: 'game_action', action: 'ready' })).code, 'NOT_IN_ROOM')
  assert.equal(h.service.rooms.size, 0)
})
