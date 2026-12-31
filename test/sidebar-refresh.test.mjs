import assert from 'node:assert/strict'
import { harness } from './support/press-harness.mjs'

const page = harness({ slot: 'sidebar.footer.action', settings: { plugins: false, page: true } })
await page.press()
assert.equal(page.requests.filter(r => r.path.startsWith('/dsh-unlag/reload')).length, 1)
assert.equal(page.navigations.length, 0)

const hidden = harness({ slot: 'sidebar.footer.action', settings: { showSidebarButton: false } })
hidden.render()
await new Promise(resolve => setImmediate(resolve))
assert.equal(hidden.render().tree, null)
assert.ok(harness({ settings: { showSidebarButton: false } }).render().button)

const settings = { plugins: false, page: true }
const header = harness({ settings })
await header.openMenu()
await header.toggle(3)
assert.equal(settings.showSidebarButton, false)
assert.equal(settings.plugins, false)
assert.equal(settings.page, true)
await header.toggle(3)
assert.equal(settings.showSidebarButton, true)
assert.ok(!header.requests.some(r => r.path.startsWith('/dsh-unlag/reload')))
