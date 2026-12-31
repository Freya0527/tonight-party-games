<template>
  <view class="screen room-screen">
    <view class="bg-decor">
      <view class="blob b1"></view>
      <view class="blob b2"></view>
      <view class="blob b3"></view>
    </view>

    <view class="screen-inner">
      <view class="topbar room-top">
        <view class="icon-btn" @click="onExitClick">✕</view>
        <view class="topbar-title">{{ room ? (room.status === 'playing' ? '谁是卧底' : '房间大厅') : '谁是卧底' }}</view>
        <view v-if="room" class="pill code-pill" @click="copyCode">#{{ room.code }}</view>
        <view v-else class="icon-btn placeholder">✕</view>
      </view>

      <view v-if="room && !store.connected" class="conn-banner">
        <view class="conn-dot"></view>
        网络断开，正在重连…你的席位会为你保留
      </view>

      <!-- 没有房间：加载中或房间失效 -->
      <view v-if="!room" class="center-state fade-up">
        <template v-if="lostReason">
          <view class="state-emoji">🚪</view>
          <view class="state-title">房间不在这里了</view>
          <view class="state-desc">{{ lostReason }}</view>
          <button class="btn btn-primary state-btn" @click="goHome">回到首页</button>
        </template>
        <template v-else>
          <view class="state-spinner"></view>
          <view class="state-title">正在进入房间…</view>
          <view class="state-desc">{{ slow ? '网络有点慢，还在努力连接…' : '马上就好，别走开' }}</view>
          <button v-if="slow" class="btn btn-ghost state-btn" @click="goHome">回到首页</button>
        </template>
      </view>

      <!-- ============ 大厅 ============ -->
      <view v-else-if="room.status === 'lobby'" class="lobby fade-up">
        <view class="room-code-card" @click="copyCode">
          <view class="rcc-glow"></view>
          <view class="rcc-top">
            <view class="rcc-label"><view class="rcc-live-dot"></view>房间号 · 点击复制</view>
            <view class="rcc-copy">复制房号</view>
          </view>
          <view class="code-row">
            <view v-for="(ch, i) in codeChars" :key="i" class="code-char">{{ ch }}</view>
          </view>
          <view class="rcc-tip">把房间号告诉朋友，输入 4 位房号就能进来</view>
        </view>

        <view class="lobby-head">
          <view>
            <view class="lobby-section-title">
              房间里的人
              <text class="lobby-count">{{ onlineCount }}/{{ maxPlayers }}</text>
            </view>
            <view class="lobby-section-sub">最少 {{ minPlayers }} 位在线玩家就能开始</view>
          </view>
          <view class="pill pill-violet">🕵️ 谁是卧底</view>
        </view>

        <view class="players-grid">
          <view
            v-for="p in players"
            :key="p.id"
            class="player-card"
            :class="{ me: p.id === store.playerId, offline: !p.online }"
          >
            <view class="avatar" :style="{ backgroundColor: avatarBg(p.id) }">{{ p.avatar }}</view>
            <view class="player-info">
              <view class="player-name">
                {{ p.nickname }}
                <text v-if="p.id === store.playerId" class="you-mini">你</text>
              </view>
              <view class="player-tag">
                <text v-if="p.id === room.hostId" class="host-text">👑 房主</text>
                <text v-else class="muted-mini">玩家</text>
                <text v-if="!p.online" class="offline-text"> · 掉线中</text>
              </view>
            </view>
          </view>
          <view v-if="players.length < maxPlayers" class="player-card empty" @click="copyCode">
            <view class="avatar empty-avatar">＋</view>
            <view class="player-info">
              <view class="player-name muted">还差一位朋友</view>
              <view class="player-tag">点击复制房号去叫人</view>
            </view>
          </view>
        </view>

        <view class="rules-card card">
          <view class="rules-head">
            <view class="rules-title">开局前，先说好规则</view>
            <view class="pill pill-coral">1 名卧底</view>
          </view>
          <view class="rule-item">
            <view class="rule-num">01</view>
            <view class="rule-text">4–10 人开局，1 名卧底拿到的词和大家略有不同，其余都是平民。</view>
          </view>
          <view class="rule-item">
            <view class="rule-num">02</view>
            <view class="rule-text">按顺序用一句话描述自己的词，不能直接说出词本身。</view>
          </view>
          <view class="rule-item">
            <view class="rule-num">03</view>
            <view class="rule-text">每轮投票淘汰一人；卧底出局平民赢，卧底撑到人数不少于平民则卧底赢。</view>
          </view>
        </view>

        <view class="lobby-actions">
          <template v-if="isHost">
            <button class="btn start-btn" :class="canStart ? 'btn-primary' : 'btn-ghost'" :disabled="!canStart" @click="handleStart">
              {{ startLabel }}
            </button>
            <view class="action-hint">
              {{ startHint }}
            </view>
          </template>
          <view v-else class="waiting-host">
            <view class="waiting-title">等房主 {{ hostName }} 开始游戏</view>
            <view class="waiting-sub">{{ missing > 0 ? '还差 ' + missing + ' 人，快把房号发给朋友' : '人齐了，马上就能发身份卡' }}</view>
            <view class="waiting-dots"><view class="wd"></view><view class="wd"></view><view class="wd"></view></view>
          </view>
          <view class="leave-link" @click="confirmLeave">退出房间</view>
        </view>
      </view>

      <!-- ============ 对局 ============ -->
      <view v-else class="game">
        <view v-if="!game" class="center-state">
          <view class="state-spinner"></view>
          <view class="state-title">正在发身份卡…</view>
          <view class="state-desc">马上就好，别走开</view>
        </view>

        <template v-else>
          <view class="game-status">
            <view class="round-pill"><view class="status-dot"></view>第 {{ game.round }} 轮</view>
            <view class="phase-name">{{ phaseLabel }}</view>
            <view v-if="game.deadline" class="timer-chip" :class="{ urgent: secondsLeft <= 5 }">
              <text class="timer-ico">◷</text>
              <text>{{ secondsLeft }}s</text>
            </view>
            <view v-else class="timer-chip done">已完成</view>
          </view>

          <!-- 描述 / 投票 / 结果阶段：随身身份条 -->
          <view
            v-if="showRoleBar && you"
            class="my-role-bar fade-up"
          >
            <view class="my-role-left">
              <view class="role-badge" :class="you.role">{{ you.role === 'spy' ? '🕶️ 卧底' : '🛡️ 平民' }}</view>
              <view class="my-alive" :class="{ out: !you.alive }">{{ you.alive ? '存活' : '已出局' }}</view>
            </view>
            <view class="my-word-chip" @click="toggleWord">
              <text>{{ hideWord ? '我的词 · ••••' : '我的词 · ' + you.word }}</text>
              <text class="eye-ico">{{ hideWord ? '👁️' : '🙈' }}</text>
            </view>
          </view>

          <!-- ---------- 看词阶段 ---------- -->
          <view v-if="phase === 'reveal'" class="reveal fade-up">
            <view class="phase-intro">
              <view class="phase-intro-title">悄悄看，别被旁边的人瞄到</view>
              <view class="phase-intro-sub">记住你的词，接下来要轮流描述它</view>
            </view>

            <view
              class="role-card"
              :class="[you.role, { concealed: hideWord }]"
              @click="toggleWord"
            >
              <view class="role-ring r1"></view>
              <view class="role-ring r2"></view>
              <view class="role-top">
                <view class="role-kicker">你的身份</view>
                <view class="role-eye">{{ hideWord ? '点一下显示' : '点一下藏起来' }}</view>
              </view>
              <view class="role-main">
                <view class="role-icon">{{ you.role === 'spy' ? '🕶️' : '🛡️' }}</view>
                <view class="role-name">{{ you.role === 'spy' ? '卧底' : '平民' }}</view>
              </view>
              <view class="role-hint">
                {{ you.role === 'spy' ? '你的词和别人有一点点不一样，别被带偏了' : '你的词和大家一样，揪出和你不一样的人' }}
              </view>
              <view class="word-reveal-box">
                <template v-if="hideWord">
                  <view class="word-mask">
                    <view class="word-mask-eye">👁️</view>
                    <view>点击卡片，查看你的词语</view>
                  </view>
                </template>
                <template v-else>
                  <view class="word-label">你的词是</view>
                  <view class="word-big">{{ you.word }}</view>
                </template>
              </view>
              <view class="role-foot">
                {{ you.role === 'spy' ? '演技要在线，描述别太离谱' : '描述时留个心眼，卧底可能就在旁边' }}
              </view>
            </view>

            <view class="ready-section">
              <view class="ready-dots">
                <view
                  v-for="pid in game.alive"
                  :key="pid"
                  class="ready-avatar"
                  :class="{ ready: game.ready.includes(pid) }"
                  :style="{ backgroundColor: avatarBg(pid) }"
                >
                  {{ playerById(pid).avatar }}
                  <view v-if="game.ready.includes(pid)" class="ready-check">✓</view>
                </view>
              </view>
              <view class="ready-count">{{ readyCount }}/{{ game.alive.length }} 已记住</view>
            </view>

            <button
              class="btn"
              :class="you.ready ? 'btn-ghost' : 'btn-primary'"
              :disabled="you.ready || !store.connected"
              @click="act('ready')"
            >
              {{ you.ready ? '已记住，等其他人…' : '我记住了' }}
            </button>
            <view class="phase-foot-tip">所有人点“我记住了”或倒计时结束，自动进入描述阶段</view>
          </view>

          <!-- ---------- 描述阶段 ---------- -->
          <view v-else-if="phase === 'describe'" class="describe fade-up">
            <view class="phase-intro">
              <view class="phase-intro-title">用一句话描述你的词</view>
              <view class="phase-intro-sub">不能直接说出词本身，也不能重复别人说过的描述</view>
            </view>

            <view class="speaker-card card" :class="{ mine: isMyTurn }">
              <view class="speaker-kicker">
                <view class="kicker-dot" :class="{ pulse: !isMyTurn }"></view>
                {{ isMyTurn ? '轮到你了' : '正在发言' }}
              </view>
              <view class="speaker-avatar" :style="{ backgroundColor: avatarBg(game.speakerId) }">
                {{ speaker.avatar }}
              </view>
              <view class="speaker-name">
                {{ speaker.nickname }}
                <text v-if="isMyTurn" class="you-tag">你</text>
              </view>
              <view v-if="!speaker.online" class="speaker-offline">掉线中 · 倒计时结束会自动跳过</view>
              <template v-if="isMyTurn">
                <view class="speaker-tip">别紧张，一句话就行<br />比如：“一种家里常见的东西”</view>
                <button class="btn btn-primary speaker-btn" :disabled="!store.connected" @click="act('speak_done')">
                  我说完了，下一位 →
                </button>
              </template>
              <view v-else-if="speaker.online" class="thinking">
                <view class="thinking-dot"></view>
                <view class="thinking-dot"></view>
                <view class="thinking-dot"></view>
                <text class="thinking-text">正在组织语言…</text>
              </view>
            </view>

            <view class="order-card card">
              <view class="order-head">
                <view class="order-title">本轮发言顺序</view>
                <view class="order-sub"><view class="order-current-dot"></view>当前发言</view>
              </view>
              <view class="order-list">
                <view
                  v-for="(pid, idx) in game.order"
                  :key="pid"
                  class="order-person"
                  :class="{ active: pid === game.speakerId, passed: idx < speakerIndex }"
                >
                  <view class="order-avatar" :style="{ backgroundColor: avatarBg(pid) }">
                    {{ playerById(pid).avatar }}
                    <view v-if="idx < speakerIndex" class="order-done">✓</view>
                  </view>
                  <view class="order-name">
                    {{ playerById(pid).nickname }}
                    <text v-if="pid === store.playerId" class="order-you">你</text>
                  </view>
                  <view class="order-state">
                    {{ pid === game.speakerId ? '发言中' : idx < speakerIndex ? '已发言' : '等待' }}
                  </view>
                </view>
              </view>
            </view>
            <view class="phase-foot-tip">描述越快，游戏越刺激。超时会自动轮到下一位。</view>
          </view>

          <!-- ---------- 投票阶段 ---------- -->
          <view v-else-if="phase === 'vote'" class="vote fade-up">
            <view class="phase-intro">
              <view class="phase-intro-title">谁是卧底？投他一票</view>
              <view class="phase-intro-sub">点击头像选择，所有人投完自动开票；可改票，未投票视为弃权</view>
            </view>

            <view class="vote-progress-row">
              <view class="vote-progress-label">
                <text class="vote-strong">{{ game.voted.length }}</text> / {{ game.alive.length }} 已投票
              </view>
              <view class="vote-mini-avatars">
                <view
                  v-for="pid in game.alive"
                  :key="pid"
                  class="vote-mini"
                  :class="{ voted: game.voted.includes(pid) }"
                  :style="{ backgroundColor: avatarBg(pid) }"
                >
                  {{ playerById(pid).avatar }}
                </view>
              </view>
            </view>

            <view v-if="!you.alive" class="spectator-banner">
              你已出局，本轮只能旁观。看看谁能把卧底投出去～
            </view>

            <view class="candidate-grid">
              <view
                v-for="pid in candidates"
                :key="pid"
                class="candidate-card"
                :class="{ selected: selectedTarget === pid, voted: you.votedFor === pid, disabled: !you.alive }"
                @click="chooseTarget(pid)"
              >
                <view class="candidate-check" :class="{ show: selectedTarget === pid }">✓</view>
                <view class="candidate-avatar" :style="{ backgroundColor: avatarBg(pid) }">{{ playerById(pid).avatar }}</view>
                <view class="candidate-name">{{ playerById(pid).nickname }}</view>
                <view v-if="you.votedFor === pid" class="candidate-myvote">你投的</view>
                <view v-else-if="game.voted.includes(pid)" class="candidate-done">已投票</view>
              </view>
            </view>
            <view v-if="candidates.length === 0" class="empty-candidates">场上没有其他可投的玩家了</view>

            <view class="vote-actions">
              <button
                v-if="you.alive"
                class="btn"
                :class="canSubmitVote ? (you.votedFor ? 'btn-coral' : 'btn-primary') : 'btn-ghost'"
                :disabled="!canSubmitVote"
                @click="submitVote"
              >
                {{ voteButtonLabel }}
              </button>
              <view v-if="you.votedFor" class="voted-tip">
                已投给 <text class="voted-name">{{ playerById(you.votedFor).nickname }}</text>，点击其他头像可以改票
              </view>
              <view v-if="!you.alive" class="voted-tip">出局玩家不能投票，等其他人做决定吧</view>
            </view>
            <view class="phase-foot-tip">票数最多者出局；平票则无人出局，进入下一轮。</view>
          </view>

          <!-- ---------- 投票结果 ---------- -->
          <view v-else-if="phase === 'result' && game.lastResult" class="result fade-up">
            <view v-if="game.lastResult.type === 'tie'" class="result-banner tie">
              <view class="result-emoji">🤝</view>
              <view class="result-title">{{ game.lastResult.tied && game.lastResult.tied.length ? '平票了！' : '本轮没人投票' }}</view>
              <view class="result-sub">
                {{ game.lastResult.tied && game.lastResult.tied.length ? '本轮无人出局，大家再找找感觉，进入下一轮' : '大家都选择了弃权，本轮无人出局，进入下一轮' }}
              </view>
            </view>
            <view v-else class="result-banner" :class="game.lastResult.eliminatedRole === 'spy' ? 'good' : 'bad'">
              <view class="result-emoji">{{ game.lastResult.eliminatedRole === 'spy' ? '🎯' : '💔' }}</view>
              <view class="result-title">{{ playerById(game.lastResult.eliminatedId).nickname }} 出局</view>
              <view class="result-role">
                身份是
                <text class="result-role-text" :class="game.lastResult.eliminatedRole">{{ game.lastResult.eliminatedRole === 'spy' ? '卧底' : '平民' }}</text>
              </view>
              <view class="result-sub">
                {{ game.lastResult.eliminatedRole === 'spy' ? '漂亮！卧底被大家揪出来了' : '哎呀，投错了好人…真正的卧底还在场上' }}
              </view>
            </view>

            <view class="votes-card card">
              <view class="votes-title">本轮票数明细</view>
              <view v-for="row in resultRows" :key="row.id" class="vote-row" :class="{ out: row.id === game.lastResult.eliminatedId }">
                <view class="vote-avatar" :style="{ backgroundColor: avatarBg(row.id) }">{{ row.avatar }}</view>
                <view class="vote-name">
                  {{ row.nickname }}
                  <text v-if="row.id === game.lastResult.eliminatedId" class="elim-tag">出局</text>
                </view>
                <view class="vote-bar">
                  <view class="vote-bar-fill" :class="{ top: row.votes === maxVotes && maxVotes > 0 }" :style="{ width: barWidth(row.votes) }"></view>
                </view>
                <view class="vote-num">{{ row.votes }} 票</view>
              </view>
            </view>
            <view class="result-auto">
              <view class="auto-dot"></view>
              {{ secondsLeft }} 秒后自动继续，不用操作
            </view>
          </view>

          <!-- ---------- 结算 ---------- -->
          <view v-else-if="phase === 'over'" class="over fade-up">
            <view class="over-banner" :class="{ won: youWon, lost: !youWon }">
              <view class="over-glow"></view>
              <view class="over-kicker">{{ youWon ? '🎉 这局你赢了' : '💫 这局惜败' }}</view>
              <view class="over-icon">{{ game.winner === 'spy' ? '🕶️' : '🔍' }}</view>
              <view class="over-title">{{ game.winner === 'spy' ? '卧底获胜！' : '平民获胜！' }}</view>
              <view class="over-sub">
                {{ game.winner === 'spy' ? '卧底把所有人都骗过去了，演技封神。' : '卧底被成功找出，大家的眼睛是雪亮的。' }}
              </view>
            </view>

            <view class="reveal-card card">
              <view class="reveal-card-head">
                <view class="reveal-card-title">全员身份揭晓</view>
                <view class="pill" :class="game.winner === 'spy' ? 'pill-coral' : 'pill-lime'">{{ game.winner === 'spy' ? '卧底胜' : '平民胜' }}</view>
              </view>
              <view class="word-pair">
                <view class="word-pair-item">
                  <view class="wp-label">平民词</view>
                  <view class="wp-word">{{ civilianWord }}</view>
                </view>
                <view class="wp-vs">VS</view>
                <view class="word-pair-item spy">
                  <view class="wp-label">卧底词</view>
                  <view class="wp-word">{{ spyWord }}</view>
                </view>
              </view>
              <view class="reveal-list">
                <view v-for="row in revealRows" :key="row.id" class="reveal-row" :class="{ spy: row.role === 'spy' }">
                  <view class="reveal-avatar" :style="{ backgroundColor: avatarBg(row.id) }">{{ row.avatar }}</view>
                  <view class="reveal-info">
                    <view class="reveal-name">
                      {{ row.nickname }}
                      <text v-if="row.id === store.playerId" class="you-tag">你</text>
                    </view>
                    <view class="reveal-word">词：{{ row.word }}</view>
                  </view>
                  <view class="reveal-role" :class="row.role">{{ row.role === 'spy' ? '🕶️ 卧底' : '🛡️ 平民' }}</view>
                </view>
              </view>
            </view>

            <template v-if="isHost">
              <view class="over-actions">
                <button class="btn btn-primary" :disabled="!store.connected || !canRestart" @click="act('restart')">再来一局</button>
                <button class="btn btn-ghost" :disabled="!store.connected" @click="act('back_to_lobby')">回到大厅</button>
                <view class="over-host-tip">
                  {{ canRestart ? '重开会保留在线玩家，已离线的人会被移出' : '至少需要 ' + minPlayers + ' 位在线玩家才能再来一局' }}
                </view>
              </view>
            </template>
            <view v-else class="waiting-host over-waiting">
              <view class="waiting-title">等房主 {{ hostName }} 开下一局</view>
              <view class="waiting-sub">房主可以选择「再来一局」或「回到大厅」</view>
              <view class="waiting-dots"><view class="wd"></view><view class="wd"></view><view class="wd"></view></view>
            </view>
            <view class="leave-link" @click="confirmLeave">离开房间</view>
          </view>
        </template>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { onLoad, onShow, onUnload } from '@dcloudio/uni-app'
