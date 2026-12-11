export type ApiHealth = Readonly<{
  service: 'api'
  status: 'ok'
}>

export function getApiHealth(): ApiHealth {
  return {
    service: 'api',
    status: 'ok',
  }
}
