import { computed, ref } from 'vue'
import {
  normalizeCardEntries,
  normalizePlayerCharacter,
  resolveActorAvatarAtTimestamp,
  type ActorAvatar,
  type AdvancedCreationPreview,
  type CalendarConfig,
  type MacroRegionFootprint,
  type NpcCharacterKnowledge,
  type PlayerCharacter,
  type RegionConfig,
  type StarTime,
  type TravelEstimateResponse,
  type VisibilityProfile,
  type WorldLocationOption,
  type WorldMapLocation,
  type WorldPublicConfig,
  type WorldRaceConfig,
  type WSEventPayload,
} from '@/types/rpg'
import { wsToHttpBase } from '@/utils/hotPathRouter'
import { useAuth } from '@/composables/useAuth'
import { useLocale } from '@/composables/useLocale'
import {
  computeBirthStarYear,
  DEFAULT_CALENDARS,
  DEFAULT_STAR_TIME,
  toStarTimestamp,
} from '@/utils/starCalendar'

const apiBaseUrl = ((import.meta.env.VITE_API_BASE_URL as string) || 'https://api-uat.azurlane.uk').replace(/\/$/, '')
const wsBaseUrl = (import.meta.env.VITE_WS_BASE_URL as string) || 'wss://ws-uat.azurlane.uk'

const characters = ref<PlayerCharacter[]>([])
const activeCharacterId = ref<string>('')
const npcKnowledgeByCharacterId = ref<Record<string, NpcCharacterKnowledge[]>>({})
const npcKnowledge = computed<NpcCharacterKnowledge[]>({
  get: () => npcKnowledgeByCharacterId.value[activeCharacterId.value] ?? [],
  set: (val) => {
    const key = activeCharacterId.value
    if (!key) return
    npcKnowledgeByCharacterId.value = {
      ...npcKnowledgeByCharacterId.value,
      [key]: val,
    }
  },
})
const calendars = ref<CalendarConfig[]>(DEFAULT_CALENDARS)
const regions = ref<RegionConfig[]>([])
const worldRaces = ref<WorldRaceConfig[]>([])
const worldLocations = ref<WorldLocationOption[]>([])
const worldMapLocations = ref<WorldMapLocation[]>([])
const worldMapRegions = ref<MacroRegionFootprint[]>([])
const loadingWorldMap = ref(false)
const loadingCharacters = ref(false)
const savingCharacter = ref(false)
const resolvingSuspected = ref(false)
const resolvingSuspectedTarget = ref<{
  characterId: string
  section: 'visible_equipment' | 'names' | 'origins' | 'titles' | 'skills' | 'passives' | 'items'
  value: string
  action: 'keep' | 'delete'
} | null>(null)
const previewingCharacter = ref(false)
const apiSynced = ref(false)
const characterError = ref<string | null>(null)

function localStorageKey(sub: string): string {
  return `taleweaving_characters_cache_v2_${sub}`
}

function legacyLocalStorageKey(sub: string): string {
  return `storing_characters_cache_v2_${sub}`
}

function makeDefaultTraveler(sub: string): PlayerCharacter {
  const start = { ...DEFAULT_STAR_TIME }
  const age = 20
  return {
    id: `local-${sub.slice(0, 12) || 'traveler'}`,
    user_sub: sub,
    name: '無名旅人',
    is_active: true,
    appearance_template: 'ordinary',
    age,
    birth_star_year: computeBirthStarYear(start.year, age),
    starting_star_time: start,
    current_star_time: start,
    current_star_timestamp: toStarTimestamp(start),
    visibility_profile: {
      race: '人類',
      gender: '未指定',
      body_type: '一般體型',
      appearance_template: 'ordinary',
      appearance_notes: '一般長相',
      visible_equipment: [],
    },
    identity_card: {
      names: [],
      origins: [
        {
          value: '旅人',
          status: 'confirmed',
          recorded_at: new Date().toISOString(),
          recorded_star_time: start,
          note: '初入世界的起始身分',
        },
      ],
      titles: [],
      skills: [],
      passives: [],
      items: [],
      backstory: '',
    },
    wallets: [],
    inventories: [],
    suspected_fields: {},
    card_history: [],
  }
}