import {
  store,
  connect,
  sendAction,
  startGame,
  leaveRoom,
  clearRejoinFailed
} from '../../core/socket.js'

const AVATAR_COLORS = ['#7c3aed', '#e2553d', '#0f766e', '#b45309', '#be185d', '#1d4ed8', '#4d7c0f', '#9333ea', '#c2410c', '#0e7490']

const room = computed(() => store.room)
const game = computed(() => (store.room && store.room.status === 'playing' ? store.game : null))
const players = computed(() => (room.value ? room.value.players : []))
const codeChars = computed(() => (room.value ? room.value.code.split('') : []))
const onlineCount = computed(() => players.value.filter((p) => p.online).length)
const minPlayers = computed(() => (room.value ? room.value.minPlayers : 4))
const maxPlayers = computed(() => (room.value ? room.value.maxPlayers : 10))
const missing = computed(() => Math.max(0, minPlayers.value - onlineCount.value))
const isHost = computed(() => !!room.value && room.value.hostId === store.playerId)
const hostName = computed(() => playerById(room.value && room.value.hostId).nickname)
const canStart = computed(
  () =>
    isHost.value &&
    store.connected &&
    onlineCount.value >= minPlayers.value &&
    players.value.length <= maxPlayers.value
)
const startLabel = computed(() => {
  if (onlineCount.value < minPlayers.value) return `还差 ${minPlayers.value - onlineCount.value} 人就能开局`
  return '人齐了，开始游戏！'
})
const startHint = computed(() => {
  if (!store.connected) return '网络恢复后才能开始哦'
  if (onlineCount.value < minPlayers.value) return `至少 ${minPlayers.value} 位在线玩家，先催催朋友吧`
  return '点了就发身份卡，悄悄看词别露馅'
})

