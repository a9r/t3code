# 3k fork 维护

本目录存放把上游 [pingdotgg/t3code](https://github.com/pingdotgg/t3code) 变成 3k 品牌分支的规则与工具。
fork 只维护三类改动，其余一律跟随上游：

1. **品牌**：由 `apply-brand.mjs` 生成，不手工提交。
2. **去遥测**：`AnalyticsService` 空实现，relay tracing 恒为关闭。
3. **去云端更新**：桌面自动更新、服务端在线更新、移动端 OTA 关闭，EAS 云端构建移除。

网络与远程访问跟随上游，用 Tailscale（`t3 pair --tailscale` / `tailscale serve`），
不再维护自建反代与局域网 HTTPS 广播。`pre-trim-20261206` 标签是最后一个使用自建 Cloudflare 反代的版本。

## 分支结构

- `ek-base`：上游 + 去遥测/去云端提交，以及无法由文本替换生成的品牌资产（图标、字标、语言裁剪、同步工具）。
- `ek`：`ek-base` + 一个由脚本生成的品牌提交。日常构建和发布用这个分支。

品牌提交永远只有一个、且永远在最上面；同步时不要把它 rebase 进去，直接重建成新的。

## 上游镜像

完整历史放在本地裸镜像 `~/.cache/ek-upstream/t3code.git`，只有它访问 GitHub；
项目里的 `upstream` 指向该镜像，并且只取 `main`，同步时不再受 GitHub 网络影响。

```sh
# 首次：只取 main，不拉 200 多个 agent 分支
git init --bare ~/.cache/ek-upstream/t3code.git
git -C ~/.cache/ek-upstream/t3code.git remote add origin https://github.com/pingdotgg/t3code.git
git -C ~/.cache/ek-upstream/t3code.git config remote.origin.fetch '+refs/heads/main:refs/heads/main'
git -C ~/.cache/ek-upstream/t3code.git config remote.origin.tagOpt --no-tags
git -C ~/.cache/ek-upstream/t3code.git fetch origin

git -C ~/.cache/ek-upstream/t3code.git fetch --prune origin   # 每次更新
```

## 上游同步流程

```sh
git -C ~/.cache/ek-upstream/t3code.git fetch --prune origin
git fetch upstream
git switch ek-base
git rebase upstream/main              # 只重放语义提交
git switch ek
old=$(git rev-parse HEAD)
git reset --hard ek-base
node scripts/fork/apply-brand.mjs --zh-from="$old"   # 品牌 + 应用标识 + 仅中英文 + 重建 GT 目录
git add -A
git commit -m "chore(fork): 重新应用 3k 品牌"
```

`apply-brand.mjs` 会：替换 `T3 Code` / `T3` / `com.t3tools.*`（跳过 `ALLOW`、连字符标识与 `T3 Chat`），
重命名 `com.ek.app.metainfo.xml`，把语言裁到 `en`/`zh`，格式化源码后用 `gt generate` 重建目录，
再按英文源文案从 `--zh-from` 指定的旧目录回填中文。

冲突处理：

- **品牌文件**不要手工合并，`ek-base` 上本来就不该有品牌改动。
- **图标等二进制**保留 3k 版本：冲突时用 `git checkout --theirs -- <path>`。
- **去遥测/去云端提交**冲突按行为取舍，并用测试锁定。

完成后校验：

```sh
vp run typecheck
vp run i18n:check
node scripts/fork/brand-check.mjs
cd apps/desktop && ../../node_modules/.bin/vp test run
cd apps/web     && ../../node_modules/.bin/vp test run --project unit
cd apps/mobile  && ../../node_modules/.bin/vp test run --project unit --project react
```

`brand-rules.mjs` 是巡检与替换共用的唯一规则来源：`CHECK_ROOTS`/`APPLY_ROOTS` 决定范围，
`BRAND_RULES` 是替换顺序，`ALLOW` 是需要保留上游原文的位置（每条都写了原因）。
新增例外改这里，不要改生成的品牌提交。

品牌会改变 MCP 工具列表的字节数，改完规则后按 `AgentContextBudget.test.ts` 的提示
更新 `apps/server/src/provider/agentContextBudget.json`。回放夹具的 `.ndjson` 不在替换范围内，
所以提供方握手里的客户端标识必须留在 `ALLOW` 里，否则逐帧比对会失配。

## 刻意保留上游的标识

| 位置                                                                                                                         | 原因                                     |
| ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `@t3tools/*` 包名、`T3CODE_*` 环境变量、`t3code://` 协议 scheme                                                              | 内部标识，改了会破坏构建、旧配置和深链接 |
| `T3 Code (Dev)` / `T3 Code (Alpha)` 用户数据目录                                                                             | 识别已有安装，改了会丢失旧数据           |
| `T3-Code-*.AppImage`、`T3-Mode-Limit`、`T3-Thread-Id` 等连字符标识                                                           | 历史产物名与协议字段                     |
| `packages/source-control-github` 的 GitHub App 名称与安装链接                                                                | 上游注册的 OAuth App，改名会导致登录失败 |
| `CODEX_CLIENT_NAME`、`agent_name_hint`、Muse `clientInfo`                                                                    | 发给提供方的客户端标识                   |
| workflow DSL 的全局名 `T3`                                                                                                   | 用户脚本 API                             |
| 模型提示词（`apps/server/src/triage`、`orchestration-v2/Adapters`、`mcp/toolkits`、`provider-core` 的 instructions/prompts） | 不属于界面文案                           |
| `https://t3.codes` 下载、安装、隐私政策、`app.t3.codes` 托管链接                                                             | 目前没有 3k 域名，这些链接仍然可用       |
| `apps/marketing`                                                                                                             | 不参与桌面端和移动端构建                 |

## 已关闭的行为

- 全部遥测：`AnalyticsService` 为空实现，relay tracing 恒为关闭。
- 在线更新：桌面端默认 `mode: "off"`，`t3 update` 直接拒绝，移动端 OTA 关闭，EAS 工作流已删除。
- 非中英文翻译目录已删除，只保留 `en`（源文案）与 `zh`。

## 远程访问

跟随上游的 Tailscale 集成：在服务器上跑 `t3 serve`，用 `t3 pair --tailscale` 生成配对二维码；
Tailscale Serve 会把 HTTPS 端口前置到 tailnet。需要跨网络访问时也可以直接用 MagicDNS 的地址。
