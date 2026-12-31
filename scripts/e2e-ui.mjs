/**
 * 手机视口真实浏览器端到端测试（Chrome DevTools Protocol）。
 * 前置：本地已启动服务（默认 http://127.0.0.1:3000），并启动可连接的 Chrome：
 *   chrome --headless=new --remote-debugging-port=9222 --user-data-dir=<temp>
 * 运行：node scripts/e2e-ui.mjs
 * 环境变量：E2E_BASE_URL、E2E_CDP_URL
 */
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:3000'
const CDP = process.env.E2E_CDP_URL || 'http://127.0.0.1:9222'
const OUT = 'artifacts'
fs.mkdirSync(OUT, { recursive: true })

const MOBILE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN'
}

const browser = await chromium.connectOverCDP(CDP)
const runtimeErrors = []
const steps = []
let passed = 0

function step(message) {
  steps.push(message)
  console.log(`  ✓ ${message}`)
}
function watch(page, label) {
  page.on('pageerror', (err) => runtimeErrors.push(`[${label}] pageerror: ${err.message}`))
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return
    // uni-app dev 提示/被拦截的震动/剪贴板权限不属于业务错误，这里只记录真实 console.error
    runtimeErrors.push(`[${label}] console.error: ${msg.text()}`)
  })
}
async function newMobilePage(label) {
  const context = await browser.newContext(MOBILE)
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  watch(page, label)
  await page.goto(BASE + '/', { waitUntil: 'networkidle' })
  await page.locator('.hero-title:visible').waitFor()
  return { context, page }
}
async function noHorizontalOverflow(page, label) {
  const dims = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth
  }))
  assert.ok(dims.sw <= dims.iw + 1, `${label} 出现横向溢出: scrollWidth=${dims.sw}, innerWidth=${dims.iw}`)
}
async function isButtonDisabled(page, selector) {
  return page.locator(selector).first().evaluate((el) => {
    return (
      el.disabled === true ||
      el.getAttribute('disabled') !== null ||
      el.classList.contains('uni-button-disabled') ||
      el.getAttribute('aria-disabled') === 'true'
    )
  })
}

// =====================================================================
// 1. 单机三页 + 首页（390×844 触屏手机视口）
// =====================================================================
console.log('\n[1/3] 首页与单机玩法')
const single = await newMobilePage('单机')
let page = single.page

await page.waitForTimeout(700) // 等首屏淡入动画播完再截图
await page.screenshot({ path: `${OUT}/01-home.png`, fullPage: true })
await noHorizontalOverflow(page, '首页')
const homeFit = await page.evaluate(() => {
  const card = document.querySelector('.how-card')?.getBoundingClientRect()
  const texts = [...document.querySelectorAll('.how-text')]
  return txtFit(texts, card)
  function txtFit(els, box) {
    return !!box && els.length === 3 && els.every((el) => {
      const r = el.getBoundingClientRect()
      return r.right <= box.right - 8 && r.left >= box.left + 8
    })
  }
})
assert.equal(homeFit, true, '首页“联机怎么玩”三步文字应完整落在卡片内')
step('首页加载正常、无横向溢出、三步说明完整落在卡片内')

// ---------- 真心话大冒险 ----------
await page.locator('.mini-card:visible').filter({ hasText: '真心话大冒险' }).click()
await page.locator('.td-heading:visible').waitFor()
assert.match(await page.locator('.td-heading:visible').innerText(), /敢不敢/)
assert.equal(await page.locator('.td-empty:visible').count(), 1, '未抽卡时展示牌堆封面')
assert.match(await page.locator('.td-meta:visible').innerText(), /牌堆剩余 56 张/)
await noHorizontalOverflow(page, '真心话大冒险')

await page.locator('.td-seg-item:visible').filter({ hasText: '真心话' }).click()
assert.equal(await page.locator('.td-empty:visible').count(), 1, '切换模式会清空当前卡牌')
assert.match(await page.locator('.td-meta:visible').innerText(), /牌堆剩余 30 张/)
await page.locator('.td-draw-btn:visible').click()
await page.locator('.td-card.is-truth:visible').waitFor()
assert.match(await page.locator('.td-type:visible').innerText(), /真心话/)
const truth1 = (await page.locator('.td-card.is-truth .td-text').innerText()).trim()
assert.ok(truth1.length >= 6, '真心话题目应有实际内容')
assert.match(await page.locator('.td-meta:visible').innerText(), /牌堆剩余 29 张/)

