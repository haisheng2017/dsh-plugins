/**
 * Data access for the A-share broad-based index panel.
 *
 * Every figure comes from a public source that needs no account or key:
 *   - Shanghai Stock Exchange: index and ETF daily bars, and every ETF's shares for one trading day
 *   - Shenzhen Stock Exchange: index and ETF daily bars, and one ETF's shares for recent days
 *   - Eastmoney: older daily bars of Shenzhen-listed securities, which the Shenzhen exchange
 *     serves only for its most recent days
 *
 * Each index is measured through the five largest public ETFs that track it, and the panel shows
 * aggregates only: the summed turnover, the mean of their closing prices, and the summed shares
 * of each trading day. The five are fixed in INSTRUMENTS so that day-to-day sums stay comparable;
 * `tools/refresh-constituents.mjs` re-ranks them when the market changes.
 *
 * What was fetched is kept in a store (`data-store.js`): a trading day is asked of a source once,
 * the short windows the exchanges serve grow into a history, and the panel keeps working from
 * what it holds when a source is down. Fetched data is merged into the store by date.
 *
 * The module is plain ESM so that the Host plugin, the snapshot tool and the tests share it.
 */
import { createDataStore, mergeBars } from './data-store.js'

/** Authenticated Connection RPC channel the panel talks to. */
export const CHANNEL = '/ashare-index'

/** Trading days kept per instrument: about five years. */
export const DEFAULT_DAYS = 1250

/**
 * Share days the Shanghai exchange is asked for in one update. Its report is one request per
 * trading day, so a long history is filled newest first, this many days per update.
 */
export const SHARE_BACKFILL = 130

/**
 * Bars asked of the Shanghai exchange for a security the store already holds: only the latest
 * sessions, which is all a store that was current yesterday lacks. A store that has fallen
 * further behind is noticed by the gap and gets the whole window.
 */
const TAIL_BARS = 12

/** The day the five ETFs of each index were selected by size. */
export const CONSTITUENTS_AS_OF = '2026-12-15'

/**
 * The three broad-based indices and the five largest ETFs tracking each one.
 * `market` is the exchange: 1 for Shanghai, 0 for Shenzhen.
 */
export const INSTRUMENTS = [
  {
    id: 'hs300', indexCode: '000300', indexMarket: 1, indexName: '沪深300',
    etfs: [
      { code: '510300', market: 1, name: '沪深300ETF华泰柏瑞', sizeYi: 2431.3 },
      { code: '510310', market: 1, name: '沪深300ETF易方达', sizeYi: 1326.9 },
      { code: '510330', market: 1, name: '沪深300ETF华夏', sizeYi: 996.0 },
      { code: '159919', market: 0, name: '沪深300ETF嘉实', sizeYi: 903.2 },
      { code: '515330', market: 1, name: '沪深300ETF天弘', sizeYi: 117.7 },
    ],
  },
  {
    id: 'star50', indexCode: '000688', indexMarket: 1, indexName: '科创50',
    etfs: [
      { code: '588000', market: 1, name: '科创50ETF华夏', sizeYi: 1504.1 },
      { code: '588080', market: 1, name: '科创50ETF易方达', sizeYi: 932.1 },
      { code: '588060', market: 1, name: '科创50ETF广发', sizeYi: 96.3 },
      { code: '588050', market: 1, name: '科创50ETF工银', sizeYi: 93.9 },
      { code: '588090', market: 1, name: '科创50ETF华泰柏瑞', sizeYi: 38.2 },
    ],
  },
  {
    id: 'chinext', indexCode: '399006', indexMarket: 0, indexName: '创业板指',
    etfs: [
      { code: '159915', market: 0, name: '创业板ETF易方达', sizeYi: 1472.1 },
      { code: '159952', market: 0, name: '创业板ETF广发', sizeYi: 240.6 },
      { code: '159977', market: 0, name: '创业板ETF天弘', sizeYi: 84.0 },
      { code: '159948', market: 0, name: '创业板ETF南方', sizeYi: 44.1 },
      { code: '159957', market: 0, name: '创业板ETF华夏', sizeYi: 32.2 },
    ],
  },
]

/** Requests in flight at once; the sources are public endpoints, so the load stays modest. */
const CONCURRENCY = 4
/** The largest answer read from a source; the biggest legitimate one is a few hundred kilobytes. */
const MAX_RESPONSE_BYTES = 8 * 1024 * 1024

