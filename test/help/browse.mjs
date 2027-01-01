import { request } from 'node:http'

/** Starts an app on a free port for one test, and gives back a way to ask it for things. Addresses are sent exactly as written. */
export async function browse(t, app) {
  await new Promise((done) => app.listen(0, '127.0.0.1', done))
  t.after(() => new Promise((done) => app.close(done)))
  const { port } = app.address()
  return (path, method = 'GET') => new Promise((done, fail) => {
    request({ host: '127.0.0.1', port, path, method, agent: false }, (response) => {
      const parts = []
      response.on('data', (part) => parts.push(part))
      response.on('end', () => done({ status: response.statusCode, headers: response.headers, text: Buffer.concat(parts).toString() }))
    }).on('error', fail).end()
  })
}
