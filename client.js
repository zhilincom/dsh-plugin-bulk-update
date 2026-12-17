window.__ModuleLoader__.load({
  id: '@zhilincom/dsh-plugin-bulk-update',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'bulkUpdate'
    const LAST_RUN_KEY = 'bulkUpdate:lastRun'
    // 批量更新不列出自己：重装自己会在执行途中卸载当前标签页。
    const PACKAGE_NAME = '@zhilincom/dsh-plugin-bulk-update'
    // 官方 Remote 不暴露 profile 的 pnpm 补丁绑定，Host 半边为此提供这条只读路由。
    const PATCH_BINDINGS_ROUTE = '/api/dsh-plugin-bulk-update/patch-bindings'

    const dictionaries = {
      zh: {
        title: 'Plugins批量更新',
        subtitle: '一次检查并更新所有可从 npm、插件索引或 GitHub 最新提交升级的插件。版本号递增的走官方更新，仅有新提交时走重装。',
        recheck: '重新检查',
        checking: '检查中…',
        checkingProgress: (done, total) => `检查中 ${done}/${total}`,
        selectAll: '全选',
        selected: (n) => `已选 ${n} 个`,
        update: (n) => `更新 ${n} 个插件`,
        colName: '插件',
        colCurrent: '当前版本',
        colTarget: '目标版本',
        colUpdated: '最后更新',
        colSource: '来源',
        colStatus: '状态',
        sourceRegistry: 'npm',
        sourceGit: (index) => `Git · ${index}`,
        sourceGitHub: (repo) => `GitHub · ${repo}`,
        sourceGitUnknown: 'Git',
        statusChecking: '检查中…',
        statusUpdate: '可更新',
        statusCurrent: '已是最新',
        statusRefused: '无法更新',
        statusError: '检查失败',
        statusPending: '等待检查',
        empty: '没有可批量更新的插件。',
        emptyHint: '只有从 npm（registry）或 Git 安装的非内置插件才有更新入口。',
        errorTitle: '检查失败',
        enableFailed: (reason) => reason === undefined ? '插件已安装，但未能启用' : `插件已安装，但未能启用：${reason}`,
        checkedAt: (time) => `上次检查：${time}`,
        notChecked: '尚未检查',
        gitPending: '需要插件索引',
        gitReinstallHint: '有新提交，版本号未变，将重装',
        gitVersionUnknown: '无法读取新提交的 package.json 版本号',
        gitVersionCompare: (from, to) => `无法比较版本号 ${from} 与 ${to}`,
        patchBoundSame: (version) => `本地补丁绑定 ${version}，升级后补丁会失效（未自动勾选）`,
        patchBoundOther: (patchVersion, installed) => `本地补丁绑定 ${patchVersion}，与已装 ${installed} 不符（未自动勾选）`,
        gitCheckFailed: 'GitHub 检查失败：',
        restoreEnabledDone: '（已恢复启用）',
        restoreEnabledFailed: (reason) => `（恢复启用失败：${reason}）`,
        confirmTitle: (n) => `更新 ${n} 个插件`,
        confirmBody: '将按上表顺序逐个更新。每个插件都会走与插件页相同的检查、移除、安装步骤；某一个失败不会影响后面的插件。',
        confirmStart: '开始更新',
        confirmCancel: '取消',
        runningTitle: (done, total) => `正在更新 ${done}/${total}`,
        stepChecking: '检查中…',
        stepRemoving: '移除中…',
        stepInstalling: '安装中…',
        stepRestoring: '恢复旧版本…',
        stepRestoringEnabled: '恢复启用状态…',
        rowUpdated: '已更新',
        rowRestart: '需重启 DSH 生效',
        rowFailed: '更新失败',
        rowCancelled: '已取消',
        doneTitle: (ok, fail, restart) => fail === 0 ? (restart === 0 ? `全部 ${ok} 个插件已更新` : `${ok} 个插件已更新，其中 ${restart} 个需重启 DSH 生效`) : `${ok} 个成功，${fail} 个失败${restart === 0 ? '' : `，其中 ${restart} 个需重启 DSH 生效`}`,
        refreshPage: '刷新页面',
        runAgain: '返回列表',
        cancelRun: '取消',
        cancelledHint: '其余插件未更新。',
        reloadHint: '其余成功项如果还没显示新版本，先点右上角「刷新页面」；刷新后仍提示需重启 DSH 的项，再重启 DSH。',
        restartOnlyHint: '需重启 DSH 的更新不会因刷新页面而生效，请重启 DSH 后再查看。',
        restartReasonNoHmr: '当前 profile 没有启用自动热更新，需要重启 DSH。',
        restartReasonPackageMoved: '插件或共享依赖的加载位置发生了变化，需要重启 DSH 才能正确加载。',
        restartReasonHostModule: '更新涉及 DSH 自己加载的模块，需要重启 DSH 才能替换。',
        restartReasonUnmanagedPlugin: '更新涉及 DSH 插件管理范围之外的运行中插件，需要重启 DSH 才能替换。',
        restartReasonModuleComparison: 'DSH 无法核对已加载的模块和磁盘文件是否一致，需要重启 DSH 才能重新加载。',
        lastRunTitle: '上次批量更新',
        checkConcurrency: '同时检查',
        checkConcurrencyUnit: '项',
        checkConcurrencyHint: '1–100，默认 10；仅用于版本检查，不并行更新，下次检查生效。',
        checkConcurrencyInvalid: (value) => `请输入 1–100 的整数，当前仍使用 ${value}。`,
        checkConcurrencySaveFailed: '浏览器无法保存此设置，仅本次打开期间有效。',
      },
      en: {
        title: 'Bulk plugin updates',
        subtitle: 'Check and update every plugin once from npm, a plugin index, or the latest GitHub commit. A newer version uses the official update; a new commit without a version bump is reinstalled.',
        recheck: 'Check again',
        checking: 'Checking…',
        checkingProgress: (done, total) => `Checking ${done}/${total}`,
        selectAll: 'Select all',
        selected: (n) => `${n} selected`,
        update: (n) => `Update ${n} plugin${n === 1 ? '' : 's'}`,
        colName: 'Plugin',
        colCurrent: 'Installed',
        colTarget: 'Target',
        colUpdated: 'Last updated',
        colSource: 'Source',
        colStatus: 'Status',
        sourceRegistry: 'npm',
        sourceGit: (index) => `Git · ${index}`,
        sourceGitHub: (repo) => `GitHub · ${repo}`,
        sourceGitUnknown: 'Git',
        statusChecking: 'Checking…',
        statusUpdate: 'Update available',
        statusCurrent: 'Up to date',
        statusRefused: 'Not updatable',
        statusError: 'Check failed',
        statusPending: 'Waiting',
        empty: 'No plugins to update in bulk.',
        emptyHint: 'Only third-party plugins installed from npm (registry) or Git can be updated.',
        errorTitle: 'Check failed',
        enableFailed: (reason) => reason === undefined ? 'Installed, but enabling it failed' : `Installed, but enabling it failed: ${reason}`,
        checkedAt: (time) => `Last check: ${time}`,
        notChecked: 'Not checked yet',
        gitPending: 'Needs a plugin index',
        gitReinstallHint: 'New commit, same version; it will be reinstalled',
        gitVersionUnknown: 'The new commit has no readable package.json version',
        gitVersionCompare: (from, to) => `Cannot compare versions ${from} and ${to}`,
        patchBoundSame: (version) => `Local patch pinned to ${version}; it stops applying after an upgrade (not auto-selected)`,
        patchBoundOther: (patchVersion, installed) => `Local patch pinned to ${patchVersion}, but ${installed} is installed (not auto-selected)`,
        gitCheckFailed: 'GitHub check failed: ',
        restoreEnabledDone: '(enabled state restored)',
        restoreEnabledFailed: (reason) => `(failed to restore enabled state: ${reason})`,
        confirmTitle: (n) => `Update ${n} plugin${n === 1 ? '' : 's'}`,
        confirmBody: 'Plugins are updated one after another. Each one runs the same check, remove and install steps as the single update on the Plugins page; one failure does not stop the rest.',
        confirmStart: 'Start update',
        confirmCancel: 'Cancel',
        runningTitle: (done, total) => `Updating ${done}/${total}`,
        stepChecking: 'Checking…',
        stepRemoving: 'Removing…',
        stepInstalling: 'Installing…',
        stepRestoring: 'Restoring previous version…',
        stepRestoringEnabled: 'Restoring enabled state…',
        rowUpdated: 'Updated',
        rowRestart: 'Restart DSH to apply',
        rowFailed: 'Update failed',
        rowCancelled: 'Cancelled',
        doneTitle: (ok, fail, restart) => fail === 0 ? (restart === 0 ? `All ${ok} plugins updated` : `${ok} plugins updated; ${restart} need DSH restarted to take effect`) : `${ok} succeeded, ${fail} failed${restart === 0 ? '' : `; ${restart} of the successful updates need DSH restarted to take effect`}`,
        refreshPage: 'Reload page',
        runAgain: 'Back to list',
        cancelRun: 'Cancel',
        cancelledHint: 'The remaining plugins were not updated.',
        reloadHint: 'If another successful update is not visible yet, use “Reload page” at the top right first. If an item still says DSH must restart, restart DSH.',
        restartOnlyHint: 'These updates need DSH restarted to take effect; reloading the page cannot apply them.',
        restartReasonNoHmr: 'This profile does not use live reloading; restart DSH.',
        restartReasonPackageMoved: 'The plugin or a shared dependency moved; restart DSH to load it correctly.',
        restartReasonHostModule: 'The update affects a module DSH itself has loaded; restart DSH to replace it.',
        restartReasonUnmanagedPlugin: 'The update affects a running plugin outside DSH plugin management; restart DSH to replace it.',
        restartReasonModuleComparison: 'DSH could not verify that loaded modules match the files on disk; restart DSH to reload them.',
        lastRunTitle: 'Last bulk update',
        checkConcurrency: 'Check at once',
        checkConcurrencyUnit: 'items',
        checkConcurrencyHint: '1–100, default 10. Version checks only; updates stay sequential; applies to the next check.',
        checkConcurrencyInvalid: (value) => `Enter a whole number from 1 to 100; still using ${value}.`,
        checkConcurrencySaveFailed: 'This browser cannot save the setting; it applies only while this page is open.',
      },
    }

    // Rule copied from the official manager store (manager-store.ts:350-362) and the
    // marketplace discovery page (DiscoverSection.tsx:77-91), so a bulk target is
    // exactly the version the single-plugin Update button would offer.
    function installable(version) {
      return version.bundle === true && version.incompatible === undefined
    }

    function updateTarget(list) {
      if (list.status !== 'listed') return undefined
      return list.versions.find(version => installable(version) && version.deprecated === undefined && !version.prerelease)
    }

    function prerelease(version) {
      return version.split('+')[0].includes('-')
    }

    function presentedVersion(entry) {
      return entry.versions.find(version => version.version === entry.defaultVersion) || entry.versions[0]
    }

    function gitUpdateTarget(entry) {
      const canUpdate = version => version.update === true && (version.compatibility === undefined || version.compatibility.compatible === true || version.compatibility.exempted === true)
      const presented = presentedVersion(entry)
      if (presented !== undefined && canUpdate(presented)) return presented
      return entry.versions.find(version => canUpdate(version) && !prerelease(version.version))
    }

    function messageOf(error) {
      if (error === undefined || error === null) return 'unknown error'
      if (typeof error === 'string') return error
      return error.message === undefined ? String(error) : error.message
    }

    function labelOf(title) {
      if (typeof title === 'string') return title
      return title === undefined || title === null ? undefined : title.zh ?? title.en
    }

    // 读取 profile 里按版本绑定的 pnpm 补丁（packages 名 → 绑定版本）；Host 半边不可用时静默降级。
    function patchBindingList() {
      return fetch(PATCH_BINDINGS_ROUTE, { cache: 'no-store', headers: { accept: 'application/json' } })
        .then((response) => {
          if (!response.ok) return new Map()
          return response.json().then((body) => {
            const bindings = new Map()
            const list = body === null || body === undefined ? undefined : body.bindings
            if (!Array.isArray(list)) return bindings
            for (const binding of list) {
              if (binding === null || typeof binding !== 'object') continue
              if (typeof binding.name !== 'string' || typeof binding.version !== 'string') continue
              if (!bindings.has(binding.name)) bindings.set(binding.name, binding)
            }
            return bindings
          })
        })
        .catch(() => new Map())
    }

    function publishedDateText(stamp) {
      let date
      if (typeof stamp === 'number') {
        if (!Number.isFinite(stamp) || stamp <= 0) return undefined
        date = new Date(stamp * 1000)
      } else if (typeof stamp === 'string' && stamp !== '') {
        date = new Date(stamp)
      } else {
        return undefined
      }
      if (Number.isNaN(date.getTime())) return undefined
      const pad = value => String(value).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    }

    function gitUpdatedAt(entry, version) {
      if (entry === undefined || version === undefined) return undefined
      const found = entry.versions.find(item => item.version === version)
      return found === undefined ? undefined : found.publishTimestamp
    }

    // 直接问 GitHub 的设置：索引未收录的 GitHub 安装包也能检查新提交。
    const GITHUB_API = 'https://api.github.com'
    const GITHUB_RAW = 'https://raw.githubusercontent.com'
    const GITHUB_TIMEOUT_MS = 8000
    const GITHUB_CACHE_MS = 5 * 60 * 1000
    const githubCache = new Map()

    function readJson(url) {
      const controller = new AbortController()
      const timer = setTimeout(() => { controller.abort() }, GITHUB_TIMEOUT_MS)
      return fetch(url, { signal: controller.signal, headers: { accept: 'application/vnd.github+json' } })
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          return response.json()
        })
        .finally(() => { clearTimeout(timer) })
    }

    function cached(key, produce) {
      const found = githubCache.get(key)
      if (found !== undefined && found.expiresAt > Date.now()) return Promise.resolve(found.value)
      return produce().then((value) => {
        githubCache.set(key, { value, expiresAt: Date.now() + GITHUB_CACHE_MS })
        return value
      })
    }

    // 从已安装的 source 里解析出 GitHub 仓库、已装 commit 和 path: 目录。
    function githubSourceOf(source) {
      if (typeof source !== 'string' || source === '') return undefined
      let owner
      let repo
      let fragment
      const shorthand = /^github:([^/#\s]+)\/([^/#\s]+)(?:#(.*))?$/i.exec(source)
      const url = /^(?:git\+)?(?:https?|ssh):\/\/(?:[^@/]+@)?github\.com\/([^/#\s]+)\/([^/#\s]+?)(?:\.git)?(?:#(.*))?$/i.exec(source)
      if (shorthand !== null) {
        owner = shorthand[1]
        repo = shorthand[2]
        fragment = shorthand[3]
      } else if (url !== null) {
        owner = url[1]
        repo = url[2]
        fragment = url[3]
      } else {
        return undefined
      }
      let commit
      let directory
      for (const part of (fragment ?? '').split('&')) {
        if (part.startsWith('path:')) directory = part.slice('path:'.length).replace(/^\/+|\/+$/g, '')
        else if (/^[0-9a-f]{40}$/i.test(part)) commit = part
      }
      if (commit === undefined) return undefined
      return { owner, repo, commit, directory: directory ?? '', fullName: `${owner}/${repo}` }
    }

    function githubSpecOf(source, sha) {
      const suffix = source.directory === '' ? sha : `${sha}&path:${source.directory}`
      return `github:${source.owner}/${source.repo}#${suffix}`
    }

    function latestGithubCommit(source) {
      const key = 'commit:' + `${source.owner}/${source.repo}`.toLowerCase()
      return cached(key, () => readJson(`${GITHUB_API}/repos/${encodeURIComponent(source.owner)}/${encodeURIComponent(source.repo)}/commits?per_page=1`)
        .then((data) => {
          const first = Array.isArray(data) ? data[0] : undefined
          if (first === undefined || typeof first.sha !== 'string') throw new Error('GitHub returned no commit')
          return { sha: first.sha, date: typeof first.commit?.author?.date === 'string' ? first.commit.author.date : undefined }
        }))
    }

    function githubPackageVersion(source, sha) {
      const directory = source.directory === '' ? '' : `${source.directory}/`
      const key = `manifest:${source.owner}/${source.repo}@${sha}:${directory}`.toLowerCase()
      return cached(key, () => readJson(`${GITHUB_RAW}/${source.owner}/${source.repo}/${sha}/${directory}package.json`)
        .then((data) => typeof data.version === 'string' ? data.version : undefined))
    }

    function parseSemver(value) {
      const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(value).trim())
      if (match === null) return undefined
      return { core: [Number(match[1]), Number(match[2]), Number(match[3])], pre: match[4] === undefined ? [] : match[4].split('.') }
    }

    // 只需判断“新版本是否更大”，覆盖数字段与预发布段的 SemVer 先后。
    function compareSemver(left, right) {
      const a = parseSemver(left)
      const b = parseSemver(right)
      if (a === undefined || b === undefined) return undefined
      for (let i = 0; i < 3; i++) {
        if (a.core[i] !== b.core[i]) return a.core[i] < b.core[i] ? -1 : 1
      }
      if (a.pre.length === 0 && b.pre.length === 0) return 0
      if (a.pre.length === 0) return 1
      if (b.pre.length === 0) return -1
      const length = Math.max(a.pre.length, b.pre.length)
      for (let i = 0; i < length; i++) {
        const p = a.pre[i]
        const q = b.pre[i]
        if (p === undefined) return -1
        if (q === undefined) return 1
        const numericP = /^\d+$/.test(p)
        const numericQ = /^\d+$/.test(q)
        if (numericP && numericQ) {
          if (Number(p) !== Number(q)) return Number(p) < Number(q) ? -1 : 1
        } else if (numericP) {
          return -1
        } else if (numericQ) {
          return 1
        } else if (p !== q) {
          return p < q ? -1 : 1
        }
      }
      return 0
    }

    function readLastRun() {
      try {
        const raw = sessionStorage.getItem(LAST_RUN_KEY)
        if (raw === null) return undefined
        sessionStorage.removeItem(LAST_RUN_KEY)
        return JSON.parse(raw)
      } catch (error) {
        return undefined
      }
    }

    const CHECK_CONCURRENCY_KEY = 'bulkUpdate:checkConcurrency'
    const CHECK_CONCURRENCY_MAX = 100

    function parseCheckConcurrency(value) {
      if (typeof value !== 'number' && typeof value !== 'string') return undefined
      const text = String(value).trim()
      if (!/^\d+$/.test(text)) return undefined
      const parsed = Number(text)
      return parsed >= 1 && parsed <= CHECK_CONCURRENCY_MAX ? parsed : undefined
    }

    function readCheckConcurrency() {
      try {
        return parseCheckConcurrency(localStorage.getItem(CHECK_CONCURRENCY_KEY)) ?? CHECK_CONCURRENCY
      } catch (error) {
        return CHECK_CONCURRENCY
      }
    }

    const RESTART_REASON_KEYS = {
      'no-hmr': 'restartReasonNoHmr',
      'package-moved': 'restartReasonPackageMoved',
      'host-module': 'restartReasonHostModule',
      'unmanaged-plugin': 'restartReasonUnmanagedPlugin',
      'module-comparison': 'restartReasonModuleComparison',
    }

    // 官方只判断 Host 是否切换到新代码；浏览器是否已显示新界面不在这个结果里。
    // restartReason 是官方对“为什么需要重启”的解释，未知的新原因仍保留重启结论。
    function restartNoteOf(t, reason) {
      const key = typeof reason === 'string' ? RESTART_REASON_KEYS[reason] : undefined
      return key === undefined ? undefined : t(key)
    }

    function outcomeStatusOf(t, status) {
      if (status === 'updated') return t('rowUpdated')
      if (status === 'restart') return t('rowRestart')
      if (status === 'failed') return t('rowFailed')
      if (status === 'cancelled') return t('rowCancelled')
      return status ?? ''
    }

    function createStore() {
      const checkConcurrency = readCheckConcurrency()
      let state = {
        phase: 'idle',
        rows: [],
        selected: {},
        error: undefined,
        checkedAt: undefined,
        checking: false,
        run: undefined,
        summary: undefined,
        lastRun: readLastRun(),
        checkConcurrency,
        checkConcurrencyDraft: String(checkConcurrency),
        checkConcurrencySaveFailed: false,
      }
      const listeners = new Set()
      return {
        get() { return state },
        subscribe(fn) {
          listeners.add(fn)
          return () => { listeners.delete(fn) }
        },
        patch(next) {
          state = { ...state, ...next }
          for (const fn of [...listeners]) fn()
        },
      }
    }

    const CHECK_CONCURRENCY = 10

    function createController(ctx, t) {
      const store = createStore()
      let generation = 0
      let registryUrl

      function patchRow(index, patch) {
        const rows = store.get().rows.slice()
        rows[index] = { ...rows[index], ...patch }
        store.patch({ rows })
      }

      // 只更新浏览器里的检查设置，不动 profile；原生字段可能产生空串或小数，草稿在失焦时再归位。
      function setCheckConcurrencyDraft(value) {
        const draft = String(value)
        const parsed = parseCheckConcurrency(draft)
        if (parsed === undefined) {
          store.patch({ checkConcurrencyDraft: draft })
          return
        }
        store.patch({ checkConcurrency: parsed, checkConcurrencyDraft: String(parsed), checkConcurrencySaveFailed: false })
        try {
          localStorage.setItem(CHECK_CONCURRENCY_KEY, String(parsed))
        } catch (error) {
          store.patch({ checkConcurrencySaveFailed: true })
        }
      }

      function commitCheckConcurrency() {
        const state = store.get()
        const parsed = parseCheckConcurrency(state.checkConcurrencyDraft)
        store.patch({ checkConcurrencyDraft: String(parsed ?? state.checkConcurrency) })
      }

      function applyDefaultSelection(rows) {
        const selected = {}
        // 有版本绑定补丁的行不自动勾选：升级会让补丁失效，交给用户自己决定。
        for (const row of rows) if (row.phase === 'update' && row.patchBinding === undefined) selected[row.name] = true
        store.patch({ selected })
      }

      async function publishedAtOf(name, version) {
        if (version === undefined) return undefined
        const base = typeof registryUrl === 'string' && registryUrl !== '' ? registryUrl : 'https://registry.npmjs.org/'
        const url = base.replace(/\/+$/, '') + '/' + encodeURIComponent(name)
        const controller = new AbortController()
        const timer = setTimeout(() => { controller.abort() }, 8000)
        try {
          const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } })
          if (!response.ok) return undefined
          const document = await response.json()
          const stamp = document === null || document.time === undefined ? undefined : document.time[version]
          return typeof stamp === 'string' ? stamp : undefined
        } catch (error) {
          return undefined
        } finally {
          clearTimeout(timer)
        }
      }

      async function loadGitEntries() {
        const answer = await ctx.remote.pluginMarket.listIndexes()
        if (!answer.ok) throw new Error(answer.error.message)
        const indexes = answer.value
        const entries = new Map()
        const failures = []
        const perIndex = await Promise.all(indexes.map(async (index) => {
          const pages = []
          let offset = 0
          let fetchedAt
          for (let page = 0; page < 10; page++) {
            const query = { sort: { kind: 'index' }, offset, limit: 100 }
            if (fetchedAt !== undefined) query.fetchedAt = fetchedAt
            const result = await ctx.remote.pluginMarket.search(index.url, query)
            if (!result.ok) return { index, pages, failure: `${index.url}: ${result.error.message}` }
            const value = result.value
            fetchedAt = value.fetchedAt
            pages.push(value)
            // 最后一页的 nextOffset 是 null（Host 契约为 number | null），不能拿它当下一页地址。
            if (value.nextOffset === undefined || value.nextOffset === null || value.nextOffset >= value.total) break
            offset = value.nextOffset
          }
          return { index, pages, failure: undefined }
        }))
        for (const { index, pages, failure } of perIndex) {
          if (failure !== undefined) failures.push(failure)
          for (const value of pages) {
            for (const entry of value.entries) {
              if (!entries.has(entry.name)) entries.set(entry.name, { entry, label: labelOf(value.title) ?? labelOf(index.title) ?? index.url })
            }
          }
        }
        if (entries.size === 0 && failures.length > 0) throw new Error(failures.join('; '))
        return entries
      }

      async function load() {
        if (store.get().checking) return
        const token = ++generation
        const concurrency = store.get().checkConcurrency
        store.patch({ checking: true, phase: 'checking', error: undefined, rows: [], selected: {}, summary: undefined, run: undefined, checkProgress: undefined })
        try {
          try {
            const answer = await ctx.remote.pluginManager.registries()
            registryUrl = answer.ok ? answer.value.registry : undefined
          } catch (error) {
            registryUrl = undefined
          }
          const answer = await ctx.remote.pluginManager.listBundles({})
          if (!answer.ok) throw new Error(answer.error.message)
          const bundles = answer.value.filter(bundle => bundle.installed && bundle.availability === 'profile'
            && bundle.update !== undefined && bundle.name !== PACKAGE_NAME)
          if (token !== generation) return
          const bindings = await patchBindingList()
          if (token !== generation) return
          const rows = bundles.map(bundle => ({
            name: bundle.name,
            version: bundle.version,
            kind: bundle.update,
            enabled: bundle.enabled,
            sourceSpec: bundle.source,
            patchBinding: bindings.get(bundle.name),
            phase: 'pending',
            target: undefined,
            registry: undefined,
            source: undefined,
            detail: undefined,
            updated: undefined,
            runStatus: undefined,
            runStep: undefined,
            runError: undefined,
          }))
          store.patch({ rows, phase: 'ready' })
          let gitEntries = new Map()
          let gitError
          if (rows.some(row => row.kind === 'git')) {
            try {
              gitEntries = await loadGitEntries()
            } catch (error) {
              gitError = messageOf(error)
            }
          }
          async function checkRow(index) {
            const row = rows[index]
            if (row.kind === 'registry') {
              patchRow(index, { phase: 'checking' })
              try {
                const [version, updated] = await Promise.all([
                  ctx.remote.pluginManager.listVersions(row.name, {}),
                  publishedAtOf(row.name, row.version),
                ])
                if (token !== generation) return
                if (!version.ok) {
                  patchRow(index, { phase: 'error', detail: version.error.message, updated })
                } else if (version.value.status !== 'listed') {
                  patchRow(index, { phase: 'refused', detail: version.value.reason, updated })
                } else {
                  const target = updateTarget(version.value)
                  patchRow(index, target === undefined
                    ? { phase: 'current', source: t('sourceRegistry'), updated }
                    : { phase: 'update', source: t('sourceRegistry'), registry: version.value.registry, target: { version: target.version }, updated })
                }
              } catch (error) {
                if (token !== generation) return
                patchRow(index, { phase: 'error', detail: messageOf(error) })
              }
              return
            }
            patchRow(index, { phase: 'checking' })
            const hit = gitEntries.get(row.name)
            if (hit !== undefined) {
              const target = gitUpdateTarget(hit.entry)
              patchRow(index, target === undefined
                ? { phase: 'current', source: t('sourceGit')(hit.label), updated: gitUpdatedAt(hit.entry, row.version) }
                : { phase: 'update', source: t('sourceGit')(hit.label), target: { version: target.version, spec: target.install.spec, mode: 'update' }, updated: gitUpdatedAt(hit.entry, row.version) })
              return
            }
            await checkGithubRow(index, row, gitError)
          }

          // 索引里没有这个包时，直接问 GitHub 默认分支的最新提交：
          // 版本号变大走官方 updateBundle，仅提交变化则走「移除 + 安装」重装。
          async function checkGithubRow(index, row, indexError) {
            const source = githubSourceOf(row.sourceSpec)
            if (source === undefined) {
              patchRow(index, { phase: 'refused', detail: indexError ?? t('gitPending') })
              return
            }
            try {
              const latest = await latestGithubCommit(source)
              if (token !== generation) return
              if (latest.sha.toLowerCase() === source.commit.toLowerCase()) {
                patchRow(index, { phase: 'current', source: t('sourceGitHub')(source.fullName), updated: latest.date })
                return
              }
              let version
              try {
                version = await githubPackageVersion(source, latest.sha)
              } catch (error) {
                version = undefined
              }
              if (token !== generation) return
              if (version === undefined) {
                patchRow(index, { phase: 'refused', detail: t('gitVersionUnknown'), source: t('sourceGitHub')(source.fullName), updated: latest.date })
                return
              }
              const order = compareSemver(version, row.version)
              if (order === undefined) {
                patchRow(index, { phase: 'refused', detail: t('gitVersionCompare')(row.version, version), source: t('sourceGitHub')(source.fullName), updated: latest.date })
                return
              }
              if (order <= 0) {
                patchRow(index, {
                  phase: 'update',
                  source: t('sourceGitHub')(source.fullName),
                  updated: latest.date,
                  detail: t('gitReinstallHint'),
                  target: { version, spec: githubSpecOf(source, latest.sha), mode: 'reinstall' },
                })
                return
              }
              patchRow(index, {
                phase: 'update',
                source: t('sourceGitHub')(source.fullName),
                updated: latest.date,
                target: { version, spec: githubSpecOf(source, latest.sha), mode: 'update' },
              })
            } catch (error) {
              if (token !== generation) return
              patchRow(index, { phase: 'error', detail: t('gitCheckFailed') + messageOf(error) })
            }
          }

          const total = rows.length
          if (total > 0) store.patch({ checkProgress: { done: 0, total } })
          let next = 0
          let checked = 0
          const worker = async () => {
            while (token === generation) {
              const index = next
              next += 1
              if (index >= total) return
              await checkRow(index)
              if (token !== generation) return
              checked += 1
              store.patch({ checkProgress: { done: checked, total } })
            }
          }
          const workers = []
          for (let i = 0; i < Math.min(concurrency, total); i++) workers.push(worker())
          await Promise.all(workers)
          if (token !== generation) return
          applyDefaultSelection(store.get().rows)
          store.patch({ checking: false, checkedAt: new Date().toISOString(), checkProgress: undefined })
        } catch (error) {
          if (token !== generation) return
          store.patch({ checking: false, phase: 'error', error: messageOf(error), checkProgress: undefined })
        }
      }

      function toggle(name) {
        const state = store.get()
        const selected = { ...state.selected }
        if (selected[name] === true) delete selected[name]
        else selected[name] = true
        store.patch({ selected })
      }

      function toggleAll() {
        const state = store.get()
        const updatable = state.rows.filter(row => row.phase === 'update')
        const all = updatable.length > 0 && updatable.every(row => state.selected[row.name] === true)
        const selected = {}
        if (!all) for (const row of updatable) selected[row.name] = true
        store.patch({ selected })
      }

      function selectedRows() {
        const state = store.get()
        return state.rows.filter(row => row.phase === 'update' && state.selected[row.name] === true)
      }

      function openConfirm() {
        if (store.get().checking || selectedRows().length === 0) return
        store.patch({ phase: 'confirm' })
      }

      function cancelConfirm() {
        if (store.get().phase !== 'confirm') return
        store.patch({ phase: 'ready' })
      }

      function failureDetail(result, describeEnable = true) {
        const error = result.error
        const text = error === undefined
          ? undefined
          : [error.diagnostic, error.message].find(item => typeof item === 'string' && item.length > 0)
        if (result.stage === 'enable') {
          if (describeEnable) return t('enableFailed')(text)
          return text ?? t('rowFailed')
        }
        if (text !== undefined) return text
        if (error !== undefined) return t('rowFailed')
        const output = result.packageResult === undefined ? undefined : result.packageResult.output
        if (typeof output === 'string') {
          const lines = output.split('\n').map(line => line.trim()).filter(line => line.length > 0)
          const rejected = lines.filter(line => line.startsWith('dsh: ') && line.includes('rejected'))
          if (rejected.length > 0) return rejected[rejected.length - 1].slice('dsh: '.length)
          if (lines.length > 0) return lines[lines.length - 1].slice(0, 200)
        }
        return t('rowFailed')
      }

      // 移除阶段只要 Host 已写回 profile（remove 的 changed=true），失败后一旦重启，插件就会从启用列表里消失。
      // 官方的「跳过移除直接覆盖安装」在有 HMR 的 profile 上不成立：只要 dependencies 里还有这个包名，
      // installBundle 就返回 already-installed（index.ts:981-985，2026-12-12 实测验证），所以失败后只能回滚启用状态。
      async function restoreEnabled(row, index) {
        if (row.enabled === false) return undefined
        patchRow(index, { runStep: 'restoringEnabled' })
        try {
          const answer = await ctx.remote.pluginManager.setBundleEnabled(row.name, true)
          if (!answer.ok) return answer.error.message
          const application = answer.value.application
          if (application === 'failed') return failureDetail(answer.value, false)
          return undefined
        } catch (error) {
          return messageOf(error)
        }
      }

      // 失败结果后面附上「启用状态是否已恢复」，让汇总页能看出插件不会因为这次失败而消失。
      function restoreHint(error) {
        return error === undefined ? t('restoreEnabledDone') : t('restoreEnabledFailed')(error)
      }

      // 恢复用于「重装」路径：先移除，再安装目标提交；任一步失败就装回旧 spec。
      async function restoreRow(row, index, spec) {
        patchRow(index, { runStep: 'restoring' })
        try {
          const answer = await ctx.remote.pluginManager.installBundle(spec, { enabled: row.enabled !== false })
          return answer.ok && (answer.value.application === 'applied' || answer.value.application === 'restart-required')
        } catch (error) {
          return false
        }
      }

      async function reinstallRow(row, index, requestId) {
        const previous = row.sourceSpec
        patchRow(index, { runStep: 'removing' })
        const removal = await ctx.remote.pluginManager.removeBundle(row.name)
        if (!removal.ok) {
          const restoreError = await restoreEnabled(row, index)
          return { name: row.name, from: row.version, to: row.target.version, status: 'failed', error: removal.error.message + restoreHint(restoreError) }
        }
        if (removal.value.application === 'cancelled') return { name: row.name, from: row.version, to: row.target.version, status: 'cancelled' }
        if (removal.value.application !== 'applied' && removal.value.application !== 'restart-required') {
          const restoreError = await restoreEnabled(row, index)
          return { name: row.name, from: row.version, to: row.target.version, status: 'failed', error: failureDetail(removal.value) + restoreHint(restoreError) }
        }
        patchRow(index, { runStep: 'installing' })
        let install
        try {
          install = await ctx.remote.pluginManager.installBundle(row.target.spec, {
            enabled: row.enabled !== false,
            requestId,
            expected: { name: row.name, version: row.target.version },
          })
        } catch (error) {
          const restored = await restoreRow(row, index, previous)
          return {
            name: row.name, from: row.version, to: row.target.version, status: 'failed',
            error: messageOf(error) + (restored ? '（已恢复旧版本）' : '（恢复旧版本失败，请在插件页手动重装）'),
          }
        }
        if (install.ok) {
          const application = install.value.application
          if (application === 'applied') return { name: row.name, from: row.version, to: row.target.version, status: 'updated' }
          if (application === 'restart-required') {
            const note = restartNoteOf(t, install.value.restartReason)
            return { name: row.name, from: row.version, to: row.target.version, status: 'restart', ...note === undefined ? {} : { note } }
          }
        }
        const detail = install.ok ? failureDetail(install.value) : install.error.message
        const restored = await restoreRow(row, index, previous)
        return {
          name: row.name, from: row.version, to: row.target.version, status: 'failed',
          error: detail + (restored ? '（已恢复旧版本）' : '（恢复旧版本失败，请在插件页手动重装）'),
        }
      }

      async function run() {
        const queued = selectedRows()
        if (queued.length === 0) return
        const rows = store.get().rows
        store.patch({ phase: 'running', run: { done: 0, total: queued.length, current: undefined }, summary: undefined, cancelRequested: false })
        let requestId
        const off = ctx.remote.$on('plugin-manager/update-state', (progress) => {
          if (requestId === undefined || progress.requestId !== requestId) return
          const state = store.get()
          const index = state.rows.findIndex(row => row.name === state.run?.current)
          if (index < 0) return
          patchRow(index, { runStep: progress.step })
        })
        const outcomes = []
        try {
          for (const row of queued) {
            const index = rows.findIndex(item => item.name === row.name)
            if (store.get().cancelRequested === true) {
              outcomes.push({ name: row.name, from: row.version, to: row.target.version, status: 'cancelled' })
              patchRow(index, { runStatus: 'cancelled', runStep: undefined, runError: undefined })
              continue
            }
            requestId = globalThis.crypto.randomUUID()
            store.patch({ run: { done: outcomes.length, total: queued.length, current: row.name } })
            patchRow(index, { runStatus: 'running', runStep: 'checking', runError: undefined })
            let outcome
            try {
              if (row.target.mode === 'reinstall') {
                outcome = await reinstallRow(row, index, requestId)
              } else {
                const answer = await ctx.remote.pluginManager.updateBundle(row.name, row.target.version, row.kind === 'git'
                  ? { spec: row.target.spec, requestId }
                  : { registry: row.registry, requestId })
                if (!answer.ok) {
                  const restoreError = await restoreEnabled(row, index)
                  outcome = { name: row.name, from: row.version, to: row.target.version, status: 'failed', error: answer.error.message + restoreHint(restoreError) }
                } else {
                  const value = answer.value
                  const application = value.result.application
                  if (application === 'applied') outcome = { name: row.name, from: value.from, to: value.to, status: 'updated' }
                  else if (application === 'restart-required') {
                    const note = restartNoteOf(t, value.result.restartReason)
                    outcome = { name: row.name, from: value.from, to: value.to, status: 'restart', ...note === undefined ? {} : { note } }
                  }
                  else if (application === 'cancelled') outcome = { name: row.name, from: value.from, to: value.to, status: 'cancelled' }
                  else {
                    const restoreError = await restoreEnabled(row, index)
                    outcome = { name: row.name, from: value.from, to: value.to, status: 'failed', error: failureDetail(value.result) + restoreHint(restoreError) }
                  }
                }
              }
            } catch (error) {
              outcome = { name: row.name, from: row.version, to: row.target.version, status: 'failed', error: messageOf(error) }
            }
            outcomes.push(outcome)
            patchRow(index, { runStatus: outcome.status, runStep: undefined, runError: outcome.error })
            store.patch({ run: { done: outcomes.length, total: queued.length, current: undefined } })
          }
        } finally {
          off()
        }
        const fail = outcomes.filter(item => item.status === 'failed').length
        const restart = outcomes.filter(item => item.status === 'restart').length
        const ok = outcomes.filter(item => item.status === 'updated' || item.status === 'restart').length
        const cancelled = outcomes.filter(item => item.status === 'cancelled').length
        store.patch({ phase: 'done', summary: { ok, fail, restart, cancelled, outcomes }, run: undefined, cancelRequested: false })
        try {
          sessionStorage.setItem(LAST_RUN_KEY, JSON.stringify({ at: new Date().toISOString(), ok, restart, outcomes }))
        } catch (error) {
          // sessionStorage may be unavailable; the summary stays on screen.
        }
      }

      function backToList() {
        store.patch({ phase: 'ready', summary: undefined })
        load()
      }

      function dismissLastRun() {
        store.patch({ lastRun: undefined })
      }

      function cancelRun() {
        store.patch({ cancelRequested: true })
      }

      return { store, load, toggle, toggleAll, openConfirm, cancelConfirm, run, cancelRun, backToList, dismissLastRun, setCheckConcurrencyDraft, commitCheckConcurrency }
    }

    const css = [
      '.bulkUpdate-root{display:flex;flex-direction:column;gap:16px;padding:24px 28px;min-height:0;color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-family);}',
      '.bulkUpdate-head{display:flex;flex-direction:column;gap:6px;}',
      '.bulkUpdate-headRow{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;}',
      '.bulkUpdate-headings{display:flex;flex-direction:column;gap:6px;min-width:0;}',
      '.bulkUpdate-title{font-size:18px;font-weight:600;margin:0;}',
      '.bulkUpdate-sub{font-size:13px;color:var(--dsw-alias-label-secondary);margin:0;line-height:1.5;}',
      '.bulkUpdate-toolbar{display:flex;align-items:center;gap:12px;flex-wrap:nowrap;}',
      '.bulkUpdate-toolbarControls{display:flex;align-items:center;gap:12px;flex-wrap:wrap;flex:1 1 auto;min-width:0;}',
      '.bulkUpdate-button{align-items:center;background:var(--dsw-alias-button-primary-fill);border:0;border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-on-color);cursor:pointer;display:inline-flex;font-family:inherit;font-size:13px;font-weight:500;height:32px;justify-content:center;padding:0 14px;}',
      '.bulkUpdate-button:hover{background:var(--dsw-alias-button-primary-hover);}',
      '.bulkUpdate-button:disabled{background:var(--dsw-alias-button-dimmed);cursor:default;}',
      '.bulkUpdate-button-quiet{background:transparent;border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);}',
      '.bulkUpdate-button-quiet:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      '.bulkUpdate-setting{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;flex:0 1 auto;margin-left:auto;min-width:0;font-size:12px;color:var(--dsw-alias-label-secondary);}',
      '.bulkUpdate-setting>label{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;flex:0 0 auto;}',
      '.bulkUpdate-settingHint{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.bulkUpdate-number{width:64px;height:28px;padding:2px 6px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;}',
      '.bulkUpdate-table{width:100%;border-collapse:collapse;font-size:13px;table-layout:auto;}',
      '.bulkUpdate-tableWrap{overflow-x:auto;}',
      '.bulkUpdate-table th{text-align:left;font-weight:500;color:var(--dsw-alias-label-secondary);padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l2);white-space:nowrap;}',
      '.bulkUpdate-table td{padding:10px;border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:middle;}',
      '.bulkUpdate-nameCell{white-space:nowrap;}',
      '.bulkUpdate-detail{white-space:normal;overflow-wrap:anywhere;}',
      '.bulkUpdate-table tr:hover td{background:var(--dsw-alias-interactive-bg-hover);}',
      '.bulkUpdate-check{width:16px;height:16px;accent-color:var(--dsw-alias-brand-primary);cursor:pointer;}',
      '.bulkUpdate-name{font-weight:500;}',
      '.bulkUpdate-muted{color:var(--dsw-alias-label-tertiary);}',
      '.bulkUpdate-ok{color:var(--dsw-alias-state-success-primary);}',
      '.bulkUpdate-warn{color:var(--dsw-alias-state-warn-primary);}',
      '.bulkUpdate-error{color:var(--dsw-alias-state-error-primary);}',
      '.bulkUpdate-empty{color:var(--dsw-alias-label-secondary);font-size:13px;padding:24px 0;}',
      '.bulkUpdate-footer{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:var(--dsw-alias-label-tertiary);}',
      '.bulkUpdate-banner{background:color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent);border:1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent);border-radius:var(--dsw-radius-sm);padding:12px 14px;font-size:13px;color:var(--dsw-alias-label-primary);display:flex;flex-direction:column;gap:8px;}',
      '.bulkUpdate-banner-error{background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);border-color:color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent);}',
      '.bulkUpdate-banner-title{font-weight:600;}',
      '.bulkUpdate-outcomes{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dsw-alias-label-secondary);}',
      '.bulkUpdate-modal{position:fixed;inset:0;z-index:1200;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.45);}',
      '.bulkUpdate-dialog{width:min(560px,calc(100vw - 48px));max-height:calc(100vh - 96px);overflow:auto;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-lg);padding:20px 22px;display:flex;flex-direction:column;gap:14px;box-shadow:0 12px 32px rgba(0,0,0,0.24);}',
      '.bulkUpdate-dialog-title{font-size:16px;font-weight:600;margin:0;}',
      '.bulkUpdate-dialog-body{font-size:13px;color:var(--dsw-alias-label-secondary);line-height:1.6;}',
      '.bulkUpdate-confirm-list{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dsw-alias-label-primary);max-height:220px;overflow:auto;}',
      '.bulkUpdate-dialog-actions{display:flex;justify-content:flex-end;gap:8px;}',
    ].join('')

    function createPanel(controller, t) {
      return function BulkUpdatePanel() {
        const [state, setState] = React.useState(controller.store.get())
        React.useEffect(() => controller.store.subscribe(() => setState(controller.store.get())), [])
        React.useEffect(() => { if (controller.store.get().phase === 'idle') controller.load() }, [])
        React.useEffect(() => {
          if (state.phase !== 'confirm') return undefined
          const onKey = (event) => { if (event.key === 'Escape') controller.cancelConfirm() }
          window.addEventListener('keydown', onKey)
          return () => window.removeEventListener('keydown', onKey)
        }, [state.phase])

        const rows = state.rows
        const updatable = rows.filter(row => row.phase === 'update')
        const selectedCount = updatable.filter(row => state.selected[row.name] === true).length
        const allSelected = updatable.length > 0 && selectedCount === updatable.length
        const busy = state.phase === 'running'
        const finished = state.phase === 'done'
        const checkingLabel = () => state.checkProgress === undefined
          ? t('checking')
          : t('checkingProgress')(state.checkProgress.done, state.checkProgress.total)

        function bindingHintOf(row) {
          const binding = row.patchBinding
          if (binding === undefined) return undefined
          return binding.version === row.version
            ? t('patchBoundSame')(binding.version)
            : t('patchBoundOther')(binding.version, row.version ?? '—')
        }

        function statusOf(row) {
          if (row.runStatus === 'running') return h('span', { className: 'bulkUpdate-muted' }, t('step' + row.runStep.charAt(0).toUpperCase() + row.runStep.slice(1)))
          if (row.runStatus === 'updated') return h('span', { className: 'bulkUpdate-ok' }, t('rowUpdated'))
          if (row.runStatus === 'restart') return h('span', { className: 'bulkUpdate-warn' }, t('rowRestart'))
          if (row.runStatus === 'cancelled') return h('span', { className: 'bulkUpdate-muted' }, t('rowCancelled'))
          if (row.runStatus === 'failed') return h('span', { className: 'bulkUpdate-error' }, t('rowFailed'))
          if (row.phase === 'update') return h('span', { className: 'bulkUpdate-ok' }, t('statusUpdate'))
          if (row.phase === 'current') return h('span', { className: 'bulkUpdate-muted' }, t('statusCurrent'))
          if (row.phase === 'refused') return h('span', { className: 'bulkUpdate-muted' }, t('statusRefused'))
          if (row.phase === 'error') return h('span', { className: 'bulkUpdate-error' }, t('statusError'))
          if (row.phase === 'checking') return h('span', { className: 'bulkUpdate-muted' }, t('statusChecking'))
          return h('span', { className: 'bulkUpdate-muted' }, t('statusPending'))
        }

        const detailOf = (row) => row.runError ?? row.detail
        const outcomeLineOf = (item) =>
          `${item.name} ${item.from ?? ''} → ${item.to ?? ''} · ${outcomeStatusOf(t, item.status)}${item.error === undefined ? '' : ` · ${item.error}`}${item.note === undefined ? '' : ` · ${item.note}`}`

        const progress = state.run === undefined ? undefined : state.run
        const summary = state.summary

        const concurrencyInvalid = parseCheckConcurrency(state.checkConcurrencyDraft) === undefined

        return h('div', { className: 'bulkUpdate-root' },
          h('style', null, css),
          h('div', { className: 'bulkUpdate-head' },
            h('div', { className: 'bulkUpdate-headRow' },
              h('div', { className: 'bulkUpdate-headings' },
                h('h2', { className: 'bulkUpdate-title' }, t('title')),
                h('p', { className: 'bulkUpdate-sub' }, t('subtitle'))),
              h('button', { type: 'button', className: 'bulkUpdate-button bulkUpdate-button-quiet bulkUpdate-refresh', onClick: () => { location.reload() } }, t('refreshPage')))),
          state.error === undefined ? null : h('div', { className: 'bulkUpdate-banner bulkUpdate-banner-error' }, `${t('errorTitle')}: ${state.error}`),
          state.lastRun === undefined ? null : h('div', { className: 'bulkUpdate-banner' },
            h('div', { className: 'bulkUpdate-banner-title' }, t('lastRunTitle')),
            h('div', { className: 'bulkUpdate-outcomes' }, state.lastRun.outcomes.map(item => h('div', { key: item.name },
              outcomeLineOf(item)))),
            h('div', { className: 'bulkUpdate-dialog-actions' },
              h('button', { type: 'button', className: 'bulkUpdate-button bulkUpdate-button-quiet', onClick: () => controller.dismissLastRun() }, t('runAgain')))),
          summary === undefined ? null : h('div', { className: 'bulkUpdate-banner' + (summary.fail > 0 || summary.cancelled > 0 ? ' bulkUpdate-banner-error' : '') },
            h('div', { className: 'bulkUpdate-banner-title' }, t('doneTitle')(summary.ok, summary.fail, summary.restart)),
            summary.cancelled > 0 ? h('div', { className: 'bulkUpdate-outcomes' }, t('cancelledHint')) : null,
            summary.ok > 0 ? h('div', { className: 'bulkUpdate-outcomes' }, summary.restart === summary.ok ? t('restartOnlyHint') : t('reloadHint')) : null,
            h('div', { className: 'bulkUpdate-dialog-actions' },
              h('button', { type: 'button', className: 'bulkUpdate-button bulkUpdate-button-quiet', onClick: () => controller.backToList() }, t('runAgain'))),
            h('div', { className: 'bulkUpdate-outcomes' }, summary.outcomes.map(item => h('div', { key: item.name },
              outcomeLineOf(item))))),
          h('div', { className: 'bulkUpdate-toolbar' },
            h('div', { className: 'bulkUpdate-toolbarControls' },
              h('button', { type: 'button', className: 'bulkUpdate-button bulkUpdate-button-quiet', disabled: state.checking || busy || finished, onClick: () => controller.load() },
                state.checking ? checkingLabel() : t('recheck')),
              rows.length === 0 ? null : h('label', { className: 'bulkUpdate-muted' },
                h('input', { type: 'checkbox', className: 'bulkUpdate-check', checked: allSelected, disabled: updatable.length === 0 || busy || finished, onChange: () => controller.toggleAll() }),
                ' ' + t('selectAll')),
              rows.length === 0 ? null : h('span', { className: 'bulkUpdate-muted' }, t('selected')(selectedCount)),
              progress === undefined ? null : h('span', { className: 'bulkUpdate-muted' }, t('runningTitle')(progress.done, progress.total) + (progress.current === undefined ? '' : ` · ${progress.current}`)),
              h('button', { type: 'button', className: 'bulkUpdate-button', disabled: selectedCount === 0 || busy || finished || state.checking, onClick: () => controller.openConfirm() }, t('update')(selectedCount)),
              busy ? h('button', { type: 'button', className: 'bulkUpdate-button bulkUpdate-button-quiet', onClick: () => controller.cancelRun() }, t('cancelRun')) : null),
            h('div', { className: 'bulkUpdate-setting' },
              h('label', null,
                t('checkConcurrency'),
                h('input', {
                  type: 'number', min: 1, max: CHECK_CONCURRENCY_MAX, step: 1,
                  className: 'bulkUpdate-number', value: state.checkConcurrencyDraft,
                  onChange: (event) => controller.setCheckConcurrencyDraft(event.target.value),
                  onBlur: () => controller.commitCheckConcurrency(),
                }),
                t('checkConcurrencyUnit')),
              h('span', { className: 'bulkUpdate-muted bulkUpdate-settingHint' }, t('checkConcurrencyHint')),
              concurrencyInvalid ? h('span', { className: 'bulkUpdate-warn' }, t('checkConcurrencyInvalid')(state.checkConcurrency)) : null,
              state.checkConcurrencySaveFailed ? h('span', { className: 'bulkUpdate-warn' }, t('checkConcurrencySaveFailed')) : null)),
          rows.length === 0
            ? h('div', { className: 'bulkUpdate-empty' }, t('empty'), h('div', null, t('emptyHint')))
            : h('div', { className: 'bulkUpdate-tableWrap' }, h('table', { className: 'bulkUpdate-table' },
              h('thead', null, h('tr', null,
                h('th', { style: { width: '36px' } }, ''),
                h('th', null, t('colName')),
                h('th', { style: { width: '110px' } }, t('colCurrent')),
                h('th', { style: { width: '150px' } }, t('colTarget')),
                h('th', { style: { width: '110px' } }, t('colUpdated')),
                h('th', { style: { width: '170px' } }, t('colSource')),
                h('th', { style: { width: '120px' } }, t('colStatus')))),
              h('tbody', null, rows.map(row => h('tr', { key: row.name },
                h('td', null, h('input', {
                  type: 'checkbox',
                  className: 'bulkUpdate-check',
                  checked: state.selected[row.name] === true,
                  disabled: row.phase !== 'update' || busy || finished,
                  onChange: () => controller.toggle(row.name),
                })),
                h('td', { className: 'bulkUpdate-nameCell' },
                  h('div', { className: 'bulkUpdate-name' }, row.name),
                  bindingHintOf(row) === undefined ? null : h('div', { className: 'bulkUpdate-warn bulkUpdate-detail' }, bindingHintOf(row)),
                  detailOf(row) === undefined ? null : h('div', { className: 'bulkUpdate-muted bulkUpdate-detail' }, detailOf(row))),
                h('td', { className: 'bulkUpdate-muted' }, row.version ?? '—'),
                h('td', null, row.target === undefined ? '—' : row.target.version),
                h('td', { className: 'bulkUpdate-muted' }, publishedDateText(row.updated) ?? '—'),
                h('td', { className: 'bulkUpdate-muted' }, row.source ?? (row.kind === 'git' ? t('sourceGitUnknown') : t('sourceRegistry'))),
                h('td', null, statusOf(row))))))),
          h('div', { className: 'bulkUpdate-footer' },
            h('span', null, state.checkedAt === undefined ? t('notChecked') : t('checkedAt')(new Date(state.checkedAt).toLocaleTimeString())),
            h('span', null, state.checking ? checkingLabel() : '')),
          state.phase === 'confirm' ? h('div', { className: 'bulkUpdate-modal', role: 'dialog', 'aria-modal': 'true' },            h('div', { className: 'bulkUpdate-dialog' },
              h('h3', { className: 'bulkUpdate-dialog-title' }, t('confirmTitle')(selectedCount)),
              h('p', { className: 'bulkUpdate-dialog-body' }, t('confirmBody')),
              h('div', { className: 'bulkUpdate-confirm-list' }, updatable.filter(row => state.selected[row.name] === true).map(row =>
                h('div', { key: row.name }, `${row.name}  ${row.version ?? ''} → ${row.target === undefined ? '' : row.target.version}`))),
              h('div', { className: 'bulkUpdate-dialog-actions' },
                h('button', { type: 'button', className: 'bulkUpdate-button bulkUpdate-button-quiet', autoFocus: true, onClick: () => controller.cancelConfirm() }, t('confirmCancel')),
                h('button', { type: 'button', className: 'bulkUpdate-button', onClick: () => { controller.run() } }, t('confirmStart'))))) : null)
      }
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.pluginManager', 'remote.pluginMarket'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'bulk-update: dictionaries')
        const t = ctx.locale.bind(NS)
        const controller = createController(ctx, t)
        const Panel = createPanel(controller, t)
        ctx.slots.inject('plugins.tab', () => ctx.slots.register({
          name: 'plugins.tab',
          id: 'bulk-update',
          label: () => t('title'),
          locale: NS,
        }, Panel))
      },
    }
  },
})
