/**
 * Host half of the bulk-update bundle; the Client module owns the rendering.
 *
 * The Client list needs one fact the official Remote services do not expose: which
 * packages the profile pins with a pnpm patch (`patchedDependencies`), because such
 * a patch is bound to one exact version and an update leaves it stale. This half
 * reads that map from the profile and answers one read-only route for it.
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const ROUTE = '/api/dsh-plugin-bulk-update/patch-bindings'
const WORKSPACE_FILE = 'pnpm-workspace.yaml'
const MANIFEST_FILE = 'package.json'

/** Drop YAML quoting from a scalar so `'@scope/pkg@1.2.3'` parses like the bare form. */
function unquote(value) {
  const text = value.trim()
  if (text.length >= 2 && (text[0] === "'" || text[0] === '"') && text[text.length - 1] === text[0]) return text.slice(1, -1)
  return text
}

/** Split one `patchedDependencies` key into a package name and its pinned version, or undefined when the key binds no version. */
function bindingOf(key, patch) {
  const separator = key.lastIndexOf('@')
  // `@scope/pkg` alone patches every version of the package, so it is not a version binding.
  if (separator <= 0) return undefined
  const name = key.slice(0, separator)
  const version = key.slice(separator + 1)
  if (name === '' || version === '') return undefined
  // A range or tag cannot be the exact version a patch was written against.
  if (/[*~^<>=| ]/.test(version)) return undefined
  return { name, version, patch }
}

/** Read the `patchedDependencies` block of a pnpm workspace file; other keys are ignored. */
export function workspacePatchBindings(text) {
  const bindings = []
  const lines = String(text).split(/\r?\n/)
  let headerIndent
  for (const raw of lines) {
    if (raw.trim() === '' || raw.trimStart().startsWith('#')) continue
    const indent = raw.length - raw.trimStart().length
    if (headerIndent === undefined) {
      if (/^\s*patchedDependencies\s*:\s*(.*)$/.exec(raw) === null) continue
      headerIndent = indent
      // An inline map (`patchedDependencies: {}`) carries no bindings.
      continue
    }
    if (indent <= headerIndent) break
    const entry = /^([^:]+):\s*(.*)$/.exec(raw.trim())
    if (entry === null) continue
    const binding = bindingOf(unquote(entry[1]), unquote(entry[2]))
    if (binding !== undefined) bindings.push(binding)
  }
  return bindings
}

/** Read the manifest's legacy `pnpm.patchedDependencies` map; a modern profile keeps it in the workspace file instead. */
export function manifestPatchBindings(manifest) {
  const book = manifest === null || typeof manifest !== 'object' ? undefined : manifest
  const entries = book?.pnpm?.patchedDependencies
  if (entries === null || typeof entries !== 'object') return []
  const bindings = []
  for (const [key, value] of Object.entries(entries)) {
    if (typeof value !== 'string') continue
    const binding = bindingOf(unquote(key), unquote(value))
    if (binding !== undefined) bindings.push(binding)
  }
  return bindings
}

/** Merge both sources, first declaration winning, so one package version is listed once. */
export function mergePatchBindings(...lists) {
  const merged = []
  const seen = new Set()
  for (const list of lists) {
    for (const binding of list) {
      const key = `${binding.name}@${binding.version}`
      if (seen.has(key)) continue
      seen.add(key)
      merged.push(binding)
    }
  }
  return merged
}

/** Read every version-bound patch the profile declares. */
export async function readPatchBindings(dir) {
  const workspace = await readFile(join(dir, WORKSPACE_FILE), 'utf8').catch(() => '')
  const manifest = await readFile(join(dir, MANIFEST_FILE), 'utf8')
    .then((text) => JSON.parse(text))
    .catch(() => undefined)
  return mergePatchBindings(workspacePatchBindings(workspace), manifestPatchBindings(manifest))
}

/** The profile whose bundles the Client lists, when this process runs inside one. */
function profileDirOf(ctx) {
  try {
    const profile = ctx?.get?.('profileContext')
    if (profile !== undefined && typeof profile.dir === 'string' && profile.dir !== '') return profile.dir
  } catch (error) {
    // A process without a profile answers an empty list instead of failing the route.
  }
  const fromEnvironment = process.env.DSH_PROFILE_DIR
  return typeof fromEnvironment === 'string' && fromEnvironment !== '' ? fromEnvironment : undefined
}

/** 401/403 when the request may not read this profile's state, else undefined. */
function rejectionOf(ctx, request) {
  const headers = Object.fromEntries(request.headers)
  try {
    const connection = ctx?.get?.('connection')
    if (connection !== undefined && typeof connection.requestRejection === 'function') {
      return connection.requestRejection({ headers })
    }
  } catch (error) {
    // Fall through to the cookie the Web page carries.
  }
  const cookie = request.headers.get('cookie') ?? ''
  return /(?:^|;\s*)dsh-auth-[^=]+=/.test(cookie) ? undefined : 401
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

async function answer(ctx, request) {
  const rejection = rejectionOf(ctx, request)
  if (rejection !== undefined) return json({ ok: false, error: rejection === 403 ? 'forbidden' : 'unauthorized' }, rejection)
  const dir = profileDirOf(ctx)
  if (dir === undefined) return json({ ok: true, bindings: [] })
  const bindings = await readPatchBindings(dir)
  return json({ ok: true, bindings })
}

export const inject = ['webServer']

export function apply(ctx) {
  const server = ctx.get('webServer')
  if (server === undefined || typeof server.register !== 'function') return
  const disposer = server.register({ kind: 'exact', path: ROUTE, resource: (request) => answer(ctx, request) })
  ctx.effect(() => disposer, 'bulk-update: patch binding route')
}
