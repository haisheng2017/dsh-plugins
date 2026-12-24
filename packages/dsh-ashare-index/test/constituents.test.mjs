// Checks the fixed ETF list against the ranking rules: node test/constituents.test.mjs
import assert from 'node:assert/strict'
import test from 'node:test'
import { INSTRUMENTS } from '../src/host/data.js'
import { RULES, selectConstituents } from '../tools/refresh-constituents.mjs'

// Rows of Eastmoney's ETF list as read on 2026-12-15, largest first: code, market, name, total market value.
const row = (f12, f13, f14, f20) => ({ f12, f13, f14, f20 })
const ROWS = [
  row('510300', 1, '沪深300ETF华泰柏瑞', 243131258419),
  row('588000', 1, '科创50ETF华夏', 150407348060),
  row('159915', 0, '创业板ETF易方达', 147205529374),
  row('511880', 1, '银华日利ETF', 132878313234),
  row('510310', 1, '沪深300ETF易方达', 132687397170),
  row('511990', 1, '华宝添益ETF', 117204860800),
  row('510330', 1, '沪深300ETF华夏', 99596008082),
  row('510500', 1, '中证500ETF南方', 95088633446),
  row('588080', 1, '科创50ETF易方达', 93213023180),
  row('159919', 0, '沪深300ETF嘉实', 90318613723),
  row('518880', 1, '黄金ETF华安', 85127923728),
  row('512100', 1, '中证1000ETF南方', 82610335149),
  row('588170', 1, '科创半导体ETF华夏', 71939374318),
  row('510050', 1, '上证50ETF华夏', 71170396485),
  row('159949', 0, '创业板50ETF华安', 26630000000),
  row('159952', 0, '创业板ETF广发', 24060000000),
  row('515330', 1, '沪深300ETF天弘', 11770000000),
  row('588060', 1, '科创50ETF广发', 9630000000),
  row('588050', 1, '科创50ETF工银', 9390000000),
  row('159977', 0, '创业板ETF天弘', 8400000000),
  row('159967', 0, '创业板成长ETF华夏', 5410000000),
  row('159363', 0, '创业板人工智能ETF华宝', 4860000000),
  row('510360', 1, '沪深300ETF广发', 4810000000),
  row('159682', 0, '创业板50ETF景顺', 4770000000),
  row('159948', 0, '创业板ETF南方', 4410000000),
  row('588090', 1, '科创50ETF华泰柏瑞', 3820000000),
  row('159957', 0, '创业板ETF华夏', 3220000000),
  row('159971', 0, '创业板ETF富国', 2850000000),
  row('588940', 1, '科创50ETF富国', 2840000000),
  row('159205', 0, '创业板ETF东财', 2510000000),
  row('159246', 0, '创业板人工智能ETF富国', 2070000000),
  row('588460', 1, '科创50增强ETF鹏华', 1330000000),
  row('510310', 1, '沪深300ETF易方达', 0),
]

test('the rules keep other indices and enhanced funds out', () => {
  assert.equal(RULES.hs300('中证500ETF南方'), false)
  assert.equal(RULES.hs300('沪深300ETF华泰柏瑞'), true)
  assert.equal(RULES.star50('科创半导体ETF华夏'), false)
  assert.equal(RULES.star50('科创50增强ETF鹏华'), false)
  assert.equal(RULES.star50('科创50ETF易方达'), true)
  assert.equal(RULES.chinext('创业板50ETF华安'), false)
  assert.equal(RULES.chinext('创业板成长ETF华夏'), false)
  assert.equal(RULES.chinext('创业板人工智能ETF华宝'), false)
  assert.equal(RULES.chinext('创业板ETF广发'), true)
})

test('selectConstituents takes the five largest of each index', () => {
  const picked = selectConstituents(ROWS)
  assert.deepEqual(picked.hs300.map(etf => etf.code), ['510300', '510310', '510330', '159919', '515330'])
  assert.deepEqual(picked.star50.map(etf => etf.code), ['588000', '588080', '588060', '588050', '588090'])
  assert.deepEqual(picked.chinext.map(etf => etf.code), ['159915', '159952', '159977', '159948', '159957'])
  assert.deepEqual(picked.hs300[0], { code: '510300', market: 1, name: '沪深300ETF华泰柏瑞', sizeYi: 2431.3 })
  assert.deepEqual(picked.chinext[4], { code: '159957', market: 0, name: '创业板ETF华夏', sizeYi: 32.2 })
})

test('the list in data.js is what the rules select', () => {
  const picked = selectConstituents(ROWS)
  for (const inst of INSTRUMENTS) {
    assert.equal(inst.etfs.length, 5, inst.id)
    assert.deepEqual(inst.etfs.map(etf => ({ code: etf.code, market: etf.market, name: etf.name, sizeYi: etf.sizeYi })), picked[inst.id], inst.id)
  }
})
