import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const clientSource = await readFile(path.join(root, 'client.js'), 'utf8')
const STORAGE_KEY = 'bulkUpdate:checkConcurrency'

function createElement(type, props, ...children) {
  return { type, props: props ?? {}, children: children.flatMap((child) => (Array.isArray(child) ? child : [child])) }
}

function textOf(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  return node.type === 'style' ? '' : (node.children ?? []).map(textOf).join('')
}

function nodesOf(node, found = []) {
  if (node === null || node === undefined || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') return found
  if (Array.isArray(node)) { for (const child of node) nodesOf(child, found); return found }
  found.push(node)
  for (const child of node.children ?? []) nodesOf(child, found)
  return found
}

function button(tree, label) {
  const matches = nodesOf(tree).filter((node) => node.type === 'button' && textOf(node) === label)
  assert.equal(matches.length, 1, `expected one button labelled ${label}, found ${matches.length}`)
  return matches[0]
}

function numberInput(tree) {
  const matches = nodesOf(tree).filter((node) => node.type === 'input' && node.props.type === 'number')
  assert.equal(matches.length, 1)
  return matches[0]
}

function flush() {
  return new Promise((resolve) => setImmediate(resolve))
}

async function flushUntil(predicate) {
  for (let tries = 0; tries < 30; tries++) {
    if (predicate()) return
    await flush()
  }
  assert.ok(predicate(), 'condition was not reached after flushing queued work')
}

function deferred() {
  let resolve
  const promise = new Promise((done) => { resolve = done })
  return { promise, resolve }
}

function mount({ stored = {}, writeThrows = false, session = new Map() } = {}) {
  let captured
  const values = new Map(Object.entries(stored))
  const hook = { state: [], cursor: 0, effects: 0, render: 0, unsubscribe: undefined }
  let dictionaries
  let Panel
  let reloads = 0
  const uuid = { count: 0 }
  const sandbox = {
    window: { __ModuleLoader__: { load(module) { captured = module } } },
    localStorage: {
      getItem(key) { return values.has(key) ? values.get(key) : null },
      setItem(key, value) { if (writeThrows) throw new Error('storage unavailable'); values.set(key, String(value)) },
    },
    sessionStorage: {
      getItem(key) { return session.has(key) ? session.get(key) : null },
      setItem(key, value) { session.set(key, String(value)) },
      removeItem(key) { session.delete(key) },
    },
    fetch: async () => ({ ok: false, status: 404 }),
    crypto: { randomUUID: () => `request-${++uuid.count}` },
    location: { reload() { reloads++ } },
    AbortController,
    setTimeout,
    clearTimeout,
    console,
  }
  vm.runInNewContext(clientSource, sandbox)
  assert.ok(captured, 'client did not register with the loader')
  const React = {
    createElement,
    useState(initial) {
      const index = hook.cursor++
      if (!(index in hook.state)) hook.state[index] = initial
      return [hook.state[index], (next) => { hook.state[index] = typeof next === 'function' ? next(hook.state[index]) : next }]
    },
    useEffect(effect) {
      // The first effect is the store subscription. The second is the automatic
      // initial check; tests trigger the real "重新检查" button explicitly instead.
      if (hook.render === 1 && hook.effects === 0) hook.unsubscribe = effect()
      hook.effects++
    },
  }
  const ctx = {
    remote: {
      pluginManager: {
        registries: async () => ({ ok: false }),
        listBundles: async () => ({ ok: true, value: [] }),
        listVersions: async () => ({ ok: true, value: { status: 'current' } }),
        updateBundle: async () => ({ ok: false, error: { message: 'not stubbed' } }),
        setBundleEnabled: async () => ({ ok: true, value: { application: 'applied' } }),
      },
      pluginMarket: {},
      $on: () => () => {},
    },
    locale: {
      register(namespace, registered) { dictionaries = registered.zh },
      bind() { return (key) => { const value = dictionaries[key]; assert.notEqual(value, undefined, `missing dictionary key ${key}`); return value } },
    },
    slots: { inject(name, factory) { factory() }, register(config, component) { Panel = component } },
    effect(setup) { setup() },
  }
  const exported = captured.factory((name) => { assert.equal(name, 'react'); return React })
  exported.apply(ctx)
  return {
    ctx,
    values,
    sandbox,
    session,
    get reloads() { return reloads },
    render() {
      hook.cursor = 0
      hook.effects = 0
      hook.render++
      return Panel()
    },
    click(tree, label) {
      const control = button(tree, label)
      assert.notEqual(control.props.disabled, true, `${label} should not be disabled here`)
      control.props.onClick()
    },
    dispose() { hook.unsubscribe?.() },
  }
}

function registryRow(index) {
  return { name: `pkg-${String(index).padStart(2, '0')}`, installed: true, availability: 'profile', update: 'registry', version: '1.0.0', enabled: true, source: 'pkg' }
}

test('检查并发数默认为 10，范围为 1–100，设置与检查按钮分居工具栏左右且不折行', () => {
  const page = mount()
  const tree = page.render()
  const input = numberInput(tree)
  assert.equal(input.props.value, '10')
  assert.equal(input.props.min, 1)
  assert.equal(input.props.max, 100)
  assert.match(textOf(tree), /1–100.*默认 10.*仅用于版本检查.*不并行更新.*下次检查生效/)
  assert.equal(page.values.has(STORAGE_KEY), false)

  const toolbars = nodesOf(tree).filter((node) => typeof node.props.className === 'string' && node.props.className.split(' ').includes('bulkUpdate-toolbar'))
  assert.equal(toolbars.length, 1)
  const toolbar = toolbars[0]
  assert.equal(toolbar.children.length, 2, '工具栏只有左侧操作区和右侧设置两块')
  const controls = toolbar.children[0]
  assert.equal(controls.props.className, 'bulkUpdate-toolbarControls')
  assert.equal(textOf(controls.children[0]), '重新检查', '检查按钮在左侧操作区')
  const setting = nodesOf(tree).filter((node) => node.props.className === 'bulkUpdate-setting')
  assert.equal(setting.length, 1)
  assert.equal(setting[0], toolbar.children[1], '设置块是工具栏的右侧独立列，与检查按钮并排')
  assert.ok(nodesOf(controls).some((node) => node.type === 'button' && textOf(node) === '重新检查'))
  assert.equal(nodesOf(controls).includes(input), false, '设置输入框不混入左侧按钮区')
  assert.ok(nodesOf(setting[0]).includes(input))
  const hint = nodesOf(setting[0]).find((node) => typeof node.props.className === 'string' && node.props.className.includes('bulkUpdate-settingHint'))
  assert.ok(hint, '说明文字有独立的单行省略样式')
  assert.match(textOf(hint), /1–100/)
  const style = tree.children.find((node) => node.type === 'style')
  const cssText = style.children.join('')
  assert.match(cssText, /\.bulkUpdate-toolbar\{[^}]*align-items:center;[^}]*flex-wrap:nowrap;/)
  assert.match(cssText, /\.bulkUpdate-toolbarControls\{[^}]*flex-wrap:wrap;[^}]*flex:1 1 auto;[^}]*min-width:0;/)
  assert.match(cssText, /\.bulkUpdate-setting\{[^}]*justify-content:flex-end;[^}]*flex-wrap:wrap;[^}]*flex:0 1 auto;[^}]*margin-left:auto;[^}]*min-width:0;/)
  const hintCss = cssText.match(/\.bulkUpdate-settingHint\{([^}]*)\}/)?.[1] ?? ''
  assert.match(hintCss, /min-width:0/)
  assert.match(hintCss, /overflow:hidden/)
  assert.match(hintCss, /text-overflow:ellipsis/)
  assert.match(hintCss, /white-space:nowrap/)

  const restored = mount({ stored: { [STORAGE_KEY]: '4' } })
  assert.equal(numberInput(restored.render()).props.value, '4')
  const maximum = mount({ stored: { [STORAGE_KEY]: '100' } })
  assert.equal(numberInput(maximum.render()).props.value, '100')
  for (const raw of ['0', '101', '1.5', 'abc']) {
    const fallback = mount({ stored: { [STORAGE_KEY]: raw } })
    assert.equal(numberInput(fallback.render()).props.value, '10', `无效存储值 ${raw} 回退默认值 10`)
  }
})

