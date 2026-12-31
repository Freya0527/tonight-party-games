<template>
  <view class="screen home">
    <view class="bg-decor">
      <view class="blob b1"></view>
      <view class="blob b2"></view>
      <view class="blob b3"></view>
    </view>

    <view class="screen-inner">
      <view class="topbar home-top">
        <view class="brand">
          <view class="brand-mark">🎉</view>
          <view class="brand-name">今晚开局</view>
        </view>
        <view class="pill pill-lime">
          <view class="live-dot"></view>
          今晚已就位
        </view>
      </view>

      <view class="hero fade-up">
        <view class="hero-kicker">聚会不需要冷场</view>
        <view class="hero-title">今晚，<text class="accent">开局！</text></view>
        <view class="hero-sub">一台手机，一屋朋友。卧底、真心话、抽签、骰子，想玩哪个点哪个。</view>
      </view>

      <view v-if="store.savedCode" class="resume-card fade-up" @click="resumeRoom">
        <view class="resume-icon">↩</view>
        <view class="grow">
          <view class="resume-title">继续房间 {{ store.savedCode }}</view>
          <view class="resume-sub">{{ store.room ? '你还在房间里，点这里回去' : '正在恢复你的房间…' }}</view>
        </view>
        <view class="resume-arrow">›</view>
      </view>

      <!-- 联机主推 -->
      <view class="feature-card fade-up">
        <view class="fc-glow"></view>
        <view class="fc-ring r1"></view>
        <view class="fc-ring r2"></view>
        <view class="fc-top">
          <view class="pill fc-pill">多人联机 · 谁是卧底</view>
          <view class="fc-people">4–10 人同房</view>
        </view>
        <view class="fc-emoji">🕵️</view>
        <view class="fc-title">“我说的都是真的，<br />除了一个词。”</view>
        <view class="fc-desc">一人一个词，轮流描述。找出拿着相似词、却和大家不一样的那个人。</view>
        <view class="fc-tags">
          <view class="fc-tag">轮流发言</view>
          <view class="fc-tag">匿名投票</view>
          <view class="fc-tag">实时联机</view>
        </view>
        <button class="btn btn-primary fc-btn" @click="openSheet('create')">
          <text>开一间房</text>
          <text class="fc-btn-arrow">→</text>
        </button>
        <view class="fc-foot" @click="openSheet('join')">
          有房号了？<text class="fc-foot-link">直接加入</text>
        </view>
      </view>

      <view class="section-head">
        <view class="section-title">不用等人，拿起来就玩</view>
        <view class="section-note">单机 · 传手机</view>
      </view>

      <view class="mini-grid">
        <view class="mini-card td-card fade-up" @click="go('/pages/truth-dare/index')">
          <view class="mini-emoji">🎭</view>
          <view class="mini-body">
            <view class="mini-title">真心话大冒险</view>
            <view class="mini-desc">抽一张卡，回答或挑战</view>
          </view>
          <view class="mini-go">↗</view>
        </view>
        <view class="mini-row">
          <view class="mini-card half lots-card fade-up" @click="go('/pages/draw-lots/index')">
            <view class="mini-emoji">🎟️</view>
            <view class="mini-title">抽签分组</view>
            <view class="mini-desc">公平分队，拒绝黑幕</view>
            <view class="mini-go corner">↗</view>
          </view>
          <view class="mini-card half dice-card fade-up" @click="go('/pages/dice/index')">
            <view class="mini-emoji">🎲</view>
            <view class="mini-title">摇骰子</view>
            <view class="mini-desc">1–3 颗，输赢交给运气</view>
            <view class="mini-go corner">↗</view>
          </view>
        </view>
      </view>

      <view class="how-card card fade-up">
        <view class="how-title">联机怎么玩？</view>
        <view class="how-steps">
          <view class="how-step">
            <view class="how-num">1</view>
            <view class="how-text">房主创建房间</view>
          </view>
          <view class="how-line"></view>
          <view class="how-step">
            <view class="how-num">2</view>
            <view class="how-text">朋友输入房号</view>
          </view>
          <view class="how-line"></view>
          <view class="how-step">
            <view class="how-num">3</view>
            <view class="how-text">人齐即可开局</view>
          </view>
        </view>
      </view>

      <view class="footnote">
        <view>不用下载 App · 打开网页就能玩</view>
        <view class="footnote-accent">今晚的快乐，从这一局开始。</view>
      </view>
    </view>

    <!-- 创建 / 加入房间 -->
    <view v-if="sheetOpen" class="sheet-mask" @click="closeSheet">
      <view class="sheet" @click.stop>
        <view class="sheet-handle"></view>
        <view class="sheet-head">
          <view>
            <view class="sheet-title">{{ mode === 'create' ? '开一间房' : '加入房间' }}</view>
            <view class="sheet-sub">{{ mode === 'create' ? '先告诉大家怎么称呼你' : '输入朋友分享的 4 位房号' }}</view>
          </view>
          <view class="sheet-close" @click="closeSheet">✕</view>
        </view>

        <view class="tabs">
          <view class="tab" :class="{ active: mode === 'create' }" @click="switchMode('create')">创建房间</view>
          <view class="tab" :class="{ active: mode === 'join' }" @click="switchMode('join')">加入房间</view>
        </view>

        <view class="form-label">你的昵称</view>
        <view class="input-wrap">
          <input
            v-model="nickname"
            class="field"
            type="text"
            :maxlength="10"
            placeholder="比如：阿伟 / 小美"
            placeholder-style="color: #7d7499"
            confirm-type="done"
            @confirm="onJoinConfirm"
          />
          <view class="input-count">{{ nickname.length }}/10</view>
        </view>

        <template v-if="mode === 'join'">
          <view class="form-label">房间号</view>
          <view class="input-wrap">
            <input
              v-model="code"
              class="field code-field"
              type="text"
              :maxlength="4"
              placeholder="4 位字母 / 数字"
              placeholder-style="color: #7d7499"
              confirm-type="done"
              @confirm="onJoinConfirm"
            />
          </view>
        </template>

        <view v-if="formError" class="toast-inline">{{ formError }}</view>

        <button
          class="btn btn-primary submit-btn"
          :disabled="submitting"
          :loading="submitting"
          @click="onJoinConfirm"
        >
          {{ submitting ? '正在进入…' : mode === 'create' ? '创建房间，我去叫人' : '进入房间' }}
        </button>
        <view class="sheet-tip">
          {{ mode === 'create' ? '创建后会生成 4 位房号，发给朋友就行' : '房间开局后就进不去啦，速度要快' }}
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, watch } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import {
  store,
  createRoom,
  joinRoom,
  clearRejoinFailed,
  loadNickname,
  saveNickname,
  MAX_NICKNAME
} from '../../core/socket.js'

