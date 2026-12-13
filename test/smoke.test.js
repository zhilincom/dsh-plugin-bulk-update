import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (name) => readFile(path.join(root, name), 'utf8')

test('manifest declares a DSH bundle whose patch file exists', async () => {
  const manifest = JSON.parse(await read('package.json'))
  assert.equal(typeof manifest.dsh?.bundle?.patch, 'string')
  assert.equal(manifest.dsh.client?.platform, 'web')
  assert.equal(manifest.license, 'MIT')
  assert.match(manifest.engines?.dsh ?? '', /^\^0\.\d+\.\d+/, 'engines.dsh must declare a compatible DSH range')
  await access(path.join(root, manifest.dsh.bundle.patch))
})

test('patch inserts the bundle under the manifest name', async () => {
  const manifest = JSON.parse(await read('package.json'))
  const patch = await read('cordis.patch.yml')
  assert.match(patch, /id: bulk-update/)
  assert.ok(patch.includes(`name: '${manifest.name}'`), `patch must reference ${manifest.name}`)
})

test('client bundle registers the plugins.tab entry with the manifest id', async () => {
  const manifest = JSON.parse(await read('package.json'))
  let captured
  vm.runInNewContext(await read('client.js'), {
    window: { __ModuleLoader__: { load(bundle) { captured = bundle } } },
  })
  assert.ok(captured, 'client.js must call window.__ModuleLoader__.load')
  assert.equal(captured.id, manifest.name)
  assert.equal(typeof captured.factory, 'function')
})

test('host and client agree on the patch-binding route', async () => {
  const route = '/api/dsh-plugin-bulk-update/patch-bindings'
  assert.ok((await read('index.js')).includes(route), 'index.js must register the route the client reads')
  assert.ok((await read('client.js')).includes(route), 'client.js must read the route the host answers')
})

test('README documents the profile-scoped GitHub install commands', async () => {
  const readme = await read('README.md')
  assert.ok(
    readme.includes('dsh plugin --profile desktop add github:zhilincom/dsh-plugin-bulk-update'),
    'README must document the GitHub install command for the desktop profile',
  )
  assert.ok(
    readme.includes('dsh plugin --profile web add github:zhilincom/dsh-plugin-bulk-update'),
    'README must document the GitHub install command for the web profile',
  )
  assert.ok(
    !readme.includes('dsh plugin add '),
    'README must not document dsh plugin without --profile',
  )
})

test('client restores the enabled state when an update fails', async () => {
  const source = await read('client.js')
  assert.ok(source.includes('setBundleEnabled('), 'client must restore an enabled bundle after a failed update')
  assert.ok(source.includes('restoreEnabled'), 'client must route failures through the enabled-state restore')
})

test('client passes an options argument to the Remote listBundles call', async () => {
  const source = await read('client.js')
  assert.ok(source.includes('listBundles({})'), 'listBundles must receive its options argument, as DSH 0.3 rejects a zero-argument call')
  assert.ok(!/listBundles\(\s*\)/.test(source), 'listBundles must not be called without arguments')
})

test('failure detail reads the management diagnostic', async () => {
  const source = await read('client.js')
  assert.ok(source.includes('error.diagnostic'), 'failureDetail must surface the ManagementError diagnostic')
  assert.ok(source.includes('enableFailed'), 'a failed enablement must be described as an installed plugin that did not start')
})
