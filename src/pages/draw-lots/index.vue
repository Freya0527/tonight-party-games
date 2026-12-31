<template>
  <view class="screen dl-screen">
    <view class="bg-decor">
      <view class="blob b1 dl-blob1"></view>
      <view class="blob b2 dl-blob2"></view>
    </view>

    <view class="topbar">
      <view class="icon-btn" hover-class="press" @click="goBack">‹</view>
      <text class="topbar-title">抽签分组</text>
      <view class="pill pill-lime">单机</view>
    </view>

    <view class="dl-head fade-up">
      <text class="dl-eyebrow">🧩 专治选择困难</text>
      <text class="dl-heading">公平分组，拒绝黑幕</text>
      <text class="dl-sub">谁和谁一队，交给运气。输入名字、选好组数，剩下的让洗牌来解决。</text>
    </view>

    <view class="dl-panel fade-up">
      <view class="dl-label-row">
        <text class="dl-label">参与名单</text>
        <view class="dl-label-right">
          <text v-if="namesText" class="dl-clear" @click="clearNames">清空</text>
          <view class="dl-count" :class="{ over: tooMany }">
            {{ tooMany ? '最多 24 人' : '已识别 ' + names.length + ' 人' }}
          </view>
        </view>
      </view>

      <textarea
        v-model="namesText"
        class="dl-textarea"
        placeholder="每行一个名字，或用空格、逗号分开&#10;例如：小明 小红 阿伟 小美 阿强"
        placeholder-style="color: #6f6689; line-height: 1.55;"
        :maxlength="-1"
        :show-confirm-bar="false"
        cursor-spacing="24"
        auto-height
      ></textarea>
      <view class="dl-hint-row">
        <text class="dl-hint">重名只算一次 · 名单只保存在这台手机上</text>
        <text v-if="names.length < 2" class="dl-hint-warn">至少 2 个名字</text>
        <text v-else-if="tooMany" class="dl-hint-warn">名字有点多，先分批分吧</text>
      </view>

      <view class="dl-section">
        <view class="dl-label-row">
          <text class="dl-label">分成几组</text>
          <text class="dl-label-aside">最多 6 组</text>
        </view>
        <view v-if="groupOptions.length" class="dl-group-pills">
          <view
            v-for="n in groupOptions"
            :key="n"
            class="dl-group-pill"
            :class="{ active: n === groupCount }"
            @click="selectGroups(n)"
          >
            {{ n }} 组
          </view>
        </view>
        <view v-else class="dl-group-empty">
          <text>输入至少 2 个名字后，这里会给出可选组数</text>
        </view>
      </view>

      <button
        class="btn dl-draw-btn"
        :disabled="names.length < 2 || tooMany"
        hover-class="dl-btn-press"
        @click="drawGroups"
      >
        {{ groups ? '重新分组 ↻' : '开始分组 ✨' }}
      </button>
    </view>

    <view v-if="groups" class="dl-result">
      <view class="dl-result-head">
        <view class="dl-result-title-wrap">
          <view class="dl-result-spark"></view>
          <text class="dl-result-title">分组结果</text>
        </view>
        <text class="dl-result-meta">共 {{ names.length }} 人 · {{ groups.length }} 组</text>
      </view>

      <view class="dl-groups">
        <view
          v-for="(g, gi) in groups"
          :key="roundKey + '-' + gi"
          class="dl-group"
          :class="'tone-' + gi"
          :style="{ animationDelay: gi * 60 + 'ms' }"
        >
          <view class="dl-group-head">
            <view class="dl-group-title-wrap">
              <view class="dl-group-badge">{{ gi + 1 }}</view>
              <text class="dl-group-title">第 {{ gi + 1 }} 组</text>
            </view>
            <text class="dl-group-count">{{ g.length }} 人</text>
          </view>
          <view class="dl-members">
            <view v-for="(m, mi) in g" :key="mi" class="dl-member">
              <view class="dl-member-dot"></view>
              <text class="dl-member-name">{{ m }}</text>
            </view>
          </view>
        </view>
      </view>

      <view class="dl-note">
        <text class="dl-note-ico">🎲</text>
        <text>先打乱名单，再轮流分到各组，所以每组人数最多只相差 1 人。不满意？点上面再来一次。</text>
      </view>
    </view>

    <view v-else class="dl-empty-tip">
      <view class="dl-empty-icon-wrap"><text class="dl-empty-icon">🃏</text></view>
      <view class="dl-empty-copy">
        <text class="dl-empty-title">分组结果会出现在这里</text>
        <text class="dl-empty-sub">适合组队、分房间、决定谁先上</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { onLoad } from '@dcloudio/uni-app'

