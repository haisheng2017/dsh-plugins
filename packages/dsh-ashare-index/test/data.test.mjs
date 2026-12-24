// Unit tests for the Host data module: node test/data.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildSeries,
  CONSTITUENTS_AS_OF,
  expectedSession,
  fetchLive,
  isIntraday,
  localPayload,
  latestDateOf,
  parseEastmoneyBars,
  parseSseBars,
  parseSseShares,
  parseSzseBars,
  parseSzseShares,
  shanghaiDate,
  shanghaiTime,
  snapshotPayload,
  storeIsProvisional,
  storeNeedsUpdate,
} from '../src/host/data.js'
import { createDataStore } from '../src/host/data-store.js'

const SSE_BARS = {
  kline: [
    [20261214, 4.07, 4.1, 4.057, 4.07, 877367553, 3576154632],
    [20261215, 4.05, 4.08, 4.048, 4.065, 896728134, 3645062991],
  ],
}
const SZSE_BARS = {
  data: {
    picupdata: [
      ['2026-12-14', '2.340', '2.340', '2.300', '2.345', '0.000', '0.00', 100, 1000],
      ['2026-12-15', '2.317', '2.346', '2.305', '2.355', '0.006', '0.26', 30765136, 7161045930],
    ],
  },
}
// The live feeds: the Shanghai calendar reaches back further than the Shenzhen exchange's own days.
const SSE_BARS_LONG = { kline: [[20211213, 4.0, 4.1, 3.9, 4.0, 1, 2], ...SSE_BARS.kline] }
// The long-history feed answers with days the Shenzhen exchange does not serve.
const EASTMONEY_BARS = { data: { klines: ['2021-12-13,1.000,1.100,1.200,0.900,100,1000', '2026-12-14,4.000,4.070,4.100,4.000,100,2000'] } }
const A_SHARES = 59810887700
const B_SHARES = 62747454900
const SHANGHAI_FUNDS = ['510300', '510310', '510330', '515330', '588000', '588080', '588060', '588050', '588090']
const sseShares = date => ({
  result: SHANGHAI_FUNDS.map((code, i) => ({ STAT_DATE: date, SEC_CODE: code, SEC_NAME: code, TOT_VOL: String(5981088.77 - i) })),
})
const SZSE_SHARES = [{
  data: [
    { size_date: '2026-12-15', fund_code: '159915', security_short_name: '创业板ETF易方达', current_size: '6,274,745.49' },
    { size_date: '2026-12-14', fund_code: '159915', security_short_name: '创业板ETF易方达', current_size: '6,202,745.49' },
  ],
}]

const INST = {
  id: 'hs300', indexCode: '000300', indexMarket: 1, indexName: '沪深300',
  etfs: [
    { code: '510300', market: 1, name: '沪深300ETF华泰柏瑞', sizeYi: 2431.3 },
    { code: '159919', market: 0, name: '沪深300ETF嘉实', sizeYi: 903.2 },
  ],
}
const partsOf = (second = {}, store = null) => ({
  indexBars: parseSseBars(SSE_BARS),
  etfBars: [parseSseBars(SSE_BARS), second.bars ?? parseSzseBars(SZSE_BARS)],
  store,
})
async function storeWith({ bars = {}, shares = {} } = {}) {
  const store = createDataStore(null)
  await store.ready()
  for (const [code, rows] of Object.entries(bars)) await store.putBars(code, rows)
  for (const [date, record] of Object.entries(shares)) await store.putShares(date, record)
  return store
}

