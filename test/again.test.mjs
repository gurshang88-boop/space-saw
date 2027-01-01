import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const CODE = readFileSync(new URL('../web/js/again.js', import.meta.url), 'utf8')
/** Runs the file in a stand-in page, and hands back a way to lose a file. */
function open(tries = null) {
  const [listeners, saved, said] = [{}, new Map(tries === null ? [] : [['tries', String(tries)]]), []]
  let reloads = 0
  const page = {
    addEventListener: (type, run) => { listeners[type] = run },
    sessionStorage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) },
    document: { querySelector: () => ({ append: (words) => said.push(words) }) },
    location: { reload: () => { reloads += 1 } }, setTimeout: (run) => run(),
  }
  vm.runInNewContext(CODE, Object.assign(page, { window: page }))
  return { page, saved, said, lose: (target) => listeners.error({ target }), load: () => listeners.load(), reloads: () => reloads }
}

test('a lost script or style loads the page again', () => {
  const { lose, reloads, saved } = open()
  lose({ tagName: 'SCRIPT' })
  assert.equal(reloads(), 1)
  assert.equal(saved.get('tries'), '1')
  lose({ tagName: 'LINK', rel: 'stylesheet' })
  assert.equal(reloads(), 2)
})
test('a lost picture or a normal error does not', () => {
  const { lose, reloads } = open()
  lose({ tagName: 'IMG' })
  lose(undefined)
  assert.equal(reloads(), 0)
})
test('it gives up after three tries, and says so', () => {
  const { lose, reloads, said } = open(3)
  lose({ tagName: 'SCRIPT' })
  assert.equal(reloads(), 0)
  assert.match(said[0], /Check the wifi/)
})
test('once the page works, the count starts over', () => {
  const { page, load, saved } = open(2)
  page.spaceSaw = {}
  load()
  assert.equal(saved.has('tries'), false)
})
test('both pages load it before anything else', () => {
  for (const name of ['index', 'demo']) {
    const html = readFileSync(new URL(`../web/${name}.html`, import.meta.url), 'utf8')
    const at = html.indexOf('<script src="/js/again.js"></script>')
    assert.ok(at > 0 && at < html.indexOf('rel="stylesheet"'), name)
  }
})
