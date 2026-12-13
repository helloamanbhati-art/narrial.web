import { createApiRuntime } from './runtime.js'

const port = Number.parseInt(process.env.PORT ?? '3001', 10)
const { pool, server } = createApiRuntime()

const host = process.env.HOST ?? '0.0.0.0'
server.listen(port, host, () => {
  console.info(`Narrial API listening on ${host}:${port}`)
})

async function shutdown() {
  server.close()
  await pool.end()
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
