import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuth } from '@/composables/useAuth'

function makeFakeJwt(payload: Record<string, unknown>): string {
  const encode = (obj: Record<string, unknown>) => {
    const bytes = new TextEncoder().encode(JSON.stringify(obj))
    let binary = ''
    bytes.forEach((b) => {
      binary += String.fromCharCode(b)
    })
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }
  return `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(payload)}.signature`
}

describe('useAuth', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    const { logout } = useAuth()
    logout()
  })

  it('decodes UTF-8 Google ID token payload and persists session in localStorage', () => {
    const { user, isAuthenticated, loginWithGoogleCredential } = useAuth()
    const token = makeFakeJwt({
      sub: 'google-sub-123',
      name: '耀峰旅人',
      email: 'bob@example.com',
      picture: 'https://cdn.azurlane.uk/avatar.png',
      exp: Math.floor(Date.now() / 1000) + 3600,
    })

    const loggedIn = loginWithGoogleCredential(token)
    expect(isAuthenticated.value).toBe(true)
    expect(loggedIn.sub).toBe('google-sub-123')
    expect(loggedIn.name).toBe('耀峰旅人')
    expect(user.value?.email).toBe('bob@example.com')
    expect(localStorage.getItem('azurlane_rpg_adventurer_session_v1')).toContain('google-sub-123')
  })

  it('rejects malformed or expired Google JWT tokens', () => {
    const { loginWithGoogleCredential } = useAuth()
    expect(() => loginWithGoogleCredential('not-a-jwt')).toThrow('無效的登入憑證格式')

    const expired = makeFakeJwt({
      sub: 'google-sub-123',
      exp: Math.floor(Date.now() / 1000) - 60,
    })
    expect(() => loginWithGoogleCredential(expired)).toThrow('已過期')
  })

  it('exchanges Google ID token via POST /v1/auth/google and persists long-lived JWT', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            authenticated: true,
            is_admin: true,
            auth_mode: 'app_jwt',
            access_token: 'app.jwt.token',
            user: {
              sub: 'google-sub-777',
              name: 'Bob Owner',
              email: 'owner@example.com',
              picture: 'https://cdn.azurlane.uk/p.png',
            },
          }),
          { status: 200 },
        ),
    )
    vi.stubGlobal('fetch', fetchMock)

    const { user, isAuthenticated, isAdmin, exchangeGoogleCredential } = useAuth()
    const loggedIn = await exchangeGoogleCredential('google-raw-id-token', 'https://api-uat.azurlane.uk')

    expect(isAuthenticated.value).toBe(true)
    expect(isAdmin.value).toBe(true)
    expect(loggedIn.sub).toBe('google-sub-777')
    expect(user.value?.idToken).toBe('app.jwt.token')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api-uat.azurlane.uk/v1/auth/google',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      }),
    )
    vi.unstubAllGlobals()
  })

  it('clears user state and disables GIS auto-select on logout', () => {
    const disableAutoSelect = vi.fn()
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn(),
          renderButton: vi.fn(),
          disableAutoSelect,
        },
      },
    }

    const { isAuthenticated, loginWithGoogleCredential, logout } = useAuth()
    loginWithGoogleCredential(
      makeFakeJwt({ sub: 'sub-9', exp: Math.floor(Date.now() / 1000) + 3600 }),
    )
    expect(isAuthenticated.value).toBe(true)

    logout()
    expect(isAuthenticated.value).toBe(false)
    expect(localStorage.getItem('azurlane_rpg_adventurer_session_v1')).toBeNull()
    expect(disableAutoSelect).toHaveBeenCalledTimes(1)
  })

  it('checks admin status via /v1/auth/me with credentials, applies sliding token refresh, and resets on 401', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ is_admin: true, access_token: 'refreshed.jwt.token' }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ authenticated: false }), { status: 401 }))
    vi.stubGlobal('fetch', fetchMock)

    const { user, isAuthenticated, isAdmin, sessionExpired, checkAdminStatus, loginWithGoogleCredential } = useAuth()
    loginWithGoogleCredential(
      makeFakeJwt({ sub: 'sub-admin', email: 'owner@example.com', exp: Math.floor(Date.now() / 1000) + 3600 }),
    )

    const ok = await checkAdminStatus('https://api-uat.azurlane.uk')
    expect(ok).toBe(true)
    expect(isAdmin.value).toBe(true)
    expect(user.value?.idToken).toBe('refreshed.jwt.token')
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api-uat.azurlane.uk/v1/auth/me',
      expect.objectContaining({
        credentials: 'include',
        headers: expect.objectContaining({ Authorization: expect.stringMatching(/^Bearer /) }),
      }),
    )

    // 401 clears local session and marks sessionExpired
    const ok2 = await checkAdminStatus('https://api-uat.azurlane.uk')
    expect(ok2).toBe(false)
    expect(isAuthenticated.value).toBe(false)
    expect(isAdmin.value).toBe(false)
    expect(sessionExpired.value).toBe(true)
    vi.unstubAllGlobals()
  })

  it('calls POST /v1/auth/logout via logoutAsync', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ logged_out: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const { loginWithGoogleCredential, logoutAsync, isAuthenticated } = useAuth()
    loginWithGoogleCredential(
      makeFakeJwt({ sub: 'sub-logout', exp: Math.floor(Date.now() / 1000) + 3600 }),
    )
    await logoutAsync('https://api-uat.azurlane.uk')

    expect(isAuthenticated.value).toBe(false)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api-uat.azurlane.uk/v1/auth/logout',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      }),
    )
    vi.unstubAllGlobals()
  })
})