test('parsers keep the fields the panel reads', () => {
  assert.deepEqual(parseSseBars(SSE_BARS), [
    { date: '2026-12-14', close: 4.07, amount: 3576154632 },
    { date: '2026-12-15', close: 4.065, amount: 3645062991 },
  ])
  assert.deepEqual(parseSzseBars(SZSE_BARS), [
    { date: '2026-12-14', close: 2.34, amount: 1000 },
    { date: '2026-12-15', close: 2.346, amount: 7161045930 },
  ])
  assert.deepEqual(parseEastmoneyBars(EASTMONEY_BARS), [
    { date: '2021-12-13', close: 1.1, amount: 1000 },
    { date: '2026-12-14', close: 4.07, amount: 2000 },
  ])
  const day = parseSseShares(sseShares('2026-12-14'))
  assert.equal(day.date, '2026-12-14')
  assert.equal(day.shares.get('510300'), A_SHARES)
  assert.equal(day.shares.get('510310'), 59810877700)
  assert.deepEqual(parseSzseShares(SZSE_SHARES), [
    { date: '2026-12-15', shares: B_SHARES },
    { date: '2026-12-14', shares: 62027454900 },
  ])
})

test('parsers reject empty bodies', () => {
  assert.throws(() => parseSseBars({ kline: [] }))
  assert.throws(() => parseSzseBars({ data: null }))
  assert.throws(() => parseEastmoneyBars({ data: { klines: [] } }))
  assert.throws(() => parseEastmoneyBars({ data: { klines: ['2026-12-14,1,'] } }))
  assert.throws(() => parseSseShares({ result: [] }))
  assert.throws(() => parseSseShares({ result: [{ STAT_DATE: '2026-12-14', SEC_CODE: '510300', TOT_VOL: '-' }] }))
  assert.throws(() => parseSzseShares([{ data: [] }]))
  assert.throws(() => parseSzseShares([{ data: [{ size_date: '2026-12-14', current_size: '-' }] }]))
})

test('buildSeries aggregates turnover, mean price and the shares of each day', async () => {
  const store = await storeWith({
    shares: {
      '2026-12-14': { '510300': A_SHARES, '159919': 60000000000 },
      '2026-12-15': { '510300': A_SHARES + 1e8, '159919': B_SHARES },
    },
  })
  const series = buildSeries(INST, partsOf({}, store))
  assert.equal(series.ok, true)
  assert.deepEqual(series.warnings, [])
  assert.deepEqual(series.etfs, [
    { code: '510300', name: '沪深300ETF华泰柏瑞', shares: A_SHARES + 1e8, sharesDate: '2026-12-15' },
    { code: '159919', name: '沪深300ETF嘉实', shares: B_SHARES, sharesDate: '2026-12-15' },
  ])
  assert.deepEqual(series.days[1], {
    date: '2026-12-15',
    close: 4.065,
    changePct: (4.065 / 4.07 - 1) * 100,
    amount: 3645062991 + 7161045930,
    amountCount: 2,
    avgPrice: (4.065 + 2.346) / 2,
    priceCount: 2,
    totalShares: A_SHARES + 1e8 + B_SHARES,
    sharesCount: 2,
  })
  // The first bar of a window has no earlier close to compare with.
  assert.equal(series.days[0].changePct, null)
  assert.equal(series.days[0].totalShares, A_SHARES + 60000000000)
})

test('a day the store does not hold has no share figure, and the latest one still counts', async () => {
  const store = await storeWith({ shares: { '2026-12-14': { '510300': A_SHARES } } })
  const series = buildSeries(INST, partsOf({}, store))
  // 159919 is never in the store, so it is named as missing.
  assert.deepEqual(series.warnings, [{ part: 'shares', count: 1 }])
  assert.equal(series.etfs[1].shares, null)
  assert.equal(series.etfs[1].sharesDate, null)
  assert.deepEqual(series.days.map(day => [day.totalShares, day.sharesCount]), [[A_SHARES, 1], [null, 0]])
  assert.equal(series.etfs[0].sharesDate, '2026-12-14')
})

