#!/usr/bin/env node
// Regenerates src/host/snapshot.json, the data the panel falls back to when the live sources fail.
// Usage: node tools/fetch-snapshot.mjs [days]
import { writeFileSync } from 'node:fs'
import { DEFAULT_DAYS, fetchLive } from '../src/host/data.js'

const days = Number(process.argv[2]) > 0 ? Math.floor(Number(process.argv[2])) : DEFAULT_DAYS
const live = await fetchLive({ days, timeoutMs: 20000 })
const failed = live.series.filter(item => !item.ok)
if (failed.length > 0) {
  console.error('refusing to write a snapshot with failed series:', failed.map(item => `${item.id}: ${item.error}`).join('; '))
  process.exit(1)
}

/** Keep the stored file small: the panel only needs these fields at display precision. */
function round(value, digits) {
  if (value === null || value === undefined) return null
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

const series = live.series.map(item => ({
  ...item,
  etfs: item.etfs.map(etf => ({ ...etf, shares: round(etf.shares, 0) })),
  days: item.days.map(day => ({
    date: day.date,
    close: round(day.close, 2),
    changePct: round(day.changePct, 2),
    amount: round(day.amount, 0),
    amountCount: day.amountCount,
    avgPrice: round(day.avgPrice, 4),
    priceCount: day.priceCount,
    totalShares: round(day.totalShares, 0),
    sharesCount: day.sharesCount,
  })),
}))

const target = new URL('../src/host/snapshot.json', import.meta.url)
const body = JSON.stringify({ generatedAt: live.fetchedAt, series })
writeFileSync(target, body)
for (const item of series) {
  const missing = item.warnings.map(warning => `${warning.part}×${warning.count}`).join(', ')
  const last = item.days[item.days.length - 1]
  const withShares = item.days.filter(day => day.totalShares !== null)
  const latestShares = withShares.length === 0 ? 'none' : `${(withShares[withShares.length - 1].totalShares / 1e8).toFixed(1)} 亿份 on ${withShares[withShares.length - 1].date}`
  console.log(`${item.id}: ${item.etfs.length} ETFs, ${item.days.length} days, latest ${last.date}, turnover ${(last.amount / 1e8).toFixed(2)} 亿, avg price ${last.avgPrice.toFixed(4)}, shares on ${withShares.length} days, latest ${latestShares}${missing === '' ? '' : `, missing ${missing}`}`)
}
console.log(`wrote ${target.pathname} (${body.length} bytes)`)