const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const SSE_BARS = 'https://yunhq.sse.com.cn:32042/v1/sh1/dayk'
const SSE_SHARES = 'https://query.sse.com.cn/commonQuery.do'
const SZSE_BARS = 'https://www.szse.cn/api/market/ssjjhq/getHistoryData'
const SZSE_SHARES = 'https://www.szse.cn/api/report/ShowReport/data'
const EASTMONEY_BARS = 'https://push2his.eastmoney.com/api/qt/stock/kline/get'
const SSE_REFERER = 'https://www.sse.com.cn/'
const SZSE_REFERER = 'https://www.szse.cn/'
const EASTMONEY_REFERER = 'https://quote.eastmoney.com/'
const SHANGHAI = 'Asia/Shanghai'
/**
 * The A-share cash market's continuous trading ends at 15:00, but the STAR and ChiNext boards
 * then trade at the closing price until 15:30, and that turnover belongs to the day. A day's
 * figures are final only after 15:30.
 */
const SESSION_END = '15:30'
/** The exchanges report a fund's shares in units of 10,000. */
const SHARES_UNIT = 1e4

/**
 * The latest `count` daily bars of one Shanghai-listed index or ETF; one extra bar gives the
 * first day's change.
 */
function sseBarsUrl(code, count) {
  const query = new URLSearchParams({ select: 'date,open,high,low,close,volume,amount', begin: String(-(count + 2)), end: '-1' })
  return `${SSE_BARS}/${code}?${query}`
}

/** Daily bars of one Shenzhen-listed index or ETF; the endpoint answers with its whole recent window. */
function szseBarsUrl(code) {
  const query = new URLSearchParams({ random: String(Math.random()), cycleType: '32', marketId: '1', code })
  return `${SZSE_BARS}?${query}`
}

/** Older daily bars of one Shenzhen-listed index or ETF, back to `days` trading days. */
function eastmoneyBarsUrl(code, days) {
  const query = new URLSearchParams({
    secid: `0.${code}`,
    fields1: 'f1,f2,f3,f4,f5,f6',
    fields2: 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61',
    klt: '101',
    fqt: '0',
    end: '20500101',
    lmt: String(days + 50),
  })
  return `${EASTMONEY_BARS}?${query}`
}

/** Shares of every Shanghai-listed ETF on one trading day. */
function sseSharesUrl(date) {
  const query = new URLSearchParams({
    isPagination: 'true',
    'pageHelp.pageSize': '1000',
    'pageHelp.pageNo': '1',
    'pageHelp.beginPage': '1',
    'pageHelp.cacheSize': '1',
    'pageHelp.endPage': '1',
    sqlId: 'COMMON_SSE_ZQPZ_ETFZL_XXPL_ETFGM_SEARCH_L',
    STAT_DATE: date,
  })
  return `${SSE_SHARES}?${query}`
}

/** Shares of one Shenzhen-listed fund on its recent trading days, newest first. */
function szseSharesUrl(code) {
  const query = new URLSearchParams({
    SHOWTYPE: 'JSON', CATALOGID: 'fund_jjgm', TABKEY: 'tab1', loading: 'first', txtDm: code, random: String(Math.random()),
  })
  return `${SZSE_SHARES}?${query}`
}

/** Number or null; the endpoints answer with decimal strings, some with thousands separators. */
function num(value) {
  if (value === null || value === undefined || value === '' || value === '-') return null
  const parsed = Number(String(value).replace(/,/g, ''))
  return Number.isFinite(parsed) ? parsed : null
}

/** `YYYY-MM-DD` from that form (with or without a time), or from a compact `YYYYMMDD`; null for anything else. */
function isoDate(value) {
  const raw = String(value)
  const text = raw.slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  if (/^\d{8}$/.test(raw)) return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
  return null
}

function messageOf(error) {
  if (error instanceof Error) return error.message
  return String(error)
}

