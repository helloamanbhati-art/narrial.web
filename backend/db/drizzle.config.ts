import { defineConfig } from 'drizzle-kit'

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to run database migrations')
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './backend/packages/database/src/schema.ts',
  out: './backend/db/migrations',
  dbCredentials: {
    url: databaseUrl,
  },
  strict: true,
  verbose: true,
})
