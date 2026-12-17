# `@zhilincom/dsh-plugin-bulk-update`

在 DeepSeek Harness 的**插件**页面新增一个「Plugins批量更新」标签页：一次检查所有已启用插件（npm、插件索引与 GitHub 提交三种来源），勾选后按官方单个更新的规则批量执行；索引未收录的 GitHub 包直接检查仓库最新提交。

官方插件页只能进入每个插件的详情页逐个更新；本插件把「检查版本 → 选择目标版本 → 调用 `pluginManager.updateBundle` → 失败恢复」的流程串起来，单包语义完全复用 Host 的 `pluginManager` 服务。GitHub 安装的包即使没有被任何插件索引收录，也会直接检查仓库默认分支的最新提交：版本号变大走官方更新，只有提交变化时走「移除 + 安装」重装。

## 安装

### 从 GitHub 安装（推荐）

`dsh plugin` 的 `--profile` 是必填项，且必须紧跟在 `plugin` 之后。请按你实际运行的 profile 选择命令。

**Desktop 应用（profile `desktop`）**

```bash
dsh plugin --profile desktop add github:zhilincom/dsh-plugin-bulk-update
```

Desktop 需至少启动过一次以初始化 profile，并在执行命令前完全退出 Desktop。只有 Desktop 安装自带的 `dsh` 允许管理 `desktop` profile，其他来源的 CLI 会报 `profile "desktop" is managed exclusively by the Electron application`。

**CLI / Web（profile `web`）**

```bash
dsh plugin --profile web add github:zhilincom/dsh-plugin-bulk-update
```

使用其他自定义 profile 时把 `web` 换成对应名称（例如 `dsh plugin --profile tui add github:zhilincom/dsh-plugin-bulk-update`）；profile 尚不存在时会按默认模板初始化。

装好后打开 Harness 的**插件**页面，在「已安装插件」里打开本插件详情，把「包含的组件」里的 `bulk-update` 开关切到开启，再刷新页面。

### 本地目录安装（开发）

1. 打开 Harness 的**插件**页面。
2. 「添加插件」→「安装第三方插件」→ 输入本目录的绝对路径（例如 `C:\path\to\dsh-plugin-bulk-update`）→「安装」。
3. 安装完成后在「已安装插件」中打开本插件详情，把「包含的组件」里的 `bulk-update` 开关切到开启（本地目录安装默认不启用）。
4. 刷新页面，插件页出现「Plugins批量更新」标签页。

## 使用

1. 打开「Plugins批量更新」。标签页会自动检查一遍所有可更新插件；也可随时点「重新检查」。
2. 列表显示每个插件的当前版本、目标版本、最后更新、来源（`npm` / `Git · 索引名` / `GitHub · owner/repo`）与状态。可更新的插件默认勾选，可手动取消；**有版本绑定补丁的插件不默认勾选**，并在插件名下方给出提示（见下一节）。插件名不折行、单行完整显示；窗口过窄时表格横向滚动。
   - 「重新检查」所在工具栏的最右端固定放「同时检查」（1–100，默认 10），与检查按钮始终同一行并靠右。左侧按钮区放不下时只在左侧折行，右侧说明文字过长时在单行内省略。它只控制版本检查的并发数，从下一次检查起生效；更新仍逐个执行。设置保存在当前浏览器的 `localStorage`，不是跨浏览器/profile 同步的 DSH 全局设置；浏览器不允许保存时只对本次打开有效，并会在页面上提示。
3. 点「更新 N 个插件」→ 确认弹窗（列出每个包的 `名称 当前 → 目标`）→「开始更新」。
4. 执行期间按钮变为「取消」：点击后**当前包继续完成**，尚未开始的包被跳过并标记「已取消」（与官方「更新 = 移除 + 安装」不可中途打断一致）。
5. 页头右侧的「刷新页面」按钮始终显示（确认弹窗的遮罩打开时先处理弹窗），只重载当前页面，不重启 DSH。更新结束后停留在汇总页，显示每个包的结果与失败原因；点「刷新页面」手动刷新（刷新后回到会话首页，打开插件页可看到「上次批量更新」横幅）。更新完成后不会自动刷新页面。