await page.locator('.td-draw-btn:visible').click()
await page.waitForFunction(
  (prev) => document.querySelector('.td-card.is-truth .td-text')?.innerText.trim() !== prev,
  truth1
)
const truth2 = (await page.locator('.td-card.is-truth .td-text').innerText()).trim()
assert.notEqual(truth1, truth2, '不会连续抽到同一张真心话')
assert.match(await page.locator('.td-meta:visible').innerText(), /牌堆剩余 28 张/)
step('真心话：抽卡、消耗牌堆、连续抽不重复、模式切换正常')

await page.locator('.td-seg-item:visible').filter({ hasText: '大冒险' }).click()
assert.equal(await page.locator('.td-empty:visible').count(), 1)
assert.match(await page.locator('.td-meta:visible').innerText(), /牌堆剩余 26 张/)
await page.locator('.td-draw-btn:visible').click()
await page.locator('.td-card.is-dare:visible').waitFor()
assert.match(await page.locator('.td-type:visible').innerText(), /大冒险/)
const dare1 = (await page.locator('.td-card.is-dare .td-text').innerText()).trim()
assert.ok(dare1.length >= 6)
await page.waitForTimeout(450)
await page.screenshot({ path: `${OUT}/02-truth-dare.png`, fullPage: true })
await page.locator('.td-draw-btn:visible').click()
await page.waitForFunction(
  (prev) => document.querySelector('.td-card.is-dare .td-text')?.innerText.trim() !== prev,
  dare1
)
assert.notEqual((await page.locator('.td-card.is-dare .td-text').innerText()).trim(), dare1)
assert.match(await page.locator('.td-meta:visible').innerText(), /牌堆剩余 24 张/)
step('大冒险：抽卡、换一张不重复、牌堆计数正确')

await page.locator('.td-seg-item:visible').filter({ hasText: '随机' }).click()
assert.equal(await page.locator('.td-empty:visible').count(), 1)
let prevRandom = null
for (let i = 0; i < 8; i++) {
  await page.locator('.td-draw-btn:visible').click()
  await page.locator('.td-card:visible').waitFor()
  const cls = (await page.locator('.td-card:visible').getAttribute('class')) || ''
  assert.match(cls, /is-(truth|dare)/, '随机模式只应出现真心话或大冒险')
  const type = cls.includes('is-truth') ? 'truth' : 'dare'
  const text = (await page.locator('.td-card .td-text:visible').innerText()).trim()
  assert.ok(text.length >= 6)
  if (prevRandom && prevRandom.type === type) {
    assert.notEqual(text, prevRandom.text, '同一牌型不连续重复')
  }
  prevRandom = { type, text }
}
step('随机模式连续抽 8 张：类型合法、文字非空、同牌型不连抽重复')

await page.locator('.topbar .icon-btn:visible').click()
await page.locator('.hero-title:visible').waitFor()
step('返回首页正常')

// ---------- 抽签分组 ----------
await page.locator('.mini-card:visible').filter({ hasText: '抽签分组' }).click()
await page.locator('.dl-heading:visible').waitFor()
assert.equal(await isButtonDisabled(page, '.dl-draw-btn:visible'), true, '少于 2 人时分组按钮应禁用')
assert.equal(await page.locator('.dl-result:visible').count(), 0)
assert.match(await page.locator('.dl-group-empty:visible').innerText(), /输入至少 2 个名字/)
await noHorizontalOverflow(page, '抽签分组')

await page.locator('textarea:visible').fill('小明 小红，阿伟\n小美、阿强,小明')
await page.waitForFunction(() => document.querySelector('.dl-count')?.innerText.includes('已识别 5 人'))
assert.equal(await isButtonDisabled(page, '.dl-draw-btn:visible'), false, '名单有效后按钮可用')
await page.locator('.dl-group-pill:visible').filter({ hasText: '3 组' }).click()
await page.locator('.dl-draw-btn:visible').click()
await page.locator('.dl-result:visible').waitFor()
await page.waitForTimeout(900) // 等分组卡片依次弹入后再读取/截图

