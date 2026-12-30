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
    sessionStorage.clear()
    const { logout } = useAuth()
    logout()
  })

  it('decodes UTF-8 Google ID token payload and persists session', () => {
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
    expect(sessionStorage.getItem('azurlane_rpg_adventurer_session_v1')).toContain('google-sub-123')
  })

  it('rejects malformed or expired Google JWT tokens', () => {
    const { loginWithGoogleCredential } = useAuth()
    expect(() => loginWithGoogleCredential('not-a-jwt')).toThrow('無效的 Google ID Token 格式')

    const expired = makeFakeJwt({
      sub: 'google-sub-123',
      exp: Math.floor(Date.now() / 1000) - 60,
    })
    expect(() => loginWithGoogleCredential(expired)).toThrow('已過期')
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
    expect(sessionStorage.getItem('azurlane_rpg_adventurer_session_v1')).toBeNull()
    expect(disableAutoSelect).toHaveBeenCalledTimes(1)
  })

  it('checks admin status via /v1/auth/me and resets isAdmin on logout', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ is_admin: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const { isAdmin, checkAdminStatus, loginWithGoogleCredential, logout } = useAuth()
    loginWithGoogleCredential(
      makeFakeJwt({ sub: 'sub-admin', email: 'owner@example.com', exp: Math.floor(Date.now() / 1000) + 3600 }),
    )

    const ok = await checkAdminStatus('https://api-uat.azurlane.uk')
    expect(ok).toBe(true)
    expect(isAdmin.value).toBe(true)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api-uat.azurlane.uk/v1/auth/me',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: expect.stringMatching(/^Bearer /) }),
      }),
    )

    logout()
    expect(isAdmin.value).toBe(false)
    vi.unstubAllGlobals()
  })
})