test('合法值会保存，非法输入不改有效上限，失焦后恢复已保存的值', () => {
  const page = mount({ stored: { [STORAGE_KEY]: '4' } })
  let tree = page.render()
  numberInput(tree).props.onChange({ target: { value: '2' } })
  assert.equal(page.values.get(STORAGE_KEY), '2')
  tree = page.render()
  assert.equal(numberInput(tree).props.value, '2')

  for (const draft of ['0', '101', '1.5', 'abc', '']) {
    numberInput(tree).props.onChange({ target: { value: draft } })
    assert.equal(page.values.get(STORAGE_KEY), '2')
    tree = page.render()
    assert.equal(numberInput(tree).props.value, draft)
    assert.ok(textOf(tree).includes('请输入 1–100 的整数，当前仍使用 2。'))
    numberInput(tree).props.onBlur()
    tree = page.render()
    assert.equal(numberInput(tree).props.value, '2')
  }

  numberInput(tree).props.onChange({ target: { value: '100' } })
  assert.equal(page.values.get(STORAGE_KEY), '100')
  tree = page.render()
  assert.equal(numberInput(tree).props.value, '100')
  numberInput(tree).props.onChange({ target: { value: '1' } })
  assert.equal(page.values.get(STORAGE_KEY), '1')
  assert.equal(numberInput(page.render()).props.value, '1')
})

