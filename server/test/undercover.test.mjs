import test from 'node:test'
import assert from 'node:assert/strict'
import {
  RULES,
  GameError,
  createUndercover,
  markReady,
  speakDone,
  castVote,
  advance,
  viewFor,
  currentSpeaker,
  WORD_PAIRS
} from '../games/undercover.mjs'

const IDS = ['p1', 'p2', 'p3', 'p4', 'p5']
const constantRng = (value = 0.2) => () => value

function startAtDescribe(options = {}) {
  let now = 1000
  const game = createUndercover(IDS.slice(0, 4), { rng: constantRng(0.2), now, ...options })
  for (const id of IDS.slice(0, 4)) markReady(game, id, now)
  assert.equal(game.phase, 'describe')
  return game
}

test('规则元信息与词库完整性', () => {
  assert.equal(RULES.id, 'undercover')
  assert.equal(RULES.minPlayers, 4)
  assert.equal(RULES.maxPlayers, 10)
  assert.ok(WORD_PAIRS.length >= 30, '词库应至少有 30 组词')
  for (const pair of WORD_PAIRS) {
    assert.equal(pair.length, 2)
    assert.ok(pair[0] && pair[1])
    assert.notEqual(pair[0], pair[1], `词库里有重复词：${pair.join('/')}`)
  }
})

test('创建对局：校验人数、去重，并按种子分配身份和词', () => {
  assert.throws(() => createUndercover(['a', 'b', 'c']), /至少需要 4 位玩家/)
  assert.throws(() => createUndercover(Array.from({ length: 11 }, (_, i) => `p${i}`)), /最多 10 位玩家/)
  assert.throws(() => createUndercover(['a', 'a', 'b', 'c']), /重复/)

  const game = createUndercover(['a', 'b', 'c', 'd'], { rng: constantRng(0.2), now: 5000 })
  const pair = WORD_PAIRS[Math.floor(0.2 * WORD_PAIRS.length)]
  assert.equal(game.phase, 'reveal')
  assert.equal(game.deadline, 5000 + RULES.durations.reveal)
  assert.equal(game.spyId, 'a')
  assert.equal(game.civilianWord, pair[0])
  assert.equal(game.spyWord, pair[1])
  assert.equal(game.round, 1)
  assert.equal(game.winner, null)
  assert.deepEqual(game.alive, ['a', 'b', 'c', 'd'])
  assert.deepEqual([...new Set(game.order)].sort(), ['a', 'b', 'c', 'd'])
})

test('准备阶段：重复准备无副作用，全员准备后进入描述阶段', () => {
  let now = 1000
  const game = createUndercover(IDS.slice(0, 4), { rng: constantRng(0.2), now })
  markReady(game, 'p1', now)
  assert.equal(markReady(game, 'p1', now), false)
  assert.equal(game.phase, 'reveal')
  markReady(game, 'p2', now)
  markReady(game, 'p3', now)
  assert.equal(game.phase, 'reveal')
  markReady(game, 'p4', now + 200)
  assert.equal(game.phase, 'describe')
  assert.equal(game.deadline, now + 200 + RULES.durations.speak)
  assert.equal(currentSpeaker(game), game.order[0])
  assert.throws(() => markReady(game, 'p1', now), /现在不是确认身份阶段/)
})

test('视图隔离：未结束时服务端秘密不会泄漏给任何玩家', () => {
  const game = createUndercover(IDS.slice(0, 4), { rng: constantRng(0.2), now: 1000 })
  const spyId = game.spyId
  for (const id of game.ids) {
    const view = viewFor(game, id)
    const text = JSON.stringify(view)
    assert.ok(!text.includes('"spyId"'), '视图不应携带卧底身份字段')
    assert.ok(!('spyId' in view) && !('spyWord' in view) && !('civilianWord' in view))
    assert.ok(!('votes' in view), '视图不应携带完整投票映射')
    if (id === spyId) {
      assert.equal(view.you.role, 'spy')
      assert.equal(view.you.word, game.spyWord)
      assert.ok(!text.includes(game.civilianWord), '卧底视图不应暴露平民词')
    } else {
      assert.equal(view.you.role, 'civilian')
      assert.equal(view.you.word, game.civilianWord)
      assert.ok(!text.includes(game.spyWord), '平民视图不应暴露卧底词')
    }
    assert.equal(view.winner, null)
    assert.equal(view.reveal, null)
  }
  assert.throws(() => viewFor(game, 'outsider'), /你不在本局游戏中/)
})

