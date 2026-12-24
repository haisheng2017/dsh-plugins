// Checks on the built client module: node test/client-build.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8')
const built = read('client.js')

test('client.js is what build.mjs produces from the sources', () => {
  const order = ['00-core.js', '10-format.js', '30-i18n.js', '40-ui.js', '50-styles.js']
  const main = read('src/client/90-main.js')
  const expected = '/* Built from src/client/ by build.mjs — edit the sources, then run `node build.mjs`. */\n'
    + main.replace('/*__SOURCES__*/', () => order.map(name => read('src/client/' + name)).join('\n'))
  assert.equal(built, expected)
})

test('the built module registers its dictionaries, panel and sidebar entry', () => {
  let definition = null
  const context = vm.createContext({ window: { __ModuleLoader__: { load: value => { definition = value } } }, console })
  vm.runInContext(built, context)
  assert.equal(definition.id, '@haisheng2017/dsh-ashare-index')

  const dictionaries = []
  const injected = []
  const ctx = {
    locale: {
      register(namespace, dicts) { dictionaries.push({ namespace, dicts }); return () => {} },
      bind: namespace => (key, params) => (params === undefined ? key : key + JSON.stringify(params)),
    },
    effect(fn) { fn(); return () => {} },
    slots: {
      inject(name, provide) { injected.push({ name, entries: provide() }) },
      register(options, component) { return { options, component } },
    },
  }
  const plugin = definition.factory(() => ({}))
  // The array literal comes from the vm realm, so compare a copy made here.
  assert.deepEqual([...plugin.inject], ['slots', 'locale', 'connection'])
  plugin.apply(ctx)

  assert.deepEqual(dictionaries.map(item => item.namespace), ['ashareIndex'])
  assert.deepEqual(Object.keys(dictionaries[0].dicts).sort(), ['en', 'zh'])
  assert.deepEqual(injected.map(item => item.name).sort(), ['main', 'plugins.row.config', 'sidebar.panellist'])

  // The row's configuration on the Plugins page is keyed by package name and row id.
  const row = injected.find(item => item.name === 'plugins.row.config').entries
  assert.equal(row.options.key, '@haisheng2017/dsh-ashare-index#ashare-index')
  assert.equal(typeof row.component, 'function')

  const main = injected.find(item => item.name === 'main').entries
  assert.equal(main.options.name, 'main')
  assert.equal(main.options.key, 'ashare-index')
  assert.equal(main.options.locale, 'ashareIndex')
  assert.equal(typeof main.component, 'function')

  const sidebar = injected.find(item => item.name === 'sidebar.panellist').entries
  assert.equal(sidebar.options.name, 'sidebar.panellist')
  assert.equal(sidebar.options.id, 'ashare-index')
  assert.equal(sidebar.options.order, 20)
  assert.equal(sidebar.options.label(), 'panel')
  assert.equal(typeof sidebar.component, 'function')
})
