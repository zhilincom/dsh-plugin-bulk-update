# 批量更新 DSH 插件：开发设计方案

> 状态：已实现（M0–M6 完成，见 §13；本文档描述的是最终实现的行为）
> 目标读者：本仓库维护者
> 结论先行：**做一个 Client 插件，在 Plugins 页新增「Plugins批量更新」tab，直接复用官方 `remote.pluginManager` 的 `listBundles / listVersions / updateBundle`，以及 `remote.pluginMarket` 的 `listIndexes / search`；registry 包与 git 包都纳入批量，目标版本的选择与更新调用逐字对齐官方两套现有入口。Host 半边只提供一个只读 HTTP 路由，用来读官方 Remote 不暴露的「按版本绑定的本地补丁」，供列表提示与默认勾选判断。**

---

## 1. 背景与目标

DSH 的插件更新目前只能在 Plugins 页进入每个插件的详情，点版本列表里的 Update，一次一个；git 包则要去市场（Discover）页找到条目，点它的 Update，同样一次一个。已装插件一多，重复劳动明显。

本插件要解决的是「批量」：一次检查所有可更新插件，选中后串行更新，失败不中断，最后给出汇总。**不改变更新本身的任何行为**——版本怎么选、参数怎么传、失败怎么恢复，全部沿用官方逻辑。

### 1.1 目标

1. 在 Plugins 页新增「Plugins批量更新」tab。
2. 自动发现所有官方判定为「可更新」的插件（`BundleInfo.update === 'registry' | 'git'`），并检查各自的最新可更新版本。
3. 勾选后串行更新；单个失败不影响后续；结束后停留在汇总页。
4. 展示每个插件来源（registry / git）、当前版本 → 目标版本、更新步骤、成功/失败原因。
5. 失败时如实说明官方已做的恢复动作（重装旧版本 / 旧 git spec）。
6. 更新结束停留在汇总页，由用户点「刷新页面」；汇总同时写入 `sessionStorage`，手动刷新后仍可看到「上次批量更新」。
7. 插件被 profile 的 pnpm 补丁**按具体版本绑定**时（`patchedDependencies` 的键形如 `name@1.2.3`），列表里给出提示，且**不自动勾选**该更新——升级到别的版本会让补丁失效。

### 1.2 非目标

- 不做安装、卸载、启停、配置修改（只做「已装插件的版本替换」）。
- 不修改 Host、不绕过官方校验、不直接写 profile 的 `package.json`、不直接调 pnpm。
- 不做后台定时自动更新（可作为后续独立需求）。
- 不做版本回退（官方 `updateBundle` 只接受更新的版本，旧版本会被拒绝）。

### 1.3 git 更新纳入批量：依据与规则

DSH 的插件更新有两类（`BundleInfo.update`），官方各有自己的入口：

- `'registry'`：插件装在 profile 依赖里，来源是按本名保存的 npm spec。官方入口是详情页版本列表（`listVersions` → `updateCandidate` → `updateBundle(name, to, { registry, requestId })`）。
- `'git'`：来源是带完整 commit 的 Git spec。官方**没有**版本列表（`listVersions` 对 git 包直接返回 `{ status: 'refused', problem: 'not-updatable' }`），入口在市场（Discover）页：市场条目为每个版本给出 `install.spec`（pinned 完整 commit）与 `update: boolean`，点 Update 后走 `updateBundle(name, target.version, { spec: target.install.spec, requestId })`。

因此 git 批量更新同样可以做到「与官方一致」，只是目标版本的数据源换成市场：

```
listBundles()                         → 取 update === 'git' 的包
  → pluginMarket.listIndexes()        → 已配置的市场索引（按配置顺序）
  → pluginMarket.search(url, {...})   → 分页拉该索引的条目，建 name → entry 表
  → entry = 表.get(name)              → 该索引里这个包的条目
  → gitUpdateTarget(entry)            → 与官方 DiscoverSection 完全相同的选择规则
  → updateBundle(name, target.version, { spec: target.install.spec, requestId })
```

> 这里不能用 `pluginMarket.entry(url, name)`：`dsh-plugin-market/src/index.ts:265` 的 `entry` **没有 `@Remote`**，只在 Host 内部可用；typert 生成的客户端契约（`dsh-plugin-market/lib/typert.remote-client.js` 的 `TYPERT_REMOTE.methods`）只有 `listIndexes / readEntryDetail / search / setIndexes` 四个方法。客户端能拿到的、与 `entry` 等价的数据只有 `search` 的 `entries`（字段完整，含每个版本的 `install.spec`、`compatibility`、`update`）。

官方 git 更新的完整调用链（作为对照）：

- `dsh-client-ui-plugin-market/src/client/DiscoverSection.tsx:653`
  `update({ packageName: entry.name, version: version.version, spec: version.install.spec })`
- `dsh-client-ui-plugin-manager/src/client/manager-store.ts:885-889` `openGitUpdate`：
  仅当 `pkg.update === 'git'` 且 `pkg.version !== undefined` 且没有正在运行的更新时，`openUpdateDialog(packageName, pkg.version, version, { kind: 'git', spec })`。
- `manager-store.ts:953-967` `runUpdate`：
  `updateBundle(name, to, { spec, requestId })`；完成后 `load()` 并重新检查版本。
- Host 侧 `dsh-plugin-manager/src/index.ts:817-827` `planGitUpdate`：
  `spec` 必须存在、`pinnedGitOrigin(spec)` 必须等于已装副本的 origin（同一仓库 + 同一 `path:` 目录），否则 `invalid-spec`；通过后 `saveExact: false`。
- Host 侧 `index.ts:780-807`：有 HMR 时先做 `gitHostUnreachable(spec)` 网络预检（失败即停在 `check` 步，不卸载），然后 `removeBundle` → `installBundle(spec, { expected: { name, version } })`；失败/取消则用旧 `target.source` 重装并返回 `restore`。

**批量的边界（与官方等价的部分与不等价的部分，如实写明）：**

| 项 | 官方 | 批量 | 是否等价 |
| --- | --- | --- | --- |
| 候选 | `BundleInfo.update` 由 Host 判定 | 同样只信 `update` | 完全一致 |
| git 目标版本 | 用户在某个市场 tab 的当前索引里点 Update，`updateTarget(entry)` | 按 `listIndexes()` 配置顺序，取第一个能给出 `updateTarget` 的索引（同一 `search` 数据、同一选择函数） | 选择规则一致；**索引选择**是批量新增的确定性规则 |
| git 更新调用 | `updateBundle(name, version, { spec, requestId })` | 相同 | 完全一致 |
| 失败恢复 | Host 用旧 `source` 重装 | 只展示，不干预 | 完全一致 |
| 多索引歧义 | 由用户当前所在的 tab 决定 | 首个命中胜出；UI 显示来源索引 | 需要在 UI 里明确标出来源，避免误解 |

