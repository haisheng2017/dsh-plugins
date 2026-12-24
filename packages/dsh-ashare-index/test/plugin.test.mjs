// Unit tests for the Host plugin's RPC channel: node test/plugin.test.mjs
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { chmodSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { apply, Config } from '../index.js'
import { CHANNEL, snapshotPayload } from '../src/host/data.js'

const SSE_BARS = {
  kline: [
    [20211213, 4.0, 4.1, 3.9, 4.0, 1, 2],
    [20261214, 4.07, 4.1, 4.057, 4.07, 877367553, 3576154632],
    [20261215, 4.05, 4.08, 4.048, 4.072, 7783534, 3163206243],
  ],
}
const SSE_BARS_TAIL = { kline: SSE_BARS.kline.slice(1) }
const SZSE_BARS = {
  data: {
    picupdata: [
      ['2026-12-14', '2.340', '2.340', '2.300', '2.345', '0.000', '0.00', 100, 1000],
      ['2026-12-15', '2.317', '2.346', '2.305', '2.355', '0.006', '0.26', 30765136, 7161045930],
    ],
  },
}
const EASTMONEY_BARS = { data: { klines: ['2021-12-13,1.000,1.100,1.200,0.900,100,1000', '2026-12-14,4.000,4.070,4.100,4.000,100,2000'] } }
const SHANGHAI_FUNDS = ['510300', '510310', '510330', '515330', '588000', '588080', '588060', '588050', '588090']
const sseShares = date => ({
  result: SHANGHAI_FUNDS.map((code, i) => ({ STAT_DATE: date, SEC_CODE: code, SEC_NAME: code, TOT_VOL: String(5981088.77 - i) })),
})
const SZSE_SHARES = [{ data: [{ size_date: '2026-12-14', fund_code: '159915', security_short_name: '创业板ETF易方达', current_size: '6,274,745.49' }] }]
const OWNER = { principal: { kind: 'owner' } }
const GUEST = { principal: { kind: 'guest' } }

/** Mount the plugin on a fake context; `storage` stands in for the storage hub when given. */
function mount(storage, config) {
  const handlers = new Map()
  const disposers = []
  const asked = []
  const ctx = {
    get(name) { asked.push(name); return name === 'storage' ? storage : undefined },
    effect(fn) { disposers.push(fn()); return () => {} },
    inject(names, callback) {
      assert.deepEqual(names, ['connection', 'webServer'])
      callback({ connection: { rpc: { handle(channel, handler) { handlers.set(channel, handler) } } } })
    },
  }
  apply(ctx, config)
  const handler = handlers.get(CHANNEL)
  assert.equal(typeof handler, 'function')
  return { handler, asked, dispose: async () => { for (const dispose of disposers) await dispose() } }
}

/** A source's answer, as the Host's fetch returns it. */
const reply = (value) => new Response(JSON.stringify(value))

function liveFetch(counter) {
  return async (url) => {
    counter.calls += 1
    // A request for the latest sessions is answered with the latest sessions.
    if (url.includes('yunhq.sse.com.cn')) return reply(url.includes('begin=-14') ? SSE_BARS_TAIL : SSE_BARS)
    if (url.includes('ssjjhq/getHistoryData')) return reply(SZSE_BARS)
    if (url.includes('push2his.eastmoney.com')) return reply(EASTMONEY_BARS)
    if (url.includes('query.sse.com.cn')) return reply(sseShares(new URL(url).searchParams.get('STAT_DATE')))
    if (url.includes('CATALOGID=fund_jjgm')) return reply(SZSE_SHARES)
    throw new Error(`unexpected url ${url}`)
  }
}

test('the config names where the fetched data is kept', async (t) => {
  // The field is live, so the schema hands it over as `{ get() }` rather than as a plain value.
  assert.equal(Config({}).localStore.get(), 'json')
  assert.equal(Config({ localStore: 'memory' }).localStore.get(), 'memory')
  assert.throws(() => Config({ localStore: 'disk' }), /expected "json" \| "memory"/)
  // The directory is empty by default and must be absolute when given.
  assert.equal(Config({}).dataDir.get(), '')
  assert.equal(Config({ dataDir: '/tmp/ashare' }).dataDir.get(), '/tmp/ashare')
  assert.equal(Config({ dataDir: '~/ashare' }).dataDir.get(), '~/ashare')
  assert.throws(() => Config({ dataDir: 'relative/path' }), /dataDir/)
  // A path that walks up out of itself, or carries a control character, is refused.
  assert.throws(() => Config({ dataDir: '/tmp/../etc' }), /dataDir/)
  assert.throws(() => Config({ dataDir: '~/../x' }), /dataDir/)
  assert.throws(() => Config({ dataDir: '/tmp/a\u0000b' }), /dataDir/)

  // With `memory` the storage hub is not asked for, even when the profile mounts it.
  const original = globalThis.fetch
  globalThis.fetch = async () => { throw new Error('offline') }
  t.after(() => { globalThis.fetch = original })
  const storage = { backend: { get() { throw new Error('the hub must not be asked') } } }
  const { handler, asked } = mount(storage, { localStore: { get: () => 'memory' } })
  await handler('snapshot', null, new AbortController().signal, OWNER)
  assert.deepEqual(asked, [])
})

test('opening the panel is answered from local data, and only a refresh fetches', async (t) => {
  const counter = { calls: 0 }
  const urls = []
  const original = globalThis.fetch
  globalThis.fetch = async (url) => { urls.push(url); return liveFetch(counter)(url) }
  t.after(() => { globalThis.fetch = original })

  // 16:00 in Shanghai on the day the fixtures end: the store is current once it holds 2026-12-15.
  const { handler } = mount(undefined, { now: () => new Date('2026-12-15T08:00:00Z') })
  const signal = new AbortController().signal
  const first = await handler('snapshot', null, signal, OWNER)
  assert.equal(first.ok, true)
  // Nothing is local yet, so the first open fetches everything.
  assert.equal(first.value.source, 'live')
  assert.equal(first.value.error, null)
  assert.equal(first.value.needsUpdate, false)
  assert.equal(first.value.series.length, 3)
  assert.equal(first.value.latestDate, '2026-12-15')
  assert.equal(first.value.version, 6)
  const afterFirst = counter.calls
  // Bars for three indices and fifteen ETFs, one long-history request per Shenzhen-listed
  // security, one Shanghai share request per trading day, one Shenzhen share request per fund.
  assert.equal(afterFirst, 3 + 15 + 7 + 3 + 6)

  // Opening the panel again is answered from the store, without asking any source.
  const second = await handler('snapshot', null, signal, OWNER)
  assert.equal(second.value.source, 'local')
  assert.equal(second.value.needsUpdate, false)
  assert.equal(second.value.fetchedAt, first.value.fetchedAt)
  assert.deepEqual(second.value.series.map(item => item.days.length), first.value.series.map(item => item.days.length))
  assert.equal(counter.calls, afterFirst)

  // A refresh fetches the difference: the latest sessions of each Shanghai security, the
  // Shenzhen window, and the Shenzhen share reports.
  const refreshed = await handler('refresh', null, signal, OWNER)
  assert.equal(refreshed.ok, true)
  assert.equal(refreshed.value.source, 'live')
  assert.equal(counter.calls, afterFirst + 11 + 7 + 6)
  assert.equal(urls.slice(afterFirst).filter(url => url.includes('yunhq.sse.com.cn') && url.includes('begin=-14')).length, 11)
  // The panel is answered locally again.
  const third = await handler('snapshot', null, signal, OWNER)
  assert.equal(third.value.source, 'local')
  assert.equal(third.value.needsUpdate, false)
  assert.equal(counter.calls, afterFirst + 11 + 7 + 6)
})

test('a session fetched before its close is refreshed on every open, until a fetch after the close', async (t) => {
  const counter = { calls: 0 }
  const original = globalThis.fetch
  globalThis.fetch = liveFetch(counter)
  t.after(() => { globalThis.fetch = original })

  const codes = ['000300', '000688', '399006', '510300', '510310', '510330', '159919', '515330', '588000', '588080',
    '588060', '588050', '588090', '159915', '159952', '159977', '159948', '159957']
  const bars = {}
  for (const code of codes) bars[code] = { '2026-12-14': [4.07, 2], '2026-12-15': [4.06, 3] }
  // The latest session's bar was taken at 10:00, while it was still trading.
  const held = {
    async loadAll() { return { tables: { bars, shares: {} }, global: { answered: ['2026-12-14', '2026-12-15'], fetchedAt: '2026-12-15T02:00:00.000Z' } } },
    async putRecord() {},
    async setGlobal() {},
    async close() {},
  }
  const storage = { backend: { get: () => ({ kv: { open: async () => held } }) } }
  let clock = new Date('2026-12-15T03:00:00Z')
  const { handler } = mount(storage, { now: () => clock })
  const signal = new AbortController().signal

  const during = await handler('snapshot', null, signal, OWNER)
  assert.equal(during.value.source, 'local')
  assert.equal(during.value.intraday, true)
  assert.equal(during.value.needsUpdate, true)
  assert.equal(counter.calls, 0)

  // After the close the panel still asks, because the stored bar is not final.
  clock = new Date('2026-12-15T08:00:00Z')
  const after = await handler('snapshot', null, signal, OWNER)
  assert.equal(after.value.needsUpdate, true)

  // The fetch now takes the final bar, and the next open is answered without another one.
  const refreshed = await handler('refresh', null, signal, OWNER)
  assert.equal(refreshed.value.source, 'live')
  assert.equal(refreshed.value.intraday, false)
  assert.equal(refreshed.value.needsUpdate, false)
  const calls = counter.calls
  const settled = await handler('snapshot', null, signal, OWNER)
  assert.equal(settled.value.source, 'local')
  assert.equal(settled.value.intraday, false)
  assert.equal(settled.value.needsUpdate, false)
  assert.equal(counter.calls, calls)
})

test('the panel is answered locally and told when a fetch would add to it', async (t) => {
  const counter = { calls: 0 }
  const original = globalThis.fetch
  globalThis.fetch = liveFetch(counter)
  t.after(() => { globalThis.fetch = original })

  // A store that holds everything up to the session before the latest one.
  const codes = ['000300', '000688', '399006', '510300', '510310', '510330', '159919', '515330', '588000', '588080',
    '588060', '588050', '588090', '159915', '159952', '159977', '159948', '159957']
  const bars = {}
  for (const code of codes) bars[code] = { '2026-12-11': [4, 1], '2026-12-14': [4.07, 2] }
  const unit = {
    async loadAll() { return { tables: { bars, shares: {} }, global: { answered: ['2026-12-11', '2026-12-14'], fetchedAt: '2026-12-14T08:00:00.000Z' } } },
    async putRecord() {},
    async setGlobal() {},
    async close() {},
  }
  const storage = { backend: { get: () => ({ kv: { open: async () => unit } }) } }
  const { handler } = mount(storage, { now: () => new Date('2026-12-15T08:00:00Z') })
  const signal = new AbortController().signal

  const local = await handler('snapshot', null, signal, OWNER)
  assert.equal(local.value.source, 'local')
  assert.equal(local.value.latestDate, '2026-12-14')
  assert.equal(local.value.fetchedAt, '2026-12-14T08:00:00.000Z')
  // The latest session is missing, so the panel is told to fetch the difference.
  assert.equal(local.value.needsUpdate, true)
  assert.equal(counter.calls, 0)

  // The latest sessions overlap the stored bars, so only they are asked for; the one day the
  // share report has not answered for, and the Shenzhen reports, complete the fetch.
  const refreshed = await handler('refresh', null, signal, OWNER)
  assert.equal(refreshed.value.source, 'live')
  assert.equal(refreshed.value.latestDate, '2026-12-15')
  assert.equal(counter.calls, 11 + 7 + 1 + 6)

  const current = await handler('snapshot', null, signal, OWNER)
  assert.equal(current.value.source, 'local')
  assert.equal(current.value.needsUpdate, false)
  assert.equal(counter.calls, 11 + 7 + 1 + 6)
})

test('the fetched data persists through the storage hub when the profile mounts it', async (t) => {
  const original = globalThis.fetch
  globalThis.fetch = liveFetch({ calls: 0 })
  t.after(() => { globalThis.fetch = original })

  const writes = []
  let closed = false
  const unit = {
    async loadAll() { return { tables: { bars: { '510300': { '2026-12-11': [4, 1] } }, shares: { '2026-12-11': { '510300': 1 } } }, global: null } },
    async putRecord(table, key, value) { writes.push([table, key, value]) },
    async setGlobal(value) { writes.push(['global', null, value]) },
    async close() { closed = true },
  }
  const storage = {
    backend: {
      get(name) {
        assert.equal(name, 'json')
        return {
          kv: {
            async open(descriptor) {
              // The storage hub's unit names are lower-case letters, digits and underscores.
              assert.match(descriptor.name, /^[a-z][a-z0-9_]*$/)
              assert.deepEqual(descriptor, { name: 'ashare_index_data', version: 1, tables: ['bars', 'shares'], hasGlobal: true, layout: 'per-record' })
              return unit
            },
          },
        }
      },
    },
  }
  const { handler, dispose } = mount(storage)
  const result = await handler('snapshot', null, new AbortController().signal, OWNER)
  assert.equal(result.ok, true)
  // One record per security for bars (the stored day is kept and merged in), one per day for shares.
  const barKeys = writes.filter(write => write[0] === 'bars').map(write => write[1])
  assert.equal(barKeys.length, 18)
  assert.ok(barKeys.includes('510300') && barKeys.includes('399006') && barKeys.includes('159957'))
  assert.deepEqual(writes.find(write => write[0] === 'bars' && write[1] === '510300')[2]['2026-12-11'], [4, 1])
  assert.deepEqual(writes.filter(write => write[0] === 'shares').map(write => write[1]).sort(), ['2021-12-13', '2026-12-14', '2026-12-15'])
  assert.equal(writes.find(write => write[0] === 'shares' && write[1] === '2026-12-14')[2]['510300'], 59810887700)
  // The days the Shanghai report answered for are listed once, in the unit's global value.
  const last = writes.filter(write => write[0] === 'global').pop()
  assert.deepEqual(last[2].answered, ['2021-12-13', '2026-12-14', '2026-12-15'])
  assert.equal(typeof last[2].fetchedAt, 'string')
  await dispose()
  assert.equal(closed, true)
})

test('a configured directory receives the data instead of the storage hub', async (t) => {
  const original = globalThis.fetch
  globalThis.fetch = liveFetch({ calls: 0 })
  t.after(() => { globalThis.fetch = original })

  const dir = mkdtempSync(join(tmpdir(), 'ashare-index-'))
  const storage = { backend: { get() { throw new Error('the hub must not be asked') } } }
  const { handler, asked } = mount(storage, { localStore: { get: () => 'json' }, dataDir: { get: () => dir } })
  const result = await handler('snapshot', null, new AbortController().signal, OWNER)
  assert.equal(result.ok, true)
  assert.deepEqual(asked, [])
  // One file per security and one per trading day, in the chosen directory.
  assert.equal(readdirSync(join(dir, 'bars')).length, 18)
  assert.deepEqual(readdirSync(join(dir, 'shares')).sort(), ['2021-12-13.json', '2026-12-14.json', '2026-12-15.json'])
  const global = JSON.parse(readFileSync(join(dir, 'global.json'), 'utf8'))
  assert.equal(global.version, 1)
  assert.deepEqual(global.record.answered, ['2021-12-13', '2026-12-14', '2026-12-15'])
  assert.equal(typeof global.record.fetchedAt, 'string')
})

test('a directory that cannot be written falls back to memory', async (t) => {
  const original = globalThis.fetch
  globalThis.fetch = liveFetch({ calls: 0 })
  t.after(() => { globalThis.fetch = original })

  const dir = mkdtempSync(join(tmpdir(), 'ashare-index-'))
  chmodSync(dir, 0o500)
  t.after(() => { chmodSync(dir, 0o700) })
  const storage = { backend: { get() { throw new Error('the hub must not be asked') } } }
  const { handler } = mount(storage, { localStore: { get: () => 'json' }, dataDir: { get: () => dir } })
  const result = await handler('snapshot', null, new AbortController().signal, OWNER)
  // The data is fetched and shown; nothing could be written to the directory.
  assert.equal(result.ok, true)
  assert.equal(result.value.source, 'live')
  assert.deepEqual(readdirSync(dir), [])
})

test('only the owner reaches the channel, and only its two endpoints', async (t) => {
  const original = globalThis.fetch
  globalThis.fetch = liveFetch({ calls: 0 })
  t.after(() => { globalThis.fetch = original })

  const { handler } = mount()
  const signal = new AbortController().signal
  const forbidden = await handler('snapshot', null, signal, GUEST)
  assert.equal(forbidden.ok, false)
  assert.equal(forbidden.error.code, 'ashare-index/forbidden')

  const missing = await handler('delete', null, signal, OWNER)
  assert.equal(missing.ok, false)
  assert.equal(missing.error.code, 'ashare-index/not-found')
})

test('one index without data does not cost the others their live data', async (t) => {
  const original = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (url.includes('/dayk/000688?')) throw new Error('HTTP 503')
    return liveFetch({ calls: 0 })(url)
  }
  t.after(() => { globalThis.fetch = original })

  const { handler } = mount()
  const result = await handler('snapshot', null, new AbortController().signal, OWNER)
  assert.equal(result.ok, true)
  // One source failed, so the payload is marked as leaning on what is held.
  assert.equal(result.value.source, 'local')
  assert.equal(result.value.stale, true)
  assert.equal(result.value.error, null)
  assert.deepEqual(result.value.series.map(item => item.ok), [true, false, true])
  assert.equal(result.value.series[1].error, 'HTTP 503')
})

