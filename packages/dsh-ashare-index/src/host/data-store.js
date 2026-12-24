/**
 * The panel's local data: daily bars per security and daily shares per trading day.
 *
 * The sources serve different windows: the Shenzhen exchange answers only its recent days for
 * bars and for shares, and the Shanghai exchange answers one trading day of shares per request.
 * Keeping what was fetched lets a day be asked of a source once, lets the short windows grow
 * into a history, and keeps the panel's long ranges usable when a source is down.
 *
 * A unit is a `KvUnit` of the storage hub's `json` backend (`per-record` layout: one record per
 * security for bars, one per trading day for shares, and a global list of the days the Shanghai
 * share report was asked for). Without a unit the store lives in memory.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isBar(bar) {
  return bar !== null && typeof bar === 'object' && DATE_RE.test(bar.date)
    && typeof bar.close === 'number' && Number.isFinite(bar.close)
}

/**
 * Union two bar series by date. An incoming bar replaces a stored one for the same day, and the
 * result is sorted by date. Rows that are not a date with a closing price are left out.
 */
export function mergeBars(stored, incoming) {
  const byDate = new Map()
  for (const bar of Array.isArray(stored) ? stored : []) if (isBar(bar)) byDate.set(bar.date, bar)
  for (const bar of Array.isArray(incoming) ? incoming : []) {
    if (!isBar(bar)) continue
    const previous = byDate.get(bar.date)
    // A newer bar without a turnover figure does not erase a stored one.
    byDate.set(bar.date, previous !== undefined && typeof bar.amount !== 'number' && typeof previous.amount === 'number'
      ? { ...bar, amount: previous.amount }
      : bar)
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

/**
 * Union two share records `{ [fund code]: shares }`. An incoming figure replaces a stored one for
 * the same fund; anything that is not a non-negative number is left out.
 */
export function mergeShares(stored, incoming) {
  const out = {}
  for (const record of [stored, incoming]) {
    if (record === null || typeof record !== 'object' || Array.isArray(record)) continue
    for (const [code, value] of Object.entries(record)) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) out[code] = value
    }
  }
  return out
}

/** Bars as `{ [date]: [close, amount] }`, the form written to disk. */
function encodeBars(bars) {
  const out = {}
  for (const bar of bars) out[bar.date] = [bar.close, typeof bar.amount === 'number' ? bar.amount : null]
  return out
}

function decodeBars(record) {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) return []
  return Object.entries(record).map(([date, value]) => ({
    date,
    close: Array.isArray(value) ? value[0] : null,
    amount: Array.isArray(value) ? value[1] : null,
  }))
}

/** The storage hub unit this store persists to, or null for memory only. */
export function createDataStore(unit) {
  const bars = new Map()
  const shares = new Map()
  // Days the Shanghai share report has answered. A day stays in this set even when the report
  // lists no figure for one of the funds, so it is not asked for again on every update.
  const answered = new Set()
  let fetchedAt = null
  let loading = null
  let warned = false

  // A write that fails leaves the data in memory and says so once; the update itself goes on.
  const persist = async (write) => {
    if (unit === null) return
    try {
      await write()
    } catch (error) {
      if (!warned) {
        warned = true
        console.warn('[ashare-index] local data could not be saved:', error instanceof Error ? error.message : String(error))
      }
    }
  }

  const load = async () => {
    if (unit === null) return
    const { tables, global } = await unit.loadAll()
    for (const [code, record] of Object.entries(tables.bars ?? {})) bars.set(code, mergeBars([], decodeBars(record)))
    for (const [date, record] of Object.entries(tables.shares ?? {})) {
      if (DATE_RE.test(date)) shares.set(date, mergeShares({}, record))
    }
    if (global !== null && typeof global === 'object') {
      if (Array.isArray(global.answered)) for (const date of global.answered) if (DATE_RE.test(date)) answered.add(date)
      if (typeof global.fetchedAt === 'string') fetchedAt = global.fetchedAt
    }
  }

  return {
    /** Resolves once the stored records are in memory; safe to call repeatedly. */
    async ready() {
      // A failed read is not remembered, so the next fetch can try the storage again.
      if (loading === null) loading = load().catch((error) => { loading = null; throw error })
      await loading
    },
    /** The stored bars of one security, oldest first. */
    bars(code) {
      return bars.get(code) ?? []
    },
    /** Merge bars into the store and persist the security's record when it changed. */
    async putBars(code, incoming) {
      const previous = bars.get(code) ?? []
      const merged = mergeBars(previous, incoming)
      const changed = JSON.stringify(encodeBars(merged)) !== JSON.stringify(encodeBars(previous))
      bars.set(code, merged)
      if (changed) await persist(() => unit.putRecord('bars', code, encodeBars(merged)))
    },
    /** The stored shares of one trading day as `{ [code]: shares }`, or null when the day is unknown. */
    shares(date) {
      return shares.get(date) ?? null
    },
    /** Whether the Shanghai share report has answered for the day. */
    answered(date) {
      return answered.has(date)
    },
    /**
     * Merge one day's shares into the store and persist what changed.
     * @param options.answered - the Shanghai share report was asked for the day and answered
     */
    async putShares(date, incoming, options = {}) {
      const previous = shares.get(date) ?? {}
      const merged = mergeShares(previous, incoming)
      const changed = JSON.stringify(merged) !== JSON.stringify(previous)
      shares.set(date, merged)
      const newlyAnswered = options.answered === true && !answered.has(date)
      if (newlyAnswered) answered.add(date)
      if (changed) await persist(() => unit.putRecord('shares', date, merged))
      if (newlyAnswered) await persist(() => unit.setGlobal({ answered: [...answered].sort(), fetchedAt }))
    },
    /** When the sources were last fetched successfully, as an ISO instant, or null. */
    fetchedAt() {
      return fetchedAt
    },
    /** Record that the sources were fetched successfully at `iso`. */
    async setFetchedAt(iso) {
      if (iso === fetchedAt) return
      fetchedAt = iso
      await persist(() => unit.setGlobal({ answered: [...answered].sort(), fetchedAt }))
    },
  }
}
