# 凭什么信这个插件

每一类说法都跟着能自己重跑的证据：先看哪条测试、再看运行中的 App 上哪个输出。运行中的证据用 `npm run smoke` 拿，它不按按钮，也从不换代码。

## 按下去真的会生效

| 说法 | 测试 | 现场 |
| --- | --- | --- |
| 一次按下只请求一次重建，连按只算一次 | `press.test.mjs`（99）、`reload-answer.test.mjs`（26） | `pressPath.ready` 为 `true` 表示此刻放行 |
| 宿主十几秒才答完的一次更新，页面等到底并按真实结果重建，不再提前记成失败 | `press-slow-operation.test.mjs`（1）：前四次读回 `applying`、第五次 `done`，断言恰好重建一次且不出现 `plugin-held` + `gate=failed`；把同一条用例挂到 1.17.11 的 `client.js` 上会失败（`did not rebuild: []`） | `node test/press-slow-operation.test.mjs` |
| 慢更新读多久一次由一处常量决定，且永远在 45 秒按压上限之内答话 | `press-slow-operation.test.mjs`（6）：读的是页面真正排上的等待——不设默认 1400 ms、设 900 就是 900、设 50 压到地板 200、设 5000 压到上限 1515、`NaN` 与 −10 回落到 1400；把 `SLOW_POLL_MS` 换回 1.17.12 那对写死的数（上限算成 1600）时，第 45 秒那一刻的等待与超时同时到期 | `node test/press-slow-operation.test.mjs` |
| 重建后新文档能起来：清单里每个脚本都能加载、每个插件都注册 | `bundle-shim.test.mjs`（76）、`host-verify.test.mjs`（78） | `verify.sound=ok`、`rehearsal.ok=true` |
| 预构建产物把 load 调用包起来、写在注释里、把 loader 存进局部别名、或把注册对象放进变量再交给加载器时，都读得出它注册的名字，不再误判「这份产物没有注册」 | `registration-shape.test.mjs`（20） | 真包走 `verifyStartupRows`：`dsh-cost-meter@1.9.51`（读 `load-wrap` 钩子）、`dsh-ppt@0.20.5`（自家 `__stardustUpdatesWrap` 包实参）、`dsh-opencode-ip-guard@0.2.0`（注释里写出调用、真调用在 4.7KB 之后）都答 `ok`；最后这个在 1.17.4 上答 `blocked/register`。注释里的写法、只有注释、字符串拼出的调用、远离标记的字面量、指向别的插件的 id、变量在调用之后才拿到对象、对象里没有 id，都仍 `blocked/register` |
| 坏清单会被拒，不会带着坏字节去开新文档 | `host-verify.test.mjs`（45）、`verify-deadline.test.mjs`（7）、`url-fuzz.test.mjs`（5） | `verify.broken=blocked`、`verify.refuses=true` |

`dsh web` 的一个地址背着整套插件，实测 36.8 MB，超过单脚本 24 MB 的尺寸闸门，页面因此永远重建不出来（#19）。现在上限按清单自己的地址算：一个插件 24 MB 地板、每多一个 8 MB、封顶 64 MB，桌面档的清单完全照旧。回归在 `host-verify.test.mjs`：38,631,144 字节、50 个 id 的合成 bundle 在 1.17.10 上答 `blocked / size`，本版答 `ok`（热读约 0.3–1 s）；同一份字节挂在只点名一个插件的地址上仍然 `blocked / size`；`DSH_UNLAG_MAX_SCRIPT_MB=1` 收紧后同一个清单也 `blocked / size`，写成 `not-a-number` 或 `0` 则回退到按宽度算。
| 冻结清单里的旧 revision 仍然拿得到现在的字节 | `bundle-shim.test.mjs`（76） | `shim.staleRev` 为 200 且字节数 > 0 |
| 按钮不会装作在工作：挡住时提示写的是真实原因 | `reason-copy.test.mjs`（6）、`copy.test.mjs`（8）、`client-guard.test.mjs`（123） | 每次拦下都在日志里留一行，带原因与地址 |
| 停在「要重新打开应用」时，点「详情」能看到是哪几个插件还卡着 | `restart-detail.test.mjs`（3）：`/reload` 答 `done` + `pending: ['@local/a','@local/b']` 时提示后面出现 `Details`，点开后详情里点名这两个插件、页面一次都没导航；中文界面同一件事说「详情」；迟路径（应答丢失、`/state` 只读得到 `pending: 2`）只说重开、不出现 `Details` | `node test/restart-detail.test.mjs` |

