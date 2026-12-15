import { createOIDCAuthProvider } from 'remix/auth'
import { createCookie } from 'remix/cookie'
import { createSessionAuthScheme } from 'remix/middleware/auth'
import { createCookieSessionStorage } from 'remix/session-storage/cookie'

process.loadEnvFile()

export const FUSIONAUTH_URL = 'http://localhost:9011'
export const CLIENT_ID = process.env.FUSIONAUTH_CLIENT_ID!

export const fusionAuth = createOIDCAuthProvider({
  name: 'fusionauth',
  issuer: FUSIONAUTH_URL,
  clientId: CLIENT_ID,
  clientSecret: process.env.FUSIONAUTH_CLIENT_SECRET!,
  redirectUri: process.env.FUSIONAUTH_CALLBACK_URL!,
  scopes: ['openid', 'profile'],
})

export type User = { id: string; name: string }

export const sessionCookie = createCookie('session', {
  secrets: [process.env.SESSION_SECRET!],
  httpOnly: true,
  sameSite: 'lax',
  path: '/',
})

export const sessionStorage = createCookieSessionStorage()

export const sessionAuth = createSessionAuthScheme<User, User>({
  read: (session) => session.get('user') as User | undefined,
  verify: (user) => user,
  invalidate: (session) => session.unset('user'),
})
