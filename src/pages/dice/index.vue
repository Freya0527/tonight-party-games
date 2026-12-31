<template>
  <view class="screen dc-screen">
    <view class="bg-decor">
      <view class="blob b1 dc-blob1"></view>
      <view class="blob b2 dc-blob2"></view>
    </view>

    <view class="topbar">
      <view class="icon-btn" hover-class="press" @click="goBack">‹</view>
      <text class="topbar-title">摇骰子</text>
      <view class="pill pill-coral">单机</view>
    </view>

    <view class="dc-head fade-up">
      <text class="dc-eyebrow">🍀 听天由命时刻</text>
      <text class="dc-heading">今晚的手气，摇出来</text>
      <text class="dc-sub">选好骰子数量，点一下按钮。比大小、猜单双、罚酒还是免罚，都交给它。</text>
    </view>

    <view class="dc-count-block">
      <view class="dc-count-head">
        <text class="dc-label">骰子数量</text>
        <text class="dc-label-aside">1–3 颗一起摇</text>
      </view>
      <view class="dc-counts" :class="{ disabled: rolling }">
        <view
          v-for="n in counts"
          :key="n"
          class="dc-count-pill"
          :class="{ active: diceCount === n }"
          @click="setCount(n)"
        >
          <text class="dc-count-num">{{ n }}</text>
          <text class="dc-count-unit">颗</text>
        </view>
      </view>
    </view>

    <view class="dc-tray" :class="['count-' + diceCount, rolling ? 'rolling' : '', hasRolled ? 'rolled' : '']">
      <view class="dc-tray-glow"></view>
      <view class="dc-tray-ring"></view>

      <view class="dc-tray-top">
        <view class="dc-tray-brand">
          <view class="dc-tray-dot"></view>
          <text>LUCKY DICE</text>
        </view>
        <view class="dc-total-chip">
          <text class="dc-total-label">总点数</text>
          <text class="dc-total-num">{{ rolling ? '…' : hasRolled ? total : '—' }}</text>
        </view>
      </view>

      <view class="dc-dice-row">
        <view
          v-for="(pips, di) in dicePips"
          :key="di"
          class="dc-die"
          :style="{ animationDelay: rolling ? -di * 70 + 'ms' : di * 80 + 'ms' }"
        >
          <view v-for="cell in 9" :key="cell" class="dc-cell">
            <view v-if="pips.includes(cell)" class="dc-pip" :class="{ big: diceCount === 1 && pips.length === 1 }"></view>
          </view>
        </view>
      </view>

      <view class="dc-status">
        <text>{{ statusText }}</text>
      </view>
    </view>

    <button
      class="btn dc-roll-btn"
      :disabled="rolling"
      hover-class="dc-btn-press"
      @click="roll"
    >
      {{ rolling ? '摇骰中…' : '摇一摇！' }}
    </button>
    <text class="dc-fineprint">每次结果都由独立随机点数决定，没有套路，纯凭手气。</text>

    <view class="dc-suggest">
      <view class="dc-suggest-head">
        <text class="dc-suggest-title">聚会怎么玩</text>
        <text class="dc-suggest-aside">没道具也能开局</text>
      </view>
      <view class="dc-suggest-row">
        <view class="dc-suggest-icon icon-amber"><text>⚔️</text></view>
        <view class="dc-suggest-copy">
          <text class="dc-suggest-name">比大小</text>
          <text class="dc-suggest-desc">每人摇 1 颗，点数大的赢。平局就再来一轮。</text>
        </view>
      </view>
      <view class="dc-suggest-row">
        <view class="dc-suggest-icon icon-cyan"><text>🤔</text></view>
        <view class="dc-suggest-copy">
          <text class="dc-suggest-name">猜单双</text>
          <text class="dc-suggest-desc">只摇 1 颗，先猜单数还是双数，猜错的接受小惩罚。</text>
        </view>
      </view>
      <view class="dc-suggest-row">
        <view class="dc-suggest-icon icon-coral"><text>🔥</text></view>
        <view class="dc-suggest-copy">
          <text class="dc-suggest-name">摇豹子</text>
          <text class="dc-suggest-desc">同时摇 2–3 颗，点数全相同就是豹子，气氛直接拉满。</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onUnload } from '@dcloudio/uni-app'