## 不会把 App 弄崩

| 说法 | 测试 |
| --- | --- |
| 任何插件、任何服务、任何路由抛错都只丢一个答案，不往上冒 | `hostile-services.test.mjs`（20）、`route-hostile.test.mjs`（30）、`route-guard.test.mjs`（16）、`hostile-host.test.mjs`（12）、`safety.test.mjs`（22） |
| 文件监听器出错、日志写不出去、日志爆量都只是少一行记录 | `watch-faults.test.mjs`（11）、`log-faults.test.mjs`（17）、`log-burst.test.mjs`（3）、`log-cap.test.mjs`（9） |
| 慢插件、卡住的读取、并发按下都不会拖住页面或进程 | `reload-late.test.mjs`（10）、`verify-deadline.test.mjs`（7）、`verify-route.test.mjs`（19） |
| 卸载插件时半开的定时器、监听、路由全部关掉，且不误关别人的 | `button.test.mjs`（89）、`client-guard.test.mjs`（123） |
| 8 个历史版本的页面（旧代码）对着新宿主按，都不抛、都只请求一次重建、都不留失败提示 | `old-page.test.mjs`（5） |
| 浏览器标签页（`dsh web`）里按钮也在，按一次落在自己的地址、不请求旧世代 | `web-page.test.mjs`（12） |
| 没选会话、空白新会话时按钮在左上，已有会话只在原工具条保留一颗 | `blank-session-button.test.mjs`（16）、`header-leading-contract.test.mjs`（6）：以真实 `useSessions` / `retainedBy.mainView` 代替虚构的 `useSession`；旧版跑后一组有 3 条失败 | `node test/header-leading-contract.test.mjs` |

## 别人不能替你按

| 说法 | 测试 | 现场 |
| --- | --- | --- |
| 别的源的页面按不动这个按钮 | `button-origin.test.mjs`（25）、`request-shape.test.mjs`（6） | `contract` 里三条外来源请求全部 403 |
| 读路由只认读，写路由要那个页面才能带的头 | `report-route.test.mjs`（8）、`route-hostile.test.mjs`（30） | `contract` 里缺头、乱方法全部 403/405 |
| 域名重绑（Host 与 Origin 一致但都是公网名）不能用，公网名的页面一律 403 | `button-origin.test.mjs`（25） | 手工 curl 复核过一次：403 |
| 只差一个「要重启才生效」的映射时照常刷新，不让人白等 | `button.test.mjs`（四条）、`client-guard.test.mjs`（三条）、`stability-client-health.test.mjs`（三行）、`chaos-core.test.mjs` | 本机日志 `~/.dsh/unlag-reload.log`：`pending=0 restart=package-moved` 后连拒 7 次 |
| 状态读不出来时不拿「能刷」赌，仍留在当前页 | 同上一行的 `unconfirmed` 与 `chaos-core` 的「读不出状态仍不重建」 | 页面只留一行提示，不跳转 |
| 页面对同一次按压重问时答案不变，放行不会在重问这一步被吃掉 | `button.test.mjs`（三条：同一个请求 id 重问仍 `done`、仍带 `restartOnly`、仍带名字） | `scripts/soak.mjs` 修前 6 处违规全在重问上，修后同一跑法 `ok` |

## 证据怎么重跑

