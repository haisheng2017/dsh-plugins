/**
 * A file-backed store for the panel's local data, for when the data is to be kept somewhere the
 * profile's storage hub does not own. It answers the same calls as a storage hub unit: `loadAll`,
 * `putRecord`, `setGlobal`, `close`.
 *
 * Layout under the chosen directory, the shape the storage hub's JSON backend writes:
 * `<table>/<key>.json` holds `{ version, record }` for one record, and `global.json` holds the
 * global value in the same form. A record is written to a randomly named, exclusive temporary
 * file and renamed into place, so a reader never sees a half-written one and nothing planted in
 * the directory can redirect a write.
 */
import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { access, lstat, mkdir, open, readFile, readdir, realpath, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'

const KEY_RE = /^[A-Za-z0-9_-]+$/
/** A record is a few hundred kilobytes at most; a larger file is not ours and is not read. */
const MAX_RECORD_BYTES = 4 * 1024 * 1024

/** `~/data` as the user's home directory; any other path as it is. */
export function expandHome(path) {
  return path === '~' ? homedir() : path.startsWith('~/') ? join(homedir(), path.slice(2)) : path
}

async function writeJson(path, value) {
  const temp = join(dirname(path), `.${randomUUID()}.tmp`)
  try {
    // The exclusive flag fails on anything that already has that name, a symbolic link included.
    const handle = await open(temp, 'wx', 0o600)
    try {
      await handle.writeFile(JSON.stringify(value))
      await handle.sync()
    } finally {
      await handle.close()
    }
    await rename(temp, path)
  } catch (error) {
    await rm(temp, { force: true }).catch(() => {})
    throw error
  }
}

/** The document at `path`, or null when it is missing, not a plain file, too large or unreadable. */
async function readJson(path) {
  try {
    const info = await lstat(path)
    if (!info.isFile() || info.size > MAX_RECORD_BYTES) return null
    const parsed = JSON.parse(await readFile(path, 'utf8'))
    return parsed !== null && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

/** The directory of one table, created when needed; a symbolic link in its place is refused. */
async function tableDir(root, table) {
  const path = join(root, table)
  await mkdir(path, { recursive: true, mode: 0o700 })
  if ((await lstat(path)).isSymbolicLink()) throw new Error(`${path} is a symbolic link`)
  return path
}

/**
 * Open the store in `dir`. The directory is created when missing and must be readable and
 * writable; anything else fails here, so the caller can fall back to memory.
 */
export async function openFileUnit(dir) {
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const root = await realpath(dir)
  await access(root, constants.R_OK | constants.W_OK | constants.X_OK)
  let closed = false
  return {
    async loadAll() {
      const tables = { bars: {}, shares: {} }
      for (const table of Object.keys(tables)) {
        let names = []
        try {
          names = await readdir(join(root, table))
        } catch {
          continue
        }
        for (const name of names) {
          if (!name.endsWith('.json')) continue
          const key = name.slice(0, -5)
          if (!KEY_RE.test(key)) continue
          const parsed = await readJson(join(root, table, name))
          if (parsed !== null) tables[table][key] = parsed.record
        }
      }
      const global = await readJson(join(root, 'global.json'))
      return { tables, global: global === null ? null : global.record ?? null }
    },
    async putRecord(table, key, value) {
      if (closed) throw new Error('the local data store is closed')
      if (!KEY_RE.test(table) || !KEY_RE.test(key)) throw new Error(`unsafe record key ${table}/${key}`)
      await writeJson(join(await tableDir(root, table), `${key}.json`), { version: 1, record: value })
    },
    async setGlobal(value) {
      if (closed) throw new Error('the local data store is closed')
      await writeJson(join(root, 'global.json'), { version: 1, record: value })
    },
    async close() {
      closed = true
    },
  }
}