test('浏览器拒绝持久化时仍能在本次打开期间使用新值并给出提示', () => {
  const page = mount({ writeThrows: true })
  let tree = page.render()
  numberInput(tree).props.onChange({ target: { value: '5' } })
  tree = page.render()
  assert.equal(numberInput(tree).props.value, '5')
  assert.ok(textOf(tree).includes('浏览器无法保存此设置，仅本次打开期间有效。'))
})

test('版本检查的在途请求数遵守已保存上限，默认值 10 亦生效', async (t) => {
  for (const { stored, rows, expected } of [
    { stored: { [STORAGE_KEY]: '2' }, rows: 5, expected: 2 },
    { stored: {}, rows: 12, expected: 10 },
    { stored: { [STORAGE_KEY]: '100' }, rows: 105, expected: 100 },
  ]) {
    await t.test(`配置 ${expected}，${rows} 个插件`, async () => {
      const page = mount({ stored })
      page.ctx.remote.pluginManager.listBundles = async () => ({ ok: true, value: Array.from({ length: rows }, (_, index) => registryRow(index)) })
      let active = 0
      let peak = 0
      let calls = 0
      const waiting = []
      page.ctx.remote.pluginManager.listVersions = async () => {
        calls++
        active++
        peak = Math.max(peak, active)
        await new Promise((done) => waiting.push(() => { active--; done() }))
        return { ok: true, value: { status: 'listed', versions: [] } }
      }
      page.click(page.render(), '重新检查')
      await flushUntil(() => waiting.length === expected)
      assert.equal(active, expected)
      assert.equal(calls, expected)
      let released = 0
      while (released < rows) {
        const target = Math.min(waiting.length, released + expected)
        while (released < target) {
          waiting[released]()
          released++
        }
        await flushUntil(() => waiting.length > released || active === 0)
      }
      await flushUntil(() => textOf(page.render()).split('已是最新').length - 1 === rows)
      assert.equal(calls, rows)
      assert.equal(peak, expected)
      page.dispose()
    })
  }
})

test('刷新页面按钮常驻在标题区，更新仍逐个执行且不会自动刷新', async () => {
  const page = mount({ stored: { [STORAGE_KEY]: '2' } })
  const pm = page.ctx.remote.pluginManager
  pm.listBundles = async () => ({ ok: true, value: [registryRow(0), registryRow(1)] })
  pm.listVersions = async () => ({ ok: true, value: { status: 'listed', registry: 'https://registry.example', versions: [{ version: '2.0.0', bundle: true }] } })
  const first = deferred()
  const second = deferred()
  let active = 0
  let peak = 0
  const calls = []
  pm.updateBundle = async (name, version) => {
    calls.push({ name, version })
    active++
    peak = Math.max(peak, active)
    try {
      return await (calls.length === 1 ? first.promise : second.promise)
    } finally {
      active--
    }
  }
  const assertRefresh = (tree) => {
    assert.equal(nodesOf(tree).filter((node) => node.type === 'button' && textOf(node) === '刷新页面').length, 1)
    assert.notEqual(button(tree, '刷新页面').props.disabled, true, '刷新页面按钮在任何阶段都不应被禁用')
    button(tree, '刷新页面').props.onClick()
  }

  let tree = page.render()
  assertRefresh(tree)
  page.click(tree, '重新检查')
  await flushUntil(() => textOf(page.render()).includes('更新 2 个插件'))
  tree = page.render()
  assertRefresh(tree)
  page.click(tree, '更新 2 个插件')
  tree = page.render()
  assert.ok(nodesOf(tree).some((node) => node.props.role === 'dialog'))
  // 确认弹窗的遮罩会挡住指针；刷新入口仍在且未禁用，但此时不触发点击。
  assert.equal(nodesOf(tree).filter((node) => node.type === 'button' && textOf(node) === '刷新页面').length, 1)
  assert.notEqual(button(tree, '刷新页面').props.disabled, true)
  const reloadsBeforeUpdate = page.reloads
  button(tree, '取消').props.onClick()
  tree = page.render()
  page.click(tree, '更新 2 个插件')
  tree = page.render()
  page.click(tree, '开始更新')
  await flushUntil(() => calls.length === 1)
  assert.equal(active, 1)
  tree = page.render()
  assertRefresh(tree)
  first.resolve({ ok: true, value: { from: '1.0.0', to: '2.0.0', result: { application: 'applied' } } })
  await flushUntil(() => calls.length === 2)
  assert.equal(active, 1)
  assert.equal(peak, 1)
  second.resolve({ ok: true, value: { from: '1.0.0', to: '2.0.0', result: { application: 'applied' } } })
  await flushUntil(() => textOf(page.render()).includes('全部 2 个插件已更新'))
  assert.deepEqual(calls, [{ name: 'pkg-00', version: '2.0.0' }, { name: 'pkg-01', version: '2.0.0' }])
  assert.equal(page.reloads, reloadsBeforeUpdate + 1, '自动开始到更新完成之间只有运行中点到的一次刷新')
  tree = page.render()
  assertRefresh(tree)
  assert.equal(page.reloads, reloadsBeforeUpdate + 2)
  page.dispose()
})

