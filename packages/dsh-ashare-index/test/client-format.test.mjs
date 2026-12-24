// Unit tests for the Client formatting and chart helpers: node test/client-format.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const context = vm.createContext({})
const source = readFileSync(new URL('../src/client/00-core.js', import.meta.url), 'utf8')
  + '\n' + readFileSync(new URL('../src/client/10-format.js', import.meta.url), 'utf8')
  + '\n;globalThis.ASH = ASH'
vm.runInContext(source, context)
const ASH = context.ASH
/** Values evaluated in the vm realm carry its prototypes; compare their plain JSON form. */
const plain = value => JSON.parse(JSON.stringify(value))

test('numbers keep their sign and never print a negative zero', () => {
  assert.equal(ASH.fmt(1.234, 2), '1.23')
  assert.equal(ASH.fmt(-0.001, 2), '0.00')
  assert.equal(ASH.fmt(1.2, 1, true), '+1.2')
  assert.equal(ASH.fmt(-1.2, 1, true), '-1.2')
  assert.equal(ASH.fmt(null, 2), '—')
  assert.equal(ASH.fmtGrouped(3997.19, 2), '3,997.19')
  assert.equal(ASH.fmtGrouped(-12345.6, 1), '-12,345.6')
  assert.equal(ASH.fmtYi(3163206243, 2), '31.63')
  assert.equal(ASH.fmtYi(-518226288, 2, true), '-5.18')
  assert.equal(ASH.fmtYi(123456789012, 2), '1,234.57')
  assert.equal(ASH.fmtYi(-0.001, 2, true), '0.00')
  assert.equal(ASH.fmtYi(null, 2), '—')
  assert.equal(ASH.fmtPct(0.32, true), '+0.32%')
  assert.equal(ASH.fmtPct(null), '—')
})

test('axis labels drop trailing zeros and group thousands', () => {
  assert.equal(ASH.fmtTick(3800, 2), '3,800')
  assert.equal(ASH.fmtTick(4.0736, 3), '4.074')
  assert.equal(ASH.fmtTick(12.5, 1), '12.5')
  assert.equal(ASH.fmtTick(-2.5, 1), '-2.5')
  assert.equal(ASH.fmtTick(0, 1), '0')
})

test('dates and times', () => {
  assert.equal(ASH.fmtDate('2026-12-15'), '12-15')
  assert.equal(ASH.fmtDate(undefined), '—')
  const local = new Date(2026, 11, 15, 14, 30, 12)
  assert.equal(ASH.fmtDateTime(local.toISOString()), '2026-12-15 14:30:12')
  assert.equal(ASH.fmtDateTime('not a date'), '—')
})

test('the window keeps the last sessions and scales the aggregates', () => {
  const days = [
    { date: '2026-12-10', close: 1, changePct: 0, amount: 1e8, amountCount: 5, avgPrice: 1, priceCount: 5, totalShares: 2e8, sharesCount: 5 },
    { date: '2026-12-11', close: 2, changePct: 0, amount: 2e8, amountCount: 5, avgPrice: 2, priceCount: 5, totalShares: 4e8, sharesCount: 5 },
    { date: '2026-12-14', close: 3, changePct: 0, amount: 3e8, amountCount: 4, avgPrice: 3, priceCount: 4, totalShares: null, sharesCount: 0 },
  ]
  const window = ASH.window(days, 2)
  assert.deepEqual(plain(window.map(day => day.date)), ['2026-12-11', '2026-12-14'])
  assert.deepEqual(plain(window.map(day => day.amountYi)), [2, 3])
  assert.deepEqual(plain(window.map(day => day.totalSharesYi)), [4, null])
  // The counts travel with the values, so a figure can say how many ETFs it covers.
  assert.deepEqual(plain(window.map(day => day.priceCount)), [5, 4])
  assert.deepEqual(plain(window.map(day => day.sharesCount)), [5, 0])
  // A window longer than the data keeps everything.
  assert.equal(ASH.window(days, 120).length, 3)
  assert.deepEqual(plain(ASH.window([], 20)), [])
})

test('axis labels and range labels', () => {
  assert.equal(ASH.fmtDate('2026-12-15'), '12-15')
  assert.equal(ASH.fmtMonth('2026-12-15'), '2026-12')
  assert.equal(ASH.fmtMonth(null), '—')
  const t = (key, params) => key === 'rangeYear' ? `${params.n}y` : `${params.n}d`
  assert.deepEqual(plain(ASH.RANGES.map(count => ASH.rangeLabel(t, count))), ['20d', '60d', '120d', '1y', '3y', '5y'])
})

test('month ticks label each month once and stay within the label budget', () => {
  const days = []
  for (const year of ['2025', '2026']) for (let m = 1; m <= 12; m++) for (const day of ['01', '15']) {
    days.push({ date: `${year}-${String(m).padStart(2, '0')}-${day}` })
  }
  // 48 days in 24 months: every month start, then the window's last day whose month is not labelled yet.
  const all = ASH.monthTicks(days, 100)
  assert.equal(all[0], 0)
  assert.equal(all.length, 24)
  assert.equal(new Set(all.map(i => days[i].date.slice(0, 7))).size, 24)
  // A narrow chart labels every third month, still once each.
  const few = ASH.monthTicks(days, 6)
  assert.ok(few.length <= 7)
  assert.equal(new Set(few.map(i => days[i].date.slice(0, 7))).size, few.length)
  assert.deepEqual(plain(ASH.monthTicks([], 5)), [])
})

test('axis ticks', () => {
  assert.deepEqual(plain(ASH.niceTicks(0, 37, 4)), [0, 10, 20, 30])
  assert.deepEqual(plain(ASH.niceTicks(-3, 5, 4)), [-2, 0, 2, 4])
  assert.deepEqual(plain(ASH.niceTicks(3900, 4100, 4)), [3900, 3950, 4000, 4050, 4100])
  // A coarse step would leave only two ticks across the plot, so the next finer step is taken.
  assert.deepEqual(plain(ASH.niceTicks(5587, 6614, 4)), [5750, 6000, 6250, 6500])
  assert.deepEqual(plain(ASH.niceTicks(0, 3, 4)), [0, 1, 2, 3])
  assert.deepEqual(plain(ASH.niceTicks(5, 5, 4)), [5])
  assert.deepEqual(plain(ASH.tickIndices(120, 6)), [0, 24, 48, 71, 95, 119])
  assert.deepEqual(plain(ASH.tickIndices(3, 6)), [0, 1, 2])
  assert.deepEqual(plain(ASH.tickIndices(0, 6)), [])
})

test('line paths break at missing values', () => {
  const points = [{ x: 0, y: 1 }, { x: 1, y: 2 }, null, { x: 3, y: 4 }]
  assert.equal(ASH.linePath(points), 'M0.00 1.00L1.00 2.00M3.00 4.00')
  assert.equal(ASH.linePath([null, { x: 1, y: 2 }]), 'M1.00 2.00')
  assert.equal(ASH.linePath([null]), '')
})
