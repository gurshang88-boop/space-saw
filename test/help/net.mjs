/** Stands in for the internet. Nothing in these tests ever leaves the computer. */
export const json = (body, status = 200) => new Response(JSON.stringify(body), { status })
export const bytes = (body) => new Response(body)
export const refused = (status) => new Response('no', { status })

/** Answers every fetch with a function of the test's own, and remembers what was asked for. */
export function fakeNet(t, answer) {
  const asked = []
  t.mock.method(globalThis, 'fetch', async (address, options = {}) => {
    asked.push(String(address))
    return answer(String(address), options)
  })
  return asked
}

/** What a page gets when the wifi is off. */
export const offline = (t) => fakeNet(t, () => { throw new TypeError('fetch failed') })

/** An answer that arrives only when the test says so. */
export function later() {
  let arrive
  const answer = new Promise((done) => { arrive = done })
  return { answer, arrive }
}
