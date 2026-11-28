import { harness } from './support/press-harness.mjs'

let reads = 0
const page = harness({
  reload: new Error('the route was replaced while it answered'),
  lateOperation: (requestId) => ({
    id: 1,
    status: ++reads < 5 ? 'applying' : 'done',
    pending: 0,
    failed: 0,
    restart: null,
    healthReadable: true,
    requestId,
  }),
})
await page.press()
if (page.navigations.length !== 1) {
  throw new Error(`slow named update did not rebuild: ${JSON.stringify(page.navigations)}`)
}
if (page.requests.some((request) => request.path.includes('event=plugin-held') && request.path.includes('gate=failed'))) {
  throw new Error('slow named update was reported as failed')
}
console.log('PASS slow named update is read through to done and rebuilds')

// The other end of the same wait: an app that is asked about the press and never says anything.
// Nothing hands the bound its trigger here: the page's clock is moved forward, and the bound a
// whole press has goes off on its own while the press is still reading. That is the only version of
// this path that can be believed, because a bound fired by hand proves the sentence and not the wait.
const hang = harness({
  manualFromMs: 400,
  holdStateAfterReload: true,
  reload: new Error('the route was replaced while it answered'),
})
const running = hang.press()
// The press reaches its read and waits there; a few turns of the loop are enough for the wait the
// read sits behind to be queued on the page's own clock.
for (let turn = 0; turn < 4; turn += 1) await new Promise((resolve) => setImmediate(resolve))
const waited = hang.timerDelays()
if (waited.length === 0) {
  throw new Error('a press that is still working holds no wait at all')
}
await hang.advance(45000) // ui-copy-ignore
if (!/No answer in time/u.test(String(hang.notice()))) {
  throw new Error(`a press that ran out of time did not say so: ${String(hang.notice())}`)
}
if (hang.render().button.props.style.opacity !== 0.75) {
  throw new Error(`a press that ran out of time left the button held: ${String(hang.render().button.props.style.opacity)}`)
}
if (hang.navigations.length !== 0) {
  throw new Error(`a press that ran out of time still rebuilt the page: ${JSON.stringify(hang.navigations)}`)
}
if (!hang.requests.some((request) => request.path.includes('event=stalled'))) {
  throw new Error('a press that ran out of time was not written down')
}
if (hang.clock() < 45000) { // ui-copy-ignore
  throw new Error(`the bound went off before its own time: ${String(hang.clock())}`)
}
// What is still on the clock is the read the press gave up on waiting for: it belongs to an answer
// that never came, so it is left to finish its own bound instead of being cut short here. Every
// bound the read takes is one of its own, and it must end without saying anything new.
const said = String(hang.notice())
const behind = hang.timerDelays()
if (behind.some((ms) => ms !== 12000)) { // ui-copy-ignore
  throw new Error(`a press that ran out of time left waits it did not ask for: ${JSON.stringify(behind)}`)
}
await hang.advance(400000) // ui-copy-ignore
if (hang.timerCount() !== 0) {
  throw new Error(`a press that ran out of time left ${String(hang.timerCount())} wait(s) behind: ${JSON.stringify(hang.timerDelays())}`)
}
if (hang.timerErrors().length !== 0) {
  throw new Error(`a queued wait threw while it ran: ${String(hang.timerErrors()[0])}`)
}
if (String(hang.notice()) !== said) {
  throw new Error(`a press that already answered said something else later: ${String(hang.notice())}`)
}
if (hang.navigations.length !== 0) {
  throw new Error(`a press that ran out of time rebuilt the page after answering: ${JSON.stringify(hang.navigations)}`)
}
void running
console.log('PASS a press that is never answered runs out of time on its own and says so once')

// The pace the reading keeps is one number, and it is the number the bound was measured against: a
// page that asks for a slower one is slowed only as far as the deadline still has room for, and a
// page that asks for a faster one is not allowed below the floor. Both ends are read off the waits
// the page actually queues, not off the arithmetic that produced them.
async function tailPace(valve) {
  let answered = 0
  const page = harness({
    manualFromMs: 100,
    reload: new Error('the route was replaced while it answered'),
    pageSlowPollMs: valve,
    // An update that never ends keeps the reading at its own pace for as long as the page watches.
    lateOperation: (requestId) => ({
      id: 1, status: ++answered < 60 ? 'applying' : 'done', pending: 0, failed: 0, restart: null, healthReadable: true, requestId,
    }),
  })
  const running = page.press()
  const settle = async (turns = 6) => { for (let turn = 0; turn < turns; turn += 1) await new Promise((resolve) => setImmediate(resolve)) }
  await settle()
  // Past the three opening waits: everything still queued belongs to the reading's own pace.
  for (const opening of [500, 1200, 2500]) { await page.advance(opening); await settle() }
  const pace = page.timerDelays().filter((ms) => ms !== 45000 && ms !== 12000) // ui-copy-ignore
  for (let step = 0; step < 80; step += 1) { await page.advance(2000); await settle(2) }
  await running.catch(() => {})
  return pace
}

const paceIs = async (valve, want, why) => {
  const pace = await tailPace(valve)
  if (pace.length !== 1 || pace[0] !== want) {
    throw new Error(`${why}: asked ${String(valve)}, waited ${JSON.stringify(pace)}`)
  }
  console.log(`PASS  a reading paced at ${String(valve)} ms waits ${String(want)} ms: ${why}`)
}

await paceIs(null, 1400, 'a page that asks for nothing reads at the pace that ships') // ui-copy-ignore
await paceIs(900, 900, 'a faster pace is what the page asked for')
await paceIs(50, 200, 'the floor is the fastest a page may read')
await paceIs(5000, 1515, 'the deadline leaves room for no slower pace than this')
await paceIs(Number.NaN, 1400, 'a pace that is not a number falls back to the shipped one') // ui-copy-ignore
await paceIs(-10, 1400, 'a pace below zero falls back to the shipped one') // ui-copy-ignore
