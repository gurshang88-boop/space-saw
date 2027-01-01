import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { answerApi } from './api.mjs'

const WEB = fileURLToPath(new URL('../web', import.meta.url))
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8' }
const SAFETY = {
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; worker-src blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
}
const PLAIN = 'text/plain; charset=utf-8'
const DAY = 'max-age=86400'

/** Turns a web address into a file inside web/, or null if it points anywhere else. */
export function fileFor(url) {
  try {
    const path = decodeURIComponent(new URL(url, 'http://localhost').pathname)
    const file = resolve(WEB, `.${path === '/' ? '/index.html' : path}`)
    return file.startsWith(WEB + sep) && TYPES[extname(file)] ? file : null
  } catch {
    return null
  }
}

async function find(address) {
  const url = new URL(address, 'http://localhost')
  const fromApi = answerApi(url)
  if (fromApi !== undefined) {
    const made = await fromApi
    return made && { keep: url.pathname.startsWith('/tiles/') ? DAY : 'no-cache', ...made }
  }
  const file = fileFor(address)
  return file && { type: TYPES[extname(file)], body: await readFile(file), keep: 'no-cache' }
}

export async function answer(request, response) {
  const send = (status, body, type = PLAIN, keep = 'no-store') => {
    response.writeHead(status, { ...SAFETY, 'content-type': type, 'cache-control': keep })
    response.end(request.method === 'HEAD' ? undefined : body)
  }
  if (!['GET', 'HEAD'].includes(request.method)) return send(405, 'Only GET works here.')
  try {
    const found = await find(request.url)
    return found ? send(200, found.body, found.type, found.keep) : send(404, 'Not found.')
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ERR_INVALID_URL') return send(404, 'Not found.')
    process.stderr.write(`${error.message}\n`)
    return send(502, 'That could not be loaded right now.')
  }
}

export const createApp = () => createServer(answer)
