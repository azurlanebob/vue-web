import { ref, computed } from 'vue'
import type { AdventurerUser } from '@/types/rpg'

const STORAGE_KEY = 'azurlane_rpg_adventurer_session_v1'
const DEFAULT_API_BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string) || 'https://api-uat.azurlane.uk').replace(/\/+$/, '')

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split('.')
  if (parts.length < 2) {
    throw new Error('無效的登入憑證格式')
  }
  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  const json = new TextDecoder().decode(bytes)
  return JSON.parse(json) as Record<string, unknown>
}

function persistUser(user: AdventurerUser): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user))
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user))
    } catch {
      // ignore storage quota errors
    }
  }
}

function clearStoredUser(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

function loadStoredUser(): AdventurerUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AdventurerUser
    if (!parsed?.sub) return null
    if (sessionStorage.getItem(STORAGE_KEY) && !localStorage.getItem(STORAGE_KEY)) {
      persistUser(parsed)
    }
    return parsed
  } catch {
    return null
  }
}

const currentUser = ref<AdventurerUser | null>(loadStoredUser())
const isAdmin = ref(false)
const checkingAdmin = ref(false)
const sessionExpired = ref(false)
const bootstrapped = ref(false)

export function useAuth() {
  const isAuthenticated = computed(() => currentUser.value !== null)

  function clearLocalSession(markExpired = false): void {
    currentUser.value = null
    isAdmin.value = false
    sessionExpired.value = markExpired
    clearStoredUser()
  }

  function handleUnauthorized(): void {
    clearLocalSession(true)
  }

  async function bootstrapSession(apiBaseUrl = DEFAULT_API_BASE_URL, force = false): Promise<boolean> {
    if (bootstrapped.value && !force) {
      return isAuthenticated.value
    }
    bootstrapped.value = true
    const cleanBase = apiBaseUrl.replace(/\/+$/, '')
    const token = currentUser.value?.idToken
    const headers: Record<string, string> = {
      Accept: 'application/json',
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }

    try {
      const resp = await fetch(`${cleanBase}/v1/auth/me`, {
        headers,
        credentials: 'include',
      })
      if (resp.status === 401) {
        if (currentUser.value !== null) {
          clearLocalSession(true)
        }
        return false
      }
      if (!resp.ok) {
        return isAuthenticated.value
      }
      const data = (await resp.json()) as {
        authenticated?: boolean
        is_admin?: boolean
        sub?: string
        name?: string
        email?: string
        picture?: string
        access_token?: string
      }
      if (data.authenticated && data.sub) {
        const nextUser: AdventurerUser = {
          sub: data.sub,
          name: data.name || data.email || currentUser.value?.name || '無名旅人',
          email: data.email || currentUser.value?.email || '',
          picture: data.picture || currentUser.value?.picture || '',
          idToken: data.access_token || currentUser.value?.idToken || '',
        }
        currentUser.value = nextUser
        isAdmin.value = data.is_admin === true
        sessionExpired.value = false
        persistUser(nextUser)
        return true
      }
      return isAuthenticated.value
    } catch {
      return isAuthenticated.value
    }
  }

  async function checkAdminStatus(apiBaseUrl = DEFAULT_API_BASE_URL): Promise<boolean> {
    checkingAdmin.value = true
    try {
      const cleanBase = apiBaseUrl.replace(/\/+$/, '')
      const token = currentUser.value?.idToken
      const headers: Record<string, string> = {
        Accept: 'application/json',
      }
      if (token) {
        headers.Authorization = `Bearer ${token}`
      }
      const resp = await fetch(`${cleanBase}/v1/auth/me`, {
        headers,
        credentials: 'include',
      })
      if (resp.status === 401) {
        clearLocalSession(true)
        return false
      }
      if (!resp.ok) {
        isAdmin.value = false
        return false
      }
      const data = (await resp.json()) as {
        is_admin?: boolean
        access_token?: string
      }
      if (data.access_token && currentUser.value) {
        const updated: AdventurerUser = {
          ...currentUser.value,
          idToken: data.access_token,
        }
        currentUser.value = updated
        persistUser(updated)
      }
      isAdmin.value = data.is_admin === true
      return isAdmin.value
    } catch {
      isAdmin.value = false
      return false
    } finally {
      checkingAdmin.value = false
    }
  }

  /**
   * Exchange a Google GIS ID Token for a long-lived first-party App Session JWT + HttpOnly Cookie.
   */
  async function exchangeGoogleCredential(
    googleIdToken: string,
    apiBaseUrl = DEFAULT_API_BASE_URL,
  ): Promise<AdventurerUser> {
    const cleanBase = apiBaseUrl.replace(/\/+$/, '')
    const resp = await fetch(`${cleanBase}/v1/auth/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({ id_token: googleIdToken }),
    })

    const data = (await resp.json().catch(() => ({}))) as {
      authenticated?: boolean
      is_admin?: boolean
      access_token?: string
      message?: string
      user?: {
        sub?: string
        name?: string
        email?: string
        picture?: string
      }
    }

    if (!resp.ok || !data.authenticated || !data.user?.sub) {
      throw new Error(data.message || '旅人印記未能通過驗證，請稍後再試')
    }

    const user: AdventurerUser = {
      sub: String(data.user.sub),
      name: String(data.user.name || data.user.email || '無名旅人'),
      email: String(data.user.email || ''),
      picture: String(data.user.picture || ''),
      idToken: String(data.access_token || ''),
    }

    currentUser.value = user
    isAdmin.value = data.is_admin === true
    sessionExpired.value = false
    bootstrapped.value = true
    persistUser(user)
    return user
  }

  function loginWithGoogleCredential(idToken: string): AdventurerUser {
    const payload = decodeJwtPayload(idToken)
    const exp = typeof payload.exp === 'number' ? payload.exp : 0
    if (exp > 0 && Date.now() / 1000 > exp) {
      throw new Error('Google 登入憑證已過期，請重新登入')
    }

    const user: AdventurerUser = {
      sub: String(payload.sub ?? ''),
      name: String(payload.name ?? payload.email ?? '無名旅人'),
      email: String(payload.email ?? ''),
      picture: String(payload.picture ?? ''),
      idToken,
    }

    currentUser.value = user
    isAdmin.value = false
    sessionExpired.value = false
    persistUser(user)
    return user
  }

  function logout(apiBaseUrl = DEFAULT_API_BASE_URL): void {
    const oldToken = currentUser.value?.idToken ?? ''
    clearLocalSession(false)
    bootstrapped.value = false
    window.google?.accounts?.id?.disableAutoSelect()

    if (typeof fetch === 'function' && import.meta.env.MODE !== 'test') {
      const cleanBase = apiBaseUrl.replace(/\/+$/, '')
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (oldToken) {
        headers.Authorization = `Bearer ${oldToken}`
      }
      void fetch(`${cleanBase}/v1/auth/logout`, {
        method: 'POST',
        headers,
        credentials: 'include',
      }).catch(() => {})
    }
  }

  async function logoutAsync(apiBaseUrl = DEFAULT_API_BASE_URL): Promise<void> {
    const oldToken = currentUser.value?.idToken ?? ''
    clearLocalSession(false)
    bootstrapped.value = false
    window.google?.accounts?.id?.disableAutoSelect()

    try {
      const cleanBase = apiBaseUrl.replace(/\/+$/, '')
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (oldToken) {
        headers.Authorization = `Bearer ${oldToken}`
      }
      await fetch(`${cleanBase}/v1/auth/logout`, {
        method: 'POST',
        headers,
        credentials: 'include',
      })
    } catch {
      // ignore network errors during logout
    }
  }

  return {
    user: currentUser,
    isAuthenticated,
    isAdmin,
    checkingAdmin,
    sessionExpired,
    bootstrapSession,
    checkAdminStatus,
    exchangeGoogleCredential,
    loginWithGoogleCredential,
    handleUnauthorized,
    logout,
    logoutAsync,
  }
}
