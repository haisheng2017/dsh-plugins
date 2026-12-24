// Unit tests for the local data store and its merge rules: node test/data-store.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { createDataStore, mergeBars, mergeShares } from '../src/host/data-store.js'

function fakeUnit(tables) {
  const writes = []
  return {
    writes,
    async loadAll() { return { tables, global: null } },
    async putRecord(table, key, value) { writes.push([table, key, value]) },
    async setGlobal(value) { writes.push(['global', null, value]) },
    async close() {},
  }
}

test('mergeBars unions by date, lets the incoming bar win and sorts the result', () => {
  const stored = [
    { date: '2026-12-14', close: 4.07, amount: 100 },
    { date: '2026-12-11', close: 4.0, amount: 50 },
  ]
  const incoming = [
    { date: '2026-12-15', close: 4.065, amount: 200 },
    { date: '2026-12-14', close: 4.08, amount: 120 },
  ]
  assert.deepEqual(mergeBars(stored, incoming), [
    { date: '2026-12-11', close: 4.0, amount: 50 },
    { date: '2026-12-14', close: 4.08, amount: 120 },
    { date: '2026-12-15', close: 4.065, amount: 200 },
  ])
  // A newer bar without a turnover figure keeps the stored one.
  assert.deepEqual(mergeBars([{ date: '2026-12-14', close: 4.07, amount: 100 }], [{ date: '2026-12-14', close: 4.08, amount: null }]),
    [{ date: '2026-12-14', close: 4.08, amount: 100 }])
  // Rows without a date or a closing price are left out; either side may be missing.
  assert.deepEqual(mergeBars([{ date: 'x', close: 1 }, null, { date: '2026-12-14', close: '4' }], null), [])
  assert.deepEqual(mergeBars(null, [{ date: '2026-12-14', close: 1, amount: null }]), [{ date: '2026-12-14', close: 1, amount: null }])
})

test('mergeShares unions per fund, lets the incoming figure win and drops what is not a number', () => {
  assert.deepEqual(mergeShares({ '510300': 1, '510310': 2 }, { '510310': 3, '159919': 4 }), { '510300': 1, '510310': 3, '159919': 4 })
  assert.deepEqual(mergeShares({ '510300': 'bad', '510310': -1, '510330': 5 }, null), { '510330': 5 })
  assert.deepEqual(mergeShares([], { '510300': 1 }), { '510300': 1 })
})

test('a memory-only store keeps what it is given', async () => {
  const store = createDataStore(null)
  await store.ready()
  assert.deepEqual(store.bars('510300'), [])
  assert.equal(store.shares('2026-12-15'), null)
  await store.putBars('510300', [{ date: '2026-12-15', close: 4, amount: 1 }])
  await store.putBars('510300', [{ date: '2026-12-14', close: 3, amount: 2 }])
  assert.deepEqual(store.bars('510300'), [{ date: '2026-12-14', close: 3, amount: 2 }, { date: '2026-12-15', close: 4, amount: 1 }])
  await store.putShares('2026-12-15', { '510300': 1 })
  await store.putShares('2026-12-15', { '510310': 2 })
  assert.deepEqual(store.shares('2026-12-15'), { '510300': 1, '510310': 2 })
})

test('a persisted store loads its records and writes only what changed', async () => {
  const unit = fakeUnit({
    bars: { '510300': { '2026-12-14': [4.07, 100], '2026-12-13': 'bad' }, '510310': [] },
    shares: { '2026-12-14': { '510300': 5 }, '2026-12-13': { '510300': 'bad', '510310': 7 }, '2026-12-12': [] },
  })
  const store = createDataStore(unit)
  await store.ready()
  // Unreadable records and figures that are not numbers are dropped, not trusted.
  assert.deepEqual(store.bars('510300'), [{ date: '2026-12-14', close: 4.07, amount: 100 }])
  assert.deepEqual(store.bars('510310'), [])
  assert.deepEqual(store.shares('2026-12-13'), { '510310': 7 })
  assert.deepEqual(store.shares('2026-12-12'), {})

  await store.putBars('510300', [{ date: '2026-12-14', close: 4.07, amount: 100 }])
  await store.putShares('2026-12-14', { '510300': 5 })
  assert.deepEqual(unit.writes, [])
  await store.putBars('510300', [{ date: '2026-12-15', close: 4.08, amount: 120 }])
  await store.putShares('2026-12-14', { '510310': 9 })
  await store.putShares('2026-12-15', { '159915': 3 })
  assert.deepEqual(unit.writes, [
    ['bars', '510300', { '2026-12-14': [4.07, 100], '2026-12-15': [4.08, 120] }],
    ['shares', '2026-12-14', { '510300': 5, '510310': 9 }],
    ['shares', '2026-12-15', { '159915': 3 }],
  ])
  assert.deepEqual(store.shares('2026-12-14'), { '510300': 5, '510310': 9 })
})

test('a day the share report has answered is remembered, with or without figures', async () => {
  const unit = fakeUnit({ bars: {}, shares: { '2026-12-11': { '510300': 1 } } })
  const store = createDataStore(unit)
  await store.ready()
  assert.equal(store.answered('2026-12-11'), false)
  // The report answered for the day but lists no figure for 510310; it must not be asked again.
  await store.putShares('2026-12-11', { '510300': 1 }, { answered: true })
  assert.equal(store.answered('2026-12-11'), true)
  await store.putShares('2026-12-11', { '510300': 1 }, { answered: true })
  await store.putShares('2026-12-12', { '510300': 2 })
  assert.equal(store.answered('2026-12-12'), false)
  assert.deepEqual(unit.writes, [['global', null, { answered: ['2026-12-11'], fetchedAt: null }], ['shares', '2026-12-12', { '510300': 2 }]])

  // A second process reads the list back from the unit's global value.
  const again = createDataStore({ ...unit, async loadAll() { return { tables: { bars: {}, shares: {} }, global: { answered: ['2026-12-11', 'x'] } } } })
  await again.ready()
  assert.equal(again.answered('2026-12-11'), true)
  assert.equal(again.answered('x'), false)
})

test('a failed write leaves the data in memory', async () => {
  const unit = fakeUnit({ bars: {}, shares: {} })
  unit.putRecord = async () => { throw new Error('read-only file system') }
  const store = createDataStore(unit)
  await store.ready()
  await store.putBars('510300', [{ date: '2026-12-15', close: 4, amount: 1 }])
  await store.putShares('2026-12-15', { '510300': 5 }, { answered: true })
  assert.deepEqual(store.bars('510300'), [{ date: '2026-12-15', close: 4, amount: 1 }])
  assert.deepEqual(store.shares('2026-12-15'), { '510300': 5 })
  assert.equal(store.answered('2026-12-15'), true)
})

test('a failed storage read is not remembered', async () => {
  let calls = 0
  const unit = {
    async loadAll() { calls += 1; if (calls === 1) throw new Error('disk on fire'); return { tables: { bars: { '510300': { '2026-12-14': [4, 1] } } }, global: null } },
    async putRecord() {},
    async close() {},
  }
  const store = createDataStore(unit)
  await assert.rejects(() => store.ready(), /disk on fire/)
  await store.ready()
  assert.equal(calls, 2)
  assert.deepEqual(store.bars('510300'), [{ date: '2026-12-14', close: 4, amount: 1 }])
})