## 更新后怎么确认生效

结果只按 DSH 官方返回的生效信息展示，不按插件名称猜测：

- **已更新**：官方已应用这次更新。如果当前页面还没显示新版本，先点页头右侧的「刷新页面」。部分界面代码可能已经由 DSH 自动热更新，这时无需额外刷新。
- **需重启 DSH 生效**：官方明确报告 `restart-required`。刷新网页不能替代重启 DSH。若能读到官方 `restartReason`，会一并解释原因；没有原因时仍保留需重启的结论。汇总页以及手动刷新后的「上次批量更新」横幅都会保留状态和原因。
- **已取消 / 更新失败**：不算成功；`overridden` 也按失败处理，不当作已更新。
- 如果成功项里既有「已更新」也有「需重启 DSH 生效」，提示先刷新处理前者，仍标为需重启的再重启 DSH；如果成功项全部需重启，只提示重启 DSH，不引导你反复刷新。插件不会自动刷新页面或自动重启 DSH。

完整依据、可选方案和边界见 [docs/UPDATE-EFFECTS.md](docs/UPDATE-EFFECTS.md)。

## 与官方更新逻辑的关系

| 环节 | registry（npm） | git（插件索引 / GitHub） |
| --- | --- | --- |
| 候选来源 | `pluginManager.listBundles()`，取 `installed && availability === 'profile' && update !== undefined` | 同左，`update === 'git'` 的包 |
| 版本列表 | `pluginManager.listVersions(name, {})` | `pluginMarket.listIndexes()` + 每个索引 `search(url, { sort: { kind: 'index' }, offset, limit: 100 })` 分页，按包名建表；索引未收录且来源是 `github.com` 时，请求 `api.github.com/repos/{owner}/{repo}/commits?per_page=1` 取默认分支最新提交，再读该提交的 `package.json` 版本 |
| 目标版本 | 复制官方 `updateTarget`：最新、非 deprecated、非 prerelease、`bundle === true` 且 `incompatible === undefined` | 有索引条目时复制官方 `updateTarget`（`update === true`、兼容、优先 `defaultVersion`）；GitHub 兜底时取新提交的 `package.json` 版本 |
| 调用 | `updateBundle(name, version, { registry, requestId })` | 索引条目：`updateBundle(name, version, { spec, requestId })`；GitHub 兜底且版本号变大：同样走 `updateBundle`；仅提交变化：`removeBundle` + `installBundle(spec, { expected })`，失败时装回旧 spec |
| 更新失败回滚 | 插件运行中时 `updateBundle` 的移除步骤可能以 `bundle-in-use` 失败，Host 已把插件移出启用列表 | 同左，但失败后**回滚**：调 `setBundleEnabled(name, true)` 把启用状态写回去，失败说明里标注「已恢复启用」或「恢复启用失败」；不为更新绕过卸载 |
| 进度 | 订阅 `plugin-manager/update-state`，按 `requestId` 显示 checking / removing / installing / restoring | 同左 |
| 失败恢复 | Host 在安装失败或取消后自动重装旧版本（npm 用 `name@旧版本`，git 用旧 spec） | 同左 |
| 最后更新 | 展示用：检查阶段从 `pluginManager.registries()` 取 registry，直接请求 packument 的 `time[当前版本]`（8 秒超时，失败显示 `—`，不影响更新判定） | 展示用：索引条目取当前版本的 `publishTimestamp`；GitHub 兜底取最新提交时间 |

批量执行是**串行**的：Host 对 profile 的 `package.json` 有跨进程文件锁（`lockWaitMs` 默认 120 秒），并发更新会互相等待并可能交错「移除 + 安装」两个操作。串行也保证一次只破坏一个包的运行环境。

## 版本绑定的本地补丁

