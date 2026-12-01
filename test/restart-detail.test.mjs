import { harness } from './support/press-harness.mjs'

// A press that ends on "the app must be reopened" is the one outcome a person cannot check by
// looking at the screen: the interface is exactly as it was. Which plugins are still waiting for
// that reopen is the only evidence the press has, so it is said rather than left to be guessed.
const page = harness({
  reload: { status: 'done', pending: ['@local/a', '@local/b'], warnings: [], restartReason: null, failedEntries: [] },
})
await page.press()
const said = String(page.notice() ?? '')
if (!/reopened/u.test(said)) {
  throw new Error(`a press that needs a reopen did not say so: ${said}`)
}
if (page.navigations.length !== 0) {
  throw new Error(`a press that needs a reopen rebuilt the page: ${JSON.stringify(page.navigations)}`)
}
if (!/Details/u.test(said)) {
  throw new Error(`a press that needs a reopen offers nothing to check: ${said}`)
}
if (page.detail() !== null) {
  throw new Error(`the names were shown before they were asked for: ${String(page.detail())}`)
}
const opened = String(page.openDetail() ?? '')
if (!opened.includes('@local/a') || !opened.includes('@local/b')) {
  throw new Error(`the plugins still waiting were not named: ${opened}`)
}
// Asking for the names adds them under the sentence; the sentence itself stays, so the press is
// still explained after the list is open.
if (!/^This change needs the app reopened before it can apply/u.test(String(page.notice() ?? ''))) {
  throw new Error(`asking for the names changed the sentence the press left: ${String(page.notice())}`)
}
console.log('PASS a press that needs a reopen names the plugins still waiting')

// The same press in the interface's other language: the names are the same, the sentence around
// them is not.
const zh = harness({
  language: 'zh-CN',
  documentLang: 'zh-CN',
  browserLanguages: ['zh-CN'],
  reload: { status: 'done', pending: ['@local/a'], warnings: [], restartReason: null, failedEntries: [] },
})
await zh.press()
const zhSaid = String(zh.notice() ?? '')
if (!/重新打开应用/u.test(zhSaid)) {
  throw new Error(`a press that needs a reopen did not say so in Chinese: ${zhSaid}`)
}
if (!/详情/u.test(zhSaid)) {
  throw new Error(`a Chinese press that needs a reopen offers nothing to check: ${zhSaid}`)
}
const zhOpened = String(zh.openDetail() ?? '')
if (!zhOpened.includes('@local/a') || !/重新打开应用/u.test(zhOpened)) {
  throw new Error(`the Chinese names were not said: ${zhOpened}`)
}
console.log('PASS the same names are said in the interface language')

// The update ran out of the page's wait and only finished afterwards: the names the app gave at
// the start of the press are still the ones that are pending, and still the ones said.
const late = harness({
  reload: { status: 'applying', pending: [], operationId: 7, warnings: [], restartReason: null, failedEntries: [] },
  lateOperation: (requestId) => ({ id: 7, status: 'done', pending: 2, failed: 0, restart: null, healthReadable: true, requestId }),
})
await late.press()
const lateSaid = String(late.notice() ?? '')
if (!/reopened/u.test(lateSaid)) {
  throw new Error(`an update that finished late did not ask for a reopen: ${lateSaid}`)
}
// The app never named the leftover plugins on this path, and a press that invents names is worse
// than one that says less: the sentence stays, the way to open it does not appear.
if (late.detail() !== null || /Details/u.test(lateSaid)) {
  throw new Error(`an update that named nothing offered names anyway: ${lateSaid} / ${String(late.detail())}`)
}
if (late.navigations.length !== 0) {
  throw new Error(`an update that finished late rebuilt the page: ${JSON.stringify(late.navigations)}`)
}
console.log('PASS an update that finished late asks for a reopen without inventing names')