**为什么不做「自动找最新 commit」**：官方也不这么做——git 版本只来自市场索引里被人工登记过的版本（`MarketSource{ type: 'git', url, commit, path? }`）。批量插件只消费同一份数据，不自行 clone 仓库、不调 GitHub API、不推断 commit，避免与官方数据源分叉。

**没有市场索引 / 索引里没有这个包**：该 git 行显示「需要插件索引」，不参与默认勾选；用户仍可在 Discover 页手动处理。不静默省略，避免「以为检查过了」。

---

## 2. 与官方的行为一致性

「一致」落在四个层面：**候选对象一致、版本选择一致、更新调用一致、恢复语义一致**。客户端不重复实现 Host 已经做的校验。另有一条失败回滚规则：**卸载被拒（插件正在运行）时，把 Host 提前移出的启用状态写回去，避免插件因一次失败从磁盘上消失**。

| 环节 | 官方 registry 更新 | 官方 git 更新 | 本插件 |
| --- | --- | --- | --- |
| 哪些插件可更新 | `listBundles()` 的 `BundleInfo.update === 'registry'`；Host 仅在 installed、availability 为 profile、非 official、非只读、source 是按本名保存的 registry spec（非 `npm:` 别名）时给出该值 | 同一字段为 `'git'`（source 是 pinned 完整 commit 的 Git spec） | 两者都取，按 `update` 分派，不自行推断 |
| 版本检查 | `pluginManager.listVersions(name, {})`，Host 用 pnpm 查 registry 并过滤出比已装版本新的版本 | `pluginMarket.search(url, { sort: { kind: 'index' }, offset, limit: 100 })` 分页拉取，按 `name` 建表；`update` / `compatibility` / `defaultVersion` 都是 Host 在响应里算好的 | 分别相同的数据源；registry 的 `{}` 让 Host 自己定位 registry |
| 目标版本 | `list.status === 'listed'` 时，取 `versions.find(v => v.bundle && v.incompatible === undefined && v.deprecated === undefined && !v.prerelease)` | `updateTarget(entry)`：`presentedVersion(entry)` 可更新则用它，否则 `versions.find(v => v.update && installable(v.compatibility) && !prerelease(v.version))` | 两个纯函数逐字复制（它们本来就跑在客户端） |
| 更新调用 | `randomUUID()` 作 requestId；`updateBundle(name, to, { registry: list.registry, requestId })` | `updateBundle(name, to, { spec: version.install.spec, requestId })` | 完全相同；registry 必须回传 `listVersions` 返回的那个 |
| 更新失败回滚（插件正在运行） | 官方 `update` action 在 `stop-profile` 时忽略失败、进入覆盖安装；但只要有 HMR，`installBundle` 对已装包一律返回 `already-installed`（`index.ts:981-985`），覆盖安装同样走不通 | 失败后调 `setBundleEnabled(name, true)` 回滚启用状态（原本停用的不动），失败说明标注「已恢复启用」/「恢复启用失败」 | 官方在有 HMR 的 profile 上也救不回；本插件选择「至少保住插件不被停用」 |
| 版本单调性 | Host 在 `updateBundle` 内校验 `semver.gt(version, from)`，旧版本直接拒绝 | 同上 | 客户端不预判，交给 Host |
| 失败恢复 | Host：移除 → 安装失败/取消 → 用 `${name}@${from}` 重装旧版本，返回 `restore` | Host：用旧 `target.source` 重装，返回 `restore` | 客户端只展示失败信息，不自行重装 |
| 进度 | Host 发 `plugin-manager/update-state` 事件，payload 带 requestId 与 step | 同一事件、同一 requestId 机制 | 订阅同一事件，按自己的 requestId 过滤，显示当前步骤 |
| 完成后刷新 | 官方 store `load()` 重新拉 `listBundles`/`listPlugins`，registry 包再 `checkVersions` | 官方 store `load()` 重新拉列表 | 不自动刷新；整批结束后停留在汇总页，点「返回列表」才重新 `load()`（见 §6.3） |
| HMR / 重启 | `ChangeResult.application` 为 `restart-required` 时提示「需重启 DSH 生效」并带出 `restartReason` 的解释 | 同上 | 原样展示，不自动刷新或重启；边界与方案见 `docs/UPDATE-EFFECTS.md` |

**为什么不在客户端实现其它校验**：Host 的 `updateRefusal` 已经覆盖官方包、只读包、非 profile 包、别名 spec、非 bundle、版本不兼容等情况，拒绝结果会以 `ChangeResult.error` 返回。客户端重复判断只会产生两套规则。

**`updateTarget` 与 `installable` 的精确定义**（必须逐字复制，否则会与官方挑出不同版本）：

```ts
// presentedVersion(entry) = versions.find(v => v.version === entry.defaultVersion) ?? versions[0]
function updateTarget(entry) {
  const updates = (v) => v.update && installable(v.compatibility)
  const presented = presentedVersion(entry)
  return updates(presented) ? presented
    : entry.versions.find(v => updates(v) && !prerelease(v.version))
}
function installable(compatibility) {
  return compatibility.compatible || compatibility.exempted
}
function prerelease(version) {
  return version.split('+')[0]?.includes('-') === true
}
```

注意 `entry.versions` 已由 Host 按 SemVer 降序排好，`entries.defaultVersion` 是「最高兼容、非预发布」版本（没有则最高兼容预发布版）。

**本插件自身**：本地目录安装的 bundle 的 `source` 不是 registry/git，Host 不会给出 `update`，因此本插件不会出现在批量列表里。若将来发布到 registry 并从 registry 安装，它会作为普通可更新行出现；更新自身时页面会随包被移除而失效，需要手动刷新。当前实现**不做**自更新跳过（见 §14）。

---

## 3. 架构

### 3.1 为什么几乎全是 Client 插件