```sh
npm test                     # 74 个文件，全绿才算数
npm run audit                # 静态检查
npm run smoke           # 对着运行中的 App 复核；输出里 verdict 为 true 才算数
./scripts/release.sh         # 发布并回查 registry 是否真的列出这个版本
```

发布物本身也核对过：从 registry 取回的 `dsh-unlag-1.17.14.tgz`（127,904 字节，sha256 `b890787e…`，shasum `ef71526a…`，与 `npm publish` 打印的一致）里的 `index.js` 与仓库同文件 sha256 相同（`5aa18cb0…`）、`client.js` 相同（`d865ec05…`）、`scripts/live-smoke.mjs` 相同（`bacb2ce2…`），解开后 `node --check` 两个文件都通过，包里没有 `test/`；registry 版本地址 HTTP 200、`dist-tags.latest` 为 `1.17.14`，`gitHead` 为 `da9d606`，`unpackedSize` 423,213 字节、`fileCount` 11。

Release 与「装上的到底是哪一版」分开核：GitHub release `v1.17.14` 已存在，正文与本文件同源。`/dsh-unlag/state` 里的 `version` 读的是**已加载**的那一半，不是磁盘上的 `package.json`：1.17.14 的磁盘文件就位后 `state` 仍报 `1.17.13`，`touch index.js client.js` 等了两秒也没让它重读（1.17.13 那次是有效的，这次不是），最后是按一次 `POST /dsh-unlag/reload` 才把 `state` 推到 `1.17.14`（`code` 跟着换成新值、`operation.status` 为 `done`、`pending` 为 0）。`scripts/live-smoke.mjs` 只报告它读到的版本、不比对包版本，所以 `verdict: true` 可以在跑着旧代码时也成立——「装了」与「加载了」必须分开看。这一版拿实际服务的 bundle 复核过：`/plugins/??dsh-unlag/client.js` HTTP 200、113,189 字节，里面 `restartDetail` 命中 2 次、`RESTART_NAMES_MAX` 命中 3 次，1.17.13 的包里这两个串一个都没有。

1.17.15 的发布物按同一套核过：registry 取回的 `dsh-unlag-1.17.15.tgz`（128,526 字节，sha256 `740cdc8a…`，shasum `faaa37c3…`）解开 11 个文件，`index.js` sha256 `ef4422fb…` 与仓库同文件一致、`client.js` 仍是 `d865ec05…`（这一版没碰页面那一半），两个文件 `node --check` 通过，包里没有 `test/`；`dist-tags.latest` 与版本地址都是 1.17.15。装上的那一半随后真的换过：`POST /dsh-unlag/reload?requestId=release-1.17.15` 之后 `/dsh-unlag/state` 的 `version` 从 `1.17.14` 变成 `1.17.15`、`code` 换成新值、`operation.status` 为 `done`、`rebuild` 为 `safe`、`pending` 为 0，应答里两条 `warnings` 是既定环境里那两个装不起来的插件，与本版无关。

1.17.16 的 registry 包（129.3 kB，shasum `410dc8ff…`，tarball sha256 `7ad5bd73…`，`gitHead=dacc1d6`）已下载解开核对：`client.js` sha256 `b10af913…`、`index.js` sha256 `ef4422fb…`，与仓库逐字节一致，两个入口 `node --check` 通过，包里没有 `test/`。本机 `release-1.17.16-loaded` 后 `/state.version=1.17.16`、`operation.status=done`、`rebuild=safe`；运行中 Client 的 `conversation.header.leading` 已有 `dsh-unlag:blank-session` 且 `active=true`，原 Session 注册保持 `dsh-unlag` / `order=29`。市场说明 PR：awesome-dsh-plugin/awesome-dsh-plugin#21342。

