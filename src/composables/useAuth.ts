import { ref, computed } from 'vue'
import type { AdventurerUser } from '@/types/rpg'

const STORAGE_KEY = 'azurlane_rpg_adventurer_session_v1'

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split('.')
  if (parts.length < 2) {
    throw new Error('無效的 Google ID Token 格式')
  }
  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  const json = new TextDecoder().decode(bytes)
  return JSON.parse(json) as Record<string, unknown>
}

function loadStoredUser(): AdventurerUser | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AdventurerUser
    if (!parsed?.sub || !parsed?.idToken) return null
    return parsed
  } catch {
    return null
  }
}

const currentUser = ref<AdventurerUser | null>(loadStoredUser())
const isAdmin = ref(false)
const checkingAdmin = ref(false)

export function useAuth() {
  const isAuthenticated = computed(() => currentUser.value !== null)

  async function checkAdminStatus(apiBaseUrl: string): Promise<boolean> {
    const token = currentUser.value?.idToken
    if (!token) {
      isAdmin.value = false
      return false
    }
    checkingAdmin.value = true
    try {
      const cleanBase = apiBaseUrl.replace(/\/+$/, '')
      const resp = await fetch(`${cleanBase}/v1/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      })
      if (!resp.ok) {
        isAdmin.value = false
        return false
      }
      const data = (await resp.json()) as { is_admin?: boolean }
      isAdmin.value = data.is_admin === true
      return isAdmin.value
    } catch {
      isAdmin.value = false
      return false
    } finally {
      checkingAdmin.value = false
    }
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
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user))
    return user
  }

  function logout(): void {
    currentUser.value = null
    isAdmin.value = false
    sessionStorage.removeItem(STORAGE_KEY)
    window.google?.accounts?.id?.disableAutoSelect()
  }

  return {
    user: currentUser,
    isAuthenticated,
    isAdmin,
    checkingAdmin,
    checkAdminStatus,
    loginWithGoogleCredential,
    logout,
  }
}