test('buildSeries counts the ETFs each figure covers and says what is missing', async () => {
  const store = await storeWith({ shares: { '2026-12-15': { '510300': A_SHARES } } })
  const series = buildSeries(INST, partsOf({ bars: [] }, store))
  assert.equal(series.ok, true)
  assert.deepEqual(series.warnings, [{ part: 'bars', count: 1 }, { part: 'shares', count: 1 }])
  assert.deepEqual(series.days[1], {
    date: '2026-12-15',
    close: 4.065,
    changePct: (4.065 / 4.07 - 1) * 100,
    amount: 3645062991,
    amountCount: 1,
    avgPrice: 4.065,
    priceCount: 1,
    totalShares: A_SHARES,
    sharesCount: 1,
  })
})

test('buildSeries reports an index without bars', () => {
  const series = buildSeries(INST, { indexBars: [], indexError: 'HTTP 500', etfBars: [], store: null })
  assert.equal(series.ok, false)
  assert.equal(series.error, 'HTTP 500')
  assert.deepEqual(series.days, [])
  assert.equal(series.etfs.length, 2)
  assert.equal(buildSeries(INST, { indexBars: [], etfBars: [], store: null }).error, 'no index data')
})

/** A source's answer, as the Host's fetch returns it. */
const reply = (value) => new Response(JSON.stringify(value))

function fakeFetch(counter, fail = () => false) {
  return async (url) => {
    counter.calls += 1
    if (fail(url)) throw new Error('HTTP 503')
    // A request for the latest sessions is answered with the latest sessions.
    if (url.includes('yunhq.sse.com.cn')) return reply(url.includes('begin=-14') ? SSE_BARS : SSE_BARS_LONG)
    if (url.includes('ssjjhq/getHistoryData')) return reply(SZSE_BARS)
    if (url.includes('push2his.eastmoney.com')) return reply(EASTMONEY_BARS)
    if (url.includes('query.sse.com.cn')) return reply(sseShares(new URL(url).searchParams.get('STAT_DATE')))
    if (url.includes('CATALOGID=fund_jjgm')) return reply(SZSE_SHARES)
    throw new Error(`unexpected url ${url}`)
  }
}

test('fetchLive merges the sources into the store, and a second run asks only for what is new', async () => {
  const counter = { calls: 0 }
  const urls = []
  const base = fakeFetch(counter, url => url.includes('CATALOGID=fund_jjgm') && url.includes('txtDm=159957'))
  const store = createDataStore(null)
  const live = await fetchLive({ fetchImpl: async (url) => { urls.push(url); return base(url) }, store })
  assert.deepEqual(live.series.map(item => item.id), ['hs300', 'star50', 'chinext'])
  assert.deepEqual(live.series.map(item => item.ok), [true, true, true])
  assert.equal(live.version, 6)
  assert.equal(live.latestDate, '2026-12-15')
  // 159957's share report failed; the other four Shenzhen funds are in the store.
  assert.deepEqual(live.series[2].warnings, [{ part: 'shares', count: 1 }])
  assert.deepEqual(live.series[0].warnings, [])
  // Bars for three indices and fifteen ETFs; one long-history request for each Shenzhen-listed
  // security, which the exchange's own feed does not reach back far enough; one Shanghai share
  // request per trading day; one Shenzhen share request per fund.
  assert.equal(counter.calls, 3 + 15 + 7 + 3 + 6)
  assert.equal(urls.filter(url => url.includes('push2his.eastmoney.com')).length, 7)
  // The Shenzhen exchange answers only its recent days, so the long-history feed supplies the older ones.
  assert.deepEqual(store.bars('159915').map(bar => bar.date), ['2021-12-13', '2026-12-14', '2026-12-15'])
  // Where both feeds have a day, the exchange's own figure wins.
  assert.equal(store.bars('159915')[1].amount, 1000)
  assert.equal(store.bars('159915')[0].amount, 1000)
  assert.equal(store.bars('510300').length, 3)
  assert.equal(live.series[2].days[0].date, '2021-12-13')
  assert.equal(live.series[2].days[0].amountCount, 5)
  assert.equal(live.series[0].etfs[0].shares, A_SHARES)
  assert.equal(live.series[0].etfs[3].shares, B_SHARES)
  assert.equal(live.series[0].days[1].sharesCount, 5)
  assert.deepEqual(store.shares('2026-12-14')['159915'], 62027454900)
  // One Shenzhen share report failed, so the payload says it leans on what the store holds.
  assert.equal(live.stale, true)

  // A second run with the same store asks for nothing it already holds, apart from the recent window.
  const before = counter.calls
  await fetchLive({ fetchImpl: base, store })
  assert.equal(counter.calls - before, 3 + 15 + 0 + 0 + 6)
})

