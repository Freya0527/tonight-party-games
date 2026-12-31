import { WORD_PAIRS } from './undercover-words.mjs'

/**
 * 谁是卧底 —— 纯规则模块。
 * 不依赖网络、不依赖房间，只接收玩家 id 与时间戳，方便单测和以后迁移到其他后端。
 *
 * 规则：
 *  - 4~10 人，其中 1 名卧底，其余为平民；
 *  - 每人拿到一个词：平民拿到平民词，卧底拿到意思相近的卧底词；
 *  - 依次用一句话描述自己的词（不能直接说出词语本身）；
 *  - 全部描述完后投票，得票最多的一人出局；
 *  - 平票或无人投票则无人出局，直接进入下一轮；
 *  - 卧底出局：平民胜利；卧底撑到场上只剩 1 名平民（即卧底人数 >= 平民人数）：卧底胜利。
 *
 * 秘密（卧底是谁、两边的词）只保存在服务端；viewFor() 是给单个玩家生成视图的唯一出口。
 */

export const RULES = Object.freeze({
  id: 'undercover',
  name: '谁是卧底',
  minPlayers: 4,
  maxPlayers: 10,
  durations: Object.freeze({
    reveal: 30_000,
    speak: 45_000,
    vote: 60_000,
    result: 6_000
  })
})

const D = RULES.durations

export class GameError extends Error {
  constructor(message) {
    super(message)
    this.name = 'GameError'
  }
}

