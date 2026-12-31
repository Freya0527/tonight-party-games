# 今晚开局 · 手机聚会游戏合集

一个为手机浏览器设计的聚会游戏小站：**1 款多人实时联机游戏 + 3 款单机传手机小游戏**。前端用 uni-app（Vue 3）编译成 H5；联机房间逻辑是一套与运行时无关的纯 JavaScript（`server/room-service.mjs` + `server/games/`），既可跑在 Node.js（Express + ws），也可跑在 **Cloudflare Workers + Durable Objects** 上。**公网免费部署走 Cloudflare，不依赖 Render，也不需要绑定银行卡**（Cloudflare 账号本身的验证要求以平台页面为准）。

> 说明：当前交付是**手机 H5 网页版**（打开链接就能玩，不用安装 App），不是微信小程序包。后续如需上微信小程序，可以复用玩法与界面代码，但要另配小程序账号、HTTPS 域名和微信登录/WebSocket 配置。

## 截图预览

| 首页 | 谁是卧底 · 看词 | 谁是卧底 · 揭晓 |
| --- | --- | --- |
| ![首页](artifacts/01-home.png) | ![看词](artifacts/08-reveal-spy.png) | ![结算](artifacts/11-game-over.png) |

| 真心话大冒险 | 抽签分组 | 摇骰子 |
| --- | --- | --- |
| ![真心话大冒险](artifacts/02-truth-dare.png) | ![抽签分组](artifacts/03-draw-lots.png) | ![摇骰子](artifacts/04-dice.png) |

以上截图来自自动化手机端 E2E 的真实浏览器运行（390×844 视口、DPR 2）。

## 已实现的玩法

| 玩法 | 模式 | 人数 | 说明 |
| --- | --- | --- | --- |
| **谁是卧底** | 多人实时联机 | 4–10 人 | 每人一台手机，输入 4 位房号进同一个房间；1 名卧底拿到与平民相似但不同的词，轮流描述、匿名投票找出卧底 |
| **真心话大冒险** | 单机 · 传手机 | 2 人以上 | 30 张真心话 + 26 张大冒险；支持真心话 / 大冒险 / 随机三种抽法；抽完前不重复，抽完自动重洗 |
| **抽签分组** | 单机 · 传手机 | 2–24 人，最多 6 组 | 名单支持空格、换行、中英文逗号、顿号分隔并自动去重；先洗牌再轮流分到各组，每组人数最多相差 1 人；名单保存在本机 |
| **摇骰子** | 单机 · 传手机 | 不限 | 可选 1–3 颗骰子，真实点阵显示；摇动动画结束后显示点数与总点数，并给出“豹子”“手气不错”等趣味点评 |

### 谁是卧底规则与流程

1. 房主在首页点“开一间房”，把 4 位房号告诉朋友；朋友点“直接加入”，填写昵称和房号。支持 4–10 人，人满 10 人后不可加入。
2. 至少 4 位在线玩家时，房主才可以开局；其他人按钮为“等房主开始”。
3. **看词阶段**：每人只能看到自己的身份和词，可点角色卡把词藏起来；全员点“我记住了”或倒计时结束自动进入描述阶段。
4. **描述阶段**：按服务端顺序轮流举手发言，当前发言人点“我说完了，下一位”或超时自动轮到下一位；一轮结束自动进入投票阶段。描述不能直接说出词本身。
5. **投票阶段**：每人匿名投一票，不能投自己或已出局者，可改票，以最后一票为准；票数最高者出局并公开身份。
   - 卧底被投出 → 平民立即获胜。
   - 卧底撑到存活人数与平民相等（只剩 2 人）→ 卧底获胜。
   - 平票 → 本轮无人出局，展示结果后进入下一轮并轮换先手。
6. **结算阶段**：揭晓全体身份、平民词和卧底词；房主可选“再来一局”（保留在线玩家、清除离线玩家）或“回到大厅”。

### 公平与稳定性设计