test('描述阶段：只有当前发言人可以结束发言，一轮结束进入投票', () => {
  const game = startAtDescribe()
  const order = game.order.slice()
  assert.throws(() => speakDone(game, order[1], game.deadline), /还没轮到你发言/)
  for (let i = 0; i < order.length; i++) {
    assert.equal(currentSpeaker(game), order[i])
    assert.equal(speakDone(game, order[i], game.deadline), true)
  }
  assert.equal(game.phase, 'vote')
  assert.equal(currentSpeaker(game), null)
  assert.throws(() => speakDone(game, order[0], game.deadline), /现在不是描述阶段/)
})

test('投票：不能投自己或出局者，改票以最后一票为准', () => {
  const game = startAtDescribe()
  while (game.phase === 'describe') speakDone(game, currentSpeaker(game), game.deadline)
  assert.equal(game.phase, 'vote')
  assert.throws(() => castVote(game, 'p1', 'p1', 100), /不能投自己/)
  assert.throws(() => castVote(game, 'p1', 'ghost', 100), /只能投给/)
  castVote(game, 'p1', 'p2', 100)
  castVote(game, 'p1', 'p3', 100)
  assert.equal(game.votes.p1, 'p3')
  assert.equal(game.phase, 'vote')
  const view = viewFor(game, 'p1')
  assert.deepEqual(view.voted, ['p1'])
  assert.equal(view.you.votedFor, 'p3')
  // 其他人的视图里不能看到 p1 投给了谁
  assert.equal(viewFor(game, 'p2').you.votedFor, null)
  assert.ok(!JSON.stringify(viewFor(game, 'p2')).includes('"votedFor":"p3"'))
  assert.ok(!JSON.stringify(viewFor(game, 'p2')).includes('"votes"'))
})

test('平票：无人出局，展示结果后进入下一轮并轮换先手', () => {
  const game = startAtDescribe()
  const round1Order = game.order.slice()
  while (game.phase === 'describe') speakDone(game, currentSpeaker(game), game.deadline)
  const t = game.deadline
  castVote(game, 'p1', 'p2', t)
  castVote(game, 'p2', 'p1', t)
  castVote(game, 'p3', 'p4', t)
  castVote(game, 'p4', 'p3', t)
  assert.equal(game.phase, 'result')
  assert.equal(game.lastResult.type, 'tie')
  assert.deepEqual(game.lastResult.tied.sort(), ['p1', 'p2', 'p3', 'p4'])
  assert.equal(game.alive.length, 4)
  assert.equal(game.winner, null)
  assert.equal(advance(game, game.deadline - 1), false)
  assert.equal(advance(game, game.deadline + 1), true)
  assert.equal(game.phase, 'describe')
  assert.equal(game.round, 2)
  assert.deepEqual(game.order, [...round1Order.slice(1), round1Order[0]])
  assert.equal(game.votes && Object.keys(game.votes).length, 0)
  assert.equal(game.lastResult, null)
  assert.equal(game.speakerIndex, 0)
})