1.17.17（#25）已发布：registry 包 129.7 kB，shasum `efde3f4e…`，tarball sha256 `257812db…`，`gitHead=489bf3b`；下载后 `client.js` sha256 `8a3e6853…`、`index.js` sha256 `ef4422fb…` 均与仓库一致，两个入口语法检查通过，包里没有 `test/`。新增真实槽位契约回归在 1.17.16 上有 3 条失败，本版 6/6 通过；全量 74 文件通过。`issue25-1.17.17` 后本机 `/state.version=1.17.17`、`operation.status=done`、`rebuild=safe`，实际服务的客户端已包含 `retainedBy?.mainView`，不再含读取不存在 `useSession` 的包装。市场说明 PR [#21342](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/21342) 已合并，内容对应修复后的位置行为。

发布物不再只凭 `npm pack` 的清单：`scripts/release.sh` 打包后解开、逐文件 `cmp` 与 `node --check`，对不上就在发布前停下。这条是 1.17.9 教的——那个包里的 `index.js` 有一行被写坏（`units[at] = LITERAL_UNIT` 成了 `unit== 47) {LITERAL_UNIT`），装上就报语法错，所以 1.17.9 已在 registry 上标为弃用，由 1.17.10 顶替。

1.17.15 只动宿主那一半的一处入口：`unlag_refresh` 的 `execute` 在三条拒绝之后把「缺席或超长的名字」换成当场生成的名字（`pressIdOf`），并让应答带上 `pressId`。这一版没碰页面那一半，也没碰按压路径本身，所以 `client.js` 与 1.17.14 同一个 sha256；`/state` 的 `version` 只在新宿主被 `/reload` 顶上之后才会报 `1.17.15`——「装了」与「加载了」照旧分开看。

演练输出里的每一项含义见 README「改完后让运行中的 App 用上」。


## 1.12.x 的证据

| 说法 | 证据 | 怎么重跑 |
| --- | --- | --- |
| 读未声明的服务会打断启动，1.12.0 之后不会 | `test/stability-host-agent-tool.test.mjs`：假 ctx 对 inject/effect/reflect 与所有未声明服务一律抛错，仍能挂路由、记实例、注册 dispose | `node test/stability-host-agent-tool.test.mjs` |
| Agent 工具确实注册了，且只注册一份 | 同文件的六种上下文（无服务、服务在、服务晚到、属性读抛错、routes 抛错、inject 拒绝）；关闭开关时 execute 答 `blocked` | 同上 |
| Agent 拿到的答案分得清「插件换了」和「界面重开了」 | `test/agent-tool.test.mjs`：开关打开那次答 `status=done` 且 `page=not-reloaded`、那句提示里写的是要按一次刷新；工具说明不含换行且写明界面不重开；关闭开关、子任务在跑、取消、并进正在跑的更新各自答自己的状态 | `node test/agent-tool.test.mjs` |
| 按压不额外等 1.5 秒 | `scripts/soak.mjs` 在 `DSH_UNLAG_ANSWER_MS=20`、`minIntervalMs=0` 下单种子 792 步：p99 23.3 ms、max 26.0 ms（修复前同场景第二次更新要等约 1.47 s） | `DSH_UNLAG_SOAK_MS=6000 DSH_UNLAG_SOAK_SEEDS=1 DSH_UNLAG_ANSWER_MS=20 node scripts/soak.mjs` |
| 计时器不残留 | `test/stability-host-timers.test.mjs`：每次按压后无残留 timeout，dispose 清空；soak 里 `timers 0→23→0` | `node test/stability-host-timers.test.mjs` |
| 一次按压只落一个结果 | `test/stability-host-concurrency.test.mjs`、`test/chaos-core.test.mjs` | 两个文件都可单跑 |
| 页面不会有第二个按钮、不会在不该关的时候留着菜单 | `test/stability-client-mount.test.mjs`（19）、`test/stability-client-menu.test.mjs`（21）、`test/stability-client-button.test.mjs`（22）、`test/stability-client-guard.test.mjs`（23） | 四个文件都可单跑 |
| npm 渠道 | `dsh-unlag@1.12.3` 已发布，registry `dist-tags.latest = 1.12.3`（158 个版本，最新三个 1.10.1 / 1.11.0 / 1.12.3）；发布前 `--dry-run` 文件清单 11 个、85.3 kB | `curl -s https://registry.npmjs.org/dsh-unlag \| python3 -c "import json,sys; print(json.load(sys.stdin)['dist-tags'])"` |
| 每一种回答下按钮都能再按 | `test/stability-client-health.test.mjs`：10 种替换回答（含没有回答、health 读不到、要重启）×「不抛、导航次数与回答一致、只剩一个可按按钮、提示一行」；再加 3 个种子 × 60 次交互（按、连按、改回答、开菜单、推进时钟）后仍是一颗可按按钮，卸载后监听器与定时器归零 | `node test/stability-client-health.test.mjs` |
| 设置文件读不完也不卡 App | `test/switches-route.test.mjs` 末尾：把 `unlag-switches.json` 换成管道，`/state` 在 1.5 秒内照常作答（`saved:false`，用设置行的值） | `node test/switches-route.test.mjs` |
| 打包路由不会吊住页面 | `test/bundle-shim.test.mjs` 新增两条：路由拿着请求不回话时页面在 60 ms 内拿到 503，日志写出「the route that owns bundles did not answer in time」 | `node test/bundle-shim.test.mjs` |
| 1.12.1 全量 | 46 个测试文件全过，0 FAIL；`npm run audit` 0 错；三条 lint 0 error | `npm test` |

