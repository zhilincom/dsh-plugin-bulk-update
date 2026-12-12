import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { manifestPatchBindings, mergePatchBindings, readPatchBindings, workspacePatchBindings } from '../index.js'

test('workspace 的 patchedDependencies 解析出包名与绑定版本', () => {
  const yaml = [
    'packages:',
    '  - .',
    '',
    'patchedDependencies:',
    '  ds-bot@0.4.9: patches/ds-bot@0.4.9.patch',
    '  dsh-auto-effort@0.2.6: patches/dsh-auto-effort@0.2.6.patch',
    '',
    'allowBuilds:',
    "  protobufjs: true",
  ].join('\n')
  assert.deepEqual(workspacePatchBindings(yaml), [
    { name: 'ds-bot', version: '0.4.9', patch: 'patches/ds-bot@0.4.9.patch' },
    { name: 'dsh-auto-effort', version: '0.2.6', patch: 'patches/dsh-auto-effort@0.2.6.patch' },
  ])
})

test('scoped 包名与带引号的 key 同样解析', () => {
  const yaml = [
    'patchedDependencies:',
    '  "@scope/pkg@1.2.3": patches/pkg.patch',
    "  '@other/pkg@1.0.0-rc.1': patches/other.patch",
  ].join('\n')
  assert.deepEqual(workspacePatchBindings(yaml), [
    { name: '@scope/pkg', version: '1.2.3', patch: 'patches/pkg.patch' },
    { name: '@other/pkg', version: '1.0.0-rc.1', patch: 'patches/other.patch' },
  ])
})

test('未绑定具体版本的条目不算版本绑定', () => {
  const yaml = [
    'patchedDependencies:',
    '  ds-bot: patches/all.patch',
    '  other@^1.2.3: patches/range.patch',
    '  third@*: patches/star.patch',
  ].join('\n')
  assert.deepEqual(workspacePatchBindings(yaml), [])
})

test('空块与内联空映射不产生条目', () => {
  assert.deepEqual(workspacePatchBindings('patchedDependencies: {}\n'), [])
  assert.deepEqual(workspacePatchBindings('patchedDependencies:\nallowBuilds:\n  a: true\n'), [])
})

test('manifest 的 pnpm 字段作为旧格式来源', () => {
  assert.deepEqual(manifestPatchBindings({ pnpm: { patchedDependencies: { 'ds-bot@0.4.9': 'patches/ds-bot@0.4.9.patch' } } }), [
    { name: 'ds-bot', version: '0.4.9', patch: 'patches/ds-bot@0.4.9.patch' },
  ])
  assert.deepEqual(manifestPatchBindings(undefined), [])
  assert.deepEqual(manifestPatchBindings({ name: 'profile' }), [])
})

test('合并时同一包版本只出现一次，先声明者优先', () => {
  const workspace = [{ name: 'ds-bot', version: '0.4.9', patch: 'a.patch' }]
  const manifest = [
    { name: 'ds-bot', version: '0.4.9', patch: 'b.patch' },
    { name: 'other', version: '1.0.0', patch: 'c.patch' },
  ]
  assert.deepEqual(mergePatchBindings(workspace, manifest), [
    { name: 'ds-bot', version: '0.4.9', patch: 'a.patch' },
    { name: 'other', version: '1.0.0', patch: 'c.patch' },
  ])
})

test('读取 profile 目录时同时取 workspace 与 manifest', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bulk-update-patch-'))
  try {
    await writeFile(path.join(dir, 'pnpm-workspace.yaml'), 'patchedDependencies:\n  ds-bot@0.4.9: patches/ds-bot@0.4.9.patch\n')
    await writeFile(path.join(dir, 'package.json'), JSON.stringify({ pnpm: { patchedDependencies: { 'other@1.0.0': 'patches/other.patch' } } }))
    assert.deepEqual(await readPatchBindings(dir), [
      { name: 'ds-bot', version: '0.4.9', patch: 'patches/ds-bot@0.4.9.patch' },
      { name: 'other', version: '1.0.0', patch: 'patches/other.patch' },
    ])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('缺少 profile 文件时返回空列表', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'bulk-update-patch-'))
  try {
    assert.deepEqual(await readPatchBindings(dir), [])
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
