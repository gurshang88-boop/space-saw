import { createApp } from './app.mjs'
import { findPlaces } from './places.mjs'

const PORT = Number(process.env.PORT) || 4320
const HOST = '127.0.0.1'

const app = createApp()
app.on('error', (error) => {
  const isTaken = error.code === 'EADDRINUSE'
  process.stderr.write(isTaken ? `It is already running. Open http://localhost:${PORT}, or start another one with PORT=${PORT + 1} npm start\n` : `It could not start: ${error.message}\n`)
  process.exitCode = 1
})
app.listen(PORT, HOST, () => {
  process.stdout.write(`Open http://localhost:${PORT}\n`)
  // Reads the list of cities now, so nobody waits for it on their first search.
  findPlaces('ready').catch((error) => process.stderr.write(`City search is not working: ${error.message}\n`))
})