profile 用 pnpm 的 `patchedDependencies` 给某个包打本地补丁时，补丁是**按具体版本**绑定的（键形如 `ds-bot@0.4.9`，值指向 `patches/ds-bot@0.4.9.patch`）。升级到别的版本后这个补丁不再适用，需要重做。

因此列表会对这类插件：

- 在插件名下方显示「本地补丁绑定 `<版本>`，升级后补丁会失效」；绑定版本与已装版本不一致时显示「与已装 `<版本>` 不符」；
- **不自动勾选**该更新（仍然可以手动勾选，由你自己决定是否先升级再重做补丁）。

数据来源：官方 Remote 不暴露 profile 的补丁绑定，所以本插件的 Host 半边读 `pnpm-workspace.yaml` 的 `patchedDependencies`（兼容旧格式 `package.json` 的 `pnpm.patchedDependencies`），并通过只读路由 `GET /api/dsh-plugin-bulk-update/patch-bindings` 交给页面；路由沿用 DSH 的请求鉴权（不通过返回 401/403），`webServer` 不可用或请求失败时该功能静默降级（不提示、按默认勾选），检查与更新不受影响。

识别范围：只把**键里写了具体版本**的条目当作绑定；只写包名（对所有版本生效）或范围/标签形式（`^1.2.3`、`*`）不算。

## 已知限制与行为