async function runBatch(replies, options = {}) {
  const page = mount(options)
  const pm = page.ctx.remote.pluginManager
  pm.listBundles = async () => ({ ok: true, value: replies.map((_, index) => registryRow(index)) })
  pm.listVersions = async () => ({ ok: true, value: { status: 'listed', registry: 'https://registry.example', versions: [{ version: '2.0.0', bundle: true }] } })
  const calls = []
  pm.updateBundle = async (name, version) => {
    calls.push({ name, version })
    return replies[calls.length - 1]
  }
  page.click(page.render(), '重新检查')
  await flushUntil(() => textOf(page.render()).includes(`更新 ${replies.length} 个插件`))
  page.click(page.render(), `更新 ${replies.length} 个插件`)
  page.click(page.render(), '开始更新')
  await flushUntil(() => textOf(page.render()).includes('返回列表'))
  return { page, tree: page.render(), calls }
}

function updateReply(result) {
  return { ok: true, value: { from: '1.0.0', to: '2.0.0', result } }
}

test('按方案一区分已更新与需重启，保留原因并在手动刷新后继续提示', async () => {
  const replyApplied = updateReply({ application: 'applied' })
  const replyRestart = updateReply({ application: 'restart-required', restartReason: 'host-module' })
  const replyCancelled = updateReply({ application: 'cancelled' })
  const { page, tree } = await runBatch([replyApplied, replyRestart, replyCancelled])
  const view = textOf(tree)
  assert.ok(view.includes('2 个插件已更新，其中 1 个需重启 DSH 生效'))
  assert.ok(view.includes('其余成功项如果还没显示新版本，先点右上角「刷新页面」'))
  assert.ok(view.includes('pkg-00 1.0.0 → 2.0.0 · 已更新'))
  assert.ok(view.includes('pkg-01 1.0.0 → 2.0.0 · 需重启 DSH 生效 · 更新涉及 DSH 自己加载的模块，需要重启 DSH 才能替换。'))
  assert.ok(view.includes('pkg-02 1.0.0 → 2.0.0 · 已取消'))
  assert.equal(nodesOf(tree).filter((node) => node.type === 'span' && textOf(node) === '需重启 DSH 生效').length, 1)
  assert.equal(page.reloads, 0, '完成更新只展示提示，不自动刷新')

  const saved = JSON.parse(page.session.get('bulkUpdate:lastRun'))
  assert.equal(saved.ok, 2)
  assert.equal(saved.restart, 1)
  assert.deepEqual(saved.outcomes.map((item) => item.status), ['updated', 'restart', 'cancelled'])
  assert.match(saved.outcomes[1].note, /DSH 自己加载的模块/)

  page.dispose()
  const refreshed = mount({ session: page.session })
  const viewAfterRefresh = textOf(refreshed.render())
  assert.ok(viewAfterRefresh.includes('上次批量更新'))
  assert.ok(viewAfterRefresh.includes('pkg-00 1.0.0 → 2.0.0 · 已更新'))
  assert.ok(viewAfterRefresh.includes('pkg-01 1.0.0 → 2.0.0 · 需重启 DSH 生效 · 更新涉及 DSH 自己加载的模块，需要重启 DSH 才能替换。'))
  assert.equal(refreshed.reloads, 0)
  refreshed.dispose()
})