const you = computed(() => game.value && game.value.you ? game.value.you : null)
const phase = computed(() => (game.value ? game.value.phase : ''))
const showRoleBar = computed(() => ['describe', 'vote', 'result'].includes(phase.value))
const phaseLabelMap = {
  reveal: '看词阶段',
  describe: '描述阶段',
  vote: '投票阶段',
  result: '结果公布',
  over: '身份揭晓'
}
const phaseLabel = computed(() => phaseLabelMap[phase.value] || '')

const hideWord = ref(true)
const selectedTarget = ref(null)
const nowTick = ref(Date.now())
const lostReason = ref('')
const slow = ref(false)
let tickTimer = null
let slowTimer = null
let actionGuard = 0

watch(
  () => store.rejoinFailed,
  (msg) => {
    if (msg) {
      lostReason.value = msg
      clearRejoinFailed()
    }
  },
  { immediate: true }
)

watch(
  () => store.room,
  (r) => {
    if (r) {
      lostReason.value = ''
      slow.value = false
    }
  }
)

watch(
  () => (game.value ? game.value.phase : ''),
  (p) => {
    hideWord.value = p !== 'reveal'
    selectedTarget.value = game.value && game.value.you ? game.value.you.votedFor || null : null
  },
  { immediate: true }
)

watch(
  () => (game.value && game.value.you ? game.value.you.votedFor : null),
  (target) => {
    if (game.value && game.value.phase === 'vote') selectedTarget.value = target || null
  }
)