- **发牌隔离**：每个玩家收到的是服务端按令牌生成的私有视图，测试确认页面不会拿到其他阵营的词或卧底编号。
- **随机分配**：身份、卧底词、发言顺序、平票下一轮先手都在服务端生成；单机抽签用 Fisher–Yates 洗牌后轮流发组。
- **掉线重连**：会话令牌存在本机；看词中刷新、切后台、息屏后回来会自动回到原席位，保留原身份、原词与阶段。
- **离线处理**：大厅离线 45 秒会被移出；房主离线 15 秒自动转交房主；对局中离线保留席位等待重连；全员离线 30 分钟回收房间。
- **节奏保护**：看词、描述、投票、结果展示均有服务端倒计时，重复点击/超时操作被忽略或幂等处理，不会卡死。
- **输入校验**：房号 4 位大写字母/数字（输入小写也会转成大写），昵称清洗控制字符并限制长度，错误有明确中文提示。

## 本地运行

环境要求：**Node.js 22 LTS 或更新版本**、pnpm（项目使用 pnpm 11，含 `pnpm-lock.yaml`）。Windows / macOS / Linux 均可。

```bash
# 1. 安装依赖
pnpm install

# 2. 构建手机端 H5（输出到 dist/build/h5）
pnpm build:h5

# 3. 启动服务（同时托管网页和联机 WebSocket）
pnpm start
```

启动后打开 <http://localhost:3000>。用浏览器开发者工具切到手机尺寸（如 390×844）即可预览；服务默认监听 `0.0.0.0:3000`。

- 切换端口：`PORT=3001 pnpm start`（PowerShell：`$env:PORT=3001; pnpm start`）。
- 开发模式：`pnpm dev:h5` 启动 uni-app 的 H5 开发服务器，另开终端 `pnpm dev:server` 启动联机服务；生产验证请以构建后的 `pnpm start` 为准。
- 前端与联机服务同域时无需任何配置：网页走 `https` 时 WebSocket 自动使用 `wss://当前域名/ws`。若前后端分开部署，可在构建前设置 `VITE_WS_URL=wss://你的联机服务域名/ws`。
- 未执行构建直接启动时，`/` 会提示先 `pnpm build:h5`，`/api/health` 与 `/ws` 仍可用。

## 同一 Wi-Fi 下用手机玩

> 只适合朋友都在同一个 Wi-Fi 的临时测试；电脑要一直开着且不能休眠，不适合“今晚不带电脑出门”的场景。

1. 电脑启动 `pnpm start`，系统防火墙提示时允许 Node.js 在“专用网络”通信。
2. 在电脑上执行 `ipconfig` 找到无线网卡的 IPv4 地址（例如 `192.168.1.20`）。
3. 手机和电脑连同一个 Wi-Fi，手机浏览器打开 `http://<电脑IP>:3000`。
4. 点“开一间房”，朋友们用同样的地址打开网页、输入房号即可。

当前开发机的无线网卡地址是 `10.45.223.142`，已实测本机通过该地址访问 `/` 与 `/api/health` 正常；换网络或重启后 IP 可能变化，请以 `ipconfig` 为准。

## 部署到公网（手机随时可访问）

**为什么需要部署**：本地地址只有同一网络能访问，且电脑关机/休眠后服务就会停止。要让朋友们各自用流量或任意 Wi-Fi 直接打开网页，需要一个公网可访问的服务。**登录/注册托管平台、邮箱或人机验证必须由你本人在浏览器里完成**，代码和助手都不能代替你接收验证码或签署平台协议。

### 当前可用部署（2026-12-31 实测）

| 平台 | 费用 / 绑卡 | 当前状态 | 中国大陆网络实测 |
| --- | --- | --- | --- |
| **Back4App Web Deployment** | 免费 $0、不绑卡；Free 实例 0.25 vCPU / 256 MB / 100 GB | **已部署成功**：<https://tonightpartygames-b5b9dzo9.back4.app> | **可直接访问，23/23 E2E 通过** |
| Cloudflare Workers | 免费、不绑卡 | 已部署成功：<https://tonight-party-games.1261360334.workers.dev> | `workers.dev` 被 DNS 污染，当前网络打不开；需绑定自有域名才能在国内使用 |
| Render | 免费需绑定银行卡 | 按要求放弃 | — |