- 官方已经把更新需要的一切暴露为 Remote：`listBundles`、`listVersions`、`updateBundle`、`listIndexes`、`search`，且 `updateBundle` 自己完成检查、移除、安装、恢复。
- Host 侧新增**服务方法**需要 `@Remote` / typert 代码生成，第三方插件没有这条链路；现有 Remote 是全局挂载的，任何 Client 插件都能通过 `ctx.remote.pluginManager` / `ctx.remote.pluginMarket` 调用（官方市场 UI 本身就是这么用的）。
- 唯一的例外是「按版本绑定的本地补丁」：它写在 profile 的 `pnpm-workspace.yaml`（旧格式是 `package.json` 的 `pnpm.patchedDependencies`），官方 Remote 不暴露，Client 也读不到本地文件。因此 Host 半边用 **`ctx.get('webServer')` 注册一条只读 HTTP 路由**（`/api/dsh-plugin-bulk-update/patch-bindings`），Client 用同源 `fetch` 读取。这条路不新增 Remote 服务、不写 profile、不调 pnpm。
   - 鉴权沿用 DSH 的 `connection.requestRejection({ headers })`，拿不到该服务时退回 `dsh-auth-*` cookie 判定；不通过返回 401/403。
   - profile 目录取自 `ctx.get('profileContext').dir`，取不到时退回 `DSH_PROFILE_DIR`，两者都没有时返回空列表。
   - `webServer` 缺失（例如非 Web 的运行形态）时 Host 行不激活，Client 的 `fetch` 失败并降级为空表——功能不出现，也不报错。

### 3.2 运行结构

```
插件 bundle
├── package.json          # name / type: module / exports / dsh.bundle.patch / dsh.client
├── cordis.patch.yml      # insert 自身到 Host 半边
├── index.js              # Host 半边：只读 HTTP 路由（补丁绑定）+ 解析函数（可单测）
└── client.js             # Client 半边：手写浏览器产物（window.__ModuleLoader__.load），zh/en 字典内联
```

Client 半边内部：

```
apply(ctx)
├─ ctx.effect(() => ctx.locale.register(NS, dict))   # 文案（zh/en 内联）
├─ 创建 BulkUpdateController（apply 级，不随 tab 卸载）
├─ run() 期间临时 ctx.remote.$on('plugin-manager/update-state', ...)  # 进度
└─ ctx.slots.inject('plugins.tab', () =>
      ctx.slots.register({ name: 'plugins.tab', id: 'bulk-update',
                           label: () => t('title'), locale: NS }, BulkUpdatePanel))
```

没有 `controller.dispose()`、没有全局 `plugin-manager/changed` / `connection/reset` 订阅：controller 的生命周期跟随 apply，`update-state` 的订阅只在 `run()` 执行期间存在（结束时 `off()`）。

依赖注入：`inject: ['slots', 'locale', 'remote', 'remote.pluginManager', 'remote.pluginMarket']`（与官方市场插件的
`inject` 形似，少一个 `remote.pluginRegistryProbe`；`remote.pluginMarket` 在没配市场索引时仍可注入，`listIndexes()` 返回空数组）。

关键约束（来自 Plugins 页实现）：`plugins.tab` 只渲染当前选中的 tab（`only: tab`），切走即卸载组件。因此**运行状态必须放在 apply 级的 controller 里**，组件只是视图；用户切到 Installed 再切回来，进度与结果仍在。

组件与 controller 的连接使用 `React.useState(controller.store.get())` 保存快照，并在 `React.useEffect` 里 `store.subscribe` 订阅变更；`store.patch` 每次生成新的 state 对象。没有用 `useSyncExternalStore`。

### 3.3 依赖与运行时

- 运行时只 `require('react')`（bundle 的模块加载器提供），不 require `@deepseek-ai/dsh-client-ui-primitives` 或任何 Harness Client 包——第三方插件没有这些模块的解析路径。
- UI 控件自写：checkbox、按钮、表格、横幅、确认弹窗，类名统一 `bulkUpdate-` 前缀，颜色/间距用 `--dsw-alias-*` token，参照 Plugin Manager 页的行式布局。
- 不引入构建链：`client.js` 为手写产物（与 `templates/decoration/client.js` 同形态），改完直接生效，安装时无需 pnpm 安装或打包。

---

## 4. 数据模型

```ts
type RowKind = 'registry' | 'git'

type RowPhase =
  | 'pending'   // 尚未检查
  | 'checking'  // registry: listVersions / git: 市场 search 进行中
  | 'update'    // 有可用目标版本
  | 'current'   // 已是最新
  | 'refused'   // Host 拒绝（listVersions 返回 refused，或 git 包没有索引条目）
  | 'error'     // 检查失败（网络 / RPC / 市场不可用）

interface Row {
  name: string
  version: string | undefined        // BundleInfo.version（当前已装版本）
  kind: RowKind                      // 来自 BundleInfo.update
  phase: RowPhase
  target: { version: string; spec?: string } | undefined
  registry: Registry | undefined     // registry 行：传给 updateBundle
  source: string | undefined         // 展示用：'npm' 或 'Git · 索引名'
  patchBinding: { name: string; version: string; patch: string } | undefined
                                     // profile 按版本绑定的 pnpm 补丁；存在时不自动勾选
  detail: string | undefined         // refused / error 的说明（如「需要插件索引」）
  updated: string | number | undefined  // 当前已装版本的发布时间（ISO 或 Unix 秒）
  runStatus: 'running' | 'updated' | 'restart' | 'cancelled' | 'failed' | undefined
  runStep: PluginUpdateStep | undefined  // checking / removing / installing / restoring
  runError: string | undefined       // 执行阶段的失败详情
}

interface BulkState {
  phase: 'idle' | 'checking' | 'ready' | 'confirm' | 'running' | 'done' | 'error'
  rows: Row[]
  selected: Record<string, boolean>
  error: string | undefined
  checkedAt: string | undefined
  checking: boolean
  run: { done: number; total: number; current: string | undefined } | undefined
  summary: {
    ok: number
    fail: number
    restart: number
    cancelled: number
    outcomes: Outcome[]
  } | undefined
  lastRun: { at: string; ok: number; restart: number; outcomes: Outcome[] } | undefined
  checkProgress: { done: number; total: number } | undefined
}
```

**快照不可变**：`store.patch` 每次生成新对象，组件以 `React.useState` + `store.subscribe` 重渲染；controller 内部维护 `listeners`。

---

## 5. 交互设计