onLoad(() => {
  if (store.room) {
    if (!store.connected) connect()
  } else if (store.savedCode) {
    connect()
  } else if (!lostReason.value) {
    lostReason.value = '房间链接已失效，请让房主重新发你房号，或者回首页重新创建 / 加入。'
  }
  slowTimer = setTimeout(() => {
    if (!store.room && !lostReason.value) slow.value = true
  }, 7000)
  tickTimer = setInterval(() => {
    nowTick.value = Date.now()
  }, 250)
})

onShow(() => {
  if (store.savedCode && !store.connected && !store.room) connect()
})

onUnload(() => {
  if (tickTimer) clearInterval(tickTimer)
  if (slowTimer) clearTimeout(slowTimer)
})

function avatarBg(playerId) {
  const idx = players.value.findIndex((p) => p.id === playerId)
  return AVATAR_COLORS[(idx < 0 ? 0 : idx) % AVATAR_COLORS.length]
}

function playerById(id) {
  if (!id) return { id: '', nickname: '房主', avatar: '👤', online: true }
  const p = players.value.find((item) => item.id === id)
  return p || { id, nickname: '已离开的玩家', avatar: '👤', online: false }
}

const speaker = computed(() => playerById(game.value ? game.value.speakerId : ''))
const isMyTurn = computed(() => !!game.value && !!store.playerId && game.value.speakerId === store.playerId)
const speakerIndex = computed(() => (game.value ? game.value.order.indexOf(game.value.speakerId) : -1))
const readyCount = computed(() => (game.value ? game.value.ready.length : 0))

const secondsLeft = computed(() => {
  if (!game.value || !game.value.deadline) return 0
  const leftMs = game.value.deadline - (nowTick.value + store.serverOffset)
  return Math.max(0, Math.ceil(leftMs / 1000))
})

const candidates = computed(() => {
  if (!game.value) return []
  return game.value.alive.filter((id) => id !== store.playerId)
})
const canSubmitVote = computed(() => {
  if (!game.value || phase.value !== 'vote' || !you.value || !you.value.alive || !store.connected) return false
  const target = selectedTarget.value
  if (!target || target === store.playerId) return false
  if (!game.value.alive.includes(target)) return false
  return target !== (you.value.votedFor || null)
})
const voteButtonLabel = computed(() => {
  if (!you.value) return ''
  const target = selectedTarget.value
  if (!you.value.alive) return '你已出局，本轮旁观'
  if (!target) return '请选择一名玩家'
  const targetName = playerById(target).nickname
  if (you.value.votedFor === target) return `已投给 ${targetName}`
  if (you.value.votedFor) return `改投给 ${targetName}`
  return `确认投给 ${targetName}`
})

const lastResult = computed(() => (game.value ? game.value.lastResult : null))
const resultRows = computed(() => {
  if (!lastResult.value || !lastResult.value.voteCounts) return []
  return Object.keys(lastResult.value.voteCounts)
    .map((id) => {
      const p = playerById(id)
      return { id, nickname: p.nickname, avatar: p.avatar, votes: Number(lastResult.value.voteCounts[id]) || 0 }
    })
    .sort((a, b) => b.votes - a.votes)
})
const maxVotes = computed(() => resultRows.value.reduce((max, row) => Math.max(max, row.votes), 0))

function barWidth(votes) {
  if (!maxVotes.value || !votes) return '0%'
  return `${Math.max(12, Math.round((votes / maxVotes.value) * 100))}%`
}

const revealRows = computed(() => {
  if (!game.value || !game.value.reveal) return []
  return game.value.reveal.map((row) => {
    const p = playerById(row.id)
    return { id: row.id, nickname: p.nickname, avatar: p.avatar, role: row.role, word: row.word }
  })
})
const civilianWord = computed(() => {
  const row = game.value && game.value.reveal ? game.value.reveal.find((r) => r.role === 'civilian') : null
  return row ? row.word : ''
})
const spyWord = computed(() => {
  const row = game.value && game.value.reveal ? game.value.reveal.find((r) => r.role === 'spy') : null
  return row ? row.word : ''
})
const youWon = computed(() => {
  if (!game.value || !you.value) return false
  return (game.value.winner === 'spy') === (you.value.role === 'spy')
})
const canRestart = computed(() => onlineCount.value >= minPlayers.value)

function toggleWord() {
  hideWord.value = !hideWord.value
}

function act(action, payload) {
  const guarded = ['ready', 'speak_done', 'restart', 'back_to_lobby']
  const now = Date.now()
  if (guarded.includes(action)) {
    if (now - actionGuard < 500) return
    actionGuard = now
  }
  sendAction(action, payload)
}