function shuffle(list, rng) {
  const arr = list.slice()
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

function clone(value) {
  return value === null || value === undefined ? value : JSON.parse(JSON.stringify(value))
}

function roleOf(game, playerId) {
  if (!game.ids.includes(playerId)) throw new GameError('你不在本局游戏中')
  return playerId === game.spyId ? 'spy' : 'civilian'
}

function wordOf(game, role) {
  return role === 'spy' ? game.spyWord : game.civilianWord
}

/**
 * @param {string[]} playerIds 按座位顺序排列的玩家 id
 * @param {{ rng?: () => number, now?: () => number | number, wordPairs?: string[][] }} [options]
 */
export function createUndercover(playerIds, options = {}) {
  const rng = options.rng || Math.random
  const now = typeof options.now === 'function' ? options.now() : (options.now ?? Date.now())
  const wordPairs = options.wordPairs || WORD_PAIRS

  const ids = Array.from(new Set(playerIds || []))
  if (ids.length !== (playerIds || []).length) throw new GameError('玩家列表里有重复的人')
  if (ids.length < RULES.minPlayers) throw new GameError(`至少需要 ${RULES.minPlayers} 位玩家才能开始`)
  if (ids.length > RULES.maxPlayers) throw new GameError(`最多 ${RULES.maxPlayers} 位玩家`)
  if (!Array.isArray(wordPairs) || wordPairs.length === 0) throw new GameError('词库是空的')

  const rawPair = wordPairs[Math.floor(rng() * wordPairs.length)]
  const civilianWord = rng() < 0.5 ? rawPair[0] : rawPair[1]
  const spyWord = civilianWord === rawPair[0] ? rawPair[1] : rawPair[0]
  if (civilianWord === spyWord) throw new GameError('词库中存在两个相同的词')

  const spyId = ids[Math.floor(rng() * ids.length)]

  return {
    id: RULES.id,
    ids,
    spyId,
    civilianWord,
    spyWord,
    phase: 'reveal',
    round: 1,
    alive: ids.slice(),
    order: shuffle(ids, rng),
    speakerIndex: 0,
    ready: [],
    votes: {},
    deadline: now + D.reveal,
    lastResult: null,
    winner: null,
    reveal: null
  }
}

export function currentSpeaker(game) {
  if (game.phase !== 'describe') return null
  return game.order[game.speakerIndex] ?? null
}

function beginDescribe(game, now) {
  game.phase = 'describe'
  game.ready = []
  game.votes = {}
  game.speakerIndex = 0
  game.lastResult = null
  game.deadline = now + D.speak
}

function beginVote(game, now) {
  game.phase = 'vote'
  game.votes = {}
  game.deadline = now + D.vote
}

function nextRound(game, now) {
  game.round += 1
  const aliveOrder = game.order.filter((id) => game.alive.includes(id))
  // 每轮换一个人先发言，避免总是同一个人开头
  const rotated = aliveOrder.length > 1 ? [...aliveOrder.slice(1), aliveOrder[0]] : aliveOrder
  game.order = rotated
  game.phase = 'describe'
  game.speakerIndex = 0
  game.ready = []
  game.votes = {}
  game.lastResult = null
  game.deadline = now + D.speak
}

function advanceSpeaker(game, now) {
  game.speakerIndex += 1
  if (game.speakerIndex >= game.order.length) {
    game.speakerIndex = 0
    beginVote(game, now)
  } else {
    game.deadline = now + D.speak
  }
}

function finishGame(game) {
  game.phase = 'over'
  game.deadline = null
  game.reveal = game.ids.map((id) => {
    const role = roleOf(game, id)
    return { id, role, word: wordOf(game, role) }
  })
}

function tallyVotes(game, now) {
  const voteCounts = {}
  for (const id of game.alive) voteCounts[id] = 0
  for (const targetId of Object.values(game.votes)) {
    if (targetId in voteCounts) voteCounts[targetId] += 1
  }

  let maxVotes = 0
  for (const id of game.alive) maxVotes = Math.max(maxVotes, voteCounts[id])
  const leaders = maxVotes > 0 ? game.alive.filter((id) => voteCounts[id] === maxVotes) : []

  if (leaders.length !== 1) {
    // 平票，或没人投票：本轮无人出局
    game.lastResult = {
      type: 'tie',
      round: game.round,
      voteCounts,
      tied: leaders
    }
    game.phase = 'result'
    game.deadline = now + D.result
    return
  }

  const eliminatedId = leaders[0]
  const eliminatedRole = roleOf(game, eliminatedId)
  game.alive = game.alive.filter((id) => id !== eliminatedId)
  game.lastResult = {
    type: 'eliminated',
    round: game.round,
    eliminatedId,
    eliminatedRole,
    voteCounts
  }

  const spiesAlive = game.alive.filter((id) => roleOf(game, id) === 'spy').length
  const civiliansAlive = game.alive.length - spiesAlive
  if (spiesAlive === 0) {
    game.winner = 'civilian'
  } else if (spiesAlive >= civiliansAlive) {
    game.winner = 'spy'
  }
  // 即使已经分出胜负，也先展示 6 秒投票结果，再进入揭晓页
  game.phase = 'result'
  game.deadline = now + D.result
}

/** 玩家点「我记住了」 */
export function markReady(game, playerId, now = Date.now()) {
  if (game.phase !== 'reveal') throw new GameError('现在不是确认身份阶段')
  if (!game.alive.includes(playerId)) throw new GameError('你不在本局游戏中')
  if (game.ready.includes(playerId)) return false
  game.ready.push(playerId)
  if (game.ready.length >= game.alive.length) {
    beginDescribe(game, now)
  }
  return true
}

/** 当前发言的玩家点「我说完了」 */
export function speakDone(game, playerId, now = Date.now()) {
  if (game.phase !== 'describe') throw new GameError('现在不是描述阶段')
  if (playerId !== currentSpeaker(game)) throw new GameError('还没轮到你发言')
  advanceSpeaker(game, now)
  return true
}

/** 投票；在所有人投完之前可以改票 */
export function castVote(game, voterId, targetId, now = Date.now()) {
  if (game.phase !== 'vote') throw new GameError('现在不是投票阶段')
  if (!game.alive.includes(voterId)) throw new GameError('你已经出局，不能投票')
  if (!game.alive.includes(targetId)) throw new GameError('只能投给场上还在的玩家')
  if (voterId === targetId) throw new GameError('不能投自己哦')
  game.votes[voterId] = targetId
  if (Object.keys(game.votes).length >= game.alive.length) {
    tallyVotes(game, now)
  }
  return true
}

/**
 * 服务端定时器调用：当前阶段到时间了就自动推进。
 * @returns {boolean} 是否发生了状态变化
 */
export function advance(game, now = Date.now()) {
  if (!game.deadline || now < game.deadline) return false
  if (game.phase === 'reveal') {
    beginDescribe(game, now)
    return true
  }
  if (game.phase === 'describe') {
    advanceSpeaker(game, now)
    return true
  }
  if (game.phase === 'vote') {
    tallyVotes(game, now)
    return true
  }
  if (game.phase === 'result') {
    if (game.winner) {
      finishGame(game)
    } else {
      nextRound(game, now)
    }
    return true
  }
  return false
}

/**
 * 给单个玩家生成视图。秘密信息只出现在该玩家自己的 you 字段中；
 * 其他玩家的身份、词语、投票对象都不会下发。游戏结束后通过 reveal 公开。
 */
export function viewFor(game, playerId) {
  const role = roleOf(game, playerId)
  const isOver = game.phase === 'over'
  return {
    id: RULES.id,
    phase: game.phase,
    round: game.round,
    alive: game.alive.slice(),
    order: game.order.slice(),
    speakerId: currentSpeaker(game),
    ready: game.ready.slice(),
    voted: Object.keys(game.votes),
    deadline: game.deadline,
    lastResult: clone(game.lastResult),
    winner: isOver ? game.winner : null,
    reveal: isOver ? clone(game.reveal) : null,
    you: {
      role,
      word: wordOf(game, role),
      alive: game.alive.includes(playerId),
      ready: game.ready.includes(playerId),
      votedFor: game.votes[playerId] ?? null
    }
  }
}

export { WORD_PAIRS }