async function readBuckets() {
  return page.locator('.dl-group:visible').evaluateAll((groups) =>
    groups.map((g) => ({
      title: (g.querySelector('.dl-group-title')?.innerText || '').trim(),
      names: [...g.querySelectorAll('.dl-member-name')].map((el) => el.innerText.trim())
    }))
  )
}
const expectedNames = ['小明', '小红', '阿伟', '小美', '阿强']
let buckets = await readBuckets()
assert.equal(buckets.length, 3)
assert.deepEqual(buckets.map((b) => b.names.length).sort((a, b) => a - b), [1, 2, 2], '5 人分 3 组应为 2/2/1')
assert.deepEqual(buckets.flatMap((b) => b.names).sort(), [...expectedNames].sort(), '每人恰好出现一次且重名只算一次')
assert.deepEqual(buckets.map((b) => b.title), ['第 1 组', '第 2 组', '第 3 组'])
assert.match(await page.locator('.dl-result-meta:visible').innerText(), /共 5 人 · 3 组/)
assert.match(await page.locator('.dl-draw-btn:visible').innerText(), /重新分组/)
await page.screenshot({ path: `${OUT}/03-draw-lots.png`, fullPage: true })
step('抽签分组：去重识别 5 人、分 3 组人数 2/2/1、每人恰好出现一次')

await page.locator('.dl-draw-btn:visible').click()
await page.waitForTimeout(150)
buckets = await readBuckets()
assert.deepEqual(buckets.map((b) => b.names.length).sort((a, b) => a - b), [1, 2, 2])
assert.deepEqual(buckets.flatMap((b) => b.names).sort(), [...expectedNames].sort())
step('重新分组：结果仍然覆盖全部 5 人且人数均衡')

// 刷新页面：名单会从本机存储恢复
await page.reload({ waitUntil: 'domcontentloaded' })
await page.locator('.dl-heading:visible').waitFor()
assert.match(await page.locator('.dl-count:visible').innerText(), /已识别 5 人/)
const savedText = await page.locator('textarea:visible').inputValue()
assert.ok(savedText.includes('小明') && savedText.includes('阿强'), '刷新后应恢复上次输入的名单')
step('抽签名单刷新后从本机存储恢复（仅保存在本机）')

// 修改为 2 人：只剩 2 组可选，自动重置结果
await page.locator('textarea:visible').fill('甲、乙')
await page.waitForFunction(() => document.querySelector('.dl-count')?.innerText.includes('已识别 2 人'))
assert.equal(await page.locator('.dl-result:visible').count(), 0, '改名单后旧分组结果应清空')
assert.equal(await page.locator('.dl-group-pill:visible').count(), 1)
assert.match(await page.locator('.dl-group-pill:visible').innerText(), /2 组/)
await page.locator('.dl-draw-btn:visible').click()
await page.locator('.dl-result:visible').waitFor()
buckets = await readBuckets()
assert.deepEqual(buckets.map((b) => b.names.length), [1, 1])
assert.deepEqual(buckets.flatMap((b) => b.names).sort(), ['乙', '甲'].sort())
step('改名单后重置结果，2 人只能选 2 组并一人一组')

await page.locator('.topbar .icon-btn:visible').click()
await page.locator('.hero-title:visible').waitFor()

// ---------- 摇骰子 ----------
await page.locator('.mini-card:visible').filter({ hasText: '摇骰子' }).click()
await page.locator('.dc-heading:visible').waitFor()
await noHorizontalOverflow(page, '摇骰子')
assert.equal(await page.locator('.dc-die:visible').count(), 2, '默认 2 颗骰子')
assert.match(await page.locator('.dc-count-pill.active:visible').innerText(), /2/)
assert.equal((await page.locator('.dc-total-num:visible').innerText()).trim(), '—')
assert.match(await page.locator('.dc-status:visible').innerText(), /选好数量/)

async function waitRollSettled() {
  await page.locator('.dc-roll-btn:visible').filter({ hasText: '摇一摇！' }).waitFor({ timeout: 6000 })
}
async function checkDiceSum(min, max) {
  const displayed = Number((await page.locator('.dc-total-num:visible').innerText()).trim())
  const pips = await page.locator('.dc-dice-row .dc-pip:visible').count()
  assert.ok(Number.isInteger(displayed) && displayed >= min && displayed <= max, `总点数应在 ${min}-${max} 之间，实际 ${displayed}`)
  assert.equal(pips, displayed, '骰面点数之和应等于显示的总点数')
  const status = await page.locator('.dc-status:visible').innerText()
  assert.ok(!status.includes('选好数量') && !status.includes('蹦迪'), '定格后应给出结果文案')
  return { total: displayed, pips }
}