> **重要限制（Back4App Free）**：免费实例的临时网址只在部署后 **60 分钟**内有效，到期后需要重新部署（控制台 App → Action → Deploy the latest commit，重新构建约 2–3 分钟）或在平台升级付费套餐获得永久网址。本项目的房间状态和网页一样只在内存里，到期/重启会清空房间。Cloudflare 版无此 60 分钟限制，但在当前网络需要自己的域名。
>
> Back4App 部署要点：GitHub 仓库 `Freya0527/tonight-party-games`（`main` 分支、根目录）→ Import GitHub Repo → Dockerfile 自动识别 → Free 套餐 → Create app。**不要**在“Finish your setup”里接受它把运行时改成 Node 的建议，选择 *Deploy without changes* 以继续使用仓库里的 Dockerfile。`Dockerfile` 用 `pnpm install --frozen-lockfile --prod=false --ignore-scripts`，避开 pnpm 11 对 `core-js`、`core-js-workerd` 等未批准安装脚本的 `ERR_PNPM_IGNORED_BUILDS` 报错。

### 方案 A：Cloudflare Workers + Durable Objects（免费、无时限，国内需自有域名）

项目已包含：

- [`worker/index.mjs`](worker/index.mjs)：Worker 入口。`/ws` 转发给 Durable Object，`/api/health`、`/api/stats` 返回健康状态，其余请求交给静态资源。
- [`worker/game-room.mjs`](worker/game-room.mjs)：单例 Durable Object `GameRoom`，在内存里复用原来的 `RoomService`。只要有人在线，WebSocket 连接和 250ms 定时器让实例保持活跃；最后一人断开后停止定时器，让平台回收。
- [`wrangler.toml`](wrangler.toml)：绑定静态资源 `ASSETS`（`dist/build/h5`）与 Durable Object `GAME_ROOM`；迁移使用 `new_sqlite_classes`，符合 Workers Free 套餐要求。

```bash
# 1. 登录 Cloudflare（会打开浏览器，由你本人完成登录/授权）
pnpm wrangler login

# 2. 构建 H5 并部署；首次部署后记住输出的 https://<name>.<subdomain>.workers.dev
pnpm deploy
```

`pnpm deploy` 实际执行 `pnpm build:h5 && wrangler deploy`。也可以直接运行 `pnpm wrangler deploy` 部署已有构建。部署后打开 `https://<你的域名>/api/health`，应返回 `{"ok":true,"service":"party-games",...}`。本地模拟 Cloudflare 运行时：`pnpm dev:worker`（默认 http://127.0.0.1:8787）。

免费额度与限制（Cloudflare 官方 Durable Objects 计价页，2026-12 查阅）：

- Workers Free：每天 100,000 次请求，单请求 10ms CPU；静态资源请求免费且不限量。
- Durable Objects Free：每天 100,000 次请求、13,000 GB-s 时长；WebSocket 入站消息按 20:1 计请求、出站消息免费。按 128MB 内存折算，13,000 GB-s 约等于一个房间持续在线 **28 小时/天**，对聚会足够；不活跃时不计时长。
- 免费版只支持 SQLite 存储后端的 Durable Object（本项目已配置），但**房间状态仍放在 DO 内存里、不落库**：只要还有玩家连着就保留；所有在线连接都断开后，DO 可能很快被回收，之后旧房间会提示已关闭（与 Node 版重启一致）。如果担心冷启动/休眠，请在开局前打开页面确认 `/api/health` 正常。
- 面向中国大陆的网络访问 `*.workers.dev` 实测被 DNS 污染（解析到非 Cloudflare 地址、HTTPS 握手失败）；给 Worker 绑定自己的域名后可绕开，或改用上面的 Back4App / 下方 Node 方案。平台政策、可用区与免费额度以 Cloudflare 控制台为准。

### 方案 B：Node.js 服务（Express + ws，本地/自有服务器）

