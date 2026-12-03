/**
 * Build `client.js` from `client-src.jsx`.
 *
 * three.js and the loaders are bundled once so the Web page needs no CDN,
 * additional route or runtime import. React stays in the page's module table:
 * the generated footer registers a lazy factory that receives it from
 * `window.__ModuleLoader__`.
 *
 * Usage: npm install && npm run build
 */

import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.dirname(fileURLToPath(import.meta.url))
const temporary = path.join(root, 'client.bundle.tmp.js')

await build({
  absWorkingDir: root,
  entryPoints: ['client-src.jsx'],
  outfile: temporary,
  bundle: true,
  format: 'iife',
  globalName: 'Dsh3dInspectorClient',
  platform: 'browser',
  target: ['chrome110', 'safari16'],
  minify: true,
  legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
})

const bundle = await readFile(temporary, 'utf8')
const banner = `/*! @local/dsh-3d-inspector | MIT | bundles three.js (MIT, Copyright © 2010-2025 three.js authors); see THIRD_PARTY_NOTICES.md */\n`
const footer = `
;(function () {
  var mod = window.Dsh3dInspectorClient
  window.__ModuleLoader__.load({
    id: '@local/dsh-3d-inspector',
    factory: function (require) {
      return mod.createPlugin(require('react'))
    },
  })
})()
`
await writeFile(path.join(root, 'client.js'), banner + bundle + footer)
console.log(`client.js: ${Buffer.byteLength(banner + bundle + footer)} bytes`)