await page.locator('.dc-roll-btn:visible').click()
await page.waitForFunction(() => document.querySelector('.dc-roll-btn')?.innerText.includes('摇骰中'), null, { timeout: 2000 })
assert.equal(await isButtonDisabled(page, '.dc-roll-btn:visible'), true, '摇骰过程中按钮应禁用')
assert.equal((await page.locator('.dc-total-num:visible').innerText()).trim(), '…')
await waitRollSettled()
const roll2 = await checkDiceSum(2, 12)
assert.equal(await page.locator('.dc-die:visible').count(), 2)
step(`摇骰子：2 颗骰子滚动→定格，总点数 ${roll2.total} 与 ${roll2.pips} 个点数一致`)

await page.locator('.dc-count-pill:visible').filter({ hasText: '3' }).click()
await page.locator('.dc-die:visible').nth(2).waitFor()
assert.equal((await page.locator('.dc-total-num:visible').innerText()).trim(), '—')
await page.locator('.dc-roll-btn:visible').click()
await waitRollSettled()
const roll3 = await checkDiceSum(3, 18)
assert.equal(await page.locator('.dc-die:visible').count(), 3)
await page.screenshot({ path: `${OUT}/04-dice.png`, fullPage: true })
step(`摇骰子：切到 3 颗重摇，总点数 ${roll3.total}，数量与合计正确`)

await page.locator('.dc-count-pill:visible').filter({ hasText: '1' }).click()
await page.waitForFunction(() => document.querySelectorAll('.dc-die').length === 1)
assert.equal((await page.locator('.dc-total-num:visible').innerText()).trim(), '—')
await page.locator('.dc-roll-btn:visible').click()
await waitRollSettled()
const roll1 = await checkDiceSum(1, 6)
step(`摇骰子：切回 1 颗重摇，总点数 ${roll1.total}`)

await page.locator('.topbar .icon-btn:visible').click()
await page.locator('.hero-title:visible').waitFor()
await page.setViewportSize({ width: 320, height: 640 })
await page.waitForTimeout(800)
await noHorizontalOverflow(page, '首页 320px')
const homeFit320 = await page.evaluate(() => {
  const card = document.querySelector('.how-card')?.getBoundingClientRect()
  return [...document.querySelectorAll('.how-text')].length === 3 && [...document.querySelectorAll('.how-text')].every((el) => {
    const r = el.getBoundingClientRect()
    return !!card && r.right <= card.right - 6 && r.left >= card.left + 6
  })
})
assert.equal(homeFit320, true, '320px 小屏下三步说明仍需完整显示')
await page.screenshot({ path: `${OUT}/05-home-320.png`, fullPage: true })
step('320px 窄屏首页无横向溢出、三步说明仍完整')
await single.context.close()

// =====================================================================
// 2. 四人真实联机：开房 → 加入 → 看词 → 重连 → 描述 → 投票 → 揭晓 → 回大厅
// =====================================================================
console.log('\n[2/3] 四人联机 · 谁是卧底（4 个独立浏览器上下文）')
const names = ['阿伟', '小美', '阿强', '小丽']
const players = []
for (const name of names) {
  const p = await newMobilePage(name)
  players.push({ name, ...p })
}
const [host, ...guests] = players

// 房主创建房间
await host.page.locator('.fc-btn:visible').click()
await host.page.locator('.sheet:visible').waitFor()
assert.match(await host.page.locator('.sheet-title:visible').innerText(), /开一间房/)
await host.page.locator('.sheet input:visible').first().fill(host.name)
await host.page.locator('.sheet .submit-btn:visible').click()
await host.page.locator('.code-char:visible').first().waitFor({ timeout: 15000 })
const codeChars = await host.page.locator('.code-char:visible').allInnerTexts()
const roomCode = codeChars.map((s) => s.trim()).join('')
assert.match(roomCode, /^[A-Z0-9]{4}$/, `房号应为 4 位大写字母/数字，实际 ${roomCode}`)
assert.equal(await host.page.locator('.lobby-count:visible').innerText(), '1/10')
assert.equal(await isButtonDisabled(host.page, '.start-btn:visible'), true)
assert.match(await host.page.locator('.start-btn:visible').innerText(), /还差 3 人/)
await noHorizontalOverflow(host.page, '房间大厅')
step(`房主创建房间成功，房号 ${roomCode}，1 人时开局按钮禁用`)

