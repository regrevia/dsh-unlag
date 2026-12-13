/**
 * The startup check reads the ids a script registers through `__ModuleLoader__.load`. A plugin may
 * ship its own prebuilt bundle and hand the loader a name instead of an inline string — DSH's
 * loader reads the value at run time, so the literal the body already gave that name is the id.
 * Reading only literal ids refused such a bundle forever (`does not register …`) and the page was
 * never rebuilt, while the very same bundle loads fine in the app. A bundler may also wrap the call
 * itself, moving the argument object out of the literal call — the id is then the one that object
 * names, next to the loader's load-wrap hook.
 */
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

process.env.DSH_UNLAG_LOG = join(mkdtempSync(join(tmpdir(), 'dsh-unlag-reg-shape-')), 'host.log')

const { verifyStartupRows } = await import('../index.js')

const graphFor = (...ids) => ({ rev: 'test', entries: ids.map((id) => ({ id, rev: 'test' })), batches: [] })
const answerWith = (body) => async () => ({ status: 200, arrayBuffer: async () => Buffer.from(body) })
const rowFor = (id) => `/plugins/??${id}/client.js&rev=test`

{
  const body = 'var clientModuleId = "dsh-x";\nwindow.__ModuleLoader__.load({ id: clientModuleId, factory: () => ({}) });'
  const verdict = await verifyStartupRows(graphFor('dsh-x'), answerWith(body), [rowFor('dsh-x')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a name the body declares before the call is the id it registers')
}
{
  const body = 'let picked = "dsh-x";\nconst other = "dsh-y";\nwindow.__ModuleLoader__.load({ id: picked, factory: () => ({}) });'
  const verdict = await verifyStartupRows(graphFor('dsh-x'), answerWith(body), [rowFor('dsh-x')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  the declaration that matches the name is the one read')
}
{
  const body = 'var clientModuleId = "dsh-x";\nwindow.__ModuleLoader__.load({ id: clientModuleId, factory: () => ({}) });'
  const verdict = await verifyStartupRows(graphFor('dsh-y'), answerWith(body), [rowFor('dsh-y')])
  assert.equal(verdict.status, 'blocked', JSON.stringify(verdict))
  assert.equal(verdict.reason, 'register')
  console.log('PASS  a name that holds another id does not register the row')
}
{
  const body = 'window.__ModuleLoader__.load({ id: late, factory: () => ({}) });\nvar late = "dsh-late";'
  const verdict = await verifyStartupRows(graphFor('dsh-late'), answerWith(body), [rowFor('dsh-late')])
  assert.equal(verdict.status, 'blocked', JSON.stringify(verdict))
  assert.equal(verdict.reason, 'register')
  assert.match(verdict.detail, /读不出值/u)
  console.log('PASS  a name given a value after the call registers nothing, and the refusal says why')
}
{
  const body = 'window.__ModuleLoader__.load({ id: ' + '`dsh-tpl`' + ', factory: () => ({}) });'
  const verdict = await verifyStartupRows(graphFor('dsh-tpl'), answerWith(body), [rowFor('dsh-tpl')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a template literal id is still read')
}
{
  // The prebuilt bundle the issue named: a name declared ~1.1 KB before the call, in a big file.
  const filler = '/* ' + 'x'.repeat(1100) + ' */'
  const body = `${filler}\nvar clientModuleId = "ds-harness-remote";\nwindow.__ModuleLoader__.load({ id: clientModuleId, factory: () => ({}), requires: [] });`
  const verdict = await verifyStartupRows(graphFor('ds-harness-remote'), answerWith(body), [rowFor('ds-harness-remote')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a prebuilt bundle that names its id no longer reads as "does not register"')
}
{
  // The wrapper shape a shipped bundle carries (dsh-cost-meter ≥ 1.9.49): the bundler reads the
  // loader's load-wrap hook and forwards its own argument object, so the literal
  // `__ModuleLoader__.load(` never appears while the very same bundle loads fine in the app.
  const body = ';(function ($e) { const Oe = window.__ModuleLoader__, ye = Oe[Symbol.for("@dsh-plugin/dsh-loader:load-wrap")]; return ($e.id === "dsh-cost-meter" && Oe.load === ye?.ours && typeof ye.original === "function" ? ye.original : Oe.load).call(Oe, $e) })({ id: "dsh-cost-meter", factory: () => ({}) });'
  const verdict = await verifyStartupRows(graphFor('dsh-cost-meter'), answerWith(body), [rowFor('dsh-cost-meter')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a bundle whose load call is wrapped by the load-wrap hook still reads as registered')
}
{
  // The wrapper shape alone must not open the door: an id/factory object literal with no load-wrap
  // marker nearby is not a registration.
  const body = 'const registry = ({ id: "dsh-ghost", factory: () => ({}) });'
  const verdict = await verifyStartupRows(graphFor('dsh-ghost'), answerWith(body), [rowFor('dsh-ghost')])
  assert.equal(verdict.status, 'blocked', JSON.stringify(verdict))
  assert.equal(verdict.reason, 'register')
  console.log('PASS  an id/factory literal with no load-wrap marker nearby still registers nothing')
}
{
  // The shape issue #10 named: a bundle wraps the loader's argument in a function of its own, not the
  // loader's load-wrap hook. dsh-ppt 0.20.5 carries it; the literal `__ModuleLoader__.load(` exists,
  // but its first argument is a call, so the inline-object shape never reaches the id.
  const body = "window.__ModuleLoader__.load(__stardustUpdatesWrap({ id: 'dsh-ppt', factory: require => ({}) }));"
  const verdict = await verifyStartupRows(graphFor('dsh-ppt'), answerWith(body), [rowFor('dsh-ppt')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a bundle that wraps the load call in its own helper still reads as registered')
}
{
  // That shape must not turn any nested id/factory literal into a registration: the id has to be the
  // one the loader is handed, so a call naming another plugin leaves this row unregistered.
  const body = "window.__ModuleLoader__.load(__stardustUpdatesWrap({ id: 'dsh-other', factory: require => ({}) }));"
  const verdict = await verifyStartupRows(graphFor('dsh-wrapper-ghost'), answerWith(body), [rowFor('dsh-wrapper-ghost')])
  assert.equal(verdict.status, 'blocked', JSON.stringify(verdict))
  assert.equal(verdict.reason, 'register')
  console.log('PASS  a helper-wrapped call naming another plugin registers nothing for this row')
}

{
  // The shape a real 9.7 MB bundle carried (dsh-opencode-ip-guard): a documentation comment above the
  // plugin writes the loader call out as prose, and the module below it registers through a local
  // alias of the loader global with a name declared between the two. Reading the comment as a call
  // put the name 530 bytes "after" it, so the id the real call passes never resolved and a valid
  // plugin read as "does not register" forever. The comment is not a call, and a name is read at the
  // offset of the id it fills rather than at the start of whatever looked like a call.
  const body =
    '/**\n * Registers with `window.__ModuleLoader__.load({ id, factory })` when the host boots.\n */\n' +
    'var PLUGIN_ID = "dsh-opencode-ip-guard"\n' +
    'var loader = window.__ModuleLoader__\n' +
    'loader.load({ id: PLUGIN_ID, factory: () => ({}) })'
  const verdict = await verifyStartupRows(graphFor('dsh-opencode-ip-guard'), answerWith(body), [rowFor('dsh-opencode-ip-guard')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a comment that writes the load call out is not a registration')
}
{
  // The same alias with no real call: a comment cannot register a plugin by itself.
  const body = '/**\n * The host calls `window.__ModuleLoader__.load({ id, factory })` at startup.\n */\nvar PLUGIN_ID = "dsh-commented"\n'
  const verdict = await verifyStartupRows(graphFor('dsh-commented'), answerWith(body), [rowFor('dsh-commented')])
  assert.equal(verdict.status, 'blocked', JSON.stringify(verdict))
  assert.equal(verdict.reason, 'register')
  console.log('PASS  a comment alone still registers nothing')
}
{
  // Text inside a string is text, however much it looks like the call.
  const body = 'const note = "window.__ModuleLoader__.load({ id: \'dsh-in-string\', factory })"\n'
  const verdict = await verifyStartupRows(graphFor('dsh-in-string'), answerWith(body), [rowFor('dsh-in-string')])
  assert.equal(verdict.status, 'blocked', JSON.stringify(verdict))
  assert.equal(verdict.reason, 'register')
  console.log('PASS  a string that spells the call never registers the id it spells')
}
{
  // A local the body assigned the loader global to is the loader: a bundle that keeps
  // `const loader = window.__ModuleLoader__` registers through it.
  const body = 'const loader = window.__ModuleLoader__\nloader.load({ id: "dsh-alias", factory: () => ({}) })\n'
  const verdict = await verifyStartupRows(graphFor('dsh-alias'), answerWith(body), [rowFor('dsh-alias')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a local alias of the loader global registers like the global')
}
{
  // dsh-plugin-update-entry 1.0.3 hands the loader a name bound to the object, not an inline one:
  // `const REGISTRATION = { id: PACKAGE_ID, factory }` then `load(REGISTRATION)`.
  const body = "const PACKAGE_ID = 'dsh-via-object';\nconst REGISTRATION = { id: PACKAGE_ID, factory () { return {} } };\nwindow.__ModuleLoader__.load(REGISTRATION);"
  const verdict = await verifyStartupRows(graphFor('dsh-via-object'), answerWith(body), [rowFor('dsh-via-object')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a name bound to an argument object is registered with the id that object names')
}
{
  const body = "const REGISTRATION = { id: 'dsh-via-object-literal', factory: () => ({}) };\nwindow.__ModuleLoader__.load(REGISTRATION);"
  const verdict = await verifyStartupRows(graphFor('dsh-via-object-literal'), answerWith(body), [rowFor('dsh-via-object-literal')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a name bound to a literal-id object is registered too')
}
{
  // The object the name holds names another id: nothing is registered for this row.
  const body = "const REGISTRATION = { id: 'dsh-other', factory: () => ({}) };\nwindow.__ModuleLoader__.load(REGISTRATION);"
  const verdict = await verifyStartupRows(graphFor('dsh-via-object-miss'), answerWith(body), [rowFor('dsh-via-object-miss')])
  assert.equal(verdict.status, 'blocked', JSON.stringify(verdict))
  assert.equal(verdict.reason, 'register')
  console.log('PASS  a name bound to another id does not register the row')
}
{
  // An object with no id is still no registration: reading a variable must not become a yes.
  const body = "const REGISTRATION = { factory: () => ({}) };\nwindow.__ModuleLoader__.load(REGISTRATION);"
  const verdict = await verifyStartupRows(graphFor('dsh-via-object-noid'), answerWith(body), [rowFor('dsh-via-object-noid')])
  assert.equal(verdict.status, 'blocked', JSON.stringify(verdict))
  assert.equal(verdict.reason, 'register')
  console.log('PASS  a name bound to an object with no id still registers nothing')
}
{
  // A name bound to an object literal only after the call is not a value yet.
  const body = "window.__ModuleLoader__.load(REGISTRATION);\nconst REGISTRATION = { id: 'dsh-object-late', factory: () => ({}) };"
  const verdict = await verifyStartupRows(graphFor('dsh-object-late'), answerWith(body), [rowFor('dsh-object-late')])
  assert.equal(verdict.status, 'blocked', JSON.stringify(verdict))
  assert.equal(verdict.reason, 'register')
  console.log('PASS  an object given to the name after the call registers nothing')
}
{
  // The real batch shape: the registration uses a name, other plugins in the same script use
  // literals, so the refusal has to be the plain one and there is no such refusal now.
  const body = "const REGISTRATION = { id: 'dsh-batch-a', factory: () => ({}) };\nwindow.__ModuleLoader__.load(REGISTRATION);\nwindow.__ModuleLoader__.load({ id: 'dsh-batch-b', factory: () => ({}) });"
  const graph = { rev: 'test', entries: [{ id: 'dsh-batch-a', rev: 'test' }, { id: 'dsh-batch-b', rev: 'test' }], batches: [] }
  const verdict = await verifyStartupRows(graph, answerWith(body), [rowFor('dsh-batch-a'), rowFor('dsh-batch-b')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a batch mixing a named object and a literal reads both ids')
}
{
  // #28: a prebuilt bundle guards the loader read with a typeof check and calls through the name.
  const body = '(function () { var loader = typeof globalThis !== "undefined" ? globalThis.__ModuleLoader__ : undefined; if (loader === undefined) return; loader.load({ id: "dsh-guarded", factory: function () {} }); })();'
  const verdict = await verifyStartupRows(graphFor('dsh-guarded'), answerWith(body), [rowFor('dsh-guarded')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a guarded loader read still counts as the registration it makes')
}
{
  const body = '(function () { const loader = window.__ModuleLoader__ || null; loader.load({ id: "dsh-fallback", factory: () => ({}) }); })();'
  const verdict = await verifyStartupRows(graphFor('dsh-fallback'), answerWith(body), [rowFor('dsh-fallback')])
  assert.equal(verdict.status, 'ok', JSON.stringify(verdict))
  console.log('PASS  a reference with a fallback is the loader too')
}
{
  // The refusal still holds where the body never holds the loader: the guard picks the other
  // branch, the name holds a property, or the loader arrives from a call.
  const shapes = [
    'var loader = typeof globalThis !== "undefined" ? undefined : globalThis.__ModuleLoader__;',
    'var loader = globalThis.__ModuleLoader__.factory;',
    'var loader = getLoader();',
  ]
  for (const line of shapes) {
    const body = `(function () { ${line} if (loader === undefined) return; loader.load({ id: "dsh-unheld", factory: () => ({}) }); })();`
    const verdict = await verifyStartupRows(graphFor('dsh-unheld'), answerWith(body), [rowFor('dsh-unheld')])
    assert.equal(verdict.status, 'blocked', JSON.stringify(verdict))
    assert.equal(verdict.reason, 'register')
  }
  console.log('PASS  a name that never holds the loader still registers nothing')
}
{
  // The refusal names the plugins before the address, so a long address cannot cut them off.
  const body = 'window.__ModuleLoader__.load({ id: "dsh-served", factory: () => ({}) });'
  const verdict = await verifyStartupRows(graphFor('dsh-wanted'), answerWith(body), [`/plugins/??dsh-wanted/client.js&rev=${'r'.repeat(400)}`])
  assert.equal(verdict.status, 'blocked', JSON.stringify(verdict))
  assert.match(verdict.detail, /^dsh-wanted is not registered by /u)
  console.log('PASS  the refused plugin is named before the address')
}