test('a failing live fetch falls back to the bundled snapshot, or reports the failure when there is none to read', async (t) => {
  const original = globalThis.fetch
  globalThis.fetch = async () => { throw new Error('getaddrinfo ENOTFOUND yunhq.sse.com.cn') }
  t.after(() => { globalThis.fetch = original })

  const file = new URL('../src/host/snapshot.json', import.meta.url)
  const stored = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null
  const readable = stored !== null && snapshotPayload(stored) !== null
  const { handler } = mount()
  const result = await handler('snapshot', null, new AbortController().signal, OWNER)
  if (readable) {
    assert.equal(result.ok, true)
    assert.equal(result.value.source, 'snapshot')
    assert.match(result.value.error, /ENOTFOUND/)
    assert.equal(result.value.fetchedAt, stored.generatedAt)
    assert.equal(result.value.series.length, stored.series.length)
    // The snapshot is cached: reopening the panel must not wait for the live sources again.
    const reopened = await handler('snapshot', null, new AbortController().signal, OWNER)
    assert.equal(reopened.value, result.value)
  } else {
    // A snapshot this version cannot read is never half-served; the caller sees why the fetch failed.
    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'ashare-index/request-failed')
    assert.match(result.error.message, /ENOTFOUND/)
  }
})

test('a failing update keeps the data already held and says it is stale', async (t) => {
  const counter = { calls: 0 }
  const original = globalThis.fetch
  globalThis.fetch = liveFetch(counter)
  t.after(() => { globalThis.fetch = original })

  const { handler } = mount(undefined, { now: () => new Date('2026-12-15T08:00:00Z') })
  const signal = new AbortController().signal
  const live = await handler('snapshot', null, signal, OWNER)
  globalThis.fetch = async () => { throw new Error('socket hang up') }
  const failed = await handler('refresh', null, signal, OWNER)
  assert.equal(failed.ok, true)
  // Every source is down, so the update is answered from what the store holds.
  assert.equal(failed.value.source, 'local')
  assert.equal(failed.value.stale, true)
  assert.equal(failed.value.error, null)
  assert.deepEqual(failed.value.series.map(item => item.days.length), live.value.series.map(item => item.days.length))
  assert.deepEqual(failed.value.series[0].days[2], live.value.series[0].days[2])
  // The panel is answered locally again, and a fetch that brought nothing new is not repeated at once.
  const cached = await handler('snapshot', null, signal, OWNER)
  assert.equal(cached.value.source, 'local')
  assert.equal(cached.value.needsUpdate, false)
})