// 三位朋友依次通过首页“直接加入”进入
for (let i = 0; i < guests.length; i++) {
  const g = guests[i]
  await g.page.locator('.fc-foot:visible').click()
  await g.page.locator('.sheet:visible').waitFor()
  await g.page.locator('.sheet-title:visible').filter({ hasText: '加入房间' }).waitFor()
  const inputs = g.page.locator('.sheet input:visible')
  assert.equal(await inputs.count(), 2, '加入表单应有昵称与房号两个输入框')
  await inputs.nth(0).fill(g.name)
  await inputs.nth(1).fill(roomCode.toLowerCase()) // 小写房号也应容错
  await g.page.locator('.sheet .submit-btn:visible').click()
  await g.page.locator('.lobby-count:visible').waitFor({ timeout: 15000 })
  await host.page.waitForFunction(
    (expected) => document.querySelector('.lobby-count')?.innerText.trim() === expected,
    `${i + 2}/10`,
    { timeout: 15000 }
  )
  if (i === 1) {
    // 3 人时仍不能开局
    assert.equal(await isButtonDisabled(host.page, '.start-btn:visible'), true)
    assert.match(await host.page.locator('.start-btn:visible').innerText(), /还差 1 人/)
    await host.page.screenshot({ path: `${OUT}/06-lobby-3.png`, fullPage: true })
  }
}
assert.equal(await host.page.locator('.player-card:not(.empty):visible').count(), 4)
for (const p of players) {
  assert.equal(await p.page.locator('.player-card:not(.empty):visible').count(), 4)
  assert.match(await p.page.locator('.lobby-count:visible').innerText(), /^4\/10$/)
}
for (const g of guests) {
  assert.match(await g.page.locator('.waiting-title:visible').innerText(), new RegExp(`等房主 ${host.name} 开始游戏`))
}
assert.equal(await isButtonDisabled(host.page, '.start-btn:visible'), false, '4 人到齐后房主可开局')
assert.match(await host.page.locator('.start-btn:visible').innerText(), /人齐了，开始游戏/)
await host.page.screenshot({ path: `${OUT}/07-lobby-4.png`, fullPage: true })
step('三名朋友用昵称+房号加入成功：3 人仍禁用开局，4 人到齐后仅房主可开局')

// 房主开局 → 各自看到自己的身份与词语
await host.page.locator('.start-btn:visible').click()
const roles = {}
for (const p of players) {
  await p.page.locator('.role-card:visible').waitFor({ timeout: 15000 })
  roles[p.name] = {
    role: (await p.page.locator('.role-name:visible').innerText()).trim(),
    word: (await p.page.locator('.word-big:visible').innerText()).trim(),
    body: await p.page.locator('body').innerText()
  }
}
const spyNames = names.filter((n) => roles[n].role === '卧底')
const civilianNames = names.filter((n) => roles[n].role === '平民')
assert.equal(spyNames.length, 1, '4 人局应恰好一名卧底')
assert.equal(civilianNames.length, 3, '其余三名应为平民')
const spyName = spyNames[0]
const spyRole = roles[spyName]
const civilianRole = roles[names.find((n) => n !== spyName)]
assert.notEqual(spyRole.word, civilianRole.word, '卧底与平民拿到的词应不同')
for (const n of names) {
  assert.match(roles[n].body, new RegExp(`你的词是\\s*${roles[n].word}`))
  assert.ok(!roles[n].body.includes('spyId'), '页面 DOM 不应出现 spyId 字段名')
  const otherWord = n === spyName ? civilianRole.word : spyRole.word
  assert.ok(!roles[n].body.includes(otherWord), `${n} 的页面不应出现另一阵营的词「${otherWord}」`)
  assert.equal(await players.find((p) => p.name === n).page.locator('.role-card:visible').count(), 1)
}
await host.page.waitForTimeout(1400) // 等发牌 toast 消失、身份卡淡入完成
await players.find((p) => p.name === spyName).page.screenshot({ path: `${OUT}/08-reveal-spy.png`, fullPage: true })
await players.find((p) => p.name !== spyName).page.screenshot({ path: `${OUT}/08-reveal-civilian.png`, fullPage: true })
step(`开局发牌：${names.join('、')} 各看到自己的身份；恰好 1 名卧底（${spyName}）、3 名平民，词不同且互不可见`)

