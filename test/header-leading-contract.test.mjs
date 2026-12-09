import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

// The regression in #25 was hidden by an invented useSession prop. Load only the real leading
// wrapper and feed it the actual root-slot contract, rather than Session-scoped Slot props.
let registration = null
const sandbox = {
  window: { __ModuleLoader__: { load: (value) => { registration = value } } },
  document: { documentElement: { lang: 'en-US' }, referrer: '' },
  navigator: { language: 'en-US', userAgent: '' },
  sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  fetch: async () => { throw new Error('offline') },
  URL,
  setTimeout,
  clearTimeout,
}
runInNewContext(readFileSync(new URL('../client.js', import.meta.url), 'utf8'), sandbox)
const React = { createElement: (type, props) => ({ type, props }) }
const plugin = registration.factory(() => React)
const slots = []
plugin.apply({
  get: () => undefined,
  slots: {
    inject: (_name, effect) => effect(),
    register: (config, component) => {
      slots.push({ name: config.name, component })
      return () => {}
    },
  },
})
const leading = slots.find((entry) => entry.name === 'conversation.header.leading')
const visible = (byId) => leading.component({ useSessions: (select) => select({ byId }) }) !== null
const out = []
const check = (label, ok) => {
  out.push(`${ok ? 'PASS' : 'FAIL'}  ${label}`)
  if (!ok) process.exitCode = 1
}
check('the real leading props are consumed', leading !== undefined && !leading.component.toString().includes('({ useSession }'))
check('no Session keeps the leading refresh', visible({}) === true)
check('a blank new Session keeps the leading refresh', visible({ s1: { retainedBy: { mainView: 1 }, blank: true } }) === true)
check('an existing main-view Session hides the duplicate', visible({ s1: { retainedBy: { mainView: 1 }, blank: false } }) === false)
check('a catalog Session outside the main view does not hide it', visible({ s2: { retainedBy: {}, blank: false } }) === true)
check('an updated main-view Session is read on every render',
  visible({ s1: { retainedBy: { mainView: 1 }, blank: false } }) === false && visible({}) === true)
console.log(out.join('\n'))
