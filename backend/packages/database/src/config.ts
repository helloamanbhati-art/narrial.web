export type DatabaseConfig = Readonly<{ url: string }>

export function parseDatabaseConfig(environment: Readonly<Record<string, string | undefined>>): DatabaseConfig {
  const value = environment.DATABASE_URL

  try {
    const url = new URL(value ?? '')
    if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') throw new Error('invalid protocol')
    return { url: url.toString() }
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL')
  }
}
