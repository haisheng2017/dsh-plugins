// Unit tests for the file-backed local data store: node test/file-store.test.mjs
import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, readFile, readdir, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { expandHome, openFileUnit } from '../src/host/file-store.js'

test('a file unit keeps records under its directory and reads them back', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ashare-store-'))
  const unit = await openFileUnit(dir)
  // Opening creates the directory; no table exists before the first write.
  assert.deepEqual(await unit.loadAll(), { tables: { bars: {}, shares: {} }, global: null })
  await unit.putRecord('bars', '510300', { '2026-12-15': [4.07, 1] })
  await unit.putRecord('shares', '2026-12-15', { '510300': 5 })
  await unit.setGlobal({ answered: ['2026-12-15'] })
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'bars', '510300.json'), 'utf8')), { version: 1, record: { '2026-12-15': [4.07, 1] } })
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'global.json'), 'utf8')), { version: 1, record: { answered: ['2026-12-15'] } })
  // No temporary file is left behind.
  assert.deepEqual((await readdir(join(dir, 'bars'))).sort(), ['510300.json'])

  // A second process reads what the first one wrote.
  const again = await openFileUnit(dir)
  assert.deepEqual(await again.loadAll(), {
    tables: {
      bars: { '510300': { '2026-12-15': [4.07, 1] } },
      shares: { '2026-12-15': { '510300': 5 } },
    },
    global: { answered: ['2026-12-15'] },
  })
})

test('a file unit refuses unsafe keys and a symbolic link in place of a table, and stops when closed', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ashare-store-'))
  const unit = await openFileUnit(dir)
  await assert.rejects(() => unit.putRecord('bars', '../escape', {}), /unsafe/)
  await assert.rejects(() => unit.putRecord('../x', 'k', {}), /unsafe/)
  // A link where the plugin keeps a table would send every write somewhere else.
  await mkdir(join(dir, 'elsewhere'))
  await symlink(join(dir, 'elsewhere'), join(dir, 'shares'))
  await assert.rejects(() => unit.putRecord('shares', '2026-12-15', {}), /symbolic link/)
  assert.deepEqual(await readdir(join(dir, 'elsewhere')), [])
  await unit.close()
  await assert.rejects(() => unit.putRecord('bars', '510300', {}), /closed/)
})

test('a file unit reads past what is not a plain, readable record', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ashare-store-'))
  const unit = await openFileUnit(dir)
  await mkdir(join(dir, 'shares'), { recursive: true })
  await writeFile(join(dir, 'shares', '2026-12-14.json'), '{ not json')
  await writeFile(join(dir, 'shares', '2026-12-15.json'), JSON.stringify({ version: 1, record: { '510300': 1 } }))
  await writeFile(join(dir, 'shares', 'notes.txt'), 'ignored')
  await writeFile(join(dir, 'shares', '2026-12-16.json'), JSON.stringify({ version: 1, record: { '510300': 2 } }).padEnd(5 * 1024 * 1024, ' '))
  await symlink(join(dir, 'shares', '2026-12-15.json'), join(dir, 'shares', '2026-12-17.json'))
  const { tables } = await unit.loadAll()
  assert.deepEqual(tables.shares, { '2026-12-15': { '510300': 1 } })
})

test('a directory that cannot be written is refused when the store opens', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'ashare-store-'))
  const dir = join(parent, 'data')
  await mkdir(dir)
  await chmod(dir, 0o500)
  try {
    await assert.rejects(() => openFileUnit(dir), /EACCES|EPERM/)
  } finally {
    await chmod(dir, 0o700)
  }
})

test('a leading tilde stands for the home directory', () => {
  assert.equal(expandHome('/tmp/x'), '/tmp/x')
  assert.equal(expandHome('~/x'), join(homedir(), 'x'))
  assert.equal(expandHome('~'), homedir())
})