// 真机常见场景：对局中刷新页面（相当于游客息屏/微信杀后台后重进）
const reconnectPlayer = guests[1]
const beforeReload = roles[reconnectPlayer.name]
await reconnectPlayer.page.reload({ waitUntil: 'domcontentloaded' })
await reconnectPlayer.page.locator('.role-card:visible').waitFor({ timeout: 15000 })
assert.equal((await reconnectPlayer.page.locator('.role-name:visible').innerText()).trim(), beforeReload.role, '刷新后应恢复原身份')
assert.equal((await reconnectPlayer.page.locator('.word-big:visible').innerText()).trim(), beforeReload.word, '刷新后应恢复原来的词')
assert.equal(await reconnectPlayer.page.locator('.role-card:visible').count(), 1)
step(`对局中刷新 ${reconnectPlayer.name} 的页面：凭本机令牌自动回到原席位、原身份与原词`)

// 全部“我记住了” → 进入描述阶段
for (const p of players) {
  await p.page.locator('.reveal .btn:visible').click()
}
await host.page.locator('.describe:visible').waitFor({ timeout: 15000 })
for (const p of players) {
  await p.page.locator('.describe:visible').waitFor({ timeout: 15000 })
}
assert.match(await host.page.locator('.phase-name:visible').innerText(), /描述阶段/)
await host.page.waitForTimeout(650) // 页面有 500ms 的重复点击防抖，按真人节奏稍等
await host.page.screenshot({ path: `${OUT}/09-describe.png`, fullPage: true })
step('四人全部“我记住了”后自动进入描述阶段')

// 按服务端指定顺序，当前发言人点“我说完了，下一位 →”，第一轮共 4 人
let spoken = 0
for (let guard = 0; guard < 30 && spoken < 4; guard++) {
  let clickedThisLoop = false
  for (const p of players) {
    const btn = p.page.locator('.speaker-btn:visible')
    if ((await btn.count()) > 0) {
      const speaker = (await p.page.locator('.speaker-name:visible').innerText()).trim()
      assert.ok(names.some((n) => speaker.includes(n)), `当前发言人昵称应可识别: ${speaker}`)
      await btn.click()
      await p.page.locator('.speaker-btn:visible').waitFor({ state: 'hidden', timeout: 6000 })
      spoken++
      clickedThisLoop = true
      break
    }
  }
  if (!clickedThisLoop) await host.page.waitForTimeout(100)
}
assert.equal(spoken, 4, '第一轮应恰好有 4 次发言操作')
for (const p of players) {
  await p.page.locator('.vote:visible').waitFor({ timeout: 15000 })
}
assert.match(await host.page.locator('.phase-name:visible').innerText(), /投票阶段/)
step('四人轮流举手发言，第一轮结束后自动进入投票阶段')

// 三位平民都投卧底，卧底投一位平民 → 卧底 3 票出局，平民胜
const targetForSpy = civilianNames[0]
for (const p of players) {
  const target = p.name === spyName ? targetForSpy : spyName
  await p.page.locator('.candidate-card:visible').filter({ hasText: target }).click()
  await p.page.locator('.vote-actions .btn:visible').click()
  // 最后一位投票者提交后服务端会立即切到结果阶段，不一定来得及渲染“你投的”小标签
  await p.page.waitForFunction(() => {
    const visible = (el) => !!el && el.getClientRects().length > 0
    return visible(document.querySelector('.candidate-myvote')) || visible(document.querySelector('.result-banner')) || visible(document.querySelector('.over-banner'))
  }, null, { timeout: 5000 })
}
await host.page.locator('.result-banner:visible').waitFor({ timeout: 15000 })
for (const p of players) {
  await p.page.locator('.result-banner:visible').waitFor({ timeout: 6000 })
}
const resultText = await host.page.locator('.result-banner:visible').innerText()
assert.match(resultText, new RegExp(`${spyName}\\s*出局`), '结果横幅应显示卧底出局')
assert.match(resultText, /身份是\s*卧底/, '应公开被淘汰者身份为卧底')
assert.equal(await host.page.locator('.votes-card:visible .vote-row:visible').count(), 4)
await host.page.waitForTimeout(700)
await host.page.screenshot({ path: `${OUT}/10-vote-result.png`, fullPage: true })
step(`投票结果：3 票投给 ${spyName}、${targetForSpy} 得 1 票；${spyName} 出局并公开卧底身份`)