const STORAGE_KEY = 'pg_lots_names_v1'
const MAX_PEOPLE = 24
const MAX_GROUPS = 6

const namesText = ref('')
const groupCount = ref(2)
const groups = ref(null)
const roundKey = ref(0)

const names = computed(() => {
  const seen = new Set()
  const out = []
  String(namesText.value || '')
    .split(/[\s,，、;；]+/)
    .forEach((token) => {
      const name = token.trim()
      if (name && !seen.has(name)) {
        seen.add(name)
        out.push(name)
      }
    })
  return out
})

const tooMany = computed(() => names.value.length > MAX_PEOPLE)

const groupOptions = computed(() => {
  const max = Math.min(MAX_GROUPS, names.value.length)
  const arr = []
  for (let n = 2; n <= max; n++) arr.push(n)
  return arr
})

watch(names, (val) => {
  const max = Math.min(MAX_GROUPS, val.length)
  if (max < 2) groupCount.value = 2
  else if (groupCount.value > max) groupCount.value = max
  groups.value = null
})

watch(groupCount, () => {
  groups.value = null
})

watch(namesText, (val) => {
  try {
    uni.setStorageSync(STORAGE_KEY, val)
  } catch (e) {
    // 存储不可用（无痕模式等）不影响本次分组
  }
})

onLoad(() => {
  try {
    const saved = uni.getStorageSync(STORAGE_KEY)
    if (typeof saved === 'string' && saved) namesText.value = saved
  } catch (e) {
    // 忽略读取失败
  }
})

function selectGroups(n) {
  if (groupCount.value === n) return
  groupCount.value = n
}

