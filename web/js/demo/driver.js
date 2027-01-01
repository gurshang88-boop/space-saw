/** Uses the real app in the frame the way a person would: typing, pressing and holding its own buttons. */
const LETTER_MS = 95
const READ_MS = 650
const HOLD_AT = 0.72

export function createDriver({ frame, hand, run }) {
  const app = () => frame.contentWindow.spaceSaw
  const page = () => frame.contentDocument
  const isSeen = (element) => element.getClientRects().length > 0
  const find = (selector, says = '') => [...page().querySelectorAll(selector)].find((e) => isSeen(e) && !e.disabled && e.textContent.trim().startsWith(says))
  const isAt = (id) => app().screen()?.landfill?.id === id

  /** Presses the first button that starts with these words. */
  async function press(says, selector = 'button') {
    const target = await run.until(() => find(selector, says))
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    await hand.to(target)
    run.check()
    await hand.tap()
    run.check()
    target.click()
    return target
  }

  /** Presses a button nobody can see right now, because only the 3D world is on screen. */
  async function poke(says, selector = 'button') {
    const target = await run.until(() => find(selector, says))
    target.click()
  }

  return {
    app, find, press,
    until: run.until, wait: run.wait, follow: run.follow,
    poke,
    screen: () => app().screen(),
    near: () => app().screen().near(),
    extra: () => app().screen()?.extra?.() ?? null,
    /** Puts the pointer away while there is something to watch. */
    rest: () => hand.hide(),
    async home() {
      closePanel()
      if (page().body.dataset.at !== 'home') app().home()
      await run.until(() => find('#town'))
    },
    /** Types into the search box, letter by letter, and picks the first answer. */
    async type(text) {
      closePanel()
      const box = await run.until(() => find('#town') ?? find('#top'))
      await hand.to(box, 0.3)
      box.focus({ preventScroll: true })
      for (let length = 1; length <= text.length; length += 1) {
        box.value = text.slice(0, length)
        box.dispatchEvent(new Event('input', { bubbles: true }))
        await run.wait(LETTER_MS)
      }
      const first = await run.until(() => find('[role="option"]', text))
      await run.wait(READ_MS)
      await hand.to(first, 0.3)
      await hand.tap()
      run.check()
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      hand.hide()
    },
    /** Picks something from a menu, the way a person would. */
    async choose(selector, value) {
      const menu = await run.until(() => find(selector))
      await hand.to(menu)
      run.check()
      await hand.tap()
      run.check()
      menu.value = value
      menu.dispatchEvent(new Event('change', { bubbles: true }))
    },
    /** Waits for the flight to land. */
    arrive: (id) => run.until(() => isAt(id) && find('.tabs button')),
    /** Goes straight to a landfill, unless the app is already there. */
    async goTo(id) {
      closePanel()
      if (isAt(id)) return
      app().visit(id)
      await run.until(() => isAt(id))
    },
    /** Fills a bar without the pointer. onChange gets how full it is, from 0 to 1. */
    async pour(tab, onChange = () => {}) {
      await run.until(() => { const bar = find('.hold'); return bar && !bar.disabled })
      app().screen().tab(tab).hold()
      await run.follow(() => {
        const share = app().screen()?.tab(tab).amount() ?? 0
        onChange(share)
        return share >= 1
      })
    },
    openTab: (name, { isQuiet = false } = {}) => (isQuiet ? poke : press)(name, '.tabs .names button'),
    /** Holds the big bar down until it is full. */
    async hold(tab, onChange = () => {}) {
      const bar = await run.until(() => find('.hold'))
      await hand.to(bar, HOLD_AT)
      run.check()
      hand.down()
      app().screen().tab(tab).hold()
      await run.until(() => {
        const share = app().screen()?.tab(tab).amount() ?? 0
        onChange(share)
        return share >= 1
      })
      hand.up()
    },
    closePanel,
  }

  /** The letter and the data notes open on top of everything, so they have to go before moving on. */
  function closePanel() {
    page().querySelectorAll('dialog[open]').forEach((panel) => panel.close())
  }
}
