import { ref } from 'vue'
import { useAuth } from '@/composables/useAuth'
import type {
  AdminAnchorCharacter,
  AdminItemProvenanceResponse,
  AdminNpcDetailResponse,
  AdminNpcListResponse,
  AdminNpcSummary,
  AdminPlayerCharacterDetailResponse,
  AdminPlayerCharacterListResponse,
  AdminPlayerCharacterSummary,
} from '@/types/admin'

export function formatRelativeTimeZh(iso: string | null | undefined): string {
  if (!iso) return '—'
  const ts = Date.parse(iso)
  if (Number.isNaN(ts)) return iso
  const diffSec = Math.round((Date.now() - ts) / 1000)
  if (diffSec < 0) return '剛剛'
  if (diffSec < 60) return `${diffSec} 秒前`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} 分鐘前`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr} 小時前`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay} 天前`
}

export function useAdminInspector() {
  const { user } = useAuth()
  const apiBaseUrl = ((import.meta.env.VITE_API_BASE_URL as string) || 'https://api-uat.azurlane.uk').replace(/\/+$/, '')

  const worldId = ref('world_medieval')
  const entityKind = ref<'sentient' | 'creature' | 'character'>('sentient')
  const statusFilter = ref<'all' | 'present' | 'errand' | 'departed' | 'dead'>('all')
  const searchQuery = ref('')

  const anchorMode = ref<'character' | 'timestamp' | 'omniscient'>('omniscient')
  const asOfCharacterId = ref<string>('')
  const asOfStarTimestamp = ref<number | null>(null)
  const sortBy = ref<'star_time' | 'created_at'>('star_time')
  const dialogueCharacterId = ref<string>('')

  const debugKey = ref<string>('')

  const npcs = ref<AdminNpcSummary[]>([])
  const playerCharacters = ref<AdminPlayerCharacterSummary[]>([])
  const characters = ref<AdminAnchorCharacter[]>([])
  const worlds = ref<Array<{ id: string; name: string }>>([])
  const counts = ref({
    total: 0,
    sentient: 0,
    creature: 0,
    characters: 0,
    present: 0,
    errand: 0,
    departed: 0,
    dead: 0,
  })

  const detail = ref<AdminNpcDetailResponse | null>(null)
  const characterDetail = ref<AdminPlayerCharacterDetailResponse | null>(null)
  const rawDetailJson = ref<string>('')
  const itemModal = ref<AdminItemProvenanceResponse | null>(null)
  const loadingItem = ref(false)

  const loadingList = ref(false)
  const loadingDetail = ref(false)
  const forbidden = ref(false)
  const error = ref<string | null>(null)

  let listController: AbortController | null = null
  let detailController: AbortController | null = null
  let itemController: AbortController | null = null

  function isAbortError(err: unknown): boolean {
    return (err instanceof DOMException || err instanceof Error) && err.name === 'AbortError'
  }

  function buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    }
    if (debugKey.value.trim()) {
      headers['X-Admin-Debug-Key'] = debugKey.value.trim()
    } else if (user.value?.idToken) {
      headers.Authorization = `Bearer ${user.value.idToken}`
    }
    return headers
  }

  function buildSliceQueryParams(includeSearchFilters = false): URLSearchParams {
    const params = new URLSearchParams()
    params.set('world_id', worldId.value)
    params.set('sort_by', sortBy.value)

    if (anchorMode.value === 'character' && asOfCharacterId.value) {
      params.set('as_of_character_id', asOfCharacterId.value)
    } else if (anchorMode.value === 'timestamp' && asOfStarTimestamp.value !== null) {
      params.set('as_of_star_timestamp', String(asOfStarTimestamp.value))
    }

    if (includeSearchFilters) {
      params.set('entity_kind', entityKind.value)
      params.set('status', statusFilter.value)
      if (searchQuery.value.trim()) {
        params.set('q', searchQuery.value.trim())
      }
    } else if (dialogueCharacterId.value) {
      params.set('dialogue_character_id', dialogueCharacterId.value)
    }

    return params
  }

  async function fetchNpcs(): Promise<AdminNpcSummary[]> {
    listController?.abort()
    const controller = new AbortController()
    listController = controller
    loadingList.value = true
    error.value = null
    try {
      const qs = buildSliceQueryParams(true).toString()
      const resp = await fetch(`${apiBaseUrl}/v1/admin/inspector/npcs?${qs}`, {
        headers: buildHeaders(),
        credentials: 'include',
        signal: controller.signal,
      })
      if (resp.status === 403 || resp.status === 401) {
        forbidden.value = true
        npcs.value = []
        return []
      }
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`)
      }
      forbidden.value = false
      const payload = (await resp.json()) as AdminNpcListResponse
      npcs.value = payload.data ?? []
      characters.value = payload.meta?.characters ?? []
      worlds.value = payload.meta?.worlds ?? []
      counts.value = {
        ...counts.value,
        ...(payload.meta?.counts ?? {}),
        characters: payload.meta?.counts?.characters ?? payload.meta?.characters?.length ?? counts.value.characters,
      }
      return npcs.value
    } catch (err) {
      if (isAbortError(err)) {
        return npcs.value
      }
      error.value = err instanceof Error ? err.message : '無法讀取 NPC 名單'
      return []
    } finally {
      if (listController === controller) {
        loadingList.value = false
      }
    }
  }

  async function fetchNpcDetail(npcId: string): Promise<AdminNpcDetailResponse | null> {
    if (!npcId) return null
    detailController?.abort()
    const controller = new AbortController()
    detailController = controller
    loadingDetail.value = true
    error.value = null
    try {
      const qs = buildSliceQueryParams(false).toString()
      const resp = await fetch(`${apiBaseUrl}/v1/admin/inspector/npcs/${encodeURIComponent(npcId)}?${qs}`, {
        headers: buildHeaders(),
        credentials: 'include',
        signal: controller.signal,
      })
      if (resp.status === 403 || resp.status === 401) {
        forbidden.value = true
        detail.value = null
        rawDetailJson.value = ''
        return null
      }
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`)
      }
      forbidden.value = false
      const rawText = await resp.text()
      const parsed = JSON.parse(rawText) as AdminNpcDetailResponse
      detail.value = parsed
      rawDetailJson.value = JSON.stringify(parsed, null, 2)
      if (parsed.meta?.available_characters?.length) {
        characters.value = parsed.meta.available_characters
      }
      return parsed
    } catch (err) {
      if (isAbortError(err)) {
        return detail.value
      }
      error.value = err instanceof Error ? err.message : '無法讀取 NPC 詳情'
      return null
    } finally {
      if (detailController === controller) {
        loadingDetail.value = false
      }
    }
  }

  async function fetchCharacters(): Promise<AdminPlayerCharacterSummary[]> {
    listController?.abort()
    const controller = new AbortController()
    listController = controller
    loadingList.value = true
    error.value = null
    try {
      const params = new URLSearchParams()
      params.set('world_id', worldId.value)
      params.set('sort_by', sortBy.value)
      if (anchorMode.value === 'timestamp' && asOfStarTimestamp.value !== null) {
        params.set('as_of_star_timestamp', String(asOfStarTimestamp.value))
      }
      if (searchQuery.value.trim()) {
        params.set('q', searchQuery.value.trim())
      }
      const resp = await fetch(`${apiBaseUrl}/v1/admin/inspector/characters?${params.toString()}`, {
        headers: buildHeaders(),
        credentials: 'include',
        signal: controller.signal,
      })
      if (resp.status === 403 || resp.status === 401) {
        forbidden.value = true
        playerCharacters.value = []
        return []
      }
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`)
      }
      forbidden.value = false
      const payload = (await resp.json()) as AdminPlayerCharacterListResponse
      playerCharacters.value = payload.data ?? []
      characters.value = payload.meta?.characters ?? []
      worlds.value = payload.meta?.worlds ?? []
      counts.value = {
        ...counts.value,
        ...(payload.meta?.counts ?? {}),
        characters: payload.meta?.counts?.characters ?? playerCharacters.value.length,
      }
      return playerCharacters.value
    } catch (err) {
      if (isAbortError(err)) {
        return playerCharacters.value
      }
      error.value = err instanceof Error ? err.message : '無法讀取玩家角色名單'
      return []
    } finally {
      if (listController === controller) {
        loadingList.value = false
      }
    }
  }

  async function fetchCharacterDetail(characterId: string): Promise<AdminPlayerCharacterDetailResponse | null> {
    if (!characterId) return null
    detailController?.abort()
    const controller = new AbortController()
    detailController = controller
    loadingDetail.value = true
    error.value = null
    try {
      const params = new URLSearchParams()
      params.set('world_id', worldId.value)
      params.set('sort_by', sortBy.value)
      if (anchorMode.value === 'timestamp' && asOfStarTimestamp.value !== null) {
        params.set('as_of_star_timestamp', String(asOfStarTimestamp.value))
      }
      const resp = await fetch(`${apiBaseUrl}/v1/admin/inspector/characters/${encodeURIComponent(characterId)}?${params.toString()}`, {
        headers: buildHeaders(),
        credentials: 'include',
        signal: controller.signal,
      })
      if (resp.status === 403 || resp.status === 401) {
        forbidden.value = true
        characterDetail.value = null
        rawDetailJson.value = ''
        return null
      }
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`)
      }
      forbidden.value = false
      const rawText = await resp.text()
      const parsed = JSON.parse(rawText) as AdminPlayerCharacterDetailResponse
      characterDetail.value = parsed
      rawDetailJson.value = JSON.stringify(parsed, null, 2)
      if (parsed.meta?.characters?.length) {
        characters.value = parsed.meta.characters
      }
      return parsed
    } catch (err) {
      if (isAbortError(err)) {
        return characterDetail.value
      }
      error.value = err instanceof Error ? err.message : '無法讀取玩家角色詳情'
      return null
    } finally {
      if (detailController === controller) {
        loadingDetail.value = false
      }
    }
  }

  async function fetchItemProvenance(inventoryId: string): Promise<AdminItemProvenanceResponse | null> {
    itemController?.abort()
    const controller = new AbortController()
    itemController = controller
    loadingItem.value = true
    try {
      const params = new URLSearchParams()
      params.set('world_id', worldId.value)
      params.set('sort_by', sortBy.value)
      if (detail.value?.meta.anchor.as_of_star_timestamp !== null && detail.value?.meta.anchor.as_of_star_timestamp !== undefined) {
        params.set('as_of_star_timestamp', String(detail.value.meta.anchor.as_of_star_timestamp))
      }
      const resp = await fetch(`${apiBaseUrl}/v1/admin/inspector/items/${encodeURIComponent(inventoryId)}?${params.toString()}`, {
        headers: buildHeaders(),
        credentials: 'include',
        signal: controller.signal,
      })
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`)
      }
      const data = (await resp.json()) as AdminItemProvenanceResponse
      itemModal.value = data
      return data
    } catch (err) {
      if (isAbortError(err)) {
        return itemModal.value
      }
      error.value = err instanceof Error ? err.message : '無法讀取道具履歷'
      return null
    } finally {
      if (itemController === controller) {
        loadingItem.value = false
      }
    }
  }

  function closeItemModal(): void {
    itemModal.value = null
  }

  return {
    apiBaseUrl,
    worldId,
    entityKind,
    statusFilter,
    searchQuery,
    anchorMode,
    asOfCharacterId,
    asOfStarTimestamp,
    sortBy,
    dialogueCharacterId,
    debugKey,
    npcs,
    playerCharacters,
    characters,
    worlds,
    counts,
    detail,
    characterDetail,
    rawDetailJson,
    itemModal,
    loadingItem,
    loadingList,
    loadingDetail,
    forbidden,
    error,
    buildSliceQueryParams,
    fetchNpcs,
    fetchNpcDetail,
    fetchCharacters,
    fetchCharacterDetail,
    fetchItemProvenance,
    closeItemModal,
  }
}
