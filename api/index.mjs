import { answer } from '../server/app.mjs'

/** The same server, on Vercel. Good answers are kept at the edge, so the photo and wind services are asked less often. */
const MINUTE = 60
const DAY = 86_400
const KEEP_SECONDS = [[/^\/tiles\//, 30 * DAY], [/^\/api\/gas\//, 30 * DAY], [/^\/api\/places/, DAY], [/^\/api\/wind\//, 15 * MINUTE]]

export const keepFor = (url) => KEEP_SECONDS.find(([pattern]) => pattern.test(url))?.[1] ?? 0

export default function handler(request, response) {
  const writeHead = response.writeHead.bind(response)
  response.writeHead = (status, headers) => writeHead(status, status === 200 ? { ...headers, 'vercel-cdn-cache-control': `max-age=${keepFor(request.url)}` } : headers)
  return answer(request, response)
}