### 5.1 页面结构

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Plugins批量更新                                                            │
│ 一次检查并更新所有可从 npm 或插件索引升级的插件。更新逻辑与插件页的单个更新一致。 │
├──────────────────────────────────────────────────────────────────────────┤
│ [重新检查]  ☑ 全选  已选 2 个   正在更新 1/2 · dsh-plugin-a   [更新 2 个插件] [取消] │
├──────────────────────────────────────────────────────────────────────────┤
│ ☑  dsh-plugin-a              1.2.0   1.4.2   2025-03-01   npm          可更新 │
│ ☑  dsh-plugin-b              0.9.1   1.0.0   2025-02-11   Git · 官方索引  可更新 │
│ ☐  dsh-plugin-c              2.0.0   —       2024-12-20   npm          已是最新 │
│ ☐  dsh-plugin-d              1.1.0   —       —            Git          需要插件索引 │
│ ☐  dsh-plugin-e              3.1.0   3.2.1   2025-01-05   npm          安装中… │
└──────────────────────────────────────────────────────────────────────────┘
上次检查：10:24:31                                    检查中 3/5
```

- 表头七列：勾选框、插件、当前版本、目标版本、最后更新、来源、状态。
- 插件列：包名不折行（`white-space: nowrap`），下方可显示 `detail`（检查失败原因 / 「需要插件索引」等），detail 允许换行。
- 最后更新：当前已装版本的发布时间，本地时区 `YYYY-MM-DD`，取不到显示 `—`。
- 来源：`npm` 或 `Git · <索引标题>`，纯文本展示，不可点击（`plugins.tab` 的 owner props 只提供 `install` / `update` / `openPackage`，没有切换 tab 的能力）。
- 底部：上次检查时间（`toLocaleTimeString()`）与检查进度。
- 表格容器 `overflow-x: auto`，窗口过窄时横向滚动，保证插件名单行完整显示。
- 没有顶部「可更新数量按来源分列」统计；页头右侧有常驻「刷新页面」按钮（`location.reload()`，重载浏览器页面），列表的重新加载仍用「重新检查」。
- 「重新检查」所在的 `.bulkUpdate-toolbar` 是不换行的左右两栏：左栏 `.bulkUpdate-toolbarControls` 放检查、勾选、进度、更新与取消，右栏 `.bulkUpdate-setting` 放「同时检查」。左侧 `flex:1 1 auto` 且可自行折行；右侧 `flex:0 1 auto`、`margin-left:auto`、`justify-content:flex-end` 靠右，始终与检查按钮同一行。提示 `.bulkUpdate-settingHint` 单行省略，避免撑宽或换行。范围为 1–100，默认 10。设置只保存在当前浏览器 `localStorage` 的 `bulkUpdate:checkConcurrency`；合法输入立即保存，非法草稿保留提示、不改有效上限，失焦恢复已保存值；写入失败时本次打开期间仍生效并提示。

### 5.2 交互规则

| 操作 | 行为 |
| --- | --- |
| 进入 tab | `phase === 'idle'` 时自动加载 `listBundles` 并检查全部候选；已有状态直接展示 |
| 全选 | 只选中 `phase === 'update'` 的行；再次点击取消全部；运行中/已完成时禁用 |
| 重新检查 | 清空 rows / selected 后重新加载并检查；**不保留**已有勾选（默认全选所有可更新行） |
| 更新选中 | 至少一个可更新行，先弹出确认弹窗（见 §5.3），确认后进入串行执行 |
| 取消 | 置 `cancelRequested`；当前包不受影响，尚未开始的包标「已取消」，执行完停下 |
| 返回列表（汇总页） | 回到列表并全量 `load()`（重新 `listBundles` 并检查所有候选） |
| 刷新页面（页头常驻） | `location.reload()`；检查、更新、汇总时都显示且不禁用；确认弹窗打开时仍由遮罩挡住，需先处理弹窗 |
| 切走 tab | controller 继续执行；切回时展示最新快照 |

### 5.3 开始前的确认弹窗

批量写 profile 是一个不可忽视的动作，开始前必须让用户看到将发生什么：

- 标题：「更新 N 个插件」。
- 正文（`confirmBody`）：「将按上表顺序逐个更新。每个插件都会走与插件页相同的检查、移除、安装步骤；某一个失败不会影响后面的插件。」
- 列表：按顺序列出 `包名  当前 → 目标`；git 行**不**附来源索引。
- 按钮：「取消」（`autoFocus`）/「开始更新」。
- Escape 与「取消」等价（`keydown` 监听），弹窗打开期间由遮罩挡住列表操作；确认后弹窗关闭，进入串行执行；执行中不再弹窗。

### 5.4 结束后的停留与刷新

- 无论成功、失败还是取消，都停留在汇总页：
  - 汇总横幅显示 `doneTitle`：「全部 N 个插件已更新」/「N 个插件已更新，其中 M 个需重启 DSH 生效」/「N 个成功，M 个失败」（有需重启项时附「其中 M 个需重启 DSH 生效」）；
  - 有取消时额外显示「其余插件未更新。」；
  - 每条成功先按官方 `application` 分成「已更新」或「需重启 DSH 生效」；有重启原因时追加官方 `restartReason` 对应的大白话说明。其余成功项提示“界面若还没显示新版本，先点刷新；刷新后仍提示需重启 DSH 的项，再重启”；成功项全都是需重启时只提示重启 DSH；
  - 横幅内直接列出每个包 `名称 from → to · 状态`，失败项追加 ` · 错误`，需重启项追加原因；
  - 按钮：「返回列表」；「刷新页面」统一放在页头，所有阶段都能看到并直接使用。
- 本次汇总写入 `sessionStorage`（键 `bulkUpdate:lastRun`，内容 `{ at, ok, restart, outcomes }`；outcome 的 `note` 保留重启原因），手动刷新后 tab 首次挂载时读取并展示一次性的「上次批量更新」横幅。横幅也展示每个 outcome 的状态、原因和失败详情，刷新后仍能看出哪些项需重启 DSH；可关闭。
- `application === 'applied'` 只表示主程序侧已应用，不承诺当前浏览器已加载新界面；刷新只处理浏览器页面，不能替代 DSH 重启。`overridden` 不视为成功，不显示“先刷新”的成功提示。

---

## 6. 批量执行流程

### 6.1 加载与检查

1. `ctx.remote.pluginManager.registries()` 取 registry（失败或为空则用 `https://registry.npmjs.org/`），用于「最后更新时间」查询。
2. `ctx.remote.pluginManager.listBundles()`；失败 → 顶部错误条 + 重新检查。
3. 过滤 `installed && availability === 'profile' && update !== undefined`；**不排序、不把本插件置末位**（本插件 link 安装时没有 `update`，自然不出现）。
   - 同时并发读取 profile 的补丁绑定（Host 只读路由，见 §3.1），按包名挂到每行 `patchBinding`；请求失败、401/404 或 Host 半边未激活时全部为空，只少一条提示，不阻塞检查。