本仓库仍完整保留 Node.js 入口，`pnpm start` 即运行 `server/index.mjs`。要放到公网，可部署到任意支持 Node.js/Docker 的云主机并配置 HTTPS 反向代理；**Render 免费套餐现要求绑定银行卡，本项目不再推荐 Render**。

### 方案 C：任意支持 Docker 的云主机 / 容器平台

```bash
docker build -t tonight-party-games .
docker run -d --name party -p 3000:3000 --restart unless-stopped tonight-party-games
```

前面配一个带 HTTPS 的反向代理（Caddy / Nginx / 云平台自带域名）并转发 WebSocket 即可。部署文件见 [`Dockerfile`](Dockerfile) 与 [`.dockerignore`](.dockerignore)。这种方案需要一台公网服务器，但房间状态同样只在内存里，进程重启会清空。

### 方案 D：已有 Node.js 云服务器

```bash
pnpm install --frozen-lockfile --prod=false
pnpm build:h5
PORT=3000 HOST=0.0.0.0 node server/index.mjs
```

用 systemd / pm2 守护进程，前面用 Nginx 或 Caddy 提供 HTTPS 并反代到 `127.0.0.1:3000`。Nginx 需要为 `/ws` 开启 `proxy_http_version 1.1`、`Upgrade`/`Connection` 头，并适当调大 `proxy_read_timeout`（心跳每 25 秒一次）。多实例水平扩展不在当前版本能力内：房间在单进程内存里，不能直接开多个实例负载均衡。

### 上线后的验收清单

- [ ] `https://你的域名/api/health` 返回 `{"ok":true,...}`。
- [ ] 用手机流量打开页面；若 `*.workers.dev` 在某些网络打不开，换网络或绑定自定义域名。
- [ ] 手机 A 开房 → 手机 B/C/D 或更多浏览器输入房号加入（4 人起）。
- [ ] 发牌后刷新其中一台，仍回到原身份、原词。
- [ ] 走完描述 → 投票 → 结算 → 回到大厅 → 再来一局。
- [ ] 用手机流量（关闭 Wi-Fi）也能访问；多个朋友同时在线不卡顿。
- [ ] 注意：Cloudflare 实例被回收或 Node 进程重启会清房；聚会前先打开页面确认服务可用。

## 测试与质量

```bash
# 服务端单元/集成测试（28 个用例）：规则、视图隔离、房间清理、真实 HTTP/WebSocket
pnpm test

# 手机端真浏览器 E2E（23 个检查点，4 个独立浏览器上下文模拟 4 台手机）
pnpm test:e2e
```

- `pnpm test` 使用 Node 内置测试运行器（`--test-isolation=none`），不需要额外测试框架。
- `pnpm test:e2e` 依赖 `playwright-core`，通过 CDP 连接本机已开启远程调试的 Chrome，默认连接 `http://127.0.0.1:9222`，并假设服务已在 `http://127.0.0.1:3000` 运行。手动运行前先启动服务和 Chrome，例如：

```bash
# 终端 1：服务
pnpm start

# 终端 2：无头 Chrome（Windows 示例，profile 目录可换到临时目录）
"C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --remote-debugging-port=9222 --user-data-dir="$TEMP/pg-ui-profile-9222" --no-first-run --window-size=390,844 about:blank

# 终端 3：E2E
pnpm test:e2e
```

E2E 覆盖：首页与 320px 窄屏布局；三种单机玩法的核心交互、去重/均衡/刷新持久化；开房、4 人加入、开局限制、发牌隔离、刷新重连、准备、发言、投票、淘汰、结算、回大厅；失效房间链接的错误兜底。运行后会重写 `artifacts/*.png` 截图并检查所有页面无横向溢出、浏览器无未捕获运行时错误。

> 说明：本机 DSH 沙箱中 pnpm 无法 `spawn` 子进程，所以本次验证时使用了受控的完整权限运行测试；在普通本机终端里直接 `pnpm test` / `pnpm test:e2e` 即可。服务端测试 28/28 通过；Node 版与本地 Cloudflare workerd（`wrangler dev --local`）版都跑过同一套 E2E：23/23 通过、0 个运行时错误。

## 目录结构