/** The body as text, giving up once it is larger than the cap. */
async function readCapped(response, controller) {
  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_RESPONSE_BYTES) throw new Error('response too large')
  if (response.body === null) return ''
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.byteLength
    if (size > MAX_RESPONSE_BYTES) {
      controller.abort(new Error('response too large'))
      throw new Error('response too large')
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/**
 * One JSON GET with its own deadline, cancelled together with the caller's signal.
 * A redirect is refused and the answer is read only up to a size cap: an answer that is not
 * the one asked for, or one that never ends, must not become the panel's data or its memory.
 */
async function fetchJson(fetchImpl, url, options) {
  // A cancelled update stops here, so nothing is fetched or written after the caller gave up.
  options.signal?.throwIfAborted()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new Error('request timed out')), options.timeoutMs)
  const cancel = () => controller.abort(options.signal.reason)
  options.signal?.addEventListener('abort', cancel, { once: true })
  try {
    const headers = { 'User-Agent': USER_AGENT, Accept: 'application/json, text/plain, */*' }
    if (options.referer !== undefined) headers.Referer = options.referer
    const response = await fetchImpl(url, { headers, signal: controller.signal, redirect: 'error' })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return JSON.parse(await readCapped(response, controller))
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', cancel)
  }
}

/** Run tasks with a bounded number in flight; each result is a settled promise. */
async function pool(tasks, limit) {
  const results = new Array(tasks.length)
  let next = 0
  const worker = async () => {
    while (next < tasks.length) {
      const index = next
      next += 1
      try {
        results[index] = { status: 'fulfilled', value: await tasks[index]() }
      } catch (reason) {
        results[index] = { status: 'rejected', reason }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker))
  return results
}

/**
 * Daily bars of the Shanghai exchange feed: date, close and turnover in yuan.
 * Each row is `[date, open, high, low, close, volume, amount]`.
 */
export function parseSseBars(json) {
  const rows = json?.kline
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('empty bar response')
  const bars = rows.map(row => ({ date: isoDate(row[0]), close: num(row[4]), amount: num(row[6]) }))
    .filter(row => row.date !== null && row.close !== null)
  if (bars.length === 0) throw new Error('unreadable bar response')
  return bars
}

/**
 * Daily bars of the Shenzhen exchange feed: date, close and turnover in yuan.
 * Each row is `[date, open, close, low, high, change, change%, volume, amount]`.
 */
export function parseSzseBars(json) {
  const rows = json?.data?.picupdata
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('empty bar response')
  const bars = rows.map(row => ({ date: isoDate(row[0]), close: num(row[2]), amount: num(row[8]) }))
    .filter(row => row.date !== null && row.close !== null)
  if (bars.length === 0) throw new Error('unreadable bar response')
  return bars
}

/**
 * Daily bars of the long-history feed: date, close and turnover in yuan.
 * Each row is a comma-separated line: date, open, close, high, low, volume, amount, ...
 */
export function parseEastmoneyBars(json) {
  const rows = json?.data?.klines
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('empty bar response')
  const bars = rows.map((row) => {
    const fields = String(row).split(',')
    return { date: isoDate(fields[0]), close: num(fields[2]), amount: num(fields[6]) }
  }).filter(row => row.date !== null && row.close !== null)
  if (bars.length === 0) throw new Error('unreadable bar response')
  return bars
}

/**
 * Shares of every Shanghai-listed ETF on one trading day.
 * A day the exchange has not published yet answers with its latest day, so the date comes from
 * the rows, not from the request.
 */
export function parseSseShares(json) {
  const rows = json?.result
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('empty share response')
  const shares = new Map()
  let date = null
  for (const row of rows) {
    const value = num(row.TOT_VOL)
    const rowDate = isoDate(row.STAT_DATE)
    if (typeof row.SEC_CODE !== 'string' || value === null || rowDate === null) continue
    shares.set(row.SEC_CODE, Math.round(value * SHARES_UNIT))
    if (date === null || rowDate > date) date = rowDate
  }
  if (shares.size === 0 || date === null) throw new Error('unreadable share response')
  return { date, shares }
}

/** Shares of one Shenzhen-listed fund on its recent trading days, newest first. */
export function parseSzseShares(json) {
  const rows = (Array.isArray(json) ? json[0] : json)?.data
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('empty share response')
  const out = []
  for (const row of rows) {
    const value = num(row.current_size)
    const date = isoDate(row.size_date)
    if (value === null || date === null) continue
    out.push({ date, shares: Math.round(value * SHARES_UNIT) })
  }
  if (out.length === 0) throw new Error('unreadable share response')
  return out
}

/** `YYYY-MM-DD` of an instant in Shanghai time. */
export function shanghaiDate(at) {
  return at.toLocaleDateString('en-CA', { timeZone: SHANGHAI })
}

/** `HH:MM` of an instant in Shanghai time. */
export function shanghaiTime(at) {
  return at.toLocaleTimeString('en-GB', { timeZone: SHANGHAI, hour: '2-digit', minute: '2-digit', hour12: false })
}

/** Percentage change from the previous bar's close; the first bar has none. */
function withChange(bars) {
  return bars.map((bar, i) => ({
    ...bar,
    changePct: i === 0 ? null : (bar.close / bars[i - 1].close - 1) * 100,
  }))
}

function toMap(bars, key) {
  const map = new Map()
  for (const bar of bars) if (typeof bar[key] === 'number') map.set(bar.date, bar[key])
  return map
}

/** The latest day of the window on which the store holds the fund's shares, or null. */
function latestShares(code, axis, store) {
  for (let i = axis.length - 1; i >= 0; i--) {
    const record = store.shares(axis[i].date)
    const value = record === null ? undefined : record[code]
    if (typeof value === 'number') return { date: axis[i].date, shares: value }
  }
  return null
}

/**
 * Join the sources onto the index's trading days.
 *
 * The panel shows aggregates only, so a day holds the index close and change, the summed turnover
 * of the five ETFs, the mean of their closes, and the sum of their shares on that day. Each figure
 * carries how many of the five ETFs it covers.
 *
 * @param inst one INSTRUMENTS entry
 * @param parts `{ indexBars, indexError, etfBars: [bars per ETF], store }`
 * @param days how many trading days to keep
 */
export function buildSeries(inst, parts, days = DEFAULT_DAYS) {
  const base = {
    id: inst.id,
    indexCode: inst.indexCode,
    indexName: inst.indexName,
    etfs: inst.etfs.map(etf => ({ code: etf.code, name: etf.name })),
  }
  const indexBars = Array.isArray(parts.indexBars) ? parts.indexBars : []
  const axis = withChange(indexBars).slice(-days)
  if (axis.length === 0) {
    return { ...base, ok: false, error: parts.indexError ?? 'no index data', warnings: [], days: [] }
  }
  const store = parts.store
  const sources = inst.etfs.map((etf, i) => {
    const bars = Array.isArray(parts.etfBars[i]) ? parts.etfBars[i] : []
    return { amount: toMap(bars, 'amount'), close: toMap(bars, 'close') }
  })
  const etfs = inst.etfs.map((etf, i) => {
    const found = latestShares(etf.code, axis, store)
    return {
      code: etf.code,
      name: etf.name,
      shares: found === null ? null : found.shares,
      sharesDate: found === null ? null : found.date,
    }
  })
  // One warning per kind of source, with the number of ETFs it is missing for.
  const warnings = []
  const missingBars = sources.filter(source => source.amount.size === 0).length
  const missingShares = etfs.filter(etf => etf.shares === null).length
  if (missingBars > 0) warnings.push({ part: 'bars', count: missingBars })
  if (missingShares > 0) warnings.push({ part: 'shares', count: missingShares })

  const rows = axis.map((row) => {
    let amount = null
    let amountCount = 0
    let priceSum = 0
    let priceCount = 0
    let totalShares = null
    let sharesCount = 0
    const record = store.shares(row.date)
    sources.forEach((source, i) => {
      const turnover = source.amount.get(row.date) ?? null
      if (turnover !== null) { amount = amount === null ? turnover : amount + turnover; amountCount += 1 }
      const close = source.close.get(row.date) ?? null
      if (close !== null) { priceSum += close; priceCount += 1 }
      const shares = record === null ? undefined : record[inst.etfs[i].code]
      if (typeof shares === 'number') { totalShares = totalShares === null ? shares : totalShares + shares; sharesCount += 1 }
    })
    return {
      date: row.date,
      close: row.close,
      changePct: row.changePct,
      amount,
      amountCount,
      avgPrice: priceCount > 0 ? priceSum / priceCount : null,
      priceCount,
      totalShares,
      sharesCount,
    }
  })
  return { ...base, ok: true, error: null, warnings, etfs, days: rows }
}

/** Latest trading day across the series that loaded. */
export function latestDateOf(series) {
  let latest = null
  for (const item of series) {
    if (!item.ok || item.days.length === 0) continue
    const date = item.days[item.days.length - 1].date
    if (latest === null || date > latest) latest = date
  }
  return latest
}

/**
 * The latest session whose bars should exist: today once it has opened, otherwise the last
 * weekday before it. Holidays are not known here; a fetch that finds nothing new settles it.
 */
export function expectedSession(now = new Date()) {
  let day = new Date(`${shanghaiDate(now)}T00:00:00Z`)
  if (shanghaiTime(now) < '09:30') day = new Date(day.getTime() - 86400000)
  while (day.getUTCDay() === 0 || day.getUTCDay() === 6) day = new Date(day.getTime() - 86400000)
  return day.toISOString().slice(0, 10)
}

/**
 * The payload the store alone answers with, without asking any source.
 * @param store a data store
 * @param now the instant to date an empty store with
 */
export function localPayload(store, now = new Date()) {
  const series = INSTRUMENTS.map(inst => buildSeries(inst, {
    indexBars: store.bars(inst.indexCode),
    indexError: 'no local data',
    etfBars: inst.etfs.map(etf => store.bars(etf.code)),
    store,
  }, DEFAULT_DAYS))
  const latestDate = latestDateOf(series)
  const fetchedAt = store.fetchedAt()
  return {
    version: 6,
    fetchedAt: fetchedAt ?? now.toISOString(),
    latestDate,
    intraday: isIntraday(latestDate, fetchedAt === null ? now : new Date(fetchedAt)),
    constituentsAsOf: CONSTITUENTS_AS_OF,
    stale: false,
    series,
  }
}

/**
 * Whether the latest session in the store was fetched before that session ended, so its bar is
 * a snapshot of the trading day rather than its final figure.
 */
export function storeIsProvisional(store) {
  const fetchedAt = store.fetchedAt()
  if (fetchedAt === null) return false
  let latest = null
  for (const inst of INSTRUMENTS) {
    const bars = store.bars(inst.indexCode)
    if (bars.length === 0) continue
    const date = bars[bars.length - 1].date
    if (latest === null || date > latest) latest = date
  }
  // Shanghai is eight hours ahead of UTC all year.
  return latest !== null && new Date(fetchedAt) < new Date(`${latest}T${SESSION_END}:00+08:00`)
}

/**
 * What a fetch would add: `'bars'` when the store lacks the latest session, `'intraday'` when
 * that session's bar was fetched before its close, `'shares'` when the Shanghai report has not
 * answered for an earlier day of the window, `null` when the store is enough. The Shenzhen share
 * reports are not consulted here; a fetch asks them.
 */
export function storeNeedsUpdate(store, now = new Date()) {
  const expected = expectedSession(now)
  const dates = new Set()
  let short = false
  for (const inst of INSTRUMENTS) {
    const bars = store.bars(inst.indexCode)
    if (bars.length === 0 || bars[bars.length - 1].date < expected) short = true
    for (const bar of bars.slice(-DEFAULT_DAYS)) dates.add(bar.date)
  }
  if (short) return 'bars'
  if (storeIsProvisional(store)) return 'intraday'
  // The latest session's shares are published a day later, so its absence is not a gap; every
  // earlier day of the window should be there.
  let latest = null
  for (const date of dates) if (latest === null || date > latest) latest = date
  for (const date of dates) if (date !== latest && !store.answered(date)) return 'shares'
  return null
}

/**
 * Whether the latest session's figures can still change: it is today in Shanghai and the clock
 * is before the end of the session, after-hours trading included.
 */
export function isIntraday(latestDate, now = new Date()) {
  return latestDate !== null && latestDate === shanghaiDate(now) && shanghaiTime(now) < SESSION_END
}

/**
 * Fetch every series from the live sources and merge them into the store.
 *
 * @param options days, backfill, signal, timeoutMs, now, fetchImpl (for tests), store (a data store; memory only by default)
 * @returns the payload without a `source` marker; the caller adds it. `stale` is set when a source
 *   failed and the payload therefore shows what the store holds instead.
 */
export async function fetchLive(options = {}) {
  const days = options.days ?? DEFAULT_DAYS
  const backfill = options.backfill ?? SHARE_BACKFILL
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const timeoutMs = options.timeoutMs ?? 12000
  const signal = options.signal
  const store = options.store ?? createDataStore(null)
  await store.ready()
  // No request is repeated: a second try against a throttled endpoint only prolongs the throttle.
  const request = (url, referer) => fetchJson(fetchImpl, url, { referer, signal, timeoutMs })
  let stale = false

  // Bars. The official feed comes first and wins where two feeds have the same day; the store
  // keeps every day ever fetched.
  const loadBars = async (code, market, firstDate) => {
    let official
    try {
      if (market === 1) {
        const held = store.bars(code)
        if (held.length === 0) {
          official = await request(sseBarsUrl(code, days), SSE_REFERER).then(parseSseBars)
        } else {
          const tail = await request(sseBarsUrl(code, TAIL_BARS), SSE_REFERER).then(parseSseBars)
          // A tail that starts after the last stored bar leaves a hole, so the whole window is asked for.
          official = tail.length > 0 && tail[0].date > held[held.length - 1].date
            ? await request(sseBarsUrl(code, days), SSE_REFERER).then(parseSseBars)
            : tail
        }
      } else {
        official = await request(szseBarsUrl(code), SZSE_REFERER).then(parseSzseBars)
      }
    } catch (error) {
      stale = true
      throw error
    }
    let incoming = official
    if (market === 0 && firstDate !== null) {
      const known = mergeBars(store.bars(code), official)
      if (known.length === 0 || known[0].date > firstDate) {
        try {
          incoming = mergeBars(await request(eastmoneyBarsUrl(code, days), EASTMONEY_REFERER).then(parseEastmoneyBars), official)
        } catch {
          // The official days are kept; the older ones stay missing until the long-history feed
          // answers on a later update. Nothing shown leans on stored data, so this is not stale.
        }
      }
    }
    await store.putBars(code, incoming)
    return store.bars(code)
  }

  // The Shanghai indices first: their calendar sets how far back the window has to reach.
  const indexBars = new Array(INSTRUMENTS.length).fill(null)
  const indexErrors = new Array(INSTRUMENTS.length).fill(null)
  const shanghaiIndices = INSTRUMENTS.map((inst, i) => i).filter(i => INSTRUMENTS[i].indexMarket === 1)
  const first = await pool(shanghaiIndices.map(i => () => loadBars(INSTRUMENTS[i].indexCode, 1, null)), CONCURRENCY)
  let firstDate = null
  shanghaiIndices.forEach((i, k) => {
    if (first[k].status === 'fulfilled') {
      indexBars[i] = first[k].value
      const axis = first[k].value.slice(-days)
      if (axis.length > 0 && (firstDate === null || axis[0].date < firstDate)) firstDate = axis[0].date
    } else {
      indexErrors[i] = messageOf(first[k].reason)
    }
  })
  const shenzhenIndices = INSTRUMENTS.map((inst, i) => i).filter(i => INSTRUMENTS[i].indexMarket === 0)
  const second = await pool(shenzhenIndices.map(i => () => loadBars(INSTRUMENTS[i].indexCode, 0, firstDate)), CONCURRENCY)
  shenzhenIndices.forEach((i, k) => {
    if (second[k].status === 'fulfilled') indexBars[i] = second[k].value
    else indexErrors[i] = messageOf(second[k].reason)
  })
  // A source that failed leaves the store's bars in place.
  INSTRUMENTS.forEach((inst, i) => { if (indexBars[i] === null) indexBars[i] = store.bars(inst.indexCode) })

  // ETF bars. A Shenzhen-listed one reaches for the same window start as the Shanghai calendar,
  // whichever index it belongs to, so each fills its own gap as soon as the long-history feed answers.
  const etfSlots = []
  const etfTasks = []
  INSTRUMENTS.forEach((inst, i) => {
    for (const etf of inst.etfs) {
      etfSlots.push({ inst: i, code: etf.code })
      etfTasks.push(() => loadBars(etf.code, etf.market, etf.market === 0 ? firstDate : null))
    }
  })
  const etfResults = await pool(etfTasks, CONCURRENCY)

  // Shares. Shanghai answers one trading day per request, so the days the store lacks are asked
  // for newest first, a bounded number per update; Shenzhen answers one fund's recent days, which
  // are kept as they arrive. What the requests bring back is collected first, so that each day is
  // stored in one write.
  const dates = new Set()
  for (const bars of indexBars) for (const bar of bars.slice(-days)) dates.add(bar.date)
  const shanghai = INSTRUMENTS.flatMap(inst => inst.etfs.filter(etf => etf.market === 1).map(etf => etf.code))
  const shenzhen = INSTRUMENTS.flatMap(inst => inst.etfs.filter(etf => etf.market === 0).map(etf => etf.code))
  const missing = [...dates].filter(date => !store.answered(date)).sort().reverse().slice(0, backfill)
  const fetched = new Map()
  const answered = new Set()
  const collect = function (date, shares) {
    const record = fetched.get(date) ?? {}
    Object.assign(record, shares)
    fetched.set(date, record)
  }
  const shareTasks = []
  for (const date of missing) {
    shareTasks.push(async () => {
      try {
        const json = await request(sseSharesUrl(date), SSE_REFERER)
        // A day the exchange has not published yet answers empty; that is the usual case for today.
        if (Array.isArray(json?.result) && json.result.length === 0) return
        const day = parseSseShares(json)
        const shares = {}
        for (const code of shanghai) {
          const value = day.shares.get(code)
          if (value !== undefined) shares[code] = value
        }
        collect(day.date, shares)
        answered.add(day.date)
      } catch {
        // The day stays unanswered and is asked for again on the next update; nothing shown depends on it.
      }
    })
  }
  for (const code of shenzhen) {
    shareTasks.push(async () => {
      try {
        const rows = await request(szseSharesUrl(code), SZSE_REFERER).then(parseSzseShares)
        for (const row of rows) collect(row.date, { [code]: row.shares })
      } catch {
        // The payload shows the fund's stored shares, so it is marked stale.
        stale = true
      }
    })
  }
  await pool(shareTasks, CONCURRENCY)
  for (const [date, shares] of fetched) await store.putShares(date, shares, { answered: answered.has(date) })

  const series = INSTRUMENTS.map((inst, i) => buildSeries(inst, {
    indexBars: indexBars[i],
    indexError: indexErrors[i],
    etfBars: inst.etfs.map((etf) => {
      const k = etfSlots.findIndex(slot => slot.inst === i && slot.code === etf.code)
      return etfResults[k].status === 'fulfilled' ? etfResults[k].value : store.bars(etf.code)
    }),
    store,
  }, days))
  signal?.throwIfAborted()
  const now = options.now ?? new Date()
  if (!stale) await store.setFetchedAt(now.toISOString())
  const latestDate = latestDateOf(series)
  return {
    version: 6,
    fetchedAt: now.toISOString(),
    latestDate,
    intraday: isIntraday(latestDate, now),
    constituentsAsOf: CONSTITUENTS_AS_OF,
    stale,
    series,
  }
}

/** One stored series in the current shape, or null when it is missing or was written by an older version. */
function validSeries(item) {
  if (item === null || typeof item !== 'object' || item.ok !== true || !Array.isArray(item.etfs) || !Array.isArray(item.days)) return null
  for (const day of item.days) {
    if (day === null || typeof day !== 'object') return null
    for (const key of ['amount', 'avgPrice', 'totalShares']) if (!(key in day)) return null
  }
  return item
}

/**
 * Shape a stored snapshot like a live payload; the caller marks its source.
 * A snapshot this version cannot read (absent, or written by an older version) is refused.
 */
export function snapshotPayload(snapshot) {
  if (snapshot === null || typeof snapshot !== 'object' || !Array.isArray(snapshot.series) || snapshot.series.length === 0) return null
  const series = snapshot.series.map(validSeries)
  if (series.some(item => item === null)) return null
  const latestDate = latestDateOf(series)
  const generatedAt = typeof snapshot.generatedAt === 'string' ? new Date(snapshot.generatedAt) : new Date(0)
  return {
    version: 6,
    fetchedAt: generatedAt.toISOString(),
    latestDate,
    // A snapshot taken before the close holds an unfinished session, like a live payload does.
    intraday: isIntraday(latestDate, generatedAt),
    constituentsAsOf: CONSTITUENTS_AS_OF,
    stale: false,
    series,
  }
}