4. **registry 路**：对每个 `update === 'registry'` 的包并发调用 `listVersions(name, {})`，最多同时进行「同时检查」个请求（1–100，默认 `CHECK_CONCURRENCY = 10`）。每次 `load()` 开始时捕获当次值，修改设置从下一次检查起生效；UI 在检查时禁用「重新检查」，不打断在途检查。UI 显示「检查中 done/total」。
   - `listed` → 用官方 `updateTarget` 规则选目标；
   - `refused` → `phase: 'refused'`，`detail` 取 `list.value.reason`；
   - RPC / 网络失败 → `phase: 'error'`，`detail` 取错误消息。
   - 同一并发槽内请求 registry packument 取「最后更新时间」：`registries()` 的 `registry` + `/` + `encodeURIComponent(name)`，读 `time[当前版本]`，8 秒 AbortController 超时；失败只让该行显示 `—`，不影响检查与更新判定。
5. **git 路**：先 `pluginMarket.listIndexes()`（一次调用）。各索引**并发**拉取（单索引内分页仍串行）：
   - `search(url, { sort: { kind: 'index' }, offset: 0, limit: 100 })`（`sort` / `offset` / `limit` 都是必填，`limit` 上限 100）；后续页把上一页返回的 `fetchedAt` 一并传回，直到 `nextOffset === null` 或已翻 10 页；
   - 每个索引最多 10 页（1000 条），**没有**超限后的退化文本搜索；
   - 不用 `MarketIndexSummary.error` 字段；某个索引 `search` 失败时记录失败信息，若最终没有任何条目且存在失败则整体抛错，否则该索引静默缺席；
   - 按 `listIndexes()` 顺序合并各索引的条目，同名包取**首个命中**，`source` 记为 `Git · <索引标题>`。
6. 对每个 `update === 'git'` 且 `version !== undefined` 的包查表：
   - 命中且 `gitUpdateTarget(entry)` 有目标 → `phase: 'update'`，`target = { version, spec: target.install.spec }`；
   - 命中但无目标 → `phase: 'current'`；
   - 未命中 → `phase: 'refused'`，`detail` 为「需要插件索引」（**不区分**「未配置索引」与「索引里没有此包」）；
   - 「最后更新时间」取命中条目中 `versions[].version === 当前已装版本` 的 `publishTimestamp`（市场索引里是 Unix 秒，转本地日期）；索引没列出当前版本时显示 `—`。
7. `deprecated` / `prerelease` / `incompatible` 的版本不作为目标；`installable` 接受 `exempted`（与官方一致）。
8. 勾选策略：`phase === 'update'` 且 `patchBinding === undefined` 的行默认选中；有版本绑定补丁的行**不自动勾选**（用户可手动勾选，见 §5.2）。

**索引读取失败**：`listIndexes()` 本身失败 → git 行 `phase: 'error'`，`detail` 为错误消息；registry 行照常检查。

### 6.2 执行（串行）

执行前先经过 §5.3 的确认弹窗。

```
for row of selectedRows (按列表顺序):
  if cancelRequested: 剩余全部 status 'cancelled'; continue
  requestId = crypto.randomUUID()
  row.runStatus = 'running'; row.runStep = 'checking'; run.current = row.name
  发起 updateBundle(row.name, row.target.version,
                    row.kind === 'git' ? { spec: row.target.spec, requestId }
                                       : { registry: row.registry, requestId })
  订阅的 update-state 事件按 requestId 与当前包名把 step 写入 row.runStep
  等待结果:
    answer.ok === false                       → status 'failed'，error = answer.error.message
    result.application === 'applied'          → status 'updated'
    result.application === 'restart-required' → status 'restart'，并将 result.restartReason 转为 note（未知或缺失则不附原因）
    result.application === 'cancelled'        → status 'cancelled'
    其它（含 'failed' / 'overridden'）        → status 'failed'，error = failureDetail(result)
  更新 run.done 与汇总计数
run.current = undefined
```

GitHub 同版本重装走 `removeBundle` + `installBundle`，安装结果同样按 `application` 归类；`restart-required` 从 `install.value.restartReason` 取原因。`overridden` 与其它未列出的结果都走失败分支，不当作成功。

`failureDetail(result)`：优先 `result.error.message`；否则从 `result.packageResult.output` 中找以 `dsh: ` 开头且含 `rejected` 的行，去掉前缀返回；再否则取输出最后一行（截 200 字符）；兜底「更新失败」。

**串行是硬约束**：Host 对 profile 的写操作有跨进程文件锁（默认等待 120s），官方本身也是一次一个。并行只会互相排队，且更容易触发锁超时。

**失败继续**：任何单包失败都不终止循环——Host 已把该包恢复到旧版本（registry 回 `name@from`，git 回旧 spec），继续下一个是安全的。

**取消语义**：不尝试中断进行中的 `updateBundle`（Host 没有面向更新的取消接口；强行发 `cancelInstall` 会与 update 内部的恢复逻辑竞争，风险高于收益）。取消只影响尚未开始的包，它们被标为 `cancelled` 并继续循环。

### 6.3 收尾

1. 不自动重新 `listBundles` 或重新检查；汇总页提供「返回列表」（全量 `load()`），「刷新页面」仍在页头常驻（`location.reload()`）。
2. 汇总写入 `sessionStorage['bulkUpdate:lastRun']`（`{ at, ok, restart, outcomes }`，outcome 的 `note` 保存官方重启原因的中文说明），刷新后作为一次性通知展示。
3. 汇总与刷新后的「上次批量更新」横幅都列出每个包 `from → to · 状态`、失败详情、需重启原因；若存在非重启的成功项，提示先点刷新，仍有需重启 DSH 的项再重启；若成功项全部需重启，只提示重启 DSH。更新不自动刷新页面或重启 DSH。
4. 状态从 `running` 变为 `done`，保留本次结果直到「返回列表」或手动刷新。

### 6.4 页面生命周期

- 切 tab：组件卸载，controller 与批次继续（apply 级）。
- 浏览器刷新：controller 重建，前端批次状态丢失；Host 侧已发出的更新会继续完成，刷新后的 `listBundles` 反映真实版本。不恢复上次批次进度；唯一例外是 §5.4 写入 `sessionStorage` 的汇总，刷新后作为一次性通知展示。
- 连接重置：没有 `connection/reset` 订阅，不做特殊处理；断线重连后需要手动「重新检查」或刷新页面。

---

## 7. 错误与边界

