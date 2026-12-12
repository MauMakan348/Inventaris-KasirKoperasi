import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { login } from './api.js'

const seedUsers = {
  admin: 'admin@example.test',
  cashier: 'cashier2@example.test',
  member: 'member2@example.test',
}

export async function getGlobalTokens() {
  const cachePath = process.env.E2E_AUTH_CACHE
  if (!cachePath) throw new Error('E2E_AUTH_CACHE wajib diisi')

  if (existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, 'utf8'))
  }

  const password = process.env.E2E_PASSWORD
  if (!password) throw new Error('E2E_PASSWORD wajib diisi')

  const tokens = {}
  for (const [role, email] of Object.entries(seedUsers)) {
    const result = await login(email, password)
    tokens[role] = result.token
  }

  writeFileSync(cachePath, JSON.stringify(tokens), { mode: 0o600 })
  return tokens
}
