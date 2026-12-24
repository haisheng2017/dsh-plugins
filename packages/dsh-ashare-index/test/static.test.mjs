// Static checks over the Client sources: node test/static.test.mjs
// Without a browser these guard the mistakes that only show up when the page renders.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const read = name => readFileSync(new URL('../src/client/' + name, import.meta.url), 'utf8')
const ui = read('40-ui.js')
const styles = read('50-styles.js')
const data = readFileSync(new URL('../src/host/data.js', import.meta.url), 'utf8')

const context = vm.createContext({ ASH: {} })
vm.runInContext(read('30-i18n.js'), context)
const dicts = context.ASH.dicts

function keysOf(source) {
  // A key built at run time ('index.' + id) has no closing quote after a whole key, so it is not collected.
  return [...source.matchAll(/\bt\('([^'.]+(?:\.[^'.]+)*)'/g)].map(match => match[1])
}
function sorted(values) {
  return [...new Set(values)].sort()
}

test('both dictionaries carry the same keys', () => {
  assert.deepEqual(sorted(Object.keys(dicts.zh)), sorted(Object.keys(dicts.en)))
  for (const [key, value] of Object.entries(dicts.en)) {
    assert.equal(typeof value, 'string', key)
    assert.notEqual(value.trim(), '', key)
  }
})

test('every key the UI translates exists', () => {
  // The format helpers translate too (the range labels).
  const used = new Set(keysOf(ui + read('90-main.js') + read('10-format.js')))
  for (const key of used) {
    assert.ok(Object.hasOwn(dicts.zh, key), `missing zh key ${key}`)
    assert.ok(Object.hasOwn(dicts.en, key), `missing en key ${key}`)
  }
  // The one dynamic prefix: index ids from the Host data.
  for (const id of ['hs300', 'star50', 'chinext']) {
    assert.ok(Object.hasOwn(dicts.zh, 'index.' + id), `missing index.${id}`)
    assert.ok(Object.hasOwn(dicts.en, 'index.' + id), `missing index.${id}`)
  }
  // Nothing is left over from an earlier copy.
  const dynamic = /^(index|part)\./
  const unused = Object.keys(dicts.zh).filter(key => !used.has(key) && !dynamic.test(key))
  assert.deepEqual(unused, [])
})

test('placeholders match between languages', () => {
  for (const key of Object.keys(dicts.zh)) {
    const zh = sorted([...dicts.zh[key].matchAll(/\{(\w+)\}/g)].map(match => match[1]))
    const en = sorted([...dicts.en[key].matchAll(/\{(\w+)\}/g)].map(match => match[1]))
    assert.deepEqual(zh, en, key)
  }
})

test('every chart colour variable the UI reads is defined', () => {
  const used = sorted([...ui.matchAll(/var\((--ash-[a-z-]+)\)/g)].map(match => match[1]))
  const defined = new Set([...styles.matchAll(/(--ash-[a-z-]+)\s*:/g)].map(match => match[1]))
  assert.deepEqual(used, ['--ash-bar', '--ash-price'])
  for (const name of used) assert.ok(defined.has(name), `${name} is read but never defined`)
  // The sign colours are read through the .ash-pos / .ash-neg classes.
  for (const name of ['--ash-up', '--ash-down']) assert.ok(defined.has(name), `${name} is never defined`)
})

test('every class the UI renders is styled', () => {
  const rendered = new Set()
  for (const match of ui.matchAll(/className:\s*'([^']+)'/g)) {
    for (const name of match[1].split(/\s+/)) if (name.startsWith('ash-')) rendered.add(name)
  }
  // A class built at run time ('ash-tab-' + id) ends in a hyphen and is not a whole name.
  for (const match of ui.matchAll(/'(ash-[a-z-]+(?: ash-[a-z-]+)*)'/g)) {
    for (const name of match[1].split(' ')) if (!name.endsWith('-')) rendered.add(name)
  }
  const styled = new Set([...styles.matchAll(/\.(ash-[a-z-]+)/g)].map(match => match[1]))
  for (const name of rendered) assert.ok(styled.has(name), `.${name} is rendered but never styled`)
})

test('the client reads the current payload fields only', () => {
  // Fields of the first, single-ETF payload: reading them against the five-ETF payload shows "undefined".
  for (const stale of ['etfCode', 'etfName', 'day.nav', 'day.parts', 'totalSize']) {
    assert.equal(ui.includes(stale), false, `${stale} belongs to an older payload`)
  }
})

test('the client reaches the host channel the Host half registers', () => {
  const channel = data.match(/export const CHANNEL = '([^']+)'/)[1]
  assert.ok(read('00-core.js').includes(`ASH.CHANNEL = '${channel}'`))
  assert.ok(read('90-main.js').includes("inject: ['slots', 'locale', 'connection']"))
})

test('the macOS header keeps clear of the window buttons', () => {
  assert.match(styles, /html\[data-platform='darwin'\]\s*\.ash-header\s*\{[\s\S]*?padding-top:\s*max\(52px, calc\(28px \+ var\(--dsh-frame-top-clearance, 0px\)\)/)
  assert.match(ui, /className: 'ash-header', 'data-window-drag': ''/)
})