| 场景 | 处理 |
| --- | --- |
| `listBundles` 失败 | 顶部错误条，显示 Host 返回的消息，提供「重新检查」；不展示假数据 |
| `listVersions` 返回 `refused` | 行 `phase: 'refused'`，`detail` 显示 Host 给的 `reason` |
| `listVersions` RPC / 网络失败 | 行 `phase: 'error'`，`detail` 显示错误消息 |
| `listIndexes` 失败 | git 行统一 `phase: 'error'`，`detail` 显示错误消息；registry 行照常 |
| 某个索引 `search` 失败 | 记录失败；若最终没有任何条目且存在失败则整体抛错（git 行 error），否则该索引静默缺席 |
| 无市场索引 / 索引无此包 | git 行 `phase: 'refused'`，`detail` 为「需要插件索引」，不参与默认勾选 |
| 补丁绑定路由失败 / 未注册 | 该次检查不显示补丁提示；默认勾选退化为「所有可更新行都选」，不影响检查与更新 |
| 补丁绑定版本与已装版本不一致 | 仍提示（「与已装 X 不符」）且不自动勾选：补丁早已与包脱节，升级前应先重做补丁 |
| `updateBundle` RPC 失败 | 行 `runStatus: 'failed'`，显示 `answer.error.message`；不认为版本已变 |
| `ChangeResult.application === 'failed'` | 标失败并显示 `failureDetail`（Host 的 `restore` 动作不单独展示，失败详情来自 error / output） |
| `ChangeResult.application === 'overridden'` | 不视为成功；当前按失败分支展示，不显示“先刷新”的兜底提示 |
| `application === 'applied'` | 行标「已更新」；这只说明主程序侧已应用。界面未显示新版本时先点刷新，不保证无需刷新 |
| `application === 'restart-required'` | 行标「需重启 DSH 生效」；有 `restartReason` 时附对应说明，未知或缺失时仍提示需重启，不用刷新代替 |
| `failedAt === 'spec-host'` / origin 不匹配 | 当前实现不做专用中文文案，按普通失败展示 `error.message` / 输出行（见 §14） |
| `stop-profile` 等错误 | 原样展示错误消息，不猜测 |
| 运行中官方页面同时更新同一包 | 我们的调用会排在文件锁之后；结果以 Host 返回为准；没有自动刷新订阅，需要手动重新检查 |
| 长时间无响应 | 行内显示「检查中/更新中」，不设客户端超时（避免误判 Host 仍在工作）；用户可取消后续包 |
| registry 鉴权失败 | 行内展示错误消息，可重新检查；不自动切换镜像 |

---

## 8. UI 规范

- 主题：只用 `--dsw-alias-*` token（背景、边框、主/次文本、品牌色、危险色）；不写死颜色。
- 布局：与 Plugin Manager 的列表一致——行高、左右 padding、字号、分隔线；标题区自绘（`h2` + 副标题），不额外使用页面 header。
- 工具条：「同时检查」与「重新检查」等左侧操作固定在同一行的左右两端。外层不折行，仅左栏按钮在空间不足时折行；右栏保留输入和单位，过长说明单行省略。
- 控件：
  - 原生 `<input type="checkbox">` + 自写 `.bulkUpdate-check`；
  - 按钮三态（默认/hover/disabled），`disabled` 属性与真实状态一致；
  - 状态用带语义色的**文本**（成功/警告/错误/中性），不使用 pill 徽标；没有步骤序列展开，进行中只显示当前步骤文本（检查中/移除中/安装中/恢复旧版本）；
  - 来源列是纯文本 `npm` / `Git · 索引名`。
- 弹窗：`role="dialog"` + `aria-modal="true"`，遮罩固定定位，Escape 关闭（等同于「取消」），焦点默认在「取消」。
- 文案：中文为主，同时提供 `en`；通过 `ctx.locale.register(NS, ...)` 注册，tab 标签用 `t('title')`。
- 无障碍：checkbox 有 label；按钮有可读文本；错误信息不只靠颜色区分（detail 文本）。

---

## 9. 技术风险与备选

### 9.1 阶段 0 验证结果（已完成）

1. **第三方 Client 插件调用 `remote.pluginManager.updateBundle`**：可用，但 Remote 方法按实参个数严格校验——`updateBundle` 必须传 3 个实参（`name, version, options`），只传 2 个会报 `expected 3 argument(s), got 2`。
2. **`remote.pluginMarket.listIndexes` / `search`**：可用；隔离 profile 未安装市场包时 `listIndexes` 返回 `transport failure … HTTP 404`，启用官方 market bundle 后正常。
3. **`plugin-manager/update-state` 事件**对第三方订阅者可见，payload 的 requestId 与我们的请求匹配。
4. **`plugins.tab` 注册、顺序与 locale**：正常，标签随语言切换。
5. **手写 `client.js` 的 `window.__ModuleLoader__.load` 与 `require('react')`**：在本包路径下可用。
6. **本地目录安装默认停用**：安装后需在插件详情里启用 `bulk-update` 组件，才会出现在 `dsh.profile.bundles` 并加载 tab。

### 9.2 备选：Host 半边中转

若 Client 无法直接调用 `updateBundle`，则改为：Host 插件通过 `ctx.pluginManager` / `ctx.pluginMarket` 提供服务，并暴露一个自有 Remote 命名空间（需要 typert 生成链路，第三方不可行）或一个 Host 侧 HTTP 路由（`ctx.web`）。后者同样要依赖内部 API，复杂度显著上升，且偏离「与官方一致」的目标。**只有在阶段 0 验证失败时才采用**；实际未采用。

### 9.3 其他风险

- **官方 UI/契约变更**：我们依赖 `plugins.tab` 契约、`BundleInfo.update` 字段、`pluginMarket.search` 的返回结构（`MarketListingEntry.versions[].update / install.spec / compatibility`）。官方增加字段不影响；若移除/改名字段，需要跟随（属于官方兼容性风险，非本插件能消除）。
- **git 更新风险**：git 更新恢复的是旧 commit spec，若市场索引在批量期间变化（条目被下架/改 commit），可能出现「目标版本已不在索引」的失败——Host 会在卸载前检查 `semver.gt` 与 origin，失败即停在 `check` 或恢复旧 spec。批量层不改动这些行为，只展示。
- **多索引歧义**：同名插件出现在多个索引时，批量固定取第一个来源；与用户手动在某个 tab 里点的结果可能不同。UI 明示来源，避免误解。
- **更新自身**：本插件 link 安装不会出现；若从 registry 安装并更新自身，页面会随包被移除而失效，需要手动刷新（未实现跳过，见 §14）。
- **大量插件检查耗时**：registry 每个包一次 registry 查询，20 个包可能数十秒；git 每索引最多 10 页（100 条/页，Host 侧有文档缓存），不做逐包请求；进度可见，检查阶段 registry 按并发设置执行（默认 10）。
- **失败恢复失败**：极端情况下插件会被卸掉且旧版恢复失败，这是官方更新同样存在的风险；当前 UI 只展示错误文本，没有专门的「恢复失败」高亮。

---

## 10. 验证计划

### 10.1 安装与冒烟

