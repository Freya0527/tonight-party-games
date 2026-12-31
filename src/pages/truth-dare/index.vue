<template>
  <view class="screen td-screen">
    <view class="bg-decor">
      <view class="blob b1 td-blob1"></view>
      <view class="blob b2 td-blob2"></view>
    </view>

    <view class="topbar">
      <view class="icon-btn" hover-class="press" @click="goBack">‹</view>
      <text class="topbar-title">真心话大冒险</text>
      <view class="pill pill-violet">单机</view>
    </view>

    <view class="td-head fade-up">
      <text class="td-eyebrow">🎭 冷场急救包</text>
      <text class="td-heading">敢不敢，抽一张？</text>
      <text class="td-sub">手机传着玩，抽到谁谁上。真心话要坦白，大冒险别耍赖</text>
    </view>

    <view class="td-seg">
      <view
        v-for="m in modes"
        :key="m.id"
        class="td-seg-item"
        :class="{ active: mode === m.id }"
        @click="setMode(m.id)"
      >
        {{ m.label }}
      </view>
    </view>

    <view class="td-stage">
      <view v-if="current" :key="cardKey" class="td-card" :class="'is-' + current.type">
        <view class="td-card-glow"></view>
        <view class="td-card-top">
          <view class="td-type">
            <text class="td-type-icon">{{ current.type === 'truth' ? '🤫' : '🔥' }}</text>
            <text>{{ cardTypeLabel(current.type) }}</text>
          </view>
          <text class="td-num">NO. {{ cardNo }}</text>
        </view>
        <view class="td-quote">“</view>
        <view class="td-text-box">
          <text class="td-text">{{ current.text }}</text>
        </view>
        <view class="td-card-bottom">
          <view class="td-tag">{{ current.type === 'truth' ? '说真话，不许糊弄' : '放开玩，但注意安全' }}</view>
          <view class="td-brand"><view class="td-brand-dot"></view><text>今晚开局</text></view>
        </view>
      </view>

      <view v-else class="td-empty">
        <view class="td-stack">
          <view class="td-back-card td-back-1"></view>
          <view class="td-back-card td-back-2"></view>
          <view class="td-back-front">
            <view class="td-back-emoji-wrap"><text class="td-back-emoji">🎴</text></view>
            <text class="td-back-title">今晚，谁先来？</text>
            <text class="td-back-sub">选好模式，点下面的按钮抽一张</text>
            <view class="td-back-chips">
              <text class="td-chip chip-truth">🤫 真心话</text>
              <text class="td-chip chip-dare">🔥 大冒险</text>
            </view>
          </view>
        </view>
      </view>
    </view>

    <view class="td-meta">
      <view class="td-meta-dot"></view>
      <text>牌堆剩余 {{ remaining }} 张 · 抽完自动重洗，不连抽同一张</text>
    </view>

    <view class="td-actions">
      <button
        class="btn td-draw-btn"
        :class="current ? 'is-' + current.type : ''"
        hover-class="btn-press"
        @click="draw"
      >
        {{ current ? '换一张 ↻' : '抽一张 →' }}
      </button>
    </view>

    <view class="td-tips">
      <view class="td-tip"><text class="td-tip-ico">👥</text><text>2 人以上更好玩</text></view>
      <view class="td-tip"><text class="td-tip-ico">📱</text><text>放中间轮流点</text></view>
      <view class="td-tip"><text class="td-tip-ico">🧊</text><text>不想答？喝口水再抽</text></view>
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { DECK, cardTypeLabel } from '../../games/truth-dare/deck.js'

const modes = [
  { id: 'truth', label: '🤫 真心话' },
  { id: 'dare', label: '🔥 大冒险' },
  { id: 'random', label: '🎲 随机' }
]

function shuffled(n) {
  const arr = Array.from({ length: n }, (_, i) => i)
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

const mode = ref('random')
const current = ref(null)
const cardKey = ref(0)
const pool = reactive({
  truth: shuffled(DECK.truth.length),
  dare: shuffled(DECK.dare.length)
})

const remaining = computed(() => {
  if (mode.value === 'random') return pool.truth.length + pool.dare.length
  return pool[mode.value].length
})

const cardNo = computed(() => (current.value ? String(current.value.index + 1).padStart(3, '0') : ''))

function setMode(id) {
  if (mode.value === id) return
  mode.value = id
  current.value = null
}

function draw() {
  let type = mode.value
  if (type === 'random') type = Math.random() < 0.5 ? 'truth' : 'dare'

  if (pool[type].length === 0) {
    pool[type] = shuffled(DECK[type].length)
    const last = current.value
    // 重洗后避免第一张还是上一张（两副牌时尤其明显）
    if (last && last.type === type && pool[type].length > 1) {
      const top = pool[type].length - 1
      if (pool[type][top] === last.index) {
        const swapWith = Math.floor(Math.random() * top)
        ;[pool[type][top], pool[type][swapWith]] = [pool[type][swapWith], pool[type][top]]
      }
    }
    uni.showToast({ title: cardTypeLabel(type) + '牌堆已重新洗牌', icon: 'none', duration: 1400 })
  }

  const index = pool[type].pop()
  current.value = { type, text: DECK[type][index], index }
  cardKey.value++
  if (typeof uni.vibrateShort === 'function') {
    try {
      uni.vibrateShort({ type: 'light' })
    } catch (e) {
      // H5 部分浏览器不支持震动，忽略即可
    }
  }
}

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/index/index' })
}
</script>