test('the share history is filled newest first, a bounded number of days per update', async () => {
  const counter = { calls: 0 }
  const store = createDataStore(null)
  await fetchLive({ fetchImpl: fakeFetch(counter), store, backfill: 1 })
  // The three trading days of the window, newest first: only the newest is asked for.
  assert.deepEqual(Object.keys(store.shares('2026-12-15') ?? {}).length > 0, true)
  assert.equal(store.shares('2026-12-14')['510300'], undefined)
  assert.equal(store.shares('2026-12-14')['159915'], 62027454900)
})

test('a day the exchange has not published yet is not a failure', async () => {
  const store = createDataStore(null)
  const base = fakeFetch({ calls: 0 })
  const live = await fetchLive({
    fetchImpl: async (url) => {
      // Today, before the exchange publishes shares, it answers empty.
      if (url.includes('query.sse.com.cn') && url.includes('STAT_DATE=2026-12-15')) return reply({ result: [] })
      return base(url)
    },
    store,
  })
  assert.equal(live.stale, false)
  // Only the Shenzhen fund of hs300 has a figure on that day; no Shanghai fund does.
  assert.equal(store.shares('2026-12-15')['510300'], undefined)
  assert.equal(live.series[0].days[2].sharesCount, 1)
})

test('a source that fails leaves the store in place and marks the payload stale', async () => {
  // First run: everything is fetched and kept.
  const store = createDataStore(null)
  await fetchLive({ fetchImpl: fakeFetch({ calls: 0 }), store })
  // Second run: the Shanghai bars and one Shenzhen share report are down.
  const live = await fetchLive({
    fetchImpl: fakeFetch({ calls: 0 }, url => url.includes('yunhq.sse.com.cn') || url.includes('txtDm=159919')),
    store,
  })
  assert.equal(live.stale, true)
  assert.deepEqual(live.series.map(item => item.ok), [true, true, true])
  assert.equal(live.series[0].days.length, 3)
  assert.equal(live.series[0].days[2].amountCount, 5)
  assert.equal(live.series[0].etfs[3].shares, B_SHARES)
})

test('the long-history feed is optional', async () => {
  const store = createDataStore(null)
  const live = await fetchLive({ fetchImpl: fakeFetch({ calls: 0 }, url => url.includes('push2his.eastmoney.com')), store })
  // The days shown are all live; only older ones are missing, which the panel reports as a hint.
  assert.equal(live.stale, false)
  // Only the Shenzhen exchange's own days are there.
  assert.equal(live.series[2].days[0].date, '2026-12-14')
  assert.equal(store.bars('159915').length, 2)
})

test('fetchLive reports an instrument whose index fails and the store is empty', async () => {
  const live = await fetchLive({
    fetchImpl: fakeFetch({ calls: 0 }, url => url.includes('/dayk/000688?') || url.includes('code=399006')),
  })
  assert.equal(live.series[1].ok, false)
  assert.equal(live.series[2].ok, false)
  assert.equal(live.series[1].error, 'HTTP 503')
  assert.equal(live.stale, true)
  assert.equal(latestDateOf(live.series), '2026-12-15')
})

