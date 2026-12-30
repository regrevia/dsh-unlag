import assert from 'node:assert/strict'
import { harness } from './support/press-harness.mjs'

const page = harness({ slot: 'sidebar.footer.action', settings: { plugins: false, page: true } })
await page.press()
assert.equal(page.requests.filter(r => r.path.startsWith('/dsh-unlag/reload')).length, 1)
assert.equal(page.navigations.length, 0)