1. 用 `plugin_manager install_bundle` 指向本仓库目录（绝对路径），确认 `application: applied`。
2. 刷新 Web GUI，Plugins 页出现「Plugins批量更新」tab。
3. registry 行数量与 Installed 页中 `update === 'registry'` 的插件数一致；git 行数量与 `update === 'git'` 的插件数一致。
4. 每个包显示的目标版本与官方入口建议的版本一致（抽 3 个 registry、2 个 git 对照：registry 看详情页版本列表，git 看 Discover 条目的 Update）。

### 10.2 功能

1. registry 单包更新：与官方逐个更新结果一致（版本变化、步骤、提示）。
2. git 单包更新：与官方 Discover 页 Update 结果一致（commit 变化、步骤、失败恢复），目标版本与官方 `updateTarget` 一致。
3. 混合多包更新：串行执行，顺序可见；中途失败不影响后续；汇总正确；registry 与 git 交错时无状态串味。
4. 失败恢复（registry）：选一个可更新包，在更新过程中使 registry 不可达（或选一个已知会失败的版本场景），确认显示失败并保留旧版本。
5. 失败恢复（git）：构造一个错误 origin 的 spec（或让索引指向不匹配的仓库），确认包未动、错误文案来自 Host。
6. 失败回滚：对正在运行的插件执行批量更新（桌面 profile 里基本都是运行中），确认失败项在汇总里标注「已恢复启用」，且 `dsh.profile.bundles` 里这些插件仍在。
6. 取消：运行 3 个包时取消，第 1 个完成、其余被标「已取消」。
7. 切 tab：运行中切到 Installed 再切回，进度与结果仍在。
8. 刷新页面：更新完成后数据正确；批次记录清空属预期。
9. 无市场索引：只有 registry 行的场景下，git 行显示「需要插件索引」，重新检查不会报错。
10. 最后更新时间：registry 行显示当前已装版本的发布日期，与 `registry.npmjs.org` / 镜像的 `time` 字段一致；git 行显示索引里的 `publishTimestamp`。

### 10.3 一致性回归

- 用同一包分别走官方入口与本插件更新，比较：目标版本、保存的 spec（registry 精确版本 / git pinned commit）、失败时是否恢复旧版本、`application` 结果、是否需要重启。要求逐项一致。
- 在多个索引都列出同名 git 插件时，核对批量取的是第一个能提供更新的索引，且 UI 显示与之一致。

---

## 11. 里程碑

| 阶段 | 内容 | 完成标准 |
| --- | --- | --- |
| M0 | 技术验证（§9.1） | 最小插件能调用 `pluginManager` 三个方法与 `pluginMarket` 两个方法，能收到进度事件；tab 能注册 |
| M1 | 骨架 + 只读列表 | tab 出现，列出 registry/git 候选与检查结果（含来源），勾选可用 |
| M2 | registry 单包更新 | 一次更新成功且与官方一致；失败时展示恢复 |
| M3 | git 单包更新 | 目标版本与官方 Discover 一致；成功/失败恢复两种情况展示正确 |
| M4 | 批量 + 取消 + 汇总 | 混合多包串行、失败继续、取消、切 tab 恢复、结束后停留（不自动刷新） |
| M5 | UI/locale 打磨 | 与宿主视觉一致；文案完整（zh/en）；无 primitives 依赖 |
| M6 | 安装、验证、文档 | 通过 §10 全部检查；README 记录用法与限制 |
| M7 | 版本绑定补丁 | Host 只读路由读 `patchedDependencies`；有绑定的行在列表提示且不自动勾选；解析函数有单测 |

---

## 12. 已确认的决策

| 项 | 决定 |
| --- | --- |
| tab 名称 | 「Plugins批量更新」 |
| 包名 | `@zhilincom/dsh-plugin-bulk-update`（上架用；本地目录安装不受影响） |
| 默认勾选 | `phase === 'update'` 且没有版本绑定补丁的行默认勾选；有绑定的行不勾选（M7） |
| 开始前确认 | 需要，弹窗列出将更新的包与版本变化（§5.3） |
| git 更新 | **纳入批量**，目标版本与 `spec` 来自市场索引，规则复制官方 `updateTarget`（§1.3） |
| git 条目获取 | 只用 `search` 分页拉全量建 `name → entry` 表（`entry` 不是 Remote，客户端不可调用）；每索引最多 10 页，带 `fetchedAt` 续页；不做文档变化重拉 |
| 多索引命中 | 按 `listIndexes()` 配置顺序取第一个能给出可更新版本的索引；UI 显示来源索引 |
| 混合批次顺序 | 按 `listBundles()` 返回的列表顺序执行（registry 与 git 混排，不额外排序） |
| 结束后停留 | 更新完成后不自动刷新，停留在汇总页；「刷新页面」在页头常驻；汇总经 `sessionStorage` 带到手动刷新后（§5.4） |
| 检查并发 | registry 按浏览器本地设置 1–100 并发（默认 10，常量 `CHECK_CONCURRENCY`）；git 各索引并发拉取；执行仍串行 |
| 生效提示 | 方案一：只按官方 `application` 与 `restartReason` 展示，保留刷新按钮作兜底；不猜插件类型，不自动刷新或重启；调研见 `docs/UPDATE-EFFECTS.md` |

---

## 13. 实现状态（M0–M8）

| 阶段 | 状态 | 说明 |
| --- | --- | --- |
| M0 | 完成 | 隔离实例 `bulktest` 中验证 `listBundles` / `listVersions` / `listIndexes` / `search` / `updateBundle` 与 `plugin-manager/update-state` 订阅；确认 `updateBundle` 必须传 3 个实参 |
| M1 | 完成 | 列表过滤与 registry/git 候选检查（`updateTarget` 与 `gitUpdateTarget` 逐字复制官方规则）；文本状态与「需要插件索引」「Git · 索引名」来源标签 |
| M2 | 完成 | 隔离实例把 `@linxin666/dsh-pet` 从 0.4.20 更新到 0.4.22：确认弹窗 → `update-state` 进度 → 全部成功后停留在汇总页 → 手动刷新后重查「已是最新」 |
| M3 | 完成 | Git 包 `dsh-plugin-opencode-connect` 走通 Host：pnpm 拉取 pinned spec → 版本校验失败 → Host 自动恢复旧版本；UI 显示失败原因（从 `packageResult.output` 提取 `dsh: installation rejected: …`） |
| M4 | 完成 | 串行批量、失败继续、运行中「取消」按钮（跳过尚未开始的包）、汇总与「返回列表」/「刷新页面」 |
| M5 | 完成 | 只依赖 `react`；使用 `--dsw-alias-*` 主题 token 与 `--dsw-radius-*`；中英文案；无 Harness Client 包依赖 |
| M6 | 完成 | 通过 §10 的安装/功能验证；README 记录用法、一致性与限制 |
| M7 | 完成（只读验证） | Host 半边读 `pnpm-workspace.yaml` / `package.json` 的 `patchedDependencies` 并注册只读路由；Client 取绑定、列表提示、不自动勾选；解析函数在真实 profile 与 8 个单测中验证；路由与页面渲染未在运行中的实例里冒烟 |
| M8 | 完成（静态验证） | 更新失败（`bundle-in-use` / `stop-profile`）时回滚启用状态（`setBundleEnabled`）；`node --check` 与 14 个测试通过；未在运行中的实例上做端到端验证（先验证过「覆盖安装降级」不成立后才改为本方案） |