```
party-games/
├─ src/                          # uni-app 前端（Vue 3）
│  ├─ pages/
│  │  ├─ index/index.vue         # 首页：开房/加入弹层、单机入口、联机三步说明
│  │  ├─ room/index.vue          # 房间页：大厅 → 看词 → 描述 → 投票 → 揭晓
│  │  ├─ truth-dare/index.vue    # 真心话大冒险
│  │  ├─ draw-lots/index.vue     # 抽签分组
│  │  └─ dice/index.vue          # 摇骰子
│  ├─ core/socket.js             # 联机 WebSocket 客户端、会话存储、重连、状态仓库
│  ├─ games/truth-dare/deck.js   # 真心话/大冒险题库（直接往数组里加题即可）
│  ├─ styles/base.css            # 全局设计变量与基础样式
│  ├─ pages.json / manifest.json # 路由与 H5 配置
│  └─ App.vue / main.js
├─ server/
│  ├─ index.mjs                  # Express 静态托管 + /api/health + /ws 升级 + 心跳
│  ├─ room-service.mjs           # 房间、玩家、连接、重连、离线清理、协议处理（Web Crypto，无 Node 专属依赖）
│  ├─ games/undercover.mjs       # 谁是卧底纯规则引擎（状态机、校验、超时推进）
│  ├─ games/undercover-words.mjs # 词对题库
│  └─ test/                      # Node 内置测试：undercover / room-service / http
├─ worker/
│  ├─ index.mjs                  # Cloudflare Worker：/ws、/api/health、/api/stats、静态资源
│  └─ game-room.mjs              # 单例 Durable Object：内存房间服务 + WebSocket + 250ms tick
├─ wrangler.toml                 # Workers 静态资源 + Durable Object 绑定（SQLite 后端）
├─ scripts/e2e-ui.mjs            # 真浏览器手机端 E2E（Playwright + CDP）
├─ artifacts/                    # E2E 自动生成的截图
├─ dist/build/h5/                # H5 构建产物（pnpm build:h5 生成）
├─ render.yaml                   # Render Blueprint（旧方案；免费版需绑卡，不推荐）
├─ Dockerfile / .dockerignore    # 任意容器平台部署
├─ pnpm-workspace.yaml           # hoisted 依赖布局与 esbuild 构建许可
├─ vite.config.js                # uni-app + Vite 配置
└─ package.json
```

## 后续扩展建议

- **加题目**：编辑 [`src/games/truth-dare/deck.js`](src/games/truth-dare/deck.js) 的 `TRUTHS` / `DARES` 数组后重新 `pnpm build:h5`。
- **加词对**：在 [`server/games/undercover-words.mjs`](server/games/undercover-words.mjs) 增加平民词/卧底词对，重启服务生效；规则引擎测试会检查词库完整性。
- **加新联机玩法**：在 `server/games/` 写一个类似 `undercover.mjs` 的纯状态机（`create*` / `viewFor` / 动作与 `advance`），在 `room-service.mjs` 的玩法分发处注册并在前端房间页增加对应界面；建议保持“每人只拿自己的视图”的隔离方式。
- **加新单机玩法**：在 `src/pages/` 新建页面、在 `src/pages.json` 注册路由，并在首页加入口卡片。
- **账号、持久化、排行榜、语音房**：当前未包含。房间状态在内存中；如需跨重启保留房间/战绩，需要接数据库（如 SQLite/Postgres）并把房间状态外置；多人跨实例还需要共享状态或粘性会话。

## 已知边界

- 只支持 H5 手机浏览器（含微信内置浏览器），未打包微信小程序、App、桌面端。
- 房间与对局状态只在单个进程 / Durable Object 内存中；重启或实例回收后房间失效，不会持久化战绩。
- 单机玩法是本地随机，不含排行榜、付费道具或在线匹配。
- 当前没有配置生产级限流、账号体系、内容审核后台；公开长期运营前建议按需要补充，尤其是用户昵称与自定义扩展内容。
- 公网访问必须完成一次托管平台部署；本地服务只监听当前电脑可访问的地址。部署时若平台要求登录/验证，请使用你自己的账号完成。