function copyCode() {
  if (!room.value) return
  const code = room.value.code
  uni.setClipboardData({
    data: code,
    success: () => uni.showToast({ title: `房号已复制：${code}`, icon: 'none' }),
    fail: () => uni.showToast({ title: `复制失败，请记下房号：${code}`, icon: 'none', duration: 2500 })
  })
}

function handleStart() {
  if (!canStart.value) {
    if (!store.connected) uni.showToast({ title: '网络断开，正在重连…', icon: 'none' })
    else if (onlineCount.value < minPlayers.value) {
      uni.showToast({ title: `至少需要 ${minPlayers.value} 位在线玩家`, icon: 'none' })
    }
    return
  }
  startGame('undercover')
  uni.showToast({ title: '正在发身份卡…', icon: 'none', duration: 1200 })
}

function chooseTarget(pid) {
  if (!you.value || phase.value !== 'vote') return
  if (!you.value.alive) {
    uni.showToast({ title: '你已出局，本轮只能旁观', icon: 'none' })
    return
  }
  if (!store.connected) {
    uni.showToast({ title: '网络断开，正在重连…', icon: 'none' })
    return
  }
  if (pid === store.playerId) return
  selectedTarget.value = pid
}

function submitVote() {
  if (!canSubmitVote.value) return
  act('vote', { targetId: selectedTarget.value })
}

function onExitClick() {
  if (room.value) confirmLeave()
  else goHome()
}

function confirmLeave() {
  const playing = room.value && room.value.status === 'playing'
  uni.showModal({
    title: '离开房间？',
    content: playing
      ? '对局还在进行中。离开后其他人需要等你超时才能继续；确定退出吗？'
      : '离开后房主会自动转给其他人；如果房间没人了会自动解散。',
    confirmText: '离开',
    cancelText: '再玩会儿',
    confirmColor: '#ff7a59',
    success: (res) => {
      if (res.confirm) doLeave()
    }
  })
}

function doLeave() {
  leaveRoom()
  uni.reLaunch({ url: '/pages/index/index' })
}

function goHome() {
  leaveRoom()
  uni.reLaunch({ url: '/pages/index/index' })
}
</script>

<style scoped>
.room-screen {
  padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 34px);
}

.room-top .topbar-title {
  flex: 1;
  text-align: center;
  padding: 0 8px;
}

.code-pill {
  background: rgba(217, 255, 106, 0.12);
  color: var(--lime);
  border: 1px solid rgba(217, 255, 106, 0.24);
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
  letter-spacing: 1px;
  cursor: pointer;
}

.conn-banner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-bottom: 12px;
  padding: 9px 12px;
  border-radius: 13px;
  background: rgba(255, 200, 87, 0.12);
  border: 1px solid rgba(255, 200, 87, 0.25);
  color: #ffd98a;
  font-size: 12px;
  line-height: 1.4;
}

.conn-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--amber);
  animation: pulseSoft 1s ease infinite;
}

/* ---------- 空状态 ---------- */
.center-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  min-height: 62vh;
  padding: 30px 16px;
}

.state-emoji {
  font-size: 56px;
  margin-bottom: 12px;
}

.state-spinner {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 3px solid rgba(217, 255, 106, 0.18);
  border-top-color: var(--lime);
  animation: spinCircle 0.8s linear infinite;
  margin-bottom: 18px;
}

.state-title {
  font-size: 20px;
  font-weight: 800;
  color: #fff;
}

.state-desc {
  margin-top: 8px;
  max-width: 290px;
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--muted);
}

.state-btn {
  margin-top: 22px;
  max-width: 260px;
}

@keyframes spinCircle {
  to {
    transform: rotate(360deg);
  }
}

/* ---------- 大厅 ---------- */
.room-code-card {
  position: relative;
  overflow: hidden;
  margin-bottom: 20px;
  padding: 17px 18px 18px;
  border-radius: 26px;
  background: linear-gradient(145deg, #23204f 0%, #2b1e56 48%, #3a1e4e 100%);
  border: 1px solid rgba(255, 255, 255, 0.13);
  box-shadow: 0 18px 44px rgba(5, 3, 16, 0.45);
  cursor: pointer;
}

.rcc-glow {
  position: absolute;
  width: 220px;
  height: 220px;
  right: -90px;
  top: -100px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(217, 255, 106, 0.28), rgba(217, 255, 106, 0));
  pointer-events: none;
}

.rcc-top {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.rcc-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.6px;
  color: rgba(255, 255, 255, 0.65);
}

.rcc-live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--lime);
}

.rcc-copy {
  padding: 5px 10px;
  border-radius: 9px;
  background: rgba(217, 255, 106, 0.13);
  color: var(--lime);
  font-size: 11.5px;
  font-weight: 700;
}

.code-row {
  position: relative;
  display: flex;
  gap: 9px;
  margin-bottom: 13px;
}

.code-char {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 68px;
  border-radius: 18px;
  background: rgba(8, 5, 20, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
  font-size: 38px;
  font-weight: 900;
  line-height: 1;
  color: var(--lime);
  text-shadow: 0 4px 18px rgba(217, 255, 106, 0.22);
}

.rcc-tip {
  position: relative;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.56);
  line-height: 1.5;
}

.lobby-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
  padding: 0 2px;
}

.lobby-section-title {
  font-size: 18px;
  font-weight: 800;
  color: #fff;
}

.lobby-count {
  margin-left: 6px;
  color: var(--lime);
  font-size: 15px;
  font-weight: 800;
}

.lobby-section-sub {
  margin-top: 3px;
  font-size: 12px;
  color: var(--dim);
}

.players-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 18px;
}

.player-card {
  flex: 1 1 calc(50% - 5px);
  min-width: 0;
  width: calc(50% - 5px);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 11px;
  border-radius: 19px;
  background: rgba(255, 255, 255, 0.055);
  border: 1px solid var(--line);
  transition: border-color 0.2s ease, background-color 0.2s ease;
}

.player-card.me {
  border-color: rgba(217, 255, 106, 0.36);
  background: rgba(217, 255, 106, 0.075);
}

.player-card.offline {
  opacity: 0.5;
}

.player-card.empty {
  border-style: dashed;
  border-color: rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.025);
  cursor: pointer;
}

.avatar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  border-radius: 14px;
  font-size: 23px;
  line-height: 1;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

.avatar.empty-avatar {
  background: transparent;
  border: 1px dashed rgba(255, 255, 255, 0.22);
  color: var(--dim);
  font-size: 22px;
  box-shadow: none;
}

.player-info {
  flex: 1;
  min-width: 0;
}

.player-name {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 14px;
  font-weight: 800;
  color: #fff;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.player-tag {
  margin-top: 3px;
  font-size: 10.5px;
  line-height: 1.3;
  color: var(--dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.host-text {
  color: #ffd37a;
  font-weight: 600;
}

.muted-mini {
  color: var(--dim);
}

.offline-text {
  color: #ff9c87;
}

.you-mini {
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--lime);
  color: #1b1e08;
  font-size: 9.5px;
  font-weight: 800;
  line-height: 1.45;
}

.rules-card {
  padding: 16px;
  margin-bottom: 18px;
}

.rules-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.rules-title {
  font-size: 14.5px;
  font-weight: 800;
  color: #fff;
}

.rule-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin-bottom: 9px;
}

