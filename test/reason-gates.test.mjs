/**
 * Every refusal the app can answer a press with has to reach the person as its own line. The app
 * names a gate in its answer; the page turns that name into copy. A gate that lands on the generic
 * line tells the person to look at the wrong thing, and a name the table does not own (a word from
 * a newer app, or a prototype name like `constructor`) must fall back to the generic line instead
 * of resolving to whatever that name happens to be.
 */
import { readFileSync } from 'node:fs'
import { harness } from './support/press-harness.mjs'

const out = []
const check = (label, ok, extra = '') => {
  out.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra === '' ? '' : `  (${extra})`}`)
  if (!ok) process.exitCode = 1
}

const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const tableOf = (marker) => {
  const line = client.split('\n').find((one) => one.includes(marker))
  const body = line.slice(line.indexOf('{') + 1, line.lastIndexOf('}'))
  return [...body.matchAll(/([a-zA-Z]+):\s*'([^']*)'/gu)].map((m) => ({ key: m[1], copy: m[2] }))
}
const zh = tableOf("? { list: '读不到启动信息'")
const en = tableOf(": { list: 'startup info is unavailable'")
const gatesAt = client.indexOf('const VERIFY_GATES')
const gatesBody = client.slice(gatesAt, client.indexOf('};', gatesAt))
const gates = [...gatesBody.matchAll(/([a-zA-Z]+):\s*'([a-z]+)'/gu)].map((m) => ({ gate: m[1], key: m[2] }))

// The table and the copy have to agree before any press is driven: a gate pointing at a key no
// table owns would answer with a line nobody wrote.
const zhKeys = zh.map((row) => row.key)
const enKeys = en.map((row) => row.key)
const strayGates = gates.filter((row) => !zhKeys.includes(row.key) || !enKeys.includes(row.key))
check('every gate lands on a line that exists in both languages', strayGates.length === 0, strayGates.map((row) => `${row.gate}->${row.key}`).join(','))
check('the gate table is read at all', gates.length >= 12, String(gates.length))

// Proof a gate landed: the notice carries the copy for the key the gate maps to, and not the
// generic line that would let a wrong mapping pass unnoticed.
const lineFor = (table, key) => table.find((row) => row.key === key)?.copy ?? ''
const comesTo = (said, key) => {
  const wanted = lineFor(en, key)
  const generic = lineFor(en, 'list')
  const hit = said.includes(wanted)
  return { ok: hit && (key === 'list' || !said.includes(generic)), wanted }
}

// Each gate the app can name reaches the person as its own line, in English.
const seen = new Set()
for (const row of gates) {
  if (seen.has(row.gate)) continue
  seen.add(row.gate)
  const page = harness({ verifyAnswer: { status: 'blocked', reason: row.gate } })
  await page.press()
  const said = String(page.notice())
  const landed = comesTo(said, row.key)
  check(`a ${row.gate} refusal says its own line`, landed.ok, said)
  const raw = page.openDetail()
  check(`a ${row.gate} refusal names the gate it came from`, raw === row.gate, String(raw))
}

// The same press in a Chinese page says the same thing in Chinese.
for (const gate of ['entries', 'boot', 'slow', 'register', 'dependencies']) {
  const key = gates.find((row) => row.gate === gate)?.key ?? 'list'
  const page = harness({ language: 'zh-CN', verifyAnswer: { status: 'blocked', reason: gate } })
  await page.press()
  const said = String(page.notice())
  const wanted = lineFor(zh, key)
  check(`a Chinese page says the ${gate} line itself`, said.includes(wanted), `${wanted} | ${said}`)
}

// A word this table does not own is not a reason: it falls back to the generic line rather than
// to a prototype member, which would put `function Object() { [native code] }` on screen.
for (const odd of ['constructor', '__proto__', 'toString', 'fromANewerApp']) {
  const page = harness({ verifyAnswer: { status: 'blocked', reason: odd } })
  await page.press()
  const said = String(page.notice())
  check(`a refusal named ${odd} falls back to the generic line`, said.includes(lineFor(en, 'list')) && !/native code|prototype/iu.test(said), said)
  const raw = page.openDetail()
  check(`and still hands the app's own word over on request`, raw === odd, String(raw))
}

console.log(out.join('\n'))