function clearNames() {
  namesText.value = ''
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

function drawGroups() {
  const list = names.value
  if (list.length < 2 || tooMany.value) return

  const k = Math.min(groupCount.value, Math.min(MAX_GROUPS, list.length))
  const shuffled = shuffle([...list])
  const buckets = Array.from({ length: k }, () => [])
  shuffled.forEach((name, i) => {
    buckets[i % k].push(name)
  })
  groups.value = buckets
  roundKey.value++
  if (typeof uni.vibrateShort === 'function') {
    try {
      uni.vibrateShort({ type: 'light' })
    } catch (e) {
      // 忽略不支持的浏览器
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
.dl-screen {
  min-height: 100vh;
  background: linear-gradient(180deg, #0e1a24 0%, #0c0f1d 42%, #0e0a1c 100%);
}

.dl-blob1 {
  top: -130px !important;
  left: -100px !important;
  background: #0f766e !important;
  opacity: 0.55 !important;
}

.dl-blob2 {
  top: 36% !important;
  right: -160px !important;
  background: #6d28d9 !important;
  opacity: 0.36 !important;
}

.dl-screen > .topbar,
.dl-screen > .dl-head,
.dl-screen > .dl-panel,
.dl-screen > .dl-result,
.dl-screen > .dl-empty-tip {
  position: relative;
  z-index: 1;
}

.dl-head {
  display: flex;
  flex-direction: column;
  padding: 4px 2px 0;
}

.dl-eyebrow {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 1.4px;
  color: #8ef0d8;
  margin-bottom: 10px;
}

.dl-heading {
  font-size: 31px;
  font-weight: 900;
  letter-spacing: -0.4px;
  line-height: 1.22;
  margin-bottom: 9px;
  background: linear-gradient(100deg, #ffffff 15%, #e6ffb0 62%, #8ef0d8 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.dl-sub {
  font-size: 13.5px;
  line-height: 1.65;
  color: #aab4c8;
}

.dl-panel {
  margin-top: 20px;
  padding: 18px 16px 16px;
  border-radius: 26px;
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.085), rgba(255, 255, 255, 0.035));
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.24);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}

.dl-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.dl-label {
  font-size: 14px;
  font-weight: 800;
  color: #edf5f1;
  letter-spacing: 0.3px;
}

.dl-label-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.dl-clear {
  font-size: 12px;
  color: #9aa6b8;
  padding: 4px 2px;
  cursor: pointer;
}

.dl-clear:active {
  opacity: 0.65;
}

.dl-count {
  display: inline-flex;
  align-items: center;
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  color: #d9ff6a;
  background: rgba(217, 255, 106, 0.12);
  border: 1px solid rgba(217, 255, 106, 0.18);
  white-space: nowrap;
}

.dl-count.over {
  color: #ffb39c;
  background: rgba(255, 122, 89, 0.14);
  border-color: rgba(255, 122, 89, 0.22);
}

.dl-textarea {
  display: block;
  width: 100%;
  min-height: 148px;
  padding: 13px 14px;
  border-radius: 18px;
  background: rgba(7, 10, 18, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #f6f2ff;
  font-size: 16px;
  line-height: 1.6;
  font-family: inherit;
  outline: none;
  resize: none;
  box-sizing: border-box;
}

.dl-hint-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-top: 8px;
}

.dl-hint {
  font-size: 11.5px;
  line-height: 1.5;
  color: #7f8ea3;
}

.dl-hint-warn {
  font-size: 11.5px;
  line-height: 1.5;
  color: #ffb39c;
  font-weight: 700;
  white-space: nowrap;
}

.dl-section {
  margin-top: 18px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.dl-label-aside {
  font-size: 11.5px;
  color: #7f8ea3;
}

.dl-group-pills {
  display: flex;
  gap: 8px;
}

.dl-group-pill {
  flex: 1;
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 15px;
  background: rgba(255, 255, 255, 0.055);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #b4bfd1;
  font-size: 14px;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.14s ease, background 0.2s ease, color 0.2s ease;
  white-space: nowrap;
}

.dl-group-pill:active {
  transform: scale(0.95);
}

.dl-group-pill.active {
  color: #101a08;
  background: linear-gradient(135deg, #d9ff6a, #9ef0c0);
  border-color: transparent;
  box-shadow: 0 8px 20px rgba(180, 240, 120, 0.22);
}

.dl-group-empty {
  min-height: 46px;
  display: flex;
  align-items: center;
  padding: 0 14px;
  border-radius: 15px;
  border: 1px dashed rgba(255, 255, 255, 0.14);
  color: #7f8ea3;
  font-size: 12px;
  line-height: 1.5;
}

.dl-draw-btn {
  margin-top: 18px;
  height: 56px;
  border-radius: 18px;
  font-size: 17px;
  font-weight: 900;
  letter-spacing: 0.8px;
  color: #131c07;
  background: linear-gradient(135deg, #d9ff6a, #9ef0c0);
  box-shadow: 0 14px 30px rgba(170, 235, 130, 0.22);
  transition: transform 0.14s ease, opacity 0.14s ease;
}

.dl-btn-press {
  transform: scale(0.97);
  opacity: 0.92;
}

.dl-result {
  margin-top: 24px;
  animation: dlFade 0.35s ease both;
}

.dl-result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 2px;
  margin-bottom: 12px;
}

.dl-result-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dl-result-spark {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #d9ff6a;
  box-shadow: 0 0 0 4px rgba(217, 255, 106, 0.14);
}

.dl-result-title {
  font-size: 18px;
  font-weight: 900;
  color: #ffffff;
  letter-spacing: 0.3px;
}

.dl-result-meta {
  font-size: 12px;
  font-weight: 700;
  color: #9fb0bd;
  white-space: nowrap;
}

.dl-groups {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.dl-group {
  --accent: #d9ff6a;
  --accent-soft: rgba(217, 255, 106, 0.13);
  padding: 14px 14px 15px;
  border-radius: 22px;
  background: linear-gradient(160deg, rgba(255, 255, 255, 0.085), rgba(255, 255, 255, 0.03));
  border: 1px solid rgba(255, 255, 255, 0.09);
  animation: dlRise 0.44s cubic-bezier(0.2, 0.85, 0.3, 1) both;
}

.dl-group.tone-1 {
  --accent: #6ff2dc;
  --accent-soft: rgba(111, 242, 220, 0.13);
}

.dl-group.tone-2 {
  --accent: #c3adff;
  --accent-soft: rgba(195, 173, 255, 0.14);
}

.dl-group.tone-3 {
  --accent: #ffaa8d;
  --accent-soft: rgba(255, 170, 141, 0.14);
}

.dl-group.tone-4 {
  --accent: #ffd166;
  --accent-soft: rgba(255, 209, 102, 0.14);
}

.dl-group.tone-5 {
  --accent: #ff9dce;
  --accent-soft: rgba(255, 157, 206, 0.14);
}

.dl-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.dl-group-title-wrap {
  display: flex;
  align-items: center;
  gap: 9px;
}

.dl-group-badge {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: var(--accent-soft);
  border: 1px solid var(--accent-soft);
  color: var(--accent);
  font-size: 13px;
  font-weight: 900;
}

.dl-group-title {
  font-size: 16px;
  font-weight: 900;
  color: #ffffff;
  letter-spacing: 0.3px;
}

.dl-group-count {
  height: 25px;
  display: inline-flex;
  align-items: center;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
}

.dl-members {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.dl-member {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  max-width: 100%;
  padding: 8px 12px;
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.07);
}

.dl-member-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--accent);
  flex-shrink: 0;
}

.dl-member-name {
  font-size: 15px;
  line-height: 1.25;
  font-weight: 800;
  color: #f4f1ff;
  word-break: break-word;
}

.dl-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 14px;
  padding: 12px 13px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid rgba(255, 255, 255, 0.06);
  font-size: 11.5px;
  line-height: 1.65;
  color: #8d9caf;
}

.dl-note-ico {
  font-size: 13px;
  line-height: 1.5;
  flex-shrink: 0;
}

.dl-empty-tip {
  display: flex;
  align-items: center;
  gap: 13px;
  margin-top: 20px;
  padding: 16px 16px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.035);
  border: 1px dashed rgba(255, 255, 255, 0.12);
}

.dl-empty-icon-wrap {
  width: 46px;
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 15px;
  background: rgba(217, 255, 106, 0.09);
  flex-shrink: 0;
}

.dl-empty-icon {
  font-size: 24px;
  line-height: 1;
}

.dl-empty-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.dl-empty-title {
  font-size: 13.5px;
  font-weight: 800;
  color: #cbd5e2;
}

.dl-empty-sub {
  font-size: 11.5px;
  line-height: 1.5;
  color: #7f8ea3;
}

@keyframes dlFade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes dlRise {
  0% {
    opacity: 0;
    transform: translateY(16px) scale(0.97);
  }
  70% {
    opacity: 1;
    transform: translateY(-2px) scale(1.008);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@media (max-width: 360px) {
  .dl-heading {
    font-size: 28px;
  }

  .dl-hint-row {
    flex-direction: column;
    gap: 3px;
  }

  .dl-group-pill {
    font-size: 13px;
  }
}
</style>