.rule-item:last-child {
  margin-bottom: 0;
}

.rule-num {
  flex-shrink: 0;
  margin-top: 1px;
  color: var(--lime);
  font-family: 'SFMono-Regular', Consolas, monospace;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.5px;
}

.rule-text {
  flex: 1;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--muted);
}

.lobby-actions {
  margin-top: 4px;
}

.start-btn {
  height: 54px;
  border-radius: 18px;
}

.action-hint {
  margin-top: 10px;
  text-align: center;
  font-size: 11.5px;
  color: var(--dim);
}

.waiting-host {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 17px 14px 15px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid var(--line);
}

.waiting-title {
  font-size: 14.5px;
  font-weight: 800;
  color: #fff;
}

.waiting-sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--muted);
  text-align: center;
  line-height: 1.5;
}

.waiting-dots {
  display: flex;
  gap: 5px;
  margin-top: 11px;
}

.wd {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--lime);
  animation: bounceDots 1.2s ease-in-out infinite;
}

.wd:nth-child(2) {
  animation-delay: 0.15s;
}

.wd:nth-child(3) {
  animation-delay: 0.3s;
}

.leave-link {
  margin-top: 16px;
  padding: 6px;
  text-align: center;
  font-size: 12px;
  color: var(--dim);
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

/* ---------- 对局头部 ---------- */
.game-status {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 14px;
}

.round-pill {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px;
  border-radius: 11px;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid var(--line);
  font-size: 12px;
  font-weight: 800;
  color: #fff;
  white-space: nowrap;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--violet);
}

.phase-name {
  flex: 1;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
  letter-spacing: 0.3px;
}

.timer-chip {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 11px;
  background: rgba(217, 255, 106, 0.12);
  border: 1px solid rgba(217, 255, 106, 0.22);
  color: var(--lime);
  font-size: 13px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.timer-chip.urgent {
  background: rgba(255, 122, 89, 0.18);
  border-color: rgba(255, 122, 89, 0.4);
  color: #ffb29f;
  animation: pulseSoft 0.9s ease infinite;
}

.timer-chip.done {
  background: rgba(255, 255, 255, 0.06);
  border-color: var(--line);
  color: var(--dim);
}

.timer-ico {
  font-size: 13px;
  line-height: 1;
}

.my-role-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 13px;
  padding: 9px 10px 9px 11px;
  border-radius: 17px;
  background: rgba(255, 255, 255, 0.055);
  border: 1px solid var(--line);
}

.my-role-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.role-badge {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 9px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
}

.role-badge.civilian {
  background: rgba(139, 92, 246, 0.24);
  color: #d6c8ff;
}

.role-badge.spy {
  background: rgba(255, 122, 89, 0.2);
  color: #ffb09a;
}

.my-alive {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--lime);
  white-space: nowrap;
}

.my-alive.out {
  color: var(--dim);
  text-decoration: line-through;
}

.my-word-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 0 9px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.26);
  border: 1px solid rgba(255, 255, 255, 0.09);
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  cursor: pointer;
  white-space: nowrap;
  max-width: 62%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.eye-ico {
  font-size: 12px;
}

.phase-intro {
  margin-bottom: 14px;
  padding: 0 2px;
}

.phase-intro-title {
  font-size: 21px;
  font-weight: 900;
  line-height: 1.35;
  letter-spacing: -0.2px;
  color: #fff;
}

.phase-intro-sub {
  margin-top: 5px;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--muted);
}

.phase-foot-tip {
  margin-top: 14px;
  text-align: center;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--dim);
}

/* ---------- 看词 ---------- */
.role-card {
  position: relative;
  overflow: hidden;
  margin-bottom: 16px;
  padding: 18px 18px 16px;
  border-radius: 28px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  box-shadow: 0 22px 52px rgba(5, 3, 16, 0.5);
  cursor: pointer;
  transition: transform 0.18s ease;
  user-select: none;
  -webkit-user-select: none;
}

.role-card:active {
  transform: scale(0.985);
}

.role-card.civilian {
  background: linear-gradient(150deg, #1c3150 0%, #224648 52%, #283351 100%);
}

.role-card.spy {
  background: linear-gradient(150deg, #4a1c32 0%, #64253c 50%, #3d1830 100%);
}

.role-card.concealed {
  filter: saturate(0.82);
}

.role-ring {
  position: absolute;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.09);
  pointer-events: none;
}

.role-ring.r1 {
  width: 190px;
  height: 190px;
  right: -56px;
  top: -52px;
}

.role-ring.r2 {
  width: 270px;
  height: 270px;
  right: -100px;
  top: -92px;
  border-color: rgba(255, 255, 255, 0.06);
}

.role-top {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.role-kicker {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 2px;
  color: rgba(255, 255, 255, 0.56);
}

.role-eye {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.52);
}

.role-main {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
}

.role-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 58px;
  height: 58px;
  border-radius: 19px;
  background: rgba(255, 255, 255, 0.11);
  font-size: 31px;
  line-height: 1;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
}

.role-name {
  font-size: 40px;
  line-height: 1.15;
  font-weight: 900;
  letter-spacing: 1px;
  color: #fff;
}

.role-card.civilian .role-name {
  color: #d9ff6a;
  text-shadow: 0 4px 22px rgba(217, 255, 106, 0.2);
}

.role-card.spy .role-name {
  color: #ffc0a8;
  text-shadow: 0 4px 22px rgba(255, 122, 89, 0.25);
}

.role-hint {
  position: relative;
  margin-top: 7px;
  font-size: 12.5px;
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.68);
}

.word-reveal-box {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 132px;
  margin-top: 15px;
  padding: 16px 12px;
  border-radius: 22px;
  background: rgba(5, 8, 14, 0.28);
  border: 1px dashed rgba(255, 255, 255, 0.22);
  text-align: center;
}

.word-mask {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.65);
}

.word-mask-eye {
  font-size: 26px;
  line-height: 1;
}

.word-label {
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 2.5px;
  color: rgba(255, 255, 255, 0.5);
}

.word-big {
  margin-top: 7px;
  font-size: 46px;
  line-height: 1.2;
  font-weight: 900;
  letter-spacing: 3px;
  color: #fff;
  text-shadow: 0 6px 26px rgba(0, 0, 0, 0.35);
  animation: wordPop 0.28s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
  word-break: break-all;
}

@keyframes wordPop {
  from {
    opacity: 0;
    transform: scale(0.86);
    letter-spacing: 10px;
  }
  to {
    opacity: 1;
    transform: scale(1);
    letter-spacing: 3px;
  }
}

.role-foot {
  position: relative;
  margin-top: 11px;
  text-align: center;
  font-size: 11.5px;
  color: rgba(255, 255, 255, 0.46);
}

.ready-section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
  padding: 0 2px;
}

.ready-dots {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ready-avatar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  font-size: 18px;
  line-height: 1;
  border: 2px solid transparent;
  opacity: 0.62;
  transition: opacity 0.2s ease, border-color 0.2s ease;
}

.ready-avatar.ready {
  opacity: 1;
  border-color: var(--lime);
}

