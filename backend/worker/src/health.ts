export type WorkerHealth = Readonly<{
  service: 'worker'
  status: 'ok' | 'degraded'
  queue: Readonly<{ connected: boolean }>
}>

export async function getWorkerHealth(queue: { ping(): Promise<boolean> }): Promise<WorkerHealth> {
  try {
    const connected = await queue.ping()
    return { service: 'worker', status: connected ? 'ok' : 'degraded', queue: { connected } }
  } catch {
    return { service: 'worker', status: 'degraded', queue: { connected: false } }
  }
}