已知未修：打包转发（`/plugins/<id>`）没有自己的超时，模块表卡住时会一直挂着；`applying` 一个词同时表示「槽位被占」和「自己的更新超时未回」。见 `reports/chaos-findings.md`。

## 还没证到的三件事

- **人手按下的那一下**：只有人按才会真的换插件代码，这台机器上最后一次真按是 1.9.30。`pressPath.ready` 证明的是「此刻按下去会被接受」，不是「按过了」。
- **日志轮转在真实 App 里发生**：真实日志还不到上限的一半，轮转只有离线测试（`log-cap.test.mjs`）证过，没在现场触发过。
- **Electron 壳里按下的那一下**：壳没有受支持的调试入口，脚本点不到壳里的按钮；见「桌面验收能跑到哪一步」。

## 1.14.9：老宿主按名找清单不再失败

| 说法 | 证据 | 怎么重跑 |
| --- | --- | --- |
| `exports` 里有 `"./package.json"`，rc.2 的 fallback 能按名解析到 manifest | `test/package-discovery.test.mjs`（5 项）用真 `createRequire` 解析到 `<tmp>/node_modules/dsh-unlag/package.json`；删掉这条 export 该文件立刻红 | `node test/package-discovery.test.mjs` |
| 装出来的包也是这个样子，不是只有仓库里对 | `test/packed-install.test.mjs`（12 项）：`npm pack` → 一次性 profile 里 `npm install` → 按包名解析 manifest、逐个 export 核对文件在位；去掉 `"./package.json"` 后**子进程**按名解析回到 `ERR_PACKAGE_PATH_NOT_EXPORTED` | `node test/packed-install.test.mjs` |
| 「没有按钮」能分清是没这一行还是图没就绪 | `/state.served`；`test/served-report.test.mjs` 11 项四种读数 + 日志每进程一次；本机真机 `{"status":"served","entries":90,"id":"dsh-unlag"}` | `curl -s http://127.0.0.1:65045/dsh-unlag/state` |
| Windows 上真装过一遍 | 托管 Windows 三档全绿（含 tarball 安装用例与整份 1397 项） | `gh workflow run ci --field windows_hosted=true`，run 40732826808 |

## 1.14.8 补丁：按钮在「已经坏了一个插件」的机器上还能用

五件事一起改的，每件都有可重跑的判据。全部用例 61 个文件、1397 项检查点全绿（`npm test`，2026-10-29 本机实测，EXIT 0）。

