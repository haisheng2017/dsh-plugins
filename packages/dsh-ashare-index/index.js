/**
 * Host half of the A-share broad-based index panel.
 *
 * It serves one authenticated Connection RPC channel with two endpoints: `snapshot` answers from
 * the in-memory cache, `refresh` fetches the public sources again. Nothing is fetched on a timer;
 * the panel asks once when it opens and again only when the update button is pressed.
 */
import { readFileSync } from 'node:fs'
import z from '@deepseek-ai/schemastery'
import { CHANNEL, DEFAULT_DAYS, fetchLive, localPayload, snapshotPayload, storeNeedsUpdate } from './src/host/data.js'
import { createDataStore } from './src/host/data-store.js'
import { expandHome, openFileUnit } from './src/host/file-store.js'

/**
 * Plugin configuration.
 * `localStore` is where the fetched bars and shares are kept between updates and restarts:
 * `json` persists them on disk, `memory` keeps them only for the lifetime of the Host process.
 * `dataDir` is the directory `json` writes to; empty means the DSH storage directory.
 */
export const Config = z.object({
  localStore: z.union([z.const('json'), z.const('memory')]).default('json')
    .description('Where the fetched bars and shares are kept: json saves them on disk, memory keeps them until the Host restarts.')
    .volatile(),
  dataDir: z.string().pattern(/^(|(~?\/|[A-Za-z]:[\/\\])(?!\.\.(?:[\/\\]|$))[^\/\\\x00-\x1f]*(?:[\/\\](?!\.\.(?:[\/\\]|$))[^\/\\\x00-\x1f]*)*[\/\\]?)$/)
    .default('')
    .description('Directory the data is saved to when localStore is json; an absolute path without ".." segments, or empty for the DSH storage directory.')
    .volatile(),
})

const SNAPSHOT_URL = new URL('./src/host/snapshot.json', import.meta.url)
const DATA_UNIT = { name: 'ashare_index_data', version: 1, tables: ['bars', 'shares'], hasGlobal: true, layout: 'per-record' }
/** How long a fetch that added nothing new keeps the panel from fetching again on its own. */
const IDLE_RETRY_MS = 30 * 60 * 1000

function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function failure(code, message) {
  return { ok: false, error: { code, message, details: {} } }
}

/** The snapshot shipped with the bundle, or null when it is missing or unreadable. */
function readSnapshot() {
  try {
    return JSON.parse(readFileSync(SNAPSHOT_URL, 'utf8'))
  } catch {
    return null
  }
}

