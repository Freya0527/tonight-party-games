# 今晚开局 · 手机聚会游戏合集

一个为手机浏览器设计的聚会游戏小站：**1 款多人实时联机游戏 + 3 款单机传手机小游戏**。前端用 uni-app（Vue 3）编译成 H5，后端是一个 Node.js 服务（Express + WebSocket），同一个进程既托管网页也提供 `/ws` 联机，部署时只需要一个 Web 服务。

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

**为什么需要部署**：本地地址只有同一网络能访问，且电脑关机/休眠后服务就会停止。要让朋友们今晚各自用流量或任意 Wi-Fi 直接打开网页，需要一个公网可访问的 Node.js 托管服务。项目已经准备好部署文件，但**登录托管平台、实名/邮箱验证或创建账号需要你本人完成**，代码无法替你完成这一步。

### 方案 A：Render（推荐，有免费 Web Service 套餐）

1. 先准备一个托管平台能访问的 Git 仓库（GitHub / GitLab 等），把本项目推送到仓库（不要提交 `node_modules/`、`dist/`、`.pnpm-store/`、日志和备份目录；`.gitignore` 已配置）。
2. 注册/登录 [Render](https://render.com)（邮箱注册；不同时期免费套餐的绑卡与额度政策以平台页面为准）。
3. 控制台选择 **New → Blueprint**，连接仓库。仓库根目录的 [`render.yaml`](render.yaml) 会自动被识别，创建名为 `tonight-party-games` 的 Web Service。
4. 等待构建（命令是 `npm install -g pnpm@11.28.5 && pnpm install --frozen-lockfile --prod=false && pnpm build:h5`），启动命令 `node server/index.mjs`，健康检查路径 `/api/health`，区域为新加坡。
5. 拿到 `https://<你的服务>.onrender.com` 后，用手机打开、创建房间，另一台手机输入房号，确认可以同房开局。

免费实例的限制（上线前请知悉）：

- 长时间无人访问会休眠，首次打开可能要等几十秒冷启动；多人对局进行中不会被休眠打断，但服务停止后**内存里的房间会清空**。
- 免费月度实例时长有限，多个服务共用；适合聚会/体验，不适合长期稳定运营。
- 若网页能开但联机一直“连接不上”，先检查平台是否支持 WebSocket、是否健康检查通过，以及反向代理是否转发了 `/ws` 的 Upgrade 头。

### 方案 B：任意支持 Docker 的云主机 / 容器平台

```bash
docker build -t tonight-party-games .
docker run -d --name party -p 3000:3000 --restart unless-stopped tonight-party-games
```

前面配一个带 HTTPS 的反向代理（Caddy / Nginx / 云平台自带域名）并转发 WebSocket 即可。部署文件见 [`Dockerfile`](Dockerfile) 与 [`.dockerignore`](.dockerignore)。这种方案需要一台公网服务器，但房间状态同样只在内存里，进程重启会清空。

### 方案 C：已有 Node.js 云服务器

```bash
pnpm install --frozen-lockfile --prod=false
pnpm build:h5
PORT=3000 HOST=0.0.0.0 node server/index.mjs
```

用 systemd / pm2 守护进程，前面用 Nginx 或 Caddy 提供 HTTPS 并反代到 `127.0.0.1:3000`。Nginx 需要为 `/ws` 开启 `proxy_http_version 1.1`、`Upgrade`/`Connection` 头，并适当调大 `proxy_read_timeout`（心跳每 25 秒一次）。多实例水平扩展不在当前版本能力内：房间在单进程内存里，不能直接开多个实例负载均衡。

### 上线后的验收清单

- [ ] `https://你的域名/api/health` 返回 `{"ok":true,...}`。
- [ ] 手机 A 开房 → 手机 B/C/D 或更多浏览器输入房号加入（4 人起）。
- [ ] 发牌后刷新其中一台，仍回到原身份、原词。
- [ ] 走完描述 → 投票 → 结算 → 回到大厅 → 再来一局。
- [ ] 用手机流量（关闭 Wi-Fi）也能访问；多个朋友同时在线不卡顿。
- [ ] 注意：免费实例重启会清房，聚会前先访问一次唤醒服务。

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

> 说明：本机 DSH 沙箱中 pnpm 无法 `spawn` 子进程，所以本次验证时使用了受控的完整权限运行测试；在普通本机终端里直接 `pnpm test` / `pnpm test:e2e` 即可。服务端测试 28/28 通过；最近一次构建后 E2E 23/23 通过、0 个运行时错误。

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
│  ├─ room-service.mjs           # 房间、玩家、连接、重连、离线清理、协议处理
│  ├─ games/undercover.mjs       # 谁是卧底纯规则引擎（状态机、校验、超时推进）
│  ├─ games/undercover-words.mjs # 词对题库
│  └─ test/                      # Node 内置测试：undercover / room-service / http
├─ scripts/e2e-ui.mjs            # 真浏览器手机端 E2E（Playwright + CDP）
├─ artifacts/                    # E2E 自动生成的截图
├─ dist/build/h5/                # H5 构建产物（pnpm build:h5 生成）
├─ render.yaml                   # Render Blueprint（免费 Web Service）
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
- 房间与对局状态只在单个 Node 进程内存中；重启/休眠回收后房间失效，不会持久化战绩。
- 单机玩法是本地随机，不含排行榜、付费道具或在线匹配。
- 当前没有配置生产级限流、账号体系、内容审核后台；公开长期运营前建议按需要补充，尤其是用户昵称与自定义扩展内容。
- 公网访问必须完成一次托管平台部署；本地服务只监听当前电脑可访问的地址。部署时若平台要求登录/验证，请使用你自己的账号完成。