// 结果展示倒计时结束 → 结算揭晓全员身份
await host.page.locator('.over-banner:visible').waitFor({ timeout: 12000 })
for (const p of players) {
  await p.page.locator('.over-banner:visible').waitFor({ timeout: 6000 })
}
const hostOver = await host.page.locator('.over:visible').innerText()
assert.match(hostOver, /平民获胜/)
assert.match(hostOver, /全员身份揭晓/)
assert.equal(await host.page.locator('.reveal-row:visible').count(), 4)
const roomReveal = await host.page.locator('.reveal-row:visible').evaluateAll((rows) =>
  rows.map((row) => ({
    name: (row.querySelector('.reveal-name')?.innerText || '').replace('你', '').trim(),
    role: (row.querySelector('.reveal-role')?.innerText || '').trim(),
    word: (row.querySelector('.reveal-word')?.innerText || '').replace('词：', '').trim()
  }))
)
const revealedSpy = roomReveal.filter((r) => r.role.includes('卧底'))
assert.equal(revealedSpy.length, 1)
assert.match(revealedSpy[0].name, new RegExp(spyName))
assert.equal(revealedSpy[0].word, spyRole.word)
for (const r of roomReveal.filter((x) => !x.role.includes('卧底'))) {
  assert.equal(r.word, civilianRole.word, '揭晓时平民词应统一')
  assert.ok(civilianNames.some((n) => r.name.includes(n)))
}
await host.page.waitForTimeout(600)
await host.page.screenshot({ path: `${OUT}/11-game-over.png`, fullPage: true })
step('结算页揭晓平民获胜：全员身份、平民词、卧底词均正确显示')

// 房主点“回到大厅” → 全员回到大厅，可继续下一局
await host.page.locator('.over-actions .btn:visible').filter({ hasText: '回到大厅' }).click()
await host.page.locator('.lobby-count:visible').waitFor({ timeout: 10000 })
for (const p of players) {
  await p.page.locator('.lobby-count:visible').waitFor({ timeout: 10000 })
  assert.match(await p.page.locator('.lobby-count:visible').innerText(), /^4\/10$/)
}
assert.equal(await isButtonDisabled(host.page, '.start-btn:visible'), false, '回到大厅后房主可再次开局')
await host.page.waitForTimeout(500)
await host.page.screenshot({ path: `${OUT}/12-back-to-lobby.png`, fullPage: true })
step('房主“回到大厅”后四人均回到大厅，可再次开局')

// 每个页面在 390px 下都不应出现横向滚动
for (const p of players) await noHorizontalOverflow(p.page, `${p.name} 的房间页`)
await onlyNoUncaughtErrors()
for (const p of players) await p.context.close()

// =====================================================================
// 3. 无房间直接打开房间链接 → 清晰错误态
// =====================================================================
console.log('\n[3/3] 房间链接失效兜底')
const orphan = await newMobilePage('失效房间')
await orphan.page.goto(BASE + '/#/pages/room/index?code=ZZZZ', { waitUntil: 'domcontentloaded' })
await orphan.page.locator('.state-title:visible').filter({ hasText: '房间不在这里了' }).waitFor({ timeout: 15000 })
assert.match(await orphan.page.locator('.state-desc:visible').innerText(), /房间链接已失效/)
await orphan.page.locator('.state-btn:visible').click()
await orphan.page.locator('.hero-title:visible').waitFor()
step('直接打开失效房间链接：显示清晰错误态，可一键回首页')
await orphan.context.close()

function onlyNoUncaughtErrors() {
  const real = runtimeErrors.filter((e) => !/favicon/i.test(e))
  assert.deepEqual(real, [], `浏览器出现运行时错误:\n${real.join('\n')}`)
}
onlyNoUncaughtErrors()
passed = steps.length
console.log(`\n全部通过：${passed} 个端到端检查点，浏览器运行时错误 0 个`)
console.log('截图已输出到 artifacts/')
await browser.close()