const ALL_CODES = ['000300', '000688', '399006', '510300', '510310', '510330', '159919', '515330', '588000', '588080',
  '588060', '588050', '588090', '159915', '159952', '159977', '159948', '159957']

test('the latest session the store should hold', () => {
  // Wednesday 16:00 in Shanghai: today. Before the open: the day before.
  assert.equal(expectedSession(new Date('2026-12-16T08:00:00Z')), '2026-12-16')
  assert.equal(expectedSession(new Date('2026-12-16T01:00:00Z')), '2026-12-15')
  // Saturday and Sunday fall back to Friday, and so does Monday before the open.
  assert.equal(expectedSession(new Date('2026-12-19T08:00:00Z')), '2026-12-18')
  assert.equal(expectedSession(new Date('2026-12-20T08:00:00Z')), '2026-12-18')
  assert.equal(expectedSession(new Date('2026-12-21T01:00:00Z')), '2026-12-18')
})

test('what a fetch would add to the store', async () => {
  const now = new Date('2026-12-15T08:00:00Z')
  const store = createDataStore(null)
  await store.ready()
  assert.equal(storeNeedsUpdate(store, now), 'bars')
  for (const code of ALL_CODES) await store.putBars(code, [{ date: '2026-12-11', close: 1, amount: 1 }, { date: '2026-12-14', close: 1, amount: 1 }])
  assert.equal(storeNeedsUpdate(store, now), 'bars')
  for (const code of ALL_CODES) await store.putBars(code, [{ date: '2026-12-15', close: 1, amount: 1 }])
  assert.equal(storeNeedsUpdate(store, now), 'shares')
  for (const date of ['2026-12-11', '2026-12-14']) await store.putShares(date, {}, { answered: true })
  // The latest session's shares are published a day later, so their absence is not a gap.
  await store.setFetchedAt('2026-12-15T07:30:00.000Z')
  assert.equal(storeNeedsUpdate(store, now), null)
  // The latest session was fetched before it ended, so its bar is not final yet.
  await store.setFetchedAt('2026-12-15T07:29:00.000Z')
  assert.equal(storeIsProvisional(store), true)
  assert.equal(storeNeedsUpdate(store, now), 'intraday')
  // A fetch after the session ends settles it.
  await store.setFetchedAt('2026-12-15T07:30:00.000Z')
  assert.equal(storeIsProvisional(store), false)
  assert.equal(storeNeedsUpdate(store, now), null)
  // An earlier day without an answer is a gap.
  const partial = createDataStore(null)
  await partial.ready()
  for (const code of ALL_CODES) {
    await partial.putBars(code, [{ date: '2026-12-11', close: 1, amount: 1 }, { date: '2026-12-14', close: 1, amount: 1 }, { date: '2026-12-15', close: 1, amount: 1 }])
  }
  await partial.putShares('2026-12-15', {}, { answered: true })
  await partial.setFetchedAt('2026-12-15T07:30:00.000Z')
  assert.equal(storeNeedsUpdate(partial, now), 'shares')
})

test('an answer larger than the cap is refused', async () => {
  const base = fakeFetch({ calls: 0 })
  const live = await fetchLive({
    fetchImpl: async (url) => (url.includes('yunhq.sse.com.cn') ? new Response('{"kline":' + ' '.repeat(9 * 1024 * 1024) + '}') : base(url)),
  })
  // The two Shanghai indices were refused; the Shenzhen one came from another host.
  assert.deepEqual(live.series.map(item => item.ok), [false, false, true])
  assert.match(live.series[0].error, /too large/)
  assert.equal(live.stale, true)
})