<style scoped>
.td-screen {
  display: flex;
  flex-direction: column;
  background: linear-gradient(180deg, #160e2d 0%, #0e0a1c 44%, #120b20 100%);
}

.td-blob1 {
  top: -120px !important;
  left: -90px !important;
  background: #7c3aed !important;
  opacity: 0.5 !important;
}

.td-blob2 {
  top: 30% !important;
  right: -150px !important;
  background: #db3a6b !important;
  opacity: 0.28 !important;
}

.td-screen > .topbar,
.td-screen > .td-head,
.td-screen > .td-seg,
.td-screen > .td-stage,
.td-screen > .td-meta,
.td-screen > .td-actions,
.td-screen > .td-tips {
  position: relative;
  z-index: 1;
}

.td-head {
  display: flex;
  flex-direction: column;
  padding: 4px 2px 0;
}

.td-eyebrow {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 1.4px;
  color: #ffb08f;
  margin-bottom: 10px;
}

.td-heading {
  font-size: 31px;
  font-weight: 900;
  letter-spacing: -0.4px;
  line-height: 1.22;
  background: linear-gradient(100deg, #ffffff 20%, #ffd0c0 60%, #ff9d8a 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  margin-bottom: 9px;
}

.td-sub {
  font-size: 13.5px;
  line-height: 1.65;
  color: #b7add4;
}

.td-seg {
  display: flex;
  gap: 6px;
  margin-top: 20px;
  padding: 5px;
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.055);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.td-seg-item {
  flex: 1;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 15px;
  font-size: 14px;
  font-weight: 800;
  color: #a79ec4;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease, transform 0.15s ease;
  white-space: nowrap;
}

.td-seg-item:active {
  transform: scale(0.96);
}

.td-seg-item.active {
  color: #1c1330;
  background: linear-gradient(135deg, #ffd7a8, #ff9b7a);
  box-shadow: 0 8px 20px rgba(255, 138, 100, 0.25);
}

.td-stage {
  margin-top: 18px;
  min-height: 420px;
  display: flex;
  align-items: stretch;
}

.td-card {
  position: relative;
  flex: 1;
  min-height: 420px;
  display: flex;
  flex-direction: column;
  padding: 24px 22px 20px;
  border-radius: 34px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.16);
  animation: tdDeal 0.46s cubic-bezier(0.2, 0.9, 0.25, 1.05) both;
  transform-origin: 50% 85%;
}

.td-card.is-truth {
  background: linear-gradient(155deg, #3d1b68 0%, #5c1f63 48%, #34113f 100%);
  box-shadow: 0 22px 50px rgba(84, 34, 138, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.14);
}

.td-card.is-dare {
  background: linear-gradient(155deg, #143a3c 0%, #1f4a3a 46%, #3a2a1c 100%);
  box-shadow: 0 22px 50px rgba(22, 78, 68, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.14);
}

.td-card-glow {
  position: absolute;
  width: 260px;
  height: 260px;
  right: -90px;
  top: -100px;
  border-radius: 50%;
  pointer-events: none;
  filter: blur(8px);
}

.td-card.is-truth .td-card-glow {
  background: radial-gradient(circle, rgba(255, 120, 200, 0.34) 0%, rgba(255, 120, 200, 0) 70%);
}

.td-card.is-dare .td-card-glow {
  background: radial-gradient(circle, rgba(217, 255, 106, 0.24) 0%, rgba(217, 255, 106, 0) 70%);
}

.td-card-top {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.td-type {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px 0 10px;
  border-radius: 999px;
  font-size: 14px;
  font-weight: 900;
  letter-spacing: 0.5px;
}

.td-type-icon {
  font-size: 16px;
}

.is-truth .td-type {
  background: rgba(255, 196, 233, 0.18);
  color: #ffd2ee;
  border: 1px solid rgba(255, 196, 233, 0.28);
}

.is-dare .td-type {
  background: rgba(217, 255, 106, 0.16);
  color: #e6ff9a;
  border: 1px solid rgba(217, 255, 106, 0.28);
}

.td-num {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 1.6px;
  color: rgba(255, 255, 255, 0.55);
}

.td-quote {
  position: relative;
  z-index: 1;
  height: 54px;
  margin-top: 18px;
  font-family: Georgia, 'Times New Roman', serif;
  font-size: 84px;
  line-height: 1;
  font-weight: 700;
  opacity: 0.35;
  pointer-events: none;
}

.is-truth .td-quote {
  color: #ffb1de;
}

.is-dare .td-quote {
  color: #d9ff6a;
}

.td-text-box {
  position: relative;
  z-index: 1;
  flex: 1;
  display: flex;
  align-items: flex-start;
  padding: 2px 2px 18px;
}

.td-text {
  font-size: 24px;
  line-height: 1.56;
  font-weight: 800;
  letter-spacing: 0.2px;
  color: #ffffff;
  word-break: break-word;
}

.td-card-bottom {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.13);
}

.td-tag {
  font-size: 12px;
  font-weight: 700;
  color: rgba(255, 255, 255, 0.7);
}

.td-brand {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 1px;
  color: rgba(255, 255, 255, 0.55);
  white-space: nowrap;
}

.td-brand-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #ffc857;
}

.td-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px 6px 0;
}

.td-stack {
  position: relative;
  width: 100%;
  height: 384px;
}

.td-back-card {
  position: absolute;
  left: 16px;
  right: 16px;
  height: 360px;
  border-radius: 32px;
}

.td-back-1 {
  top: 18px;
  background: linear-gradient(160deg, #3b2466, #2a174a);
  border: 1px solid rgba(255, 255, 255, 0.1);
  transform: rotate(-5deg);
  opacity: 0.7;
}

.td-back-2 {
  top: 10px;
  background: linear-gradient(160deg, #4b1e5c, #34143f);
  border: 1px solid rgba(255, 255, 255, 0.12);
  transform: rotate(4deg);
  opacity: 0.82;
}

.td-back-front {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 360px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  border-radius: 32px;
  background:
    radial-gradient(circle at 20% 15%, rgba(255, 160, 120, 0.22), transparent 45%),
    radial-gradient(circle at 85% 85%, rgba(168, 120, 255, 0.28), transparent 50%),
    linear-gradient(155deg, #2a1a4a, #1a102f);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 22px 46px rgba(0, 0, 0, 0.38);
  overflow: hidden;
}

.td-back-emoji-wrap {
  width: 96px;
  height: 96px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(255, 255, 255, 0.1);
  margin-bottom: 22px;
  animation: tdFloat 3.4s ease-in-out infinite;
}

.td-back-emoji {
  font-size: 50px;
  line-height: 1;
}

.td-back-title {
  font-size: 23px;
  font-weight: 900;
  color: #ffffff;
  margin-bottom: 8px;
}

.td-back-sub {
  font-size: 13px;
  color: #b9b0d6;
  margin-bottom: 20px;
}

.td-back-chips {
  display: flex;
  gap: 8px;
}

.td-chip {
  padding: 6px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
}

.chip-truth {
  color: #ffd2ee;
  background: rgba(255, 130, 200, 0.15);
  border: 1px solid rgba(255, 130, 200, 0.22);
}

.chip-dare {
  color: #e6ff9a;
  background: rgba(217, 255, 106, 0.12);
  border: 1px solid rgba(217, 255, 106, 0.22);
}

.td-meta {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin-top: 14px;
  font-size: 11.5px;
  line-height: 1.5;
  color: #8f86aa;
  text-align: center;
}

.td-meta-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #ffc857;
  flex-shrink: 0;
}

.td-actions {
  margin-top: 14px;
}

.td-actions .td-draw-btn {
  height: 58px;
  border-radius: 20px;
  font-size: 18px;
  font-weight: 900;
  letter-spacing: 1px;
  color: #2a1608;
  background: linear-gradient(135deg, #ffd08a, #ff9d6c);
  box-shadow: 0 14px 32px rgba(255, 140, 96, 0.28);
  transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.25s ease;
}

.td-actions .td-draw-btn.is-truth {
  color: #ffffff;
  background: linear-gradient(135deg, #a78bfa, #ec6bc4);
  box-shadow: 0 14px 32px rgba(190, 100, 240, 0.32);
}

.td-actions .td-draw-btn.is-dare {
  color: #1d2508;
  background: linear-gradient(135deg, #e6ff86, #b8f06a);
  box-shadow: 0 14px 32px rgba(190, 240, 100, 0.22);
}

.btn-press {
  transform: scale(0.97);
  opacity: 0.92;
}

.td-tips {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 22px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
}

.td-tip {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: #9188ac;
  white-space: nowrap;
}

.td-tip-ico {
  font-size: 13px;
}

@keyframes tdDeal {
  0% {
    opacity: 0;
    transform: translateY(18px) rotate(-3deg) scale(0.95);
  }
  60% {
    opacity: 1;
    transform: translateY(-3px) rotate(1deg) scale(1.015);
  }
  100% {
    opacity: 1;
    transform: translateY(0) rotate(0deg) scale(1);
  }
}

@keyframes tdFloat {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-7px);
  }
}

@media (max-width: 360px) {
  .td-text {
    font-size: 21px;
  }

  .td-tips {
    gap: 3px;
  }

  .td-tip {
    font-size: 10px;
  }
}
</style>