.ready-check {
  position: absolute;
  right: -4px;
  bottom: -4px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: var(--lime);
  color: #1a1d08;
  font-size: 9px;
  font-weight: 900;
  line-height: 1;
  border: 1.5px solid #1c2540;
}

.ready-count {
  font-size: 12px;
  font-weight: 700;
  color: var(--muted);
  white-space: nowrap;
}

/* ---------- 描述 ---------- */
.speaker-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 20px 18px 18px;
  margin-bottom: 14px;
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.085), rgba(255, 255, 255, 0.035));
  overflow: hidden;
}

.speaker-card.mine {
  background: linear-gradient(160deg, rgba(217, 255, 106, 0.14), rgba(139, 92, 246, 0.1) 55%, rgba(255, 255, 255, 0.04));
  border-color: rgba(217, 255, 106, 0.32);
  box-shadow: 0 16px 40px rgba(217, 255, 106, 0.06);
}

.speaker-kicker {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 1.5px;
  color: var(--muted);
}

.speaker-card.mine .speaker-kicker {
  color: var(--lime);
}

.kicker-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--lime);
}

.kicker-dot.pulse {
  background: var(--coral);
  animation: pulseSoft 1s ease infinite;
}

.speaker-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 84px;
  height: 84px;
  margin: 12px 0 9px;
  border-radius: 29px;
  font-size: 48px;
  line-height: 1;
  border: 3px solid rgba(255, 255, 255, 0.18);
  box-shadow: 0 12px 26px rgba(0, 0, 0, 0.3);
  transform: rotate(-3deg);
}

.speaker-card.mine .speaker-avatar {
  border-color: rgba(217, 255, 106, 0.65);
  transform: rotate(0deg);
}

.speaker-name {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 23px;
  font-weight: 900;
  color: #fff;
  line-height: 1.3;
  word-break: break-all;
}

.you-tag {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 6px;
  background: var(--lime);
  color: #1a1d08;
  font-size: 10.5px;
  font-weight: 800;
  line-height: 1;
}

.speaker-offline {
  margin-top: 6px;
  font-size: 12px;
  color: #ffb29f;
}

.speaker-tip {
  margin-top: 12px;
  font-size: 13px;
  line-height: 1.75;
  color: var(--muted);
}

.speaker-btn {
  margin-top: 16px;
  height: 50px;
}

.thinking {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 13px;
  height: 24px;
}

.thinking-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--lime);
  animation: bounceDots 1.2s ease-in-out infinite;
}

.thinking-dot:nth-child(2) {
  animation-delay: 0.15s;
}

.thinking-dot:nth-child(3) {
  animation-delay: 0.3s;
}

.thinking-text {
  margin-left: 4px;
  font-size: 12px;
  color: var(--dim);
}

.order-card {
  padding: 15px 15px 12px;
}

.order-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 9px;
  padding: 0 2px;
}

.order-title {
  font-size: 13px;
  font-weight: 800;
  color: #fff;
}

.order-sub {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 10.5px;
  color: var(--dim);
}

.order-current-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--lime);
}

.order-list {
  display: flex;
  flex-direction: column;
}

.order-person {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 8px;
  border-radius: 13px;
  transition: background-color 0.2s ease;
}

.order-person.active {
  background: rgba(217, 255, 106, 0.1);
}

.order-person.passed {
  opacity: 0.48;
}

.order-avatar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 29px;
  height: 29px;
  border-radius: 10px;
  font-size: 16px;
  line-height: 1;
  flex-shrink: 0;
}

.order-done {
  position: absolute;
  right: -4px;
  bottom: -4px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background: var(--lime);
  color: #1a1d08;
  font-size: 8px;
  font-weight: 900;
  line-height: 1;
}

.order-name {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.order-person.active .order-name {
  color: var(--lime);
}

.order-you {
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.12);
  color: var(--muted);
  font-size: 9px;
  font-weight: 700;
  line-height: 1.5;
}

.order-state {
  flex-shrink: 0;
  font-size: 10.5px;
  color: var(--dim);
  white-space: nowrap;
}

.order-person.active .order-state {
  color: var(--lime);
  font-weight: 700;
}

/* ---------- 投票 ---------- */
.vote-progress-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 13px;
  padding: 10px 12px;
  border-radius: 15px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--line);
}

.vote-progress-label {
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
}

.vote-strong {
  font-size: 17px;
  font-weight: 900;
  color: var(--lime);
}

.vote-mini-avatars {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
}

.vote-mini {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 9px;
  font-size: 14px;
  line-height: 1;
  opacity: 0.35;
  border: 1.5px solid transparent;
  transition: opacity 0.2s ease, border-color 0.2s ease;
}

.vote-mini.voted {
  opacity: 1;
  border-color: var(--lime);
}

.spectator-banner {
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: 13px;
  background: rgba(139, 92, 246, 0.14);
  border: 1px solid rgba(139, 92, 246, 0.24);
  color: #d6c8ff;
  font-size: 12px;
  line-height: 1.55;
  text-align: center;
}

.candidate-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
}

.candidate-card {
  position: relative;
  flex: 1 1 calc(50% - 5px);
  width: calc(50% - 5px);
  min-height: 124px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 15px 8px 12px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.055);
  border: 1.5px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: transform 0.12s ease, border-color 0.15s ease, background-color 0.15s ease;
  user-select: none;
  -webkit-user-select: none;
}

.candidate-card:active {
  transform: scale(0.97);
}

.candidate-card.selected {
  background: rgba(217, 255, 106, 0.11);
  border-color: var(--lime);
  box-shadow: 0 12px 30px rgba(217, 255, 106, 0.08);
}

.candidate-card.voted {
  border-color: var(--coral);
  background: rgba(255, 122, 89, 0.12);
}

.candidate-card.disabled {
  opacity: 0.5;
}

.candidate-check {
  position: absolute;
  top: 9px;
  right: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 21px;
  height: 21px;
  border-radius: 50%;
  border: 1.5px solid rgba(255, 255, 255, 0.16);
  color: transparent;
  font-size: 11px;
  font-weight: 900;
  line-height: 1;
}

.candidate-check.show {
  background: var(--lime);
  border-color: var(--lime);
  color: #1a1d08;
}

.candidate-card.voted .candidate-check.show {
  background: var(--coral);
  border-color: var(--coral);
  color: #2a0d06;
}

.candidate-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border-radius: 19px;
  font-size: 32px;
  line-height: 1;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2), 0 8px 18px rgba(0, 0, 0, 0.25);
}

.candidate-name {
  max-width: 100%;
  font-size: 13.5px;
  font-weight: 800;
  color: #fff;
  line-height: 1.3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 0 4px;
}

.candidate-myvote,
.candidate-done {
  position: absolute;
  left: 8px;
  bottom: 7px;
  padding: 2px 6px;
  border-radius: 6px;
  font-size: 9.5px;
  font-weight: 800;
  line-height: 1.5;
}

.candidate-myvote {
  background: var(--coral);
  color: #2a0d06;
}

.candidate-done {
  background: rgba(255, 255, 255, 0.1);
  color: var(--muted);
}

.empty-candidates {
  padding: 18px;
  text-align: center;
  color: var(--dim);
  font-size: 13px;
}