const counts = [1, 2, 3]
const PIPS = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9]
}

const diceCount = ref(2)
const dice = ref([1, 1])
const rolling = ref(false)
const hasRolled = ref(false)

let rollInterval = null
let rollTimeout = null

const dicePips = computed(() => dice.value.map((face) => PIPS[face] || PIPS[1]))
const total = computed(() => dice.value.reduce((sum, n) => sum + n, 0))

const statusText = computed(() => {
  if (rolling.value) return '骰子在桌上蹦迪，稍等一下…'
  if (!hasRolled.value) return '选好数量，点下面的按钮，把手气交给骰子'

  const values = dice.value
  if (values.every((v) => v === 6)) return '全是 6！欧皇降临 ✨'
  if (values.length > 1 && values.every((v) => v === values[0])) {
    return '豹子！' + total.value + ' 点，今晚手气爆棚 🎉'
  }
  if (values.every((v) => v <= 2)) return '点子有点小…下一把肯定反弹 💪'
  if (total.value >= values.length * 5) return '手气很旺，这把点数漂亮 🔥'
  return '点数已定！' + total.value + ' 点，继续再来？'
})

function clearTimers() {
  if (rollInterval) {
    clearInterval(rollInterval)
    rollInterval = null
  }
  if (rollTimeout) {
    clearTimeout(rollTimeout)
    rollTimeout = null
  }
}

function randomFace() {
  return Math.floor(Math.random() * 6) + 1
}

function setCount(n) {
  if (rolling.value || n === diceCount.value) return
  diceCount.value = n
  dice.value = Array.from({ length: n }, () => 1)
  hasRolled.value = false
}

function roll() {
  if (rolling.value) return
  rolling.value = true
  hasRolled.value = false
  clearTimers()

  // 滚动过程中快速切换随机面，停留约 0.95 秒后定格最终结果
  rollInterval = setInterval(() => {
    dice.value = Array.from({ length: diceCount.value }, randomFace)
  }, 80)

  rollTimeout = setTimeout(() => {
    clearTimers()
    dice.value = Array.from({ length: diceCount.value }, randomFace)
    rolling.value = false
    hasRolled.value = true
    if (typeof uni.vibrateShort === 'function') {
      try {
        uni.vibrateShort({ type: 'medium' })
      } catch (e) {
        // 忽略不支持的浏览器
      }
    }
  }, 950)
}

onUnload(clearTimers)

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/index/index' })
}
</script>

