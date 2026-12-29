// A plugin may hand the next document a startup line that is not a module-table address at all:
// `webserver/index-inject` pushes a `{ kind: 'script-src', src: '/dsh-whale/widget.js' }` row whose
// bytes are answered by that plugin's own webServer route. Both the startup check and the boot
// snapshot used to send such a row to `clientModules.fetchBundle`, which only knows `/plugins/...`
// and answers 404 for everything else. That 404 was read as "the next document would miss this
// script", so the press was held, and in the snapshot's case the whole record was marked incomplete
// — which is how a healthy install got "startup scripts could not be read. reopen the app" for the
// address of a route it serves on its own (#30, reproduced twice, on two plugins).
//
// These cases pin the narrower rule: an address the table does not serve is skipped, and every
// address it does serve keeps refusing exactly as before.
import { tmpdir } from 'node:os'
import { join } from 'node:path'

process.env.DSH_UNLAG_LOG = join(tmpdir(), 'unlag-non-bundle-route.log')

const { verifyStartup, captureBootSnapshot, isModuleBundleRoute } = await import('../index.js')

const checks = []
const check = (name, pass, detail = '') => {
  checks.push({ name, pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${pass || detail === '' ? '' : ` — ${detail}`}`)
}

const registered = (id) => `window.__ModuleLoader__.load({ id: "${id}", factory() {} })`

// A module table that serves one bundle holding `@local/a` and nothing else. `fetchBundle` behaves
// like the real one: `/plugins/...` answers, any other path is a 404 it never got asked about.
function table({ bundleBody = registered('@local/a'), bundleStatus = 200, assetsStatus = 404, assetBody = '' } = {}) {
  const asked = []
  const liveGraph = {
    rev: 'new',
    entries: [{ id: '@local/a', rev: 'new', url: '/plugins/??@local/a/client.js&rev=new' }],
    batches: [{ url: '/plugins/??@local/a/client.js&rev=new', entries: ['@local/a'], rev: 'new' }],
  }
  const fetchBundle = async (request) => {
    const url = typeof request === 'string' ? request : String(request?.url ?? '')
    const path = url.replace(/^https?:\/\/[^/]+/u, '')
    asked.push(path)
    if (path.includes('/assets/')) {
      return new Response(assetBody, { status: assetsStatus, headers: { 'content-type': 'text/javascript; charset=utf-8' } })
    }
    if (!path.startsWith('/plugins')) return new Response('', { status: 404, headers: { 'content-type': 'text/plain' } })
    return new Response(bundleBody, { status: bundleStatus, headers: { 'content-type': 'text/javascript; charset=utf-8' } })
  }
  return { graph: () => liveGraph, fetchBundle, asked }
}

const BUNDLE_ROW = '/plugins/??@local/a/client.js&rev=old'
const WIDGET_ROW = 'http://127.0.0.1:62542/dsh-whale/widget.js'

// 1. The reported shape: one real bundle the page boots with, plus a plugin's own route line.
const mixed = await verifyStartup(table(), [BUNDLE_ROW, WIDGET_ROW])
check('a startup line the module table does not serve does not hold the rebuild', mixed.status === 'ok', JSON.stringify(mixed))
check('and the refusal no longer names the route the webServer answers', String(mixed.detail ?? '').includes('widget.js') === false, JSON.stringify(mixed))
check('the skipped line is reported as out of scope, not as silence', mixed.outsideRows === 1, JSON.stringify(mixed))
check('the bundle this page really boots with is still read and frozen', mixed.scripts?.length === 1 && mixed.scripts[0]?.ids?.includes('@local/a') === true, JSON.stringify(mixed))

// 2. A page whose whole startup list is non-table routes (the beauticode report: five of them).
const allOutside = await verifyStartup(table(), [
  '/__beauticode/transport.js', '/__beauticode/atmosphere.js', '/__beauticode/client.js',
])
check('a list made only of a plugin’s own routes is approved', allOutside.status === 'ok', JSON.stringify(allOutside))
check('and nothing is claimed missing', allOutside.missing === undefined && String(allOutside.detail ?? '').includes('404') === false, JSON.stringify(allOutside))

// 3. Narrowing must not loosen: a table address that is really gone still refuses the press.
const gone = await verifyStartup(table({ bundleStatus: 404, bundleBody: '' }), [BUNDLE_ROW])
check('a module bundle that 404s at both revisions still refuses the press', gone.status === 'blocked' && gone.reason === 'missing', JSON.stringify(gone))

// 4. The other shape the table serves: a package's own asset under `/plugins/<pkg>/assets/`. A 404
// there is a plugin whose files are gone, so it stays a refusal — which is why the rule tests the
// route prefix and not only the `??` bundle form.
const assetRow = '/plugins/@local/a/assets/client.js'
const assetGone = await verifyStartup(table(), [assetRow])
check('a package asset the table does not answer still refuses the press', assetGone.status === 'blocked' && assetGone.reason === 'missing', JSON.stringify(assetGone))
const assetLive = await verifyStartup(table({ assetsStatus: 200, assetBody: registered('@local/a') }), [assetRow])
check('and the same asset read whole approves the press', assetLive.status === 'ok', JSON.stringify(assetLive))

// 5. The same misread in the boot snapshot: a row that cannot be read marks the WHOLE snapshot
// incomplete, and an incomplete snapshot is what sends a reload attempt to the reopen prompt.
const snapshotOutside = await captureBootSnapshot(table(), { urls: [BUNDLE_ROW, WIDGET_ROW] })
check('a frozen list holding a non-table route stays complete', snapshotOutside?.complete === true, JSON.stringify(snapshotOutside?.rows ?? null))
check('that row is kept as seen rather than as unreadable', snapshotOutside?.rows?.some((row) => row.url === '/dsh-whale/widget.js' && row.outside === true && row.unreadable !== true), JSON.stringify(snapshotOutside?.rows ?? null))
check('and the bundle row is still frozen with its digest', typeof snapshotOutside?.rows?.find((row) => row.url === '/plugins/??@local/a/client.js&rev=old')?.digest === 'string', JSON.stringify(snapshotOutside?.rows ?? null))

const snapshotGone = await captureBootSnapshot(table({ bundleStatus: 404, bundleBody: '' }), { urls: [BUNDLE_ROW] })
check('a bundle that cannot be read still marks the snapshot incomplete', snapshotGone?.complete === false && snapshotGone?.rows?.[0]?.unreadable === true, JSON.stringify(snapshotGone?.rows ?? null))

// 6. The predicate itself, including the near-miss a prefix test would swallow.
check('the composed bundle address is in scope', isModuleBundleRoute('/plugins/??@local/a/client.js&rev=new') === true)
check('a package asset is in scope', isModuleBundleRoute('/plugins/@local/a/assets/client.js') === true)
check('a full URL to either is in scope', isModuleBundleRoute('http://127.0.0.1:62542/plugins/??@local/a/client.js&rev=new') === true)
check('a plugin route is out of scope', isModuleBundleRoute('/dsh-whale/widget.js') === false)
check('a route that only looks like the prefix is out of scope', isModuleBundleRoute('/pluginsx/thing.js') === false)
check('an empty or missing address is out of scope', isModuleBundleRoute('') === false && isModuleBundleRoute(null) === false)

const failed = checks.filter((row) => !row.pass)
console.log(`\n${checks.length - failed.length}/${checks.length} passed`)
if (failed.length > 0) process.exitCode = 1