- **Git 包**：已装版本必须是 pinned commit（40 位 hex），否则 `pluginManager.listBundles()` 不会给出 `update: 'git'`（官方 UI 也只对这类包开放更新）。检查顺序是先查已配置的插件索引；索引没有同名条目且来源是 `github.com` 时，直接请求 `https://api.github.com/repos/{owner}/{repo}/commits?per_page=1` 取默认分支最新提交，再读该提交的 `package.json` 版本。
- **GitHub 兜底的三条路径**：新版本号更大 → 走官方 `updateBundle`（有 Host 的失败回滚）；提交变了但版本号没变 → 走 `removeBundle` + `installBundle` 重装，失败时自动装回旧 spec；版本号更小（例如 force-push 回退）也按重装处理。重装依赖 HMR；`removeBundle` 被拒时（没有 HMR 返回 `stop-profile`，运行中返回 `bundle-in-use`）判失败，并把 Host 提前移出的启用状态写回去，避免插件因一次失败从磁盘上消失。
- **GitHub 兜底的限制**：只支持 `github.com`（GitLab/Bitbucket 仍需索引条目）；`api.github.com` 未认证限流为每小时 60 次（按 IP），失败时该行显示检查失败原因；需要浏览器能访问 `api.github.com` 与 `raw.githubusercontent.com`。
- **多个索引**：同一个包出现在多个索引时，按插件设置中的索引顺序取**首个命中**，并在来源列显示该索引标题。
- **检查阶段**：按「同时检查」的设置调用 `listVersions`（1–100，默认 10；官方 `checkAllVersions` 是串行，这里只为提速改成并发，单包判定规则不变），Git 包的各索引并发拉取条目；工具条显示「检查中 done/total」。每个索引最多翻 10 页（每页 100 条），超过上限的部分不会继续拉取（GitHub 兜底不受此限制）。修改设置不会改变已经开始的检查，也不会让更新变成并行。
- **最后更新时间**：显示**当前已安装版本**在 registry 的发布时间（本地时区 `YYYY-MM-DD`）。官方 Host 的 `listVersions` 只返回比已装版本新的版本，拿不到当前版本时间，因此检查阶段额外直连 registry 读取 packument 的 `time` 字段；网络不可用或包从未发布过该版本时显示 `—`。该请求只用于展示，不参与更新判定，也不会向上游暴露除包名外的任何信息。Git 包取市场索引中同名条目当前版本的 `publishTimestamp`；GitHub 兜底取最新提交时间。
- **失败原因**：Host 的 `ChangeResult.error` 可能为空（例如 pnpm 已装版本与期望版本不符），插件会从 `packageResult.output` 中提取 `dsh: ... rejected ...` 行作为失败原因。
- **更新失败后的回滚**：Host 的移除步骤会先把插件从 `dsh.profile.bundles` 里移除，再尝试热卸载；卸载被拒（`bundle-in-use` / `stop-profile`）时 Host 只回滚了卸载、没有回滚启用列表。本插件在失败后调用 `setBundleEnabled(name, true)` 把启用状态写回（原本停用的插件不动），失败说明里标注「已恢复启用」或「恢复启用失败」。这条只能保住插件不被停用，不能让它就地更新成功——这类插件需要命令行覆盖安装，或停用后重启再更新。
- **取消**：只跳过尚未开始的包；正在执行的包由 Host 完成（成功或失败后自动恢复旧版本）。
- 更新后的生效方式按 DSH 官方返回的 `application` 与 `restartReason` 展示，不能仅凭更新成功判断浏览器页面是否已加载新界面；详见[更新后怎么确认生效](#更新后怎么确认生效)。

## 文件结构

```
package.json         # bundle 清单：license/engines.dsh + dsh.bundle.patch + dsh.client（web 端立即激活）
cordis.patch.yml     # 向 profile 插入 bulk-update 组件
index.js             # Host 半边：读 profile 的 patchedDependencies（解析函数可单测），注册只读路由 /api/dsh-plugin-bulk-update/patch-bindings
client.js            # 浏览器端 bundle：注册 plugins.tab 标签页、全部 UI 与 GitHub 提交检查
locale/zh.json       # 插件管理页显示的标题与简介（中文）
locale/en.json       # 插件管理页显示的标题与简介（英文）
test/smoke.test.js   # 清单、补丁、客户端契约与 README 安装命令的冒烟测试
test/patch-bindings.test.js  # 补丁绑定的解析与合并单测
test/client-update-settings.test.js  # 并发设置、常驻刷新、生效提示与串行更新的离线行为测试
docs/UPDATE-EFFECTS.md  # 刷新页面与重启 DSH 的生效判定调研、方案与采用结果
```

### 为什么基本是纯客户端插件

`plugins.tab` 的 owner props 只提供 `install` / `update`（仅 git）/ `openPackage`，没有 registry 更新入口；标签页自行调用 `ctx.remote.pluginManager` 的远程方法即可完成全部工作，无需新增 Remote 服务（第三方插件也不必处理 typert 生成）。GitHub 提交检查由浏览器直接请求 `api.github.com` / `raw.githubusercontent.com`（两者都返回 `Access-Control-Allow-Origin: *`），所以更新链路不需要 Host 代码。运行状态放在 `apply` 级的 controller 中：页面以 `only: tab` 渲染标签页，切走即卸载组件，状态必须存活在组件之外。

唯一的 Host 代码是「版本绑定补丁」的只读数据通道：它读 profile 本地文件，官方 Remote 不提供，Client 也读不到本地文件，所以 Host 半边用 `webServer` 注册一条只读路由（不新增 Remote 服务、不写 profile、不调 pnpm）。只有 Host 半边拿不到该服务时，这一小块功能会静默关闭。

## 本地开发与验证

- 语法检查：`node --check client.js && node --check index.js`
- 冒烟测试：`npm test`（或 `node --test`），检查清单、补丁、客户端契约、README 安装命令与补丁绑定解析
- 动态验证建议在独立实例中进行，避免影响日常使用的 profile：

```powershell
$env:DSH_HOME='<workspace>\.test-home'
dsh bulktest --from-default-profile web --no-open --port 0   # 首次：创建 profile
dsh bulktest --no-open --port 0                              # 之后：直接启动（避免 profile 被替换）
```

首次命令会用默认 profile 生成 `bulktest`，之后不要再带 `--from-default-profile`（每次都会替换该 profile，已装插件会被重置）。打开打印出的 URL（首次进入若显示 `forbidden`，在页面上下文执行 `location.reload()` 即可）。