| 说法 | 证据 | 怎么重跑 |
| --- | --- | --- |
| 一个之前就停掉的插件不再把每次按压判成失败 | `test/health-memory.test.mjs`、`test/press-final.test.mjs`：早就停掉的条目仍出现在 `carriedEntries`，但 `status` 是 `done`、`rebuild` 是 `safe`、`failedEntries` 为空 | `node test/health-memory.test.mjs; node test/press-final.test.mjs` |
| 页面启动时上报的那份冻结清单，能被按压后新加载的那份插件读到 | `test/boot-survives-reload.test.mjs`：同一进程里先挂一份、POST `/boot`、再挂第二份（按压换的就是这份），第二份读 `/state` 仍拿到 `rev: page-1` 和同一份冻结行；清单存在 `Symbol.for('dsh-unlag.boot')` 上，不随插件副本消失 | `node test/boot-survives-reload.test.mjs` |
| 老宿主按 `dsh-unlag/package.json` 找清单时不再 `ERR_PACKAGE_PATH_NOT_EXPORTED` | `test/package-discovery.test.mjs`：把 `package.json` 声明的文件按 `files` 复制成真包目录，用真的 `createRequire(...).resolve('dsh-unlag/package.json')` 走两条路径；删掉 `exports['./package.json']` 这条会复现 `ERR_PACKAGE_PATH_NOT_EXPORTED` | `node test/package-discovery.test.mjs` |
| 一句话的提示框不再是一条长框 | `client.js` 的 `PILL_STYLE`：`maxWidth: 'min(340px, 82vw)'` + `alignSelf: 'flex-end'`，没有固定 `width`；`test/reason-copy.test.mjs` 钉住这三条 | `node test/reason-copy.test.mjs` |
| 真机上按下去确实是 done | 本机 `/state` 三次记录的 `operation`：`{id:154,status:done,rebuild:safe}`、`{id:155,…done…}`、`{id:156,…done…}`；同一个 profile 里 `adb (dsh-mobile-use)`、`crash-lore (dsh-crash-lore)` 从上一轮起就没起来，日志如实写「still stopped from an earlier press: crash-lore, adb」，但不再出现「a plugin stopped running with this update」 | `curl -s http://127.0.0.1:62741/dsh-unlag/state`；`tail -30 ~/.dsh/unlag-reload.log` |
| 「没有按钮」这件事有可核对的读数，不只在日志里 | `/state.served`：`{status:'served'|'missing'|'unknown', entries, id}`；`test/served-report.test.mjs` 11 项覆盖在、不在、空集、读不了四种情况，并要求这条日志每进程只写一次 | `node test/served-report.test.mjs`；真机 `curl -s http://127.0.0.1:62741/dsh-unlag/state` 现在是 `{"status":"served","entries":90,"id":"dsh-unlag"}` |
| 真机上的按钮契约与启动校验 | `DSH_UNLAG_HOST=http://127.0.0.1:62741 npm run smoke` EXIT 0：`verdict: true`、`shimWrapped: true`、`ready: true`、九条写路由的 403/405 契约全对，它读的正是这台机器上 90 个插件的真插件图 | 上面这条命令 |
| 宿主看到的是「安装出来的包」，不是仓库 | `test/packed-install.test.mjs` 12 项：`npm pack` 出 tarball → 装进一次性 profile 的 `node_modules` → 用真 `createRequire` 按包名解析到 manifest、逐个核对 export 指向的文件都在、client 脚本 103,088 字节；把 `./package.json` 从 export 里拿掉后，**子进程**按包名解析立刻回到 `ERR_PACKAGE_PATH_NOT_EXPORTED`（同进程会被 Node 的包映射缓存挡住，所以必须在子进程里问） | `node test/packed-install.test.mjs` |
| Windows 上真的把 tarball 装了一遍 | 派发跑 `windows-latest` 三档（node 20/22/24）全绿：`npm pack` → 一次性 profile 里 `npm install` → 真 `createRequire` 按包名解析 manifest → 逐个 export 核对；整份 1397 项检查点也在 Windows 上跑完。第一次跑红是 `spawnSync cmd.exe ENOENT`（沙箱里 `shell:true` 起不了 cmd），改成用 `npm_execpath` 直接让本 node 跑 npm 的 JS 入口，不再经过 shell | `gh workflow run ci --field windows_hosted=true`，run 40732826808 |
| 四条 lint 仍然干净 | `style-lint` 0 error、2 个文件通过；`ui-copy-lint` 0 error（9 warning，都在 `client.js` 与 `index.js` 的既有注释上）；`zh-lint` 0 error（30 warning：17 条在历史 `CHANGELOG.md`、4 条在 `reports/` 旧文档、3 条在本文、2 条在 `README.md`、4 条在 `client.js`/`index.js` 的既有中文串，都是破折号与省略号写法） | `node ~/.dsh/tools/style-lint.mjs .; node ~/.dsh/skills/ui-restraint/scripts/ui-copy-lint.mjs .; node ~/.agents/skills/zh-ui-type-lint/scripts/zh-lint.mjs .` |