<style scoped>
.dc-screen {
  min-height: 100vh;
  background: linear-gradient(180deg, #1d1224 0%, #120e1e 44%, #0e0a1c 100%);
}

.dc-blob1 {
  top: -130px !important;
  left: -110px !important;
  background: #b45309 !important;
  opacity: 0.45 !important;
}

.dc-blob2 {
  top: 38% !important;
  right: -170px !important;
  background: #7c3aed !important;
  opacity: 0.36 !important;
}

.dc-screen > .topbar,
.dc-screen > .dc-head,
.dc-screen > .dc-count-block,
.dc-screen > .dc-tray,
.dc-screen > .dc-roll-btn,
.dc-screen > .dc-fineprint,
.dc-screen > .dc-suggest {
  position: relative;
  z-index: 1;
}

.dc-head {
  display: flex;
  flex-direction: column;
  padding: 4px 2px 0;
}

.dc-eyebrow {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 1.4px;
  color: #ffcd9d;
  margin-bottom: 10px;
}

.dc-heading {
  font-size: 31px;
  font-weight: 900;
  letter-spacing: -0.4px;
  line-height: 1.22;
  margin-bottom: 9px;
  background: linear-gradient(100deg, #ffffff 15%, #ffe3bf 58%, #ffb18c 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.dc-sub {
  font-size: 13.5px;
  line-height: 1.65;
  color: #b8acc4;
}

.dc-count-block {
  margin-top: 20px;
}

.dc-count-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 2px;
  margin-bottom: 10px;
}

.dc-label {
  font-size: 14px;
  font-weight: 800;
  color: #f4ecfa;
  letter-spacing: 0.3px;
}

.dc-label-aside {
  font-size: 11.5px;
  color: #9285a8;
}

.dc-counts {
  display: flex;
  gap: 9px;
}

.dc-counts.disabled {
  pointer-events: none;
}

.dc-count-pill {
  flex: 1;
  height: 50px;
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 4px;
  padding-top: 11px;
  border-radius: 17px;
  background: rgba(255, 255, 255, 0.055);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #b8acc4;
  cursor: pointer;
  transition: transform 0.14s ease, background 0.2s ease, color 0.2s ease, opacity 0.2s ease;
}

.dc-counts.disabled .dc-count-pill {
  opacity: 0.55;
}

.dc-counts.disabled .dc-count-pill.active {
  opacity: 0.95;
}

.dc-count-pill:active {
  transform: scale(0.96);
}

.dc-count-pill.active {
  color: #2b1608;
  background: linear-gradient(135deg, #ffd9a3, #ff9d6c);
  border-color: transparent;
  box-shadow: 0 10px 24px rgba(255, 150, 100, 0.25);
}

.dc-count-num {
  font-size: 22px;
  font-weight: 900;
  line-height: 1;
}

.dc-count-unit {
  font-size: 13px;
  font-weight: 800;
}

.dc-tray {
  position: relative;
  margin-top: 16px;
  padding: 16px 16px 18px;
  border-radius: 32px;
  overflow: hidden;
  background:
    radial-gradient(circle at 12% 8%, rgba(255, 190, 112, 0.2), transparent 42%),
    radial-gradient(circle at 92% 92%, rgba(126, 231, 215, 0.16), transparent 46%),
    linear-gradient(155deg, #143140 0%, #101d32 46%, #1d1639 100%);
  border: 1px solid rgba(255, 255, 255, 0.13);
  box-shadow: 0 24px 50px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

.dc-tray-glow {
  position: absolute;
  width: 220px;
  height: 220px;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  background: radial-gradient(circle, rgba(255, 206, 130, 0.16) 0%, rgba(255, 206, 130, 0) 68%);
  pointer-events: none;
}

.dc-tray-ring {
  position: absolute;
  left: 7px;
  right: 7px;
  top: 7px;
  bottom: 7px;
  border-radius: 26px;
  border: 1px solid rgba(255, 255, 255, 0.065);
  pointer-events: none;
}

.dc-tray-top {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.dc-tray-brand {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 1.8px;
  color: rgba(235, 245, 255, 0.62);
}

.dc-tray-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #ffc66d;
  box-shadow: 0 0 0 4px rgba(255, 198, 109, 0.16);
}

.dc-total-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 12px;
  border-radius: 13px;
  background: rgba(8, 12, 24, 0.4);
  border: 1px solid rgba(255, 255, 255, 0.09);
}

.dc-total-label {
  font-size: 11px;
  font-weight: 700;
  color: #9fb4c4;
  letter-spacing: 0.3px;
}

.dc-total-num {
  min-width: 26px;
  text-align: center;
  font-size: 20px;
  font-weight: 900;
  line-height: 1;
  color: #ffe0a8;
}

.dc-dice-row {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 11px;
  min-height: 172px;
  padding: 16px 0 10px;
}

.dc-die {
  display: flex;
  flex-wrap: wrap;
  flex-shrink: 0;
  box-sizing: border-box;
  background: linear-gradient(145deg, #fffdf7 0%, #f1eef8 46%, #d9d3e6 100%);
  border: 1px solid rgba(255, 255, 255, 0.75);
  box-shadow:
    inset 0 3px 3px rgba(255, 255, 255, 0.95),
    inset 0 -7px 10px rgba(95, 78, 130, 0.2),
    0 14px 22px rgba(0, 0, 0, 0.38),
    0 3px 0 rgba(255, 255, 255, 0.3);
  transition: width 0.2s ease, height 0.2s ease, border-radius 0.2s ease, padding 0.2s ease;
}

.dc-tray.count-1 .dc-die {
  width: 108px;
  height: 108px;
  padding: 12px;
  border-radius: 29px;
}

.dc-tray.count-2 .dc-die {
  width: 94px;
  height: 94px;
  padding: 11px;
  border-radius: 24px;
}

.dc-tray.count-3 .dc-die {
  width: 76px;
  height: 76px;
  padding: 9px;
  border-radius: 20px;
}

.dc-tray.rolling .dc-die {
  animation: dcShake 0.26s linear infinite;
}

.dc-tray.rolled .dc-die {
  animation: dcLand 0.46s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
}

.dc-cell {
  width: 33.333%;
  height: 33.333%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dc-pip {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: radial-gradient(circle at 36% 30%, #5f687d, #171c2b 72%);
  box-shadow: inset 0 -1px 1px rgba(255, 255, 255, 0.18), 0 1px 0 rgba(255, 255, 255, 0.6);
}

.dc-tray.count-1 .dc-pip {
  width: 19px;
  height: 19px;
}

.dc-tray.count-1 .dc-pip.big {
  width: 30px;
  height: 30px;
}

.dc-tray.count-2 .dc-pip {
  width: 15px;
  height: 15px;
}

.dc-tray.count-3 .dc-pip {
  width: 11px;
  height: 11px;
}

.dc-status {
  position: relative;
  z-index: 1;
  min-height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 0 8px;
  font-size: 13px;
  line-height: 1.55;
  font-weight: 700;
  color: #cbd9e6;
}

.dc-roll-btn {
  margin-top: 16px;
  height: 58px;
  border-radius: 20px;
  font-size: 18px;
  font-weight: 900;
  letter-spacing: 1px;
  color: #2a1608;
  background: linear-gradient(135deg, #ffd9a3, #ff976b);
  box-shadow: 0 14px 32px rgba(255, 140, 96, 0.3);
  transition: transform 0.15s ease, opacity 0.15s ease;
}

.dc-roll-btn[disabled] {
  opacity: 0.82;
  color: #2a1608;
  background: linear-gradient(135deg, #f4cda0, #e99b7b);
  box-shadow: 0 8px 22px rgba(255, 140, 96, 0.16);
  transform: none;
  cursor: default;
}

.dc-btn-press {
  transform: scale(0.97);
  opacity: 0.92;
}

.dc-fineprint {
  display: block;
  margin-top: 10px;
  text-align: center;
  font-size: 11px;
  line-height: 1.5;
  color: #857b99;
}

.dc-suggest {
  margin-top: 22px;
  padding: 16px 15px 8px;
  border-radius: 24px;
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.06), rgba(255, 255, 255, 0.025));
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.dc-suggest-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.dc-suggest-title {
  font-size: 14px;
  font-weight: 900;
  color: #f4ecfa;
  letter-spacing: 0.3px;
}

.dc-suggest-aside {
  font-size: 11px;
  color: #9285a8;
}

.dc-suggest-row {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 9px 0 11px;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.dc-suggest-icon {
  width: 34px;
  height: 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  flex-shrink: 0;
  font-size: 16px;
  line-height: 1;
}

.dc-suggest-icon.icon-amber {
  background: rgba(255, 200, 100, 0.14);
}

.dc-suggest-icon.icon-cyan {
  background: rgba(111, 242, 220, 0.13);
}

.dc-suggest-icon.icon-coral {
  background: rgba(255, 140, 112, 0.14);
}

.dc-suggest-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding-top: 1px;
}

.dc-suggest-name {
  font-size: 13.5px;
  font-weight: 800;
  color: #f1e9fa;
  line-height: 1.35;
}

.dc-suggest-desc {
  font-size: 12px;
  line-height: 1.6;
  color: #9d91b1;
}

@keyframes dcShake {
  0% {
    transform: translate(0, 0) rotate(0deg);
  }
  25% {
    transform: translate(-3px, -5px) rotate(-7deg);
  }
  50% {
    transform: translate(3px, -2px) rotate(5deg);
  }
  75% {
    transform: translate(-2px, 2px) rotate(-3deg);
  }
  100% {
    transform: translate(0, -2px) rotate(0deg);
  }
}

@keyframes dcLand {
  0% {
    opacity: 0.4;
    transform: translateY(-20px) rotate(-14deg) scale(0.9);
  }
  60% {
    opacity: 1;
    transform: translateY(3px) rotate(4deg) scale(1.04);
  }
  100% {
    opacity: 1;
    transform: translateY(0) rotate(0deg) scale(1);
  }
}

@media (max-width: 360px) {
  .dc-heading {
    font-size: 28px;
  }

  .dc-dice-row {
    gap: 8px;
  }

  .dc-tray.count-3 .dc-die {
    width: 70px;
    height: 70px;
    padding: 8px;
  }
}
</style>
