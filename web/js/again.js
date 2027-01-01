/** Bad wifi can lose one file, and then nothing would start. This loads the page again, a few times at most. Not a module, so it is ready first. */
(() => {
  const [KEY, MOST, WAIT_MS] = ['tries', 3, 700]
  const isOurs = ({ target }) => target?.tagName === 'SCRIPT' || (target?.tagName === 'LINK' && target.rel === 'stylesheet')
  window.addEventListener('error', (event) => {
    if (!isOurs(event)) return
    const tries = Number(sessionStorage.getItem(KEY) ?? 0)
    if (tries >= MOST) {
      document.querySelector('#problem, #status')?.append('This page did not load. Check the wifi and try again.')
      return
    }
    sessionStorage.setItem(KEY, String(tries + 1))
    setTimeout(() => location.reload(), WAIT_MS)
  }, true)
  window.addEventListener('load', () => setTimeout(() => { if (window.spaceSaw || window.spaceSawDemo) sessionStorage.removeItem(KEY) }, WAIT_MS * MOST))
})()