test('the local payload is built from the store alone', async () => {
  const store = await storeWith({ bars: { '000300': [{ date: '2026-12-14', close: 4.07, amount: 100 }] }, shares: { '2026-12-14': { '510300': A_SHARES } } })
  await store.setFetchedAt('2026-12-14T08:00:00.000Z')
  const payload = localPayload(store, new Date('2026-12-15T08:00:00Z'))
  assert.equal(payload.version, 6)
  assert.equal(payload.fetchedAt, '2026-12-14T08:00:00.000Z')
  assert.equal(payload.latestDate, '2026-12-14')
  assert.equal(payload.intraday, false)
  assert.equal(payload.stale, false)
  assert.deepEqual(payload.series.map(item => item.ok), [true, false, false])
  assert.equal(payload.series[0].days.length, 1)
  assert.equal(payload.series[0].days[0].totalShares, A_SHARES)
})

test('a store that has fallen behind gets the whole window', async () => {
  const store = createDataStore(null)
  await store.ready()
  await store.putBars('510300', [{ date: '2026-12-11', close: 4, amount: 1 }])
  await store.putBars('510310', [{ date: '2026-12-15', close: 4, amount: 1 }])
  const urls = []
  const base = fakeFetch({ calls: 0 })
  await fetchLive({ fetchImpl: async (url) => { urls.push(url); return base(url) }, store })
  // The latest sessions start after the stored bar, so the gap is noticed and the whole window is
  // asked for; a security that is current is asked only for the latest sessions.
  assert.ok(urls.some(url => url.includes('/dayk/510300?') && url.includes('begin=-1252')))
  assert.ok(urls.some(url => url.includes('/dayk/510310?') && url.includes('begin=-14')))
  // The whole window, merged with the bar the store already held.
  assert.deepEqual(store.bars('510300').map(bar => bar.date), ['2021-12-13', '2026-12-11', '2026-12-14', '2026-12-15'])
})

test('Shanghai clock helpers', () => {
  const at = new Date('2026-12-15T06:16:17Z')
  assert.equal(shanghaiDate(at), '2026-12-15')
  assert.equal(shanghaiTime(at), '14:16')
  assert.equal(isIntraday('2026-12-15', at), true)
  // After 15:00 the STAR and ChiNext boards still trade at the closing price until 15:30.
  assert.equal(isIntraday('2026-12-15', new Date('2026-12-15T07:10:00Z')), true)
  assert.equal(isIntraday('2026-12-15', new Date('2026-12-15T07:30:00Z')), false)
  assert.equal(isIntraday('2026-12-14', at), false)
  assert.equal(isIntraday(null, at), false)
})

test('a stored snapshot reads like a live payload', () => {
  const item = {
    ok: true,
    etfs: [{ code: '510300', shares: 1, sharesDate: '2026-12-14' }],
    days: [{ date: '2026-12-15', amount: 1, avgPrice: 2, totalShares: 3 }],
  }
  const payload = snapshotPayload({ generatedAt: '2026-12-15T07:30:00.000Z', series: [item] })
  assert.equal(payload.fetchedAt, '2026-12-15T07:30:00.000Z')
  assert.equal(payload.latestDate, '2026-12-15')
  assert.equal(payload.intraday, false)
  // A snapshot taken before the close holds an unfinished session.
  assert.equal(snapshotPayload({ generatedAt: '2026-12-15T06:30:00.000Z', series: [item] }).intraday, true)
  assert.equal(payload.stale, false)
  assert.equal(payload.version, 6)
  assert.equal(payload.constituentsAsOf, CONSTITUENTS_AS_OF)
  assert.equal(payload.series[0], item)
  // Snapshots of earlier versions are refused rather than half-read.
  assert.equal(snapshotPayload({ generatedAt: 'x', series: [{ ok: true, etfs: [{ code: '510300' }], days: [{ date: '2026-12-15', parts: [[1]] }] }] }), null)
  assert.equal(snapshotPayload({ generatedAt: 'x', series: [{ ok: true, etfs: [{ code: '510300' }], days: [{ date: '2026-12-15', amount: 1, avgPrice: 2, totalSize: 3 }] }] }), null)
  assert.equal(snapshotPayload(null), null)
})