还没证的：

- **页面自己上报一次之后** `boot` 字段才有值：这次改动把记录搬到 `globalThis`，但页面只在文档启动时 POST 一次，当前这份页面是在改动之前起的，所以 `/state` 里还是 `boot: null`。等下一次页面重建或重开窗口后应出现 `rev`，再用下一次按压核对。
- **Windows 自托管机器的真实安装→插件图→按钮** 还没跑：`dsh-unlag` 仓库在这台 Windows 上还没注册 runner（`gh api repos/regrevia/dsh-unlag/actions/runners` 是 0 个），Linux 三档由 GitHub 托管跑，Windows 那档要等注册后用 `workflow_dispatch` 的 `windows: true` 触发。

## 桌面验收能跑到哪一步

真实 App 的验收分两层：一层是「真运行时 + 真浏览器」，一层是「Electron 壳里的真按钮」。仓库把两层都做成了可重跑的命令，但第二层目前谁也自动化不了。

| 说法 | 证据 | 怎么重跑 |
| --- | --- | --- |
| 任何机器都能先问清「这台能不能跑真 App」 | `scripts/desktop-e2e.mjs` 按平台列出 App、App 内的 `dsh`、可用的 Chromium，缺什么报 `missing`，不判失败 | `node scripts/desktop-e2e.mjs` |
| 自托管 Windows 机器上有浏览器、没有 App | 自托管 Windows 上的探针：`app: missing`、`cli: missing`、`browser: C:\Program Files\Google\Chrome\Application\chrome.exe` | 派发 `desktop` 作业：`gh workflow run ci -f desktop=true` |
| npm 公开包装不出能跑的运行时 | `npm i @deepseek-ai/dsh@next` 在 macOS 上失败：`@deepseek-ai/dsh-desktop-host@0.2.1-rc.3` 在公开 registry 404（私有包），所以 npm 包只是个壳，真运行时只在桌面端安装目录里 | `npm i @deepseek-ai/dsh@next` |
| 真运行时合同测试在 macOS 上照旧成立 | 路径发现改造后本机 `node scripts/loader-contract.mjs`：25/25 passed | 同上 |
| 壳里那一层按不了 | 打包的 Electron 启动器拒绝 `--remote-debugging-port`（`bad option`），没有可用的 CDP 入口；`scripts/loader-contract.mjs` 的注释里写明了它不跑在 CI、也不跑壳 | `"/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness" --remote-debugging-port=9333` |

要把第二层也变成机器可核对的，只差两件事：那台 Windows 机器装上官方的桌面端（探针会自己认出来，合同测试那一步随之变绿），以及壳提供一个受支持的调试入口（上游没有的话，只能保留人手按一次）。