### 实现与设计的差异

- **取消**：实现为「设置标记，当前包继续、后续包跳过」，与官方「一次更新 = 移除 + 安装」不可中途打断一致；设计原稿未明确这一点。
- **检查并发**：设计 §6.1 原写 2 路并发，实际实现为 10 路（`CHECK_CONCURRENCY`）并让各插件索引并发拉取；只在检查阶段并发，**更新执行仍严格串行**（profile 文件锁要求）。
- **并发设置与刷新按钮（2026-12-18）**：只让版本检查的并发可调（1–100，默认 10，浏览器 `localStorage` 保存，下次检查生效）；更新循环的串行逻辑不变。刷新按钮从汇总移到页头常驻，操作仍是 `location.reload()`。离线行为测试覆盖输入校验（含 1、100 边界与无效存储值回退）、持久化失败降级、实际检查并发上限（2、10、100）、各阶段刷新入口和更新串行；未在真实 DSH 页面里做点击验收。
- **并发设置的位置（修正）**：首次只把设置块移入同一个工具栏，但左侧按钮和完整提示的总宽超出可用宽度，整块仍折到第二行。现改为外层 `.bulkUpdate-toolbar` 不折行（`flex-wrap:nowrap`），左侧 `.bulkUpdate-toolbarControls` 独占可折行区域，右侧 `.bulkUpdate-setting` 为固定在同一行的右栏；同时缩短提示，`.bulkUpdate-settingHint` 单行省略。离线测试断言两栏结构、无换行与省略规则；另用本机无头 Chrome 加载同一结构与 CSS 做独立排版探针，在工具栏宽 1044–1327px 的多种宽度及两种 `box-sizing` 下均量得检查按钮与设置块居中同行（工具栏高 32–34px）、设置右缘贴工具栏右缘、提示未截断。该探针是独立页面，不等同于 DSH 桌面实机验收。
- **生效提示（2026-12-18，方案一）**：`restart-required` 标「需重启 DSH 生效」并解释已知的 `restartReason`；其余成功项标「已更新」，提示先刷新再看，仍标需重启的项再重启 DSH。历史「上次批量更新」横幅也展示状态和原因。未修改 DSH 的 API；不声称能准确区分每个浏览器页面是否仍需刷新，真实页面中的桌面端行为待验收。
- **失败原因**：Host 的 `ChangeResult.error` 可能为空（例如 pnpm 装出的版本与期望版本不符），因此失败详情优先取 `error.message`，否则从 `packageResult.output` 中提取 `dsh: … rejected …` 行，再兜底取输出最后一行。
- **来源标签**：索引 `title` 是 `{ zh, en }` 对象，按当前语言取值后再显示，避免 `[object Object]`。
- **最后更新时间**：官方 Host 不提供「当前已装版本发布时间」，按确认需求实现为检查阶段直连 registry 读取 `time[version]`（仅展示，不参与更新判定，失败显示 `—`）；git 包取索引条目的 `publishTimestamp`。
- **调试残留**：开发期用于定位语法错误的临时脚本与本地索引服务均已删除；隔离实例与本地测试 profile 仅用于验证，不影响日常使用的 profile。
- **版本绑定补丁（M7）**：需求是「有绑定具体版本的 patch 时提示且不自动勾选」。数据只能从 profile 文件读（官方 Remote 不暴露），因此 Host 半边增加了 `webServer` 只读路由，而不是新增 Remote 服务（第三方没有 typert 生成链路）。识别规则只认 `patchedDependencies` 的**键里带具体版本**（`name@1.2.3`）；`name`（不带版本）与范围/标签形式不算绑定。补丁是否仍然适用于目标版本不做判断，只提示「升级后补丁会失效」。
- **更新失败回滚（M8，替代「降级覆盖安装」）**：2026-12-12 的全量批量更新在 12 个正在运行的插件上全部失败（`operations.jsonl` 记录 `errorCode=bundle-in-use`，且第一轮 `changed=true`、第二轮 `changed=false`）。根因是 `updateBundle` 在有 HMR 时把「卸载成功」当硬前提，而运行中的 bundle 热卸载被 `ResolutionRestartRequired` 拒绝、停止动作随后被回滚；同时 Host 已把插件从 `dsh.profile.bundles` 移除。曾照官方 `update` action 尝试「跳过移除直接 `installBundle`」，但 2026-12-12 实测被 Host 拒绝（`already-installed`，`index.ts:981-985` 对所有有 HMR 的 profile 生效），故改为**失败后回滚启用状态**：调 `setBundleEnabled(name, true)`，失败说明标注「已恢复启用」或「恢复启用失败」。

---

## 14. 未实现的设计项（后续可选）

以下条目出现在早期设计稿中，但当前实现没有做；如需补齐，按优先级评估：

1. 单行「重试」按钮（对 `error` / `refused` 行单独重新检查）。
2. 来源与状态的 pill 徽标、行内步骤序列展开（检查 → 移除 → 安装 → 恢复）。
3. 确认弹窗为 git 行显示来源索引。
4. 本插件自更新跳过（从 registry 安装时）。
5. `restore` 失败的醒目高亮提示。
6. `plugin-manager/changed` 与 `connection/reset` 订阅（其他界面改动 / 断线重连后自动刷新）。
7. 索引超过 10 页后的退化文本搜索，并标注「结果可能不完整」。
8. `fetchedAt` 变化时丢弃已拉页面并从第 0 页重拉。
9. 使用 `MarketIndexSummary.error` 跳过读取失败的索引，并在行内注明。
10. 按包名排序、本插件置末位。
11. `spec-host`（Git 主机不可达）与 `invalid-spec`（origin 不匹配）的专用中文文案。
12. `unstable-only` 状态（只有预发布/弃用版本可更新时与普通 `current` 区分）。
