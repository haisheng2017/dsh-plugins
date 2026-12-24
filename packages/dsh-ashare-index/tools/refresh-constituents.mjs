#!/usr/bin/env node
// Re-ranks the ETFs of each index by size and prints the `etfs` entries to paste into
// src/host/data.js (INSTRUMENTS). The five are fixed there so that day-to-day sums stay
// comparable; run this when the market's largest funds have changed.
// Usage: node tools/refresh-constituents.mjs
import { pathToFileURL } from 'node:url'
import { INSTRUMENTS } from '../src/host/data.js'

const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
const LIST = 'https://push2.eastmoney.com/api/qt/clist/get'
const PAGES = 4

/**
 * Which ETFs count as tracking each index, by fund short name.
 * A name names its index; "增强" products are left out, and so are the ChiNext indices that are
 * not 创业板指 (创业板50, 创业板成长, the thematic 创业板…ETF), which start with something else.
 */
export const RULES = {
  hs300: name => name.includes('沪深300') && !name.includes('增强'),
  star50: name => (name.includes('科创50') || name.includes('科创板50')) && !name.includes('增强'),
  chinext: name => name.startsWith('创业板ETF'),
}

/**
 * The five largest ETFs of each index.
 * @param rows list rows `{ f12, f13, f14, f20 }`: code, market (1 Shanghai, 0 Shenzhen), name, total market value
 * @returns per index id, the five `{ code, market, name, sizeYi }` in size order
 */
export function selectConstituents(rows) {
  const out = {}
  for (const [id, matches] of Object.entries(RULES)) {
    out[id] = rows
      .filter(row => typeof row.f14 === 'string' && matches(row.f14) && Number(row.f20) > 0)
      .sort((a, b) => Number(b.f20) - Number(a.f20))
      .slice(0, 5)
      .map(row => ({ code: String(row.f12), market: Number(row.f13), name: row.f14, sizeYi: Math.round(Number(row.f20) / 1e7) / 10 }))
  }
  return out
}

async function readPage(page) {
  const query = new URLSearchParams({
    pn: String(page), pz: '100', po: '1', np: '1', fltt: '2', invt: '2', fid: 'f20',
    fs: 'b:MK0021,b:MK0022,b:MK0023,b:MK0024', fields: 'f12,f13,f14,f20',
  })
  const response = await fetch(`${LIST}?${query}`, { headers: { 'User-Agent': USER_AGENT } })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const rows = (await response.json())?.data?.diff
  if (!Array.isArray(rows)) throw new Error('empty ETF list')
  return rows
}

async function main() {
  const rows = []
  for (let page = 1; page <= PAGES; page++) {
    rows.push(...await readPage(page))
    await new Promise(resolve => setTimeout(resolve, 300))
  }
  const picked = selectConstituents(rows)
  for (const inst of INSTRUMENTS) {
    const next = picked[inst.id] ?? []
    const before = inst.etfs.map(etf => etf.code).join(' ')
    const after = next.map(etf => etf.code).join(' ')
    console.log(`\n// ${inst.id} (${inst.indexName})${before === after ? ' — unchanged' : ` — was ${before}`}`)
    for (const etf of next) console.log(`{ code: '${etf.code}', market: ${etf.market}, name: '${etf.name}', sizeYi: ${etf.sizeYi} },`)
  }
  console.log('\n// Set CONSTITUENTS_AS_OF in src/host/data.js to today, then run: node tools/fetch-snapshot.mjs')
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
}
