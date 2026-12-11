// The boot snapshot is ONE record shared by every window: whichever document reported last owns it.
// A mobile-layout window reports its own `/mobile-access/mobile-boot/<hash>.js` script addresses,
// which are short-lived batches only the mobile gateway can serve; once that window is gone those
// addresses 404. The desktop window never asked for them, so its own startup list is entirely fine —
// yet a reader that counts ANY unreadable row in the shared snapshot sends it to "reopen the app".
// These cases pin the fix: a 404 from another document's addresses is not this page missing a
// plugin, while a 404 for a script THIS page really booted with still is.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

process.env.DSH_UNLAG_LOG = join(tmpdir(), 'unlag-boot-gaps-xwindow.log')

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')

const asPath = (url) => String(url).replace(/^https?:\/\/[^/]+/u, '')

// Minimal headless page: enough globals for the plugin module to load and for its probe's
// startupLostPlugins() to run. `boot` is THIS page's own frozen startup list; `rows` is the shared
// snapshot the host answers with. The module registers through the loader; recover the probe the
// same way client-guard.test.mjs does.
function probeOf({ boot, rows, complete = false }) {
  let registration
  const fetch = async (url) => {
    if (asPath(url).startsWith('/dsh-unlag/state')) {
      return new Response(JSON.stringify({ version: 'test', code: 'test', plugins: true, page: true, bootSnapshot: { rev: 'snap', rows, complete } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    return new Response('', { status: 404 })
  }
  const location = { href: 'http://127.0.0.1:62542/', replace() {} }
  const window = {
    __ModuleLoader__: { load: (value) => { registration = value } },
    __DSH_UNLAG_PROBE__: true,
    __DSH_BOOT__: boot,
    location,
    sessionStorage: { getItem: () => '0', setItem() {} },
  }
  const sandbox = {
    window,
    navigator: { language: 'en-US', userAgent: 'Mozilla/5.0 Electron/44.7.0' },
    location,
    document: { activeElement: null, querySelector: () => null },
    sessionStorage: window.sessionStorage,
    fetch,
    URL,
    Response,
    Request,
    Headers,
    Buffer,
    console,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (fn) => fn(),
    Event,
    CustomEvent,
    JSON,
    RegExp,
  }
  sandbox.globalThis = sandbox
  runInNewContext(source, sandbox)
  return registration.factory(() => ({ createElement: () => null })).probe
}

const out = []
const check = (label, ok, extra = '') => {
  out.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra === '' ? '' : `  (${extra})`}`)
  if (!ok) process.exitCode = 1
}

// The shared snapshot from the real incident: two mobile-boot scripts that 404, plus two normal
// plugin batches that answered fine.
const SNAPSHOT = [
  { url: '/plugins/??@local/base/client.js&rev=fd43516f7e54' },
  { url: '/mobile-access/mobile-boot/364546116ba0004473a1e169de9512ecc02bcd81c276ff25368ff5903ff40e2f.js', unreadable: true, code: 404 },
  { url: '/mobile-access/mobile-boot/b77b4be193cfa7c72546acc3f801d5f35507be78f8d7d085c2703ffbd839ad45.js', unreadable: true, code: 404 },
  { url: '/plugins/??@local/settings/client.js&rev=18464a1ef42a' },
]

// The desktop window's OWN startup list: three normal plugin batches, no mobile-boot addresses.
const DESKTOP_BOOT = {
  rev: '7a1c9ce7e947',
  batches: [
    { url: 'plugins/??@local/base/client.js&rev=fd43516f7e54' },
    { url: 'plugins/??@local/chat/client.js&rev=a935538999ff' },
    { url: 'plugins/??@local/settings/client.js&rev=18464a1ef42a' },
  ],
}

// --- the false positive: another window's dead mobile-boot addresses must not implicate this page
{
  const probe = probeOf({ boot: DESKTOP_BOOT, rows: SNAPSHOT })
  check('a 404 from another document\'s addresses does not read as this page missing a plugin', (await probe.startupLostPlugins()) === false)
}

// --- a script THIS page really booted with, now 404: still a genuine gap, still reported
{
  const probe = probeOf({
    boot: { rev: 'x', batches: [{ url: '/mobile-access/mobile-boot/364546116ba0004473a1e169de9512ecc02bcd81c276ff25368ff5903ff40e2f.js' }] },
    rows: SNAPSHOT,
  })
  check('a 404 for a script this page itself booted with is still reported', (await probe.startupLostPlugins()) === true)
}
{
  const probe = probeOf({
    boot: { rev: 'x', batches: [{ url: 'plugins/??@local/base/client.js&rev=fd43516f7e54' }] },
    rows: [{ url: '/plugins/??@local/base/client.js&rev=fd43516f7e54', unreadable: true, code: 404 }],
  })
  check('a 404 for this page\'s own normal batch is still reported', (await probe.startupLostPlugins()) === true)
}

// --- boot.urls form is supported too, not just batches
{
  const probe = probeOf({
    boot: { rev: 'x', urls: ['/mobile-access/mobile-boot/364546116ba0004473a1e169de9512ecc02bcd81c276ff25368ff5903ff40e2f.js'] },
    rows: SNAPSHOT,
  })
  check('the reader also correlates against boot.urls, not only batches', (await probe.startupLostPlugins()) === true)
}

// --- a page that cannot name its own list stays quiet instead of guessing at the shared record
{
  const probe = probeOf({ boot: undefined, rows: SNAPSHOT })
  check('a page with no readable startup list stays quiet rather than reopening the app', (await probe.startupLostPlugins()) === false)
}

// --- a snapshot with nothing unreadable never reports, whatever this page booted with
{
  const probe = probeOf({ boot: DESKTOP_BOOT, rows: [{ url: '/plugins/??@local/base/client.js&rev=fd43516f7e54' }], complete: true })
  check('a fully readable snapshot reports nothing', (await probe.startupLostPlugins()) === false)
}

console.log(out.join('\n'))
if (out.some((line) => line.startsWith('FAIL'))) process.exitCode = 1
