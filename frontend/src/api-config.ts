export function getApiBaseUrl(environment: Readonly<Record<string, string | undefined>> = import.meta.env): string {
  const raw = environment.VITE_API_BASE_URL ?? environment.VITE_URL ?? 'http://localhost:3001'
  const url = new URL(raw)
  if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    throw new Error('VITE_API_BASE_URL must use HTTPS outside local development')
  }
  return url.toString().replace(/\/$/, '')
}
