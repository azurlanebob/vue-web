import { ref, computed } from 'vue'
import type { AdventurerUser, ClassId, RaceId } from '@/types/rpg'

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

export function useAuth() {
  const isAuthenticated = computed(() => currentUser.value !== null)

  function loginWithGoogleCredential(idToken: string): AdventurerUser {
    const payload = decodeJwtPayload(idToken)
    const exp = typeof payload.exp === 'number' ? payload.exp : 0
    if (exp > 0 && Date.now() / 1000 > exp) {
      throw new Error('Google 登入憑證已過期，請重新登入')
    }

    const user: AdventurerUser = {
      sub: String(payload.sub ?? ''),
      name: String(payload.name ?? payload.email ?? '無名冒險者'),
      email: String(payload.email ?? ''),
      picture: String(payload.picture ?? ''),
      idToken,
      race: currentUser.value?.race ?? 'human',
      rpgClass: currentUser.value?.rpgClass ?? 'swordsman',
    }

    currentUser.value = user
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user))
    return user
  }

  function updateCharacterBuild(race: RaceId, rpgClass: ClassId): void {
    if (!currentUser.value) return
    currentUser.value = {
      ...currentUser.value,
      race,
      rpgClass,
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(currentUser.value))
  }

  function logout(): void {
    currentUser.value = null
    sessionStorage.removeItem(STORAGE_KEY)
    window.google?.accounts?.id?.disableAutoSelect()
  }

  return {
    user: currentUser,
    isAuthenticated,
    loginWithGoogleCredential,
    updateCharacterBuild,
    logout,
  }
}
