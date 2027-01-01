const TRIES = 4
const TIMEOUT_MS = 60_000
const WAIT_MS = 1500
const HEADERS = { 'user-agent': 'space-saw/0.1', accept: 'application/json' }
/** Asking again will not help when a server says the thing does not exist. Being told to slow down is different. */
const isFinal = (status) => status >= 400 && status < 500 && status !== 408 && status !== 429
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

/** Loads a URL and hands the response to a reader, trying again when a server has a bad moment. */
async function get(url, read, { tries = TRIES, timeoutMs = TIMEOUT_MS } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(timeoutMs) })
      if (!response.ok) throw Object.assign(new Error(`${response.status} from ${new URL(url).host}`), { status: response.status })
      return await read(response)
    } catch (error) {
      if (attempt >= tries || isFinal(error.status)) throw Object.assign(new Error(`Could not load ${url}: ${error.message}`, { cause: error }), { status: error.status })
      await pause(WAIT_MS * attempt)
    }
  }
}

export const getJson = (url, options) => get(url, (response) => response.json(), options)
export const getBytes = (url, options) => get(url, async (response) => Buffer.from(await response.arrayBuffer()), options)

/** Runs a job over a list, a few at a time. */
export async function mapLimit(items, limit, job) {
  const results = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const at = next
      next += 1
      results[at] = await job(items[at], at)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}