const sheetOpen = ref(false)
const mode = ref('create')
const nickname = ref('')
const code = ref('')
const submitting = ref(false)
const formError = ref('')

onLoad(() => {
  nickname.value = loadNickname()
})

onShow(() => {
  if (store.rejoinFailed) {
    uni.showToast({ title: store.rejoinFailed, icon: 'none', duration: 2200 })
    clearRejoinFailed()
  }
})

watch(
  () => store.rejoinFailed,
  (msg) => {
    if (msg) {
      uni.showToast({ title: msg, icon: 'none', duration: 2200 })
      clearRejoinFailed()
    }
  }
)

function go(url) {
  uni.navigateTo({ url })
}

function openSheet(initialMode) {
  if (!nickname.value) nickname.value = loadNickname()
  mode.value = initialMode
  formError.value = ''
  sheetOpen.value = true
}

function closeSheet() {
  if (submitting.value) return
  sheetOpen.value = false
  formError.value = ''
}

function switchMode(next) {
  if (submitting.value || mode.value === next) return
  mode.value = next
  formError.value = ''
}

function validateNickname() {
  const name = nickname.value.replace(/\s+/g, ' ').trim()
  if (!name) return { error: '先给自己起个昵称吧' }
  if (Array.from(name).length > MAX_NICKNAME) return { error: `昵称最多 ${MAX_NICKNAME} 个字` }
  return { name }
}

async function onJoinConfirm() {
  if (submitting.value) return
  formError.value = ''
  const { name, error } = validateNickname()
  if (error) {
    formError.value = error
    return
  }
  if (mode.value === 'join') {
    const normalized = code.value.trim().toUpperCase()
    code.value = normalized
    if (normalized.length !== 4) {
      formError.value = '请输入 4 位房号'
      return
    }
  }

  submitting.value = true
  saveNickname(name)
  try {
    if (mode.value === 'create') {
      await createRoom(name)
    } else {
      await joinRoom(code.value.trim().toUpperCase(), name)
    }
    sheetOpen.value = false
    uni.navigateTo({ url: '/pages/room/index' })
  } catch (err) {
    formError.value = err && err.message ? err.message : '出了点小问题，请再试一次'
  } finally {
    submitting.value = false
  }
}

function resumeRoom() {
  if (store.room) {
    uni.navigateTo({ url: '/pages/room/index' })
    return
  }
  if (store.rejoinFailed) {
    uni.showToast({ title: store.rejoinFailed, icon: 'none' })
    return
  }
  uni.navigateTo({ url: '/pages/room/index' })
}
</script>

