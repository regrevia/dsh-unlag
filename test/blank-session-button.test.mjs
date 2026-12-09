import { pathToFileURL } from 'node:url'
import { stablePage } from './stability-client-button.test.mjs'

const out = []
const check = (label, ok, extra = '') => {
  out.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${extra === '' ? '' : `  (${extra})`}`)
  if (!ok) process.exitCode = 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const page = await stablePage({ session: undefined })
  const leading = page.registrations.findIndex((row) => row.name === 'conversation.header.leading')
  check('the original Session utility registration is unchanged',
    page.registrations.some((row) => row.name === 'conversation.session.header.utilities' && row.id === 'dsh-unlag' && row.order === 29),
    JSON.stringify(page.registrations))
  check('the global leading seat has its own entry', leading >= 0, JSON.stringify(page.registrations))

  page.mountRegistration(leading)
  check('a page without a Session shows the leading button', page.button() !== null)
  await page.rightClick()
  check('its menu opens towards the page', page.menu()?.props.style.left === 0 && page.menu()?.props.style.right === 'auto',
    JSON.stringify(page.menu()?.props.style))

  page.set({ session: { id: 's1' } })
  page.instance().mount()
  check('a main-view Session hides the leading copy', page.button() === null && page.rendered() === false)

  page.mountRegistration(0)
  check('the original button still appears inside a Session', page.button() !== null)
  page.set({ session: { id: 's1', blank: true } })
  page.mountRegistration(leading)
  check('a blank new Session keeps the leading button because its utility row is hidden', page.button() !== null)
  page.set({ session: { id: 's1' } })
  page.instance().mount()
  check('leaving that new Session hides the copy again', page.button() === null)
  page.set({ session: undefined })
  page.mountRegistration(leading)
  await page.press()
  check('the leading button runs the same press', page.navved() === 1, String(page.navved()))
  check('neither seat caused a render error', page.errors.length === 0, page.errors.map(String).join(' | '))

  const cycles = await stablePage({ session: undefined })
  const seat = cycles.registrations.findIndex((row) => row.name === 'conversation.header.leading')
  cycles.mountRegistration(seat)
  await cycles.rightClick()
  const startupReads = cycles.count('/dsh-unlag/state')
  check('a visible leading menu has document listeners', cycles.listenerCount('document') > 0)
  cycles.set({ session: { id: 's1' } })
  cycles.instance().mount()
  check('hiding unmounts its menu and listeners', cycles.button() === null && cycles.listenerBalance('document') === 0)
  cycles.set({ session: undefined })
  cycles.instance().mount()
  check('returning to blank mounts one fresh button', cycles.buttonCount() === 1)
  check('hiding never reruns Session-scoped startup checks', cycles.count('/dsh-unlag/state') === startupReads,
    `${startupReads} -> ${cycles.count('/dsh-unlag/state')}`)
  cycles.unmount()
  check('unmount leaves no listeners behind', cycles.listenerBalance('document') === 0 && cycles.listenerBalance('window') === 0)

  console.log(out.join('\n'))
}