test('卧底被投出：平民立即锁定胜局，结果展示后揭晓全员身份', () => {
  const game = startAtDescribe()
  while (game.phase === 'describe') speakDone(game, currentSpeaker(game), game.deadline)
  const spyId = game.spyId
  const someCivilian = game.ids.find((id) => id !== spyId)
  const t = game.deadline
  for (const id of game.ids) castVote(game, id, id === spyId ? someCivilian : spyId, t)
  assert.equal(game.phase, 'result')
  assert.equal(game.lastResult.type, 'eliminated')
  assert.equal(game.lastResult.eliminatedId, spyId)
  assert.equal(game.lastResult.eliminatedRole, 'spy')
  assert.equal(game.winner, 'civilian')
  // 结果展示期间仍未正式揭晓
  assert.equal(viewFor(game, 'p2').winner, null)
  assert.equal(viewFor(game, 'p2').reveal, null)
  assert.equal(advance(game, game.deadline), true)
  assert.equal(game.phase, 'over')
  assert.equal(game.deadline, null)
  for (const id of game.ids) {
    const view = viewFor(game, id)
    assert.equal(view.winner, 'civilian')
    assert.equal(view.reveal.length, 4)
    const spyEntry = view.reveal.find((item) => item.id === id)
    assert.equal(spyEntry.role, id === spyId ? 'spy' : 'civilian')
  }
  assert.throws(() => castVote(game, 'p2', 'p3', t), /现在不是投票阶段/)
})

test('卧底撑到人数相等：卧底获胜；出局者不能再投票', () => {
  const game = startAtDescribe()
  while (game.phase === 'describe') speakDone(game, currentSpeaker(game), game.deadline)
  const spyId = game.spyId
  const civilianA = game.ids.find((id) => id !== spyId)
  const civilianB = game.ids.filter((id) => id !== spyId)[1]
  // 第一轮：civilianA 不能投自己，改投 spyId；其余人都投 civilianA，剩 1 卧底 + 2 平民
  for (const id of game.ids) castVote(game, id, id === civilianA ? spyId : civilianA, 10)
  assert.equal(game.lastResult.eliminatedRole, 'civilian')
  assert.equal(game.winner, null)
  advance(game, game.deadline)
  assert.equal(game.phase, 'describe')
  assert.equal(game.round, 2)
  assert.equal(game.alive.length, 3)
  assert.throws(() => castVote(game, civilianA, spyId, 20), /现在不是投票阶段/)
  while (game.phase === 'describe') speakDone(game, currentSpeaker(game), game.deadline)
  assert.ok(!game.order.includes(civilianA), '出局者不应再排在发言顺序中')
  // 第二轮：civilianB 改投 spyId，另外两人投 civilianB，剩 1 卧底 + 1 平民，卧底胜
  for (const id of game.alive.slice()) castVote(game, id, id === civilianB ? spyId : civilianB, 30)
  assert.equal(game.phase, 'result')
  assert.equal(game.winner, 'spy')
  advance(game, game.deadline)
  assert.equal(game.phase, 'over')
  assert.equal(viewFor(game, spyId).winner, 'spy')
  assert.equal(viewFor(game, spyId).you.alive, true)
  assert.equal(viewFor(game, civilianA).you.alive, false)
})

test('超时推进：举手、发言、投票、结果展示都能被时钟驱动', () => {
  let now = 1000
  const game = createUndercover(IDS.slice(0, 4), { rng: constantRng(0.2), now })
  assert.equal(advance(game, game.deadline - 1), false)
  now = game.deadline
  assert.equal(advance(game, now), true)
  assert.equal(game.phase, 'describe')
  const firstSpeaker = currentSpeaker(game)
  now = game.deadline
  assert.equal(advance(game, now), true)
  assert.notEqual(currentSpeaker(game), firstSpeaker)
  // 跳过剩余发言直到进入投票
  let guard = 0
  while (game.phase === 'describe' && guard++ < 10) advance(game, game.deadline)
  assert.equal(game.phase, 'vote')
  now = game.deadline
  assert.equal(advance(game, now), true)
  assert.equal(game.phase, 'result')
  assert.equal(game.lastResult.type, 'tie')
  now = game.deadline
  assert.equal(advance(game, now), true)
  assert.equal(game.phase, 'describe')
  // over 后不再推进
  const over = createUndercover(IDS.slice(0, 4), { rng: constantRng(0.2), now })
  over.phase = 'over'
  over.deadline = null
  assert.equal(advance(over, now + 999999), false)
})

test('GameError 是独立的错误类型', () => {
  const err = new GameError('测试')
  assert.ok(err instanceof Error)
  assert.equal(err.name, 'GameError')
})