<style scoped>
.home {
  padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 34px);
}

.home-top {
  margin-bottom: 8px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
}

.brand-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 12px;
  background: rgba(217, 255, 106, 0.14);
  border: 1px solid rgba(217, 255, 106, 0.24);
  font-size: 17px;
}

.brand-name {
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.4px;
}

.live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--lime);
  animation: pulseSoft 1.6s ease infinite;
}

.hero {
  padding: 16px 2px 22px;
}

.hero-kicker {
  display: inline-block;
  margin-bottom: 12px;
  color: var(--lime);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 2px;
}

.hero-title {
  font-size: 44px;
  line-height: 1.08;
  font-weight: 900;
  letter-spacing: -1px;
  color: #fff;
}

.hero-title .accent {
  color: var(--lime);
  position: relative;
}

.hero-sub {
  margin-top: 14px;
  max-width: 330px;
  color: var(--muted);
  font-size: 14px;
  line-height: 1.75;
}

.resume-card {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
  padding: 12px 14px;
  border-radius: 18px;
  background: rgba(217, 255, 106, 0.1);
  border: 1px solid rgba(217, 255, 106, 0.28);
  cursor: pointer;
}

.resume-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 12px;
  background: var(--lime);
  color: #1a1d08;
  font-size: 18px;
  font-weight: 900;
}

.resume-title {
  font-size: 14px;
  font-weight: 800;
  color: var(--lime);
}

.resume-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--muted);
}

.resume-arrow {
  font-size: 24px;
  color: var(--lime);
  line-height: 1;
}

.feature-card {
  position: relative;
  overflow: hidden;
  margin-bottom: 26px;
  padding: 20px 20px 18px;
  border-radius: 28px;
  background: linear-gradient(150deg, #2a1858 0%, #3b1d59 46%, #6a2e45 100%);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 24px 60px rgba(8, 4, 20, 0.55);
  animation-delay: 0.08s;
}

.fc-glow {
  position: absolute;
  width: 220px;
  height: 220px;
  right: -70px;
  top: 48px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 122, 89, 0.42), rgba(255, 122, 89, 0));
  pointer-events: none;
}

.fc-ring {
  position: absolute;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.09);
  pointer-events: none;
}

.fc-ring.r1 {
  width: 200px;
  height: 200px;
  right: -60px;
  top: 38px;
}

.fc-ring.r2 {
  width: 280px;
  height: 280px;
  right: -100px;
  top: -2px;
  border-color: rgba(255, 255, 255, 0.06);
}

.fc-top {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.fc-pill {
  background: rgba(255, 255, 255, 0.13);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.12);
}

.fc-people {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.66);
  white-space: nowrap;
}

.fc-emoji {
  position: relative;
  margin-top: 14px;
  font-size: 54px;
  line-height: 1;
  filter: drop-shadow(0 12px 18px rgba(0, 0, 0, 0.35));
  animation: floatY 4s ease-in-out infinite;
  transform-origin: center;
}

.fc-title {
  position: relative;
  margin-top: 12px;
  font-size: 26px;
  line-height: 1.32;
  font-weight: 900;
  letter-spacing: -0.4px;
  color: #fff;
}

.fc-desc {
  position: relative;
  margin-top: 10px;
  max-width: 300px;
  font-size: 13.5px;
  line-height: 1.75;
  color: rgba(255, 255, 255, 0.72);
}

.fc-tags {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 14px;
}

.fc-tag {
  padding: 5px 10px;
  border-radius: 9px;
  background: rgba(10, 6, 24, 0.28);
  color: #ffe9e2;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.2;
}

.fc-btn {
  position: relative;
  margin-top: 18px;
  height: 54px;
  border-radius: 18px;
  justify-content: space-between;
  padding: 0 22px;
  font-size: 17px;
}

.fc-btn-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(20, 26, 6, 0.12);
  font-size: 18px;
  font-weight: 700;
}

.fc-foot {
  position: relative;
  margin-top: 12px;
  text-align: center;
  font-size: 12.5px;
  color: rgba(255, 255, 255, 0.62);
  padding: 4px 0 2px;
}

.fc-foot-link {
  color: var(--lime);
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 13px;
  padding: 0 2px;
}

.section-title {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0.2px;
}

.section-note {
  font-size: 12px;
  color: var(--dim);
}

.mini-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 22px;
}

.mini-row {
  display: flex;
  gap: 12px;
}

.mini-card {
  position: relative;
  overflow: hidden;
  cursor: pointer;
  border-radius: 24px;
  border: 1px solid var(--line);
  transition: transform 0.15s ease;
}

.mini-card:active {
  transform: scale(0.98);
}