.vote-actions {
  margin-top: 2px;
}

.voted-tip {
  margin-top: 10px;
  text-align: center;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--dim);
}

.voted-name {
  color: #ffc4b4;
  font-weight: 700;
}

/* ---------- 结果 ---------- */
.result-banner {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  margin-bottom: 14px;
  padding: 20px 16px 18px;
  border-radius: 26px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  animation: pop 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.1) both;
}

.result-banner.tie {
  background: linear-gradient(150deg, #2a2358 0%, #332658 55%, #3b2248 100%);
}

.result-banner.good {
  background: linear-gradient(150deg, #143a32 0%, #1c4a3e 55%, #233c2d 100%);
}

.result-banner.bad {
  background: linear-gradient(150deg, #481c2e 0%, #5a2134 55%, #3d1a2e 100%);
}

.result-emoji {
  font-size: 44px;
  line-height: 1;
  margin-bottom: 7px;
}

.result-title {
  font-size: 24px;
  font-weight: 900;
  color: #fff;
  line-height: 1.3;
}

.result-role {
  margin-top: 7px;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.72);
}

.result-role-text {
  display: inline-block;
  margin-left: 3px;
  padding: 1px 9px;
  border-radius: 7px;
  font-size: 15px;
  font-weight: 900;
}

.result-role-text.spy {
  background: rgba(255, 122, 89, 0.25);
  color: #ffb39d;
}

.result-role-text.civilian {
  background: rgba(139, 92, 246, 0.3);
  color: #d8caff;
}

.result-sub {
  margin-top: 8px;
  font-size: 12.5px;
  line-height: 1.65;
  color: rgba(255, 255, 255, 0.64);
  max-width: 290px;
}

.votes-card {
  padding: 16px 15px 10px;
}

.votes-title {
  font-size: 14px;
  font-weight: 800;
  color: #fff;
  margin-bottom: 11px;
  padding-left: 2px;
}

.vote-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 2px;
}

.vote-row.out {
  opacity: 0.75;
}

.vote-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  font-size: 16px;
  line-height: 1;
  flex-shrink: 0;
}

.vote-name {
  flex: 0 0 76px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.elim-tag {
  flex-shrink: 0;
  padding: 0 4px;
  border-radius: 4px;
  background: rgba(255, 122, 89, 0.25);
  color: #ffb39d;
  font-size: 8.5px;
  font-weight: 800;
  line-height: 1.6;
}

.vote-bar {
  flex: 1;
  height: 8px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.07);
  overflow: hidden;
}

.vote-bar-fill {
  height: 100%;
  border-radius: 99px;
  background: rgba(139, 92, 246, 0.8);
  transition: width 0.45s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.vote-bar-fill.top {
  background: linear-gradient(90deg, #ff8b6e, #ff7a59);
}

.vote-num {
  flex: 0 0 34px;
  text-align: right;
  font-size: 11.5px;
  font-weight: 800;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.result-auto {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-top: 13px;
  font-size: 11.5px;
  color: var(--dim);
}

.auto-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--lime);
  animation: pulseSoft 1s ease infinite;
}

/* ---------- 结算 ---------- */
.over-banner {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  margin-bottom: 14px;
  padding: 20px 16px 20px;
  border-radius: 28px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 20px 48px rgba(5, 3, 16, 0.42);
  animation: pop 0.4s cubic-bezier(0.2, 0.9, 0.3, 1.1) both;
}

.over-banner.won {
  background: linear-gradient(150deg, #1c3b30 0%, #27482d 50%, #3a3a1a 100%);
}

.over-banner.lost {
  background: linear-gradient(150deg, #281d44 0%, #35204a 55%, #2a1737 100%);
}

.over-glow {
  position: absolute;
  width: 230px;
  height: 230px;
  right: -90px;
  top: -100px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(217, 255, 106, 0.25), rgba(217, 255, 106, 0));
  pointer-events: none;
}

.over-banner.lost .over-glow {
  background: radial-gradient(circle, rgba(139, 92, 246, 0.3), rgba(139, 92, 246, 0));
}

.over-kicker {
  position: relative;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 1.5px;
  color: var(--lime);
}

.over-banner.lost .over-kicker {
  color: #cdbcff;
}

.over-icon {
  position: relative;
  margin-top: 8px;
  font-size: 54px;
  line-height: 1.1;
  animation: floatY 4s ease-in-out infinite;
}

.over-title {
  position: relative;
  margin-top: 4px;
  font-size: 30px;
  line-height: 1.3;
  font-weight: 900;
  letter-spacing: 0.5px;
  color: #fff;
}

.over-sub {
  position: relative;
  margin-top: 7px;
  max-width: 280px;
  font-size: 12.5px;
  line-height: 1.7;
  color: rgba(255, 255, 255, 0.66);
}

.reveal-card {
  padding: 16px 15px 10px;
  margin-bottom: 16px;
}

.reveal-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.reveal-card-title {
  font-size: 15px;
  font-weight: 800;
  color: #fff;
}

.word-pair {
  display: flex;
  align-items: stretch;
  gap: 8px;
  margin-bottom: 13px;
}

.word-pair-item {
  flex: 1;
  min-width: 0;
  padding: 11px 10px;
  border-radius: 16px;
  background: rgba(139, 92, 246, 0.13);
  border: 1px solid rgba(139, 92, 246, 0.22);
  text-align: center;
}

.word-pair-item.spy {
  background: rgba(255, 122, 89, 0.11);
  border-color: rgba(255, 122, 89, 0.24);
}

.wp-label {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 1px;
  color: var(--muted);
}

.wp-word {
  margin-top: 4px;
  font-size: 18px;
  font-weight: 900;
  color: #e4dbff;
  line-height: 1.35;
  word-break: break-all;
}

.word-pair-item.spy .wp-word {
  color: #ffc4b4;
}

.wp-vs {
  display: flex;
  align-items: center;
  font-size: 10px;
  font-weight: 900;
  color: var(--dim);
  letter-spacing: 0.5px;
}

.reveal-list {
  display: flex;
  flex-direction: column;
}

.reveal-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 3px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.reveal-row.spy {
  background: linear-gradient(90deg, rgba(255, 122, 89, 0.08), transparent);
  border-radius: 11px;
}

.reveal-avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 11px;
  font-size: 19px;
  line-height: 1;
  flex-shrink: 0;
}

.reveal-info {
  flex: 1;
  min-width: 0;
}

.reveal-name {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
  font-weight: 800;
  color: #fff;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reveal-name .you-tag {
  height: 17px;
  padding: 0 5px;
  font-size: 9px;
}

.reveal-word {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reveal-role {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  height: 25px;
  padding: 0 8px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 800;
  white-space: nowrap;
}

.reveal-role.spy {
  background: rgba(255, 122, 89, 0.2);
  color: #ffb09a;
}

.reveal-role.civilian {
  background: rgba(139, 92, 246, 0.22);
  color: #d3c4ff;
}

.over-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.over-host-tip {
  text-align: center;
  font-size: 11.5px;
  color: var(--dim);
  line-height: 1.5;
  padding: 0 4px;
}

.over-waiting {
  margin-bottom: 0;
}
</style>