export function apply(ctx, config) {
  let cache = null
  let pending = null
  let disposed = false
  let lastIdleAt = 0
  // Turning the plugin off ends whatever it was fetching, the caller's own cancellation aside.
  const shutdown = new AbortController()
  // `now` is a seam for the tests; the plugin itself reads the clock.
  const now = typeof config?.now === 'function' ? config.now : () => new Date()

  // `localStore` and `dataDir` are live fields: the loader hands them over as `{ get() }`, and
  // changing them on the Plugins page does not restart the plugin. They are read again whenever
  // the panel asks for data.
  const setting = (name) => {
    const value = config?.[name]
    return value !== null && typeof value === 'object' && typeof value.get === 'function' ? value.get() : value
  }
  const localStore = () => (setting('localStore') === 'memory' ? 'memory' : 'json')
  const dataDir = () => {
    const value = setting('dataDir')
    return typeof value === 'string' && value.trim() !== '' ? expandHome(value.trim()) : ''
  }

  // With `json` the fetched data is kept on disk, so a trading day is fetched from a source once:
  // in the DSH storage directory through the storage hub's JSON backend, or in the configured
  // directory. With `memory`, or when neither can be opened, it lives in memory only.
  let current = null
  const open = (mode, dir) => {
    const handle = { mode, dir, unit: null, degraded: false, opening: null }
    handle.opening = (async () => {
      let store = null
      if (mode === 'json') {
        try {
          handle.unit = dir === '' ? await ctx.get('storage').backend.get('json').kv.open(DATA_UNIT) : await openFileUnit(dir)
          store = createDataStore(handle.unit)
          await store.ready()
        } catch (error) {
          console.warn('[ashare-index] local data is not persisted:', messageOf(error))
          if (handle.unit !== null) await handle.unit.close().catch(() => {})
          handle.unit = null
          handle.degraded = true
          store = createDataStore(null)
        }
      }
      return store ?? createDataStore(null)
    })()
    return handle
  }
  const close = async (handle) => {
    if (handle === null) return
    await handle.opening
    if (handle.unit !== null) await handle.unit.close()
  }
  const storeFor = async () => {
    const mode = localStore()
    const dir = mode === 'json' ? dataDir() : ''
    // A store that could not be opened keeps serving from memory until the settings change.
    if (current === null || current.mode !== mode || current.dir !== dir) {
      // A unit has one live handle, so the old one is closed before the new one opens.
      const previous = current
      current = open(mode, dir)
      await close(previous)
    }
    return current.opening
  }
  ctx.effect(() => async () => {
    disposed = true
    shutdown.abort()
    await close(current)
  }, 'ashare-index: local data')

  async function load(force, signal) {
    // The bundled snapshot stands in only while there is nothing local to show.
    if (!force && cache !== null && cache.source === 'snapshot') return cache
    const store = await storeFor()
    if (disposed) throw new Error('the index panel is shutting down')
    if (!force) {
      // Local first: what the store holds is answered at once, and the panel is told whether a
      // fetch would add to it, so that it can fetch the difference in the background.
      const local = localPayload(store, now())
      if (local.series.some(item => item.ok)) {
        const reason = storeNeedsUpdate(store, now())
        // A session that is still trading is refreshed on every open; anything else waits out a fetch that added nothing.
        const due = reason === 'intraday' || now().getTime() - lastIdleAt > IDLE_RETRY_MS
        cache = { ...local, source: 'local', error: null, needsUpdate: due && reason !== null }
        return cache
      }
    }
    if (pending !== null) return pending
    pending = (async () => {
      try {
        const before = cache === null ? null : cache.latestDate
        const live = await fetchLive({ days: DEFAULT_DAYS, signal: AbortSignal.any([signal, shutdown.signal]), store, now: now() })
        signal.throwIfAborted()
        // A fetch that brought no newer session, with only that to add, settles the question for
        // a while: the session it expected may be a holiday, and asking on every open would
        // fetch nothing.
        if (live.latestDate === before && storeNeedsUpdate(store, now()) === 'bars') lastIdleAt = now().getTime()
        // One index without data is shown as that index's own failure; only a total failure falls back.
        if (live.series.some(item => item.ok)) {
          cache = { ...live, source: live.stale ? 'local' : 'live', error: null, needsUpdate: false }
          return cache
        }
        throw new Error(live.series[0]?.error ?? 'no index data')
      } catch (error) {
        if (signal.aborted) throw error
        // A failed update keeps what is already on screen and only reports why it could not refresh.
        if (cache !== null) return { ...cache, error: messageOf(error) }
        const snapshot = readSnapshot()
        const payload = snapshot === null ? null : snapshotPayload(snapshot)
        if (payload === null) throw error
        // The snapshot is cached as well, so reopening the panel does not wait for the live sources again.
        cache = { ...payload, source: 'snapshot', error: messageOf(error) }
        return cache
      } finally {
        pending = null
      }
    })()
    return pending
  }

  ctx.inject(['connection', 'webServer'], (scope) => {
    scope.connection.rpc.handle(CHANNEL, async (endpoint, payload, signal, peer) => {
      if (peer.principal.kind !== 'owner') {
        return failure('ashare-index/forbidden', 'The index panel is available to the owner only.')
      }
      if (endpoint !== 'snapshot' && endpoint !== 'refresh') {
        return failure('ashare-index/not-found', `Unknown endpoint ${endpoint}`)
      }
      try {
        signal.throwIfAborted()
        return { ok: true, value: await load(endpoint === 'refresh', signal) }
      } catch (error) {
        if (signal.aborted) throw error
        return failure('ashare-index/request-failed', messageOf(error))
      }
    })
  })
}