.td-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px;
  background: linear-gradient(130deg, #3c1b24 0%, #4a1f2e 50%, #2b1632 100%);
  min-height: 96px;
  animation-delay: 0.1s;
}

.td-card::after {
  content: '';
  position: absolute;
  width: 120px;
  height: 120px;
  right: -40px;
  top: -44px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 95, 150, 0.45), rgba(255, 95, 150, 0));
}

.mini-emoji {
  font-size: 34px;
  line-height: 1;
  flex-shrink: 0;
}

.td-card .mini-emoji {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.09);
  font-size: 30px;
}

.mini-body {
  flex: 1;
  min-width: 0;
  position: relative;
}

.mini-title {
  font-size: 16.5px;
  font-weight: 800;
  color: #fff;
  line-height: 1.3;
}

.mini-desc {
  margin-top: 4px;
  font-size: 12.5px;
  line-height: 1.5;
  color: rgba(255, 255, 255, 0.62);
}

.mini-go {
  position: relative;
  font-size: 20px;
  color: rgba(255, 255, 255, 0.7);
}

.mini-card.half {
  flex: 1;
  min-width: 0;
  min-height: 150px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}

.mini-card.half .mini-emoji {
  font-size: 32px;
  margin-bottom: 12px;
}

.lots-card {
  background: linear-gradient(145deg, #2e1b55 0%, #3a2168 55%, #22153f 100%);
  animation-delay: 0.14s;
}

.dice-card {
  background: linear-gradient(145deg, #123039 0%, #16404a 55%, #10222f 100%);
  animation-delay: 0.18s;
}

.mini-go.corner {
  position: absolute;
  right: 14px;
  top: 14px;
  font-size: 16px;
  color: rgba(255, 255, 255, 0.45);
}

.how-card {
  padding: 16px 16px 15px;
  margin-bottom: 24px;
  animation-delay: 0.2s;
}

.how-title {
  font-size: 13px;
  font-weight: 800;
  color: var(--ink);
  margin-bottom: 13px;
  padding-left: 2px;
}

.how-steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  align-items: start;
}

.how-step {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 7px;
  min-width: 0;
}

.how-num {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: rgba(217, 255, 106, 0.14);
  color: var(--lime);
  font-size: 11px;
  font-weight: 800;
}

.how-text {
  font-size: 12px;
  line-height: 1.35;
  color: var(--muted);
}

.how-line {
  display: none;
}

.footnote {
  text-align: center;
  font-size: 11.5px;
  line-height: 1.9;
  color: var(--dim);
}

.footnote-accent {
  color: rgba(255, 255, 255, 0.48);
}

/* ---------- sheet ---------- */
.sheet-mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 50;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(5, 3, 14, 0.66);
  backdrop-filter: blur(4px);
  animation: maskIn 0.2s ease both;
}

.sheet {
  width: 100%;
  max-width: 520px;
  max-height: 92vh;
  overflow-y: auto;
  padding: 10px 22px calc(env(safe-area-inset-bottom, 0px) + 22px);
  border-radius: 28px 28px 0 0;
  background: #1a1430;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-bottom: none;
  box-shadow: 0 -20px 60px rgba(0, 0, 0, 0.5);
  animation: sheetUp 0.28s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  box-sizing: border-box;
}

.sheet-handle {
  width: 38px;
  height: 4px;
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.22);
  margin: 0 auto 16px;
}

.sheet-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 16px;
}

.sheet-title {
  font-size: 23px;
  font-weight: 900;
  letter-spacing: -0.3px;
}

.sheet-sub {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--muted);
}

.sheet-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.07);
  color: var(--muted);
  font-size: 14px;
  cursor: pointer;
  flex-shrink: 0;
}

.tabs {
  display: flex;
  gap: 4px;
  padding: 4px;
  margin-bottom: 18px;
  border-radius: 15px;
  background: rgba(0, 0, 0, 0.25);
}

.tab {
  flex: 1;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--muted);
  transition: all 0.18s ease;
  cursor: pointer;
}

.tab.active {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.2);
}

.form-label {
  margin: 0 2px 8px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--muted);
  letter-spacing: 0.3px;
}

.input-wrap {
  position: relative;
  margin-bottom: 14px;
}

.input-wrap .field {
  padding-right: 62px;
}

.input-wrap .field.code-field {
  padding-right: 16px;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: 5px;
}

.input-count {
  position: absolute;
  right: 14px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 11px;
  color: var(--dim);
  pointer-events: none;
}

.submit-btn {
  margin-top: 6px;
}

.sheet-tip {
  margin-top: 11px;
  text-align: center;
  font-size: 11.5px;
  color: var(--dim);
}

@keyframes sheetUp {
  from {
    transform: translateY(40px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

@keyframes maskIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
</style>