test('全部成功项都需重启时只提示重启不由刷新代替，并解释官方原因', async (t) => {
  for (const [reason, explanation] of [
    ['no-hmr', '当前 profile 没有启用自动热更新，需要重启 DSH。'],
    ['package-moved', '插件或共享依赖的加载位置发生了变化，需要重启 DSH 才能正确加载。'],
    ['host-module', '更新涉及 DSH 自己加载的模块，需要重启 DSH 才能替换。'],
    ['unmanaged-plugin', '更新涉及 DSH 插件管理范围之外的运行中插件，需要重启 DSH 才能替换。'],
    ['module-comparison', 'DSH 无法核对已加载的模块和磁盘文件是否一致，需要重启 DSH 才能重新加载。'],
    [undefined, undefined],
  ]) {
    await t.test(`restartReason=${reason ?? '缺失'}`, async () => {
      const result = { application: 'restart-required', ...(reason === undefined ? {} : { restartReason: reason }) }
      const { page, tree } = await runBatch([updateReply(result)])
      const view = textOf(tree)
      assert.ok(view.includes('1 个插件已更新，其中 1 个需重启 DSH 生效'))
      assert.ok(view.includes('需重启 DSH 的更新不会因刷新页面而生效，请重启 DSH 后再查看。'))
      assert.ok(!view.includes('先点右上角「刷新页面」'))
      assert.ok(view.includes('pkg-00 1.0.0 → 2.0.0 · 需重启 DSH 生效'))
      const saved = JSON.parse(page.session.get('bulkUpdate:lastRun'))
      assert.equal(saved.outcomes[0].status, 'restart')
      if (explanation === undefined) {
        assert.equal(saved.outcomes[0].note, undefined, '官方未给原因时仍提示需重启，不编造原因')
      } else {
        assert.equal(saved.outcomes[0].note, explanation)
        assert.ok(view.includes(explanation))
      }
      page.dispose()
    })
  }
})

test('overridden 不被当作已更新，不显示先刷新的兜底提示', async () => {
  const { page, tree } = await runBatch([updateReply({ application: 'overridden' })])
  const view = textOf(tree)
  assert.ok(view.includes('0 个成功，1 个失败'))
  assert.ok(!view.includes('先点右上角「刷新页面」'))
  const saved = JSON.parse(page.session.get('bulkUpdate:lastRun'))
  assert.equal(saved.outcomes[0].status, 'failed')
  assert.equal(saved.outcomes[0].status === 'updated' || saved.outcomes[0].status === 'restart', false)
  page.dispose()
})

test('GitHub 同版本重装遇到 restart-required 时同样保留重启原因', async () => {
  const page = mount()
  const pm = page.ctx.remote.pluginManager
  const current = 'a'.repeat(40)
  const latest = 'b'.repeat(40)
  pm.listBundles = async () => ({
    ok: true,
    value: [{ name: 'pkg-00', installed: true, availability: 'profile', update: 'git', version: '1.0.0', enabled: true, source: `github:example/demo#${current}` }],
  })
  page.ctx.remote.pluginMarket.listIndexes = async () => ({ ok: true, value: [] })
  page.sandbox.fetch = async (url) => {
    if (String(url).includes('/commits?')) return { ok: true, json: async () => [{ sha: latest, commit: { author: { date: '2026-01-01T00:00:00Z' } } }] }
    if (String(url).includes('raw.githubusercontent.com')) return { ok: true, json: async () => ({ version: '1.0.0' }) }
    throw new Error(`unexpected network request in test: ${url}`)
  }
  pm.updateBundle = async () => { throw new Error('同版本新提交应走重装') }
  pm.removeBundle = async (name) => ({ ok: true, value: { changed: true, application: 'applied', stage: 'remove', target: name } })
  pm.installBundle = async (spec) => {
    assert.ok(spec.includes(latest))
    return { ok: true, value: { changed: true, application: 'restart-required', restartReason: 'no-hmr', stage: 'install', target: 'pkg-00' } }
  }
  page.click(page.render(), '重新检查')
  await flushUntil(() => textOf(page.render()).includes('更新 1 个插件'))
  page.click(page.render(), '更新 1 个插件')
  page.click(page.render(), '开始更新')
  await flushUntil(() => textOf(page.render()).includes('返回列表'))
  const view = textOf(page.render())
  assert.ok(view.includes('1 个插件已更新，其中 1 个需重启 DSH 生效'))
  assert.ok(view.includes('当前 profile 没有启用自动热更新，需要重启 DSH。'))
  const saved = JSON.parse(page.session.get('bulkUpdate:lastRun'))
  assert.equal(saved.outcomes[0].status, 'restart')
  assert.equal(saved.outcomes[0].note, '当前 profile 没有启用自动热更新，需要重启 DSH。')
  page.dispose()
})
