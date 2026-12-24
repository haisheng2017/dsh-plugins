#!/usr/bin/env node
// Concatenates src/client/*.js into the single client.js the DSH module loader serves.
// Usage: node build.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const order = ['00-core.js', '10-format.js', '30-i18n.js', '40-ui.js', '50-styles.js']
const read = name => readFileSync(join(root, 'src', 'client', name), 'utf8')
const main = read('90-main.js')
const marker = '/*__SOURCES__*/'
if (!main.includes(marker)) throw new Error(`src/client/90-main.js is missing the ${marker} marker`)
const banner = '/* Built from src/client/ by build.mjs — edit the sources, then run `node build.mjs`. */\n'
const output = banner + main.replace(marker, () => order.map(read).join('\n'))
writeFileSync(join(root, 'client.js'), output)
console.log(`wrote client.js (${output.length} bytes)`)