function saveLocalCache(sub: string, list: PlayerCharacter[]): void {
  try {
    localStorage.setItem(localStorageKey(sub), JSON.stringify(list))
  } catch {
    // ignore storage quota errors
  }
}

function loadLocalCache(sub: string): PlayerCharacter[] | null {
  try {
    const key = localStorageKey(sub)
    let raw = localStorage.getItem(key)
    let fromLegacy = false
    if (!raw) {
      raw = localStorage.getItem(legacyLocalStorageKey(sub))
      fromLegacy = Boolean(raw)
    }
    if (!raw) return null
    const parsed = JSON.parse(raw) as PlayerCharacter[]
    if (!Array.isArray(parsed) || parsed.length === 0) return null
    const normalized = parsed.map(normalizePlayerCharacter)
    if (fromLegacy) {
      localStorage.setItem(key, JSON.stringify(normalized))
      localStorage.removeItem(legacyLocalStorageKey(sub))
    }
    return normalized
  } catch {
    return null
  }
}

export function useCharacters() {
  const { user, handleUnauthorized } = useAuth()
  const { storyMessages } = useLocale()

  const activeCharacter = computed<PlayerCharacter | null>(() => {
    if (characters.value.length === 0) return null
    return (
      characters.value.find((c) => c.id === activeCharacterId.value) ??
      characters.value.find((c) => c.is_active) ??
      characters.value[0] ??
      null
    )
  })

  function authHeaders(): HeadersInit {
    const token = user.value?.idToken ?? ''
    return {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }
  }

  async function loadCalendars(): Promise<void> {
    try {
      const res = await fetch(`${apiBaseUrl}/v1/calendars`, { headers: { Accept: 'application/json' } })
      if (!res.ok) return
      const json = (await res.json()) as { calendars?: CalendarConfig[]; regions?: RegionConfig[] }
      if (Array.isArray(json.calendars) && json.calendars.length > 0) {
        calendars.value = json.calendars
      }
      if (Array.isArray(json.regions)) {
        regions.value = json.regions
      }
    } catch {
      // keep default calendars
    }
  }

  async function loadWorldRaces(worldId = 'world_medieval'): Promise<void> {
    try {
      const res = await fetch(`${apiBaseUrl}/v1/worlds/${encodeURIComponent(worldId)}`, {
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) return
      const json = (await res.json()) as { data?: WorldPublicConfig }
      if (Array.isArray(json.data?.races) && json.data.races.length > 0) {
        worldRaces.value = json.data.races
      }
    } catch {
      // keep fallback races
    }
  }

  async function loadWorldLocations(worldId = 'world_medieval'): Promise<void> {
    try {
      const res = await fetch(`${apiBaseUrl}/v1/worlds/${encodeURIComponent(worldId)}/locations`, {
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) return
      const json = (await res.json()) as { data?: WorldLocationOption[] }
      if (Array.isArray(json.data)) {
        worldLocations.value = json.data
      }
    } catch {
      // keep fallback locations
    }
  }

  async function loadWorldMap(
    worldId = 'world_medieval',
    asOfStarTs?: number,
    locale?: string,
    chunkX?: number,
    chunkY?: number,
    radiusChunks?: number,
  ): Promise<WorldMapLocation[]> {
    loadingWorldMap.value = true
    try {
      const params = new URLSearchParams()
      if (asOfStarTs !== undefined && asOfStarTs > 0) {
        params.set('as_of_star_timestamp', String(Math.floor(asOfStarTs)))
      }
      if (locale && locale.trim()) {
        params.set('locale', locale.trim())
      }
      if (chunkX !== undefined && Number.isFinite(chunkX) && chunkY !== undefined && Number.isFinite(chunkY)) {
        params.set('chunk_x', String(Math.floor(chunkX)))
        params.set('chunk_y', String(Math.floor(chunkY)))
        if (radiusChunks !== undefined && radiusChunks >= 0) {
          params.set('radius_chunks', String(radiusChunks))
        }
      }
      const query = params.toString()
      const suffix = `/v1/worlds/${encodeURIComponent(worldId)}/map${query ? `?${query}` : ''}`
      const chatHttpBase = wsToHttpBase(wsBaseUrl)
      for (const base of [chatHttpBase, apiBaseUrl]) {
        if (!base) continue
        try {
          const res = await fetch(`${base}${suffix}`, {
            headers: { Accept: 'application/json' },
          })
          if (!res.ok) continue
          const json = (await res.json()) as {
            data?: WorldMapLocation[] | { locations?: WorldMapLocation[]; regions?: MacroRegionFootprint[] }
          }
          const list = Array.isArray(json.data)
            ? json.data
            : Array.isArray(json.data?.locations)
              ? json.data.locations
              : null
          if (!Array.isArray(json.data) && Array.isArray(json.data?.regions)) {
            worldMapRegions.value = json.data.regions
          } else if (base === chatHttpBase && list) {
            worldMapRegions.value = []
          }
          if (list) {
            worldMapLocations.value = list
            return list
          }
        } catch {
          // try next backend
        }
      }
      return worldMapLocations.value
    } finally {
      loadingWorldMap.value = false
    }
  }

  async function estimateRemoteTravel(opts: {
    worldId?: string
    roomId?: string
    characterId?: string
    fromX?: number
    fromY?: number
    fromZ?: number
    toLocationId?: string
    toLocationName?: string
    toX?: number
    toY?: number
    toZ?: number
    travelMode?: string
    locale?: string
    sprint?: boolean
  }): Promise<TravelEstimateResponse | null> {
    const worldId = opts.worldId || 'world_medieval'
    const chatHttpBase = wsToHttpBase(wsBaseUrl)
    try {
      const res = await fetch(`${chatHttpBase}/v1/worlds/${encodeURIComponent(worldId)}/travel-estimate`, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          room_id: opts.roomId ?? 'tavern-1',
          character_id: opts.characterId ?? '',
          target_location_id: opts.toLocationId ?? '',
          target_location: opts.toLocationName ?? '',
          travel_mode: opts.travelMode ?? '',
          locale: opts.locale ?? '',
        }),
      })
      if (!res.ok) return null
      const json = (await res.json()) as {
        data?: TravelEstimateResponse & {
          travel_mode?: string
          estimated_minutes?: number
          estimated_duration_label?: string
          overnight_camps?: number
        }
      }
      const raw = json.data
      if (!raw) return null
      const mins = raw.travel_minutes ?? raw.estimated_minutes ?? 0
      return {
        distance_meters: raw.distance_meters ?? 0,
        travel_minutes: mins,
        effective_mode: raw.effective_mode ?? raw.travel_mode ?? 'walk',
        mode_label: raw.mode_label,
        duration_label: raw.duration_label ?? raw.estimated_duration_label,
        needs_overnight_camp:
          raw.needs_overnight_camp ?? (typeof raw.overnight_camps === 'number' && raw.overnight_camps > 0),
        will_exhaust_sprint: raw.will_exhaust_sprint,
      }
    } catch {
      return null
    }
  }

  async function loadCharacters(): Promise<void> {
    const current = user.value
    if (!current) return

    loadingCharacters.value = true
    characterError.value = null
    void loadCalendars()
    void loadWorldRaces()
    void loadWorldLocations()
    void loadWorldMap()
    try {
      const res = await fetch(`${apiBaseUrl}/v1/characters`, {
        headers: authHeaders(),
        credentials: 'include',
      })
      if (res.status === 401) {
        handleUnauthorized?.()
        return
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const json = (await res.json()) as {
        data?: PlayerCharacter[]
        active_character_id?: string
      }
      const list = (json.data ?? []).map(normalizePlayerCharacter)
      characters.value = list
      activeCharacterId.value = json.active_character_id || list.find((c) => c.is_active)?.id || list[0]?.id || ''
      apiSynced.value = true
      saveLocalCache(current.sub, list)

      if (activeCharacterId.value) {
        await loadNpcKnowledge(activeCharacterId.value)
      }
    } catch {
      apiSynced.value = false
      const cached = loadLocalCache(current.sub) ?? [makeDefaultTraveler(current.sub)]
      characters.value = cached
      activeCharacterId.value = cached.find((c) => c.is_active)?.id ?? cached[0].id
      npcKnowledgeByCharacterId.value = {}
      characterError.value = storyMessages.value.sidebar.offlineCacheNotice
    } finally {
      loadingCharacters.value = false
    }
  }

  async function previewAdvancedCharacter(payload: {
    world_id?: string
    description: string
    locale: string
    custom_race_requested: boolean
    explicit_overrides?: {
      race?: string
      gender?: string
      body_type?: string
      appearance_template?: string
      visible_equipment?: string[]
    }
  }): Promise<{ preview: AdvancedCreationPreview | null; error: string | null }> {
    const current = user.value
    if (!current) {
      return { preview: null, error: storyMessages.value.sidebar.createCharError }
    }

    previewingCharacter.value = true
    characterError.value = null
    try {
      const res = await fetch(`${apiBaseUrl}/v1/characters/preview`, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify(payload),
      })
      const json = (await res.json().catch(() => ({}))) as {
        data?: AdvancedCreationPreview
        message?: string
        errors?: Record<string, string[]>
      }
      if (!res.ok || !json.data) {
        const firstErr = json.errors ? Object.values(json.errors).flat()[0] : undefined
        const msg = firstErr || json.message || storyMessages.value.modal.previewFallbackError
        characterError.value = msg
        return { preview: null, error: msg }
      }
      return { preview: json.data, error: null }
    } catch {
      const msg = storyMessages.value.modal.previewUnavailableError
      characterError.value = msg
      return { preview: null, error: msg }
    } finally {
      previewingCharacter.value = false
    }
  }

  async function createCharacter(payload: {
    age: number
    time_period?: 'morning' | 'noon' | 'afternoon' | 'evening'
    starting_star_time: StarTime
    starting_location?: string
    visibility_profile?: VisibilityProfile
    preview_token?: string
    activate?: boolean
  }): Promise<PlayerCharacter | null> {
    const current = user.value
    if (!current) return null

    savingCharacter.value = true
    characterError.value = null
    try {
      const trimmedStartLoc = payload.starting_location?.trim() || ''
      const bodyPayload = payload.preview_token
        ? {
            activate: payload.activate ?? true,
            age: payload.age,
            ...(payload.time_period ? { time_period: payload.time_period } : {}),
            ...(trimmedStartLoc ? { starting_location: trimmedStartLoc } : {}),
            starting_star_time: payload.starting_star_time,
            preview_token: payload.preview_token,
          }
        : {
            activate: payload.activate ?? true,
            age: payload.age,
            ...(payload.time_period ? { time_period: payload.time_period } : {}),
            ...(trimmedStartLoc ? { starting_location: trimmedStartLoc } : {}),
            starting_star_time: payload.starting_star_time,
            visibility_profile: {
              ...payload.visibility_profile,
              visible_equipment: (payload.visibility_profile?.visible_equipment ?? []).map((e) =>
                typeof e === 'string' ? e : e.value,
              ),
            },
          }

      const res = await fetch(`${apiBaseUrl}/v1/characters`, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
        body: JSON.stringify(bodyPayload),
      })
      if (!res.ok) {
        throw new Error(`${storyMessages.value.sidebar.createCharError} (${res.status})`)
      }
      const json = (await res.json()) as { data: PlayerCharacter }
      const created = normalizePlayerCharacter(json.data)
      if (created.is_active) {
        characters.value = characters.value.map((c) => ({ ...c, is_active: false }))
        activeCharacterId.value = created.id
      }
      characters.value = [...characters.value, created]
      saveLocalCache(current.sub, characters.value)
      apiSynced.value = true
      if (payload.preview_token) {
        void loadWorldRaces(created.world_id || 'world_medieval')
      }
      await loadNpcKnowledge(created.id)
      return created
    } catch (err) {
      characterError.value = err instanceof Error ? err.message : storyMessages.value.sidebar.createCharError
      return null
    } finally {
      savingCharacter.value = false
    }
  }

  function syncCharacterStarTime(characterId: string, nextTime: StarTime): void {
    const target = characters.value.find((c) => c.id === characterId)
    if (!target) return
    const nextTs = toStarTimestamp(nextTime)
    const updatedAge =
      target.birth_star_timestamp !== undefined
        ? Math.max(1, Math.floor((nextTs - target.birth_star_timestamp) / (360 * 1440)))
        : target.age
    characters.value = characters.value.map((c) =>
      c.id === target.id
        ? {
            ...c,
            current_star_time: nextTime,
            current_star_timestamp: nextTs,
            age: updatedAge,
          }
        : c,
    )
    if (user.value) {
      saveLocalCache(user.value.sub, characters.value)
    }
  }

  function syncActiveCharacterStarTime(nextTime: StarTime): void {
    const active = activeCharacter.value
    if (!active) return
    syncCharacterStarTime(active.id, nextTime)
  }

  async function activateCharacter(characterId: string): Promise<void> {
    const current = user.value
    if (!current || !characterId || characterId === activeCharacterId.value) return

    // Instant 0ms local switch; sync backend activation and NPC knowledge in background
    activeCharacterId.value = characterId
    characters.value = characters.value.map((c) => ({
      ...c,
      is_active: c.id === characterId,
    }))
    saveLocalCache(current.sub, characters.value)
    characterError.value = null

    if (!npcKnowledgeByCharacterId.value[characterId]) {
      void loadNpcKnowledge(characterId)
    }

    try {
      const res = await fetch(`${apiBaseUrl}/v1/characters/${encodeURIComponent(characterId)}/activate`, {
        method: 'POST',
        headers: authHeaders(),
        credentials: 'include',
      })
      if (!res.ok) {
        throw new Error(`${storyMessages.value.sidebar.switchCharError} (${res.status})`)
      }
      const json = (await res.json()) as { data?: PlayerCharacter }
      if (json.data) {
        const activated = normalizePlayerCharacter(json.data)
        characters.value = characters.value.map((c) =>
          c.id === activated.id ? activated : { ...c, is_active: c.id === activeCharacterId.value },
        )
        saveLocalCache(current.sub, characters.value)
      }
    } catch (err) {
      characterError.value = err instanceof Error ? err.message : storyMessages.value.sidebar.switchCharError
    }
  }

  async function loadNpcKnowledge(characterId: string): Promise<void> {
    if (!characterId || characterId.startsWith('local-')) {
      npcKnowledgeByCharacterId.value = {
        ...npcKnowledgeByCharacterId.value,
        [characterId]: [],
      }
      return
    }
    try {
      const res = await fetch(`${apiBaseUrl}/v1/characters/${encodeURIComponent(characterId)}/npc-knowledge`, {
        headers: authHeaders(),
        credentials: 'include',
      })
      if (!res.ok) return
      const json = (await res.json()) as { data?: NpcCharacterKnowledge[] }
      npcKnowledgeByCharacterId.value = {
        ...npcKnowledgeByCharacterId.value,
        [characterId]: json.data ?? [],
      }
    } catch {
      // ignore transient errors
    }
  }

  function knowledgeForCharacter(characterId: string): NpcCharacterKnowledge[] {
    return npcKnowledgeByCharacterId.value[characterId] ?? []
  }

  function applyCharacterCardUpdated(evt: WSEventPayload): string | null {
    if (!evt.character_id) return null
    const target = characters.value.find((c) => c.id === evt.character_id)
    if (!target) return null

    const updated: PlayerCharacter = normalizePlayerCharacter({
      ...target,
      name: evt.character_name || target.name,
      visibility_profile: evt.visibility_profile
        ? {
            ...target.visibility_profile,
            ...evt.visibility_profile,
            visible_equipment: normalizeCardEntries(evt.visibility_profile.visible_equipment),
          }
        : target.visibility_profile,
      identity_card: evt.identity_card
        ? {
            names: normalizeCardEntries(evt.identity_card.names),
            origins: normalizeCardEntries(evt.identity_card.origins),
            titles: normalizeCardEntries(evt.identity_card.titles),
            skills: normalizeCardEntries(evt.identity_card.skills),
            passives: normalizeCardEntries(evt.identity_card.passives),
            items: normalizeCardEntries(evt.identity_card.items),
            backstory: evt.identity_card.backstory ?? target.identity_card.backstory,
          }
        : target.identity_card,
    })

    characters.value = characters.value.map((c) => (c.id === updated.id ? updated : c))
    if (user.value) {
      saveLocalCache(user.value.sub, characters.value)
    }

    if (Array.isArray(evt.npc_knowledge_added) && evt.npc_knowledge_added.length > 0) {
      const currentList = npcKnowledgeByCharacterId.value[evt.character_id] ?? []
      const existingIds = new Set(currentList.map((k) => k.id))
      const fresh = evt.npc_knowledge_added.filter((k) => !existingIds.has(k.id))
      if (fresh.length > 0) {
        npcKnowledgeByCharacterId.value = {
          ...npcKnowledgeByCharacterId.value,
          [evt.character_id]: [...fresh, ...currentList],
        }
      }
    }

    if (!evt.changes || evt.changes.length === 0) {
      return null
    }

    const tm = storyMessages.value.sidebar
    const summary = evt.changes
      .slice(0, 3)
      .map((ch) =>
        ch.status === 'suspected'
          ? `${ch.value}（${tm.suspectedBadge}）`
          : ch.status === 'historical'
            ? `${ch.value}（${tm.historicalBadge}）`
            : ch.value,
      )
      .join('、')
    return `${tm.cardUpdatedToastPrefix}${summary}`
  }

  function applyAssetsUpdated(evt: WSEventPayload): string | null {
    const charId = evt.character_id || evt.assets?.character_id
    if (!charId || !evt.assets) return null
    const target = characters.value.find((c) => c.id === charId)
    if (!target) return null

    const nextWallets = Array.isArray(evt.assets.wallets) ? evt.assets.wallets : target.wallets ?? []
    const nextInventories = Array.isArray(evt.assets.inventories)
      ? evt.assets.inventories
      : target.inventories ?? []

    const equippedEntries = nextInventories
      .filter((item) => item.item_status === 'equipped')
      .map((item) => ({
        value: item.translations?.['zh-TW'] || item.original_name || item.canonical_name,
        status: 'confirmed' as const,
        recorded_at: null,
        recorded_star_time: item.acquired_star_time ?? null,
        note: '行囊裝備',
      }))
      .filter((entry) => Boolean(entry.value))

    const updated: PlayerCharacter = normalizePlayerCharacter({
      ...target,
      wallets: nextWallets,
      inventories: nextInventories,
      visibility_profile: {
        ...target.visibility_profile,
        ...(equippedEntries.length > 0 ? { visible_equipment: equippedEntries } : {}),
      },
    })

    characters.value = characters.value.map((c) => (c.id === updated.id ? updated : c))
    if (user.value) {
      saveLocalCache(user.value.sub, characters.value)
    }

    return storyMessages.value.sidebar.assetsUpdatedToast
  }

  function applyCharacterAvatarUpdated(
    characterId: string,
    entry: ActorAvatar,
    fallbackUrl?: string | null,
  ): void {
    const target = characters.value.find((c) => c.id === characterId)
    if (!target) return
    const prevList = Array.isArray(target.avatars) ? target.avatars : []
    const merged = prevList.some((item) => item.id === entry.id)
      ? prevList
      : [...prevList, entry].sort(
          (a, b) => a.effective_star_timestamp - b.effective_star_timestamp || a.id.localeCompare(b.id),
        )
    const viewerTs = target.current_star_timestamp
    const nextUrl =
      resolveActorAvatarAtTimestamp(merged, viewerTs, fallbackUrl ?? target.avatar_url) ??
      (viewerTs === undefined || entry.effective_star_timestamp <= viewerTs
        ? (fallbackUrl ?? target.avatar_url ?? null)
        : (target.avatar_url ?? null))

    const updated: PlayerCharacter = normalizePlayerCharacter({
      ...target,
      avatar_url: nextUrl,
      avatars: merged,
    })
    characters.value = characters.value.map((c) => (c.id === updated.id ? updated : c))
    if (user.value) {
      saveLocalCache(user.value.sub, characters.value)
    }
  }

  async function resolveSuspectedEntry(
    characterId: string,
    section: 'visible_equipment' | 'names' | 'origins' | 'titles' | 'skills' | 'passives' | 'items',
    value: string,
    action: 'keep' | 'delete',
  ): Promise<boolean> {
    const current = user.value
    if (!current || !characterId || !value.trim() || resolvingSuspected.value) return false

    resolvingSuspected.value = true
    resolvingSuspectedTarget.value = { characterId, section, value, action }
    characterError.value = null
    try {
      const res = await fetch(
        `${apiBaseUrl}/v1/characters/${encodeURIComponent(characterId)}/suspected-entries/resolve`,
        {
          method: 'POST',
          headers: authHeaders(),
          credentials: 'include',
          body: JSON.stringify({ section, value, action }),
        },
      )
      const json = (await res.json().catch(() => ({}))) as {
        data?: PlayerCharacter
        message?: string
      }
      if (!res.ok || !json.data) {
        if (activeCharacterId.value === characterId) {
          characterError.value = json.message || storyMessages.value.sidebar.suspectedResolveError
        }
        return false
      }
      const updated = normalizePlayerCharacter(json.data)
      characters.value = characters.value.map((c) => (c.id === updated.id ? updated : c))
      saveLocalCache(current.sub, characters.value)
      if (action === 'delete') {
        void loadNpcKnowledge(characterId)
      }
      return true
    } catch {
      if (activeCharacterId.value === characterId) {
        characterError.value = storyMessages.value.sidebar.suspectedResolveError
      }
      return false
    } finally {
      resolvingSuspected.value = false
      resolvingSuspectedTarget.value = null
    }
  }

  return {
    characters,
    activeCharacter,
    activeCharacterId,
    npcKnowledge,
    calendars,
    regions,
    worldRaces,
    worldLocations,
    worldMapLocations,
    worldMapRegions,
    loadingWorldMap,
    loadingCharacters,
    savingCharacter,
    resolvingSuspected,
    resolvingSuspectedTarget,
    previewingCharacter,
    apiSynced,
    characterError,
    loadWorldRaces,
    loadWorldLocations,
    loadWorldMap,
    estimateRemoteTravel,
    loadCharacters,
    previewAdvancedCharacter,
    createCharacter,
    activateCharacter,
    resolveSuspectedEntry,
    syncCharacterStarTime,
    syncActiveCharacterStarTime,
    loadNpcKnowledge,
    knowledgeForCharacter,
    applyCharacterCardUpdated,
    applyCharacterAvatarUpdated,
    applyAssetsUpdated,
  }
}
