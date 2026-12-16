import { computed, ref } from 'vue'
import type {
  CalendarConfig,
  KnowledgeFactCategory,
  KnowledgeSourceType,
  NpcCharacterKnowledge,
  PlayerCharacter,
  RegionConfig,
  StarTime,
  VisibilityProfile,
} from '@/types/rpg'
import { useAuth } from '@/composables/useAuth'
import {
  computeBirthStarYear,
  DEFAULT_CALENDARS,
  DEFAULT_STAR_TIME,
  toStarTimestamp,
} from '@/utils/starCalendar'

const apiBaseUrl = ((import.meta.env.VITE_API_BASE_URL as string) || 'https://api-uat.azurlane.uk').replace(/\/$/, '')

const characters = ref<PlayerCharacter[]>([])
const activeCharacterId = ref<string>('')
const npcKnowledge = ref<NpcCharacterKnowledge[]>([])
const calendars = ref<CalendarConfig[]>(DEFAULT_CALENDARS)
const regions = ref<RegionConfig[]>([])
const loadingCharacters = ref(false)
const savingCharacter = ref(false)
const apiSynced = ref(false)
const characterError = ref<string | null>(null)

function localStorageKey(sub: string): string {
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
      origins: ['旅人'],
      titles: [],
      skills: [],
      passives: [],
      items: [],
      backstory: '',
    },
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
    const raw = localStorage.getItem(localStorageKey(sub))
    if (!raw) return null
    const parsed = JSON.parse(raw) as PlayerCharacter[]
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null
  } catch {
    return null
  }
}

export function useCharacters() {
  const { user } = useAuth()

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

  async function loadCharacters(): Promise<void> {
    const current = user.value
    if (!current) return

    loadingCharacters.value = true
    characterError.value = null
    void loadCalendars()
    try {
      const res = await fetch(`${apiBaseUrl}/v1/characters`, {
        headers: authHeaders(),
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const json = (await res.json()) as {
        data?: PlayerCharacter[]
        active_character_id?: string
      }
      const list = json.data ?? []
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
      npcKnowledge.value = []
      characterError.value = '目前處於離線快取模式，身份卡將在後端連線恢復後同步。'
    } finally {
      loadingCharacters.value = false
    }
  }

  async function createCharacter(payload: {
    age: number
    starting_star_time: StarTime
    visibility_profile: VisibilityProfile
    activate?: boolean
  }): Promise<PlayerCharacter | null> {
    const current = user.value
    if (!current) return null

    savingCharacter.value = true
    characterError.value = null
    try {
      const res = await fetch(`${apiBaseUrl}/v1/characters`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ ...payload, activate: payload.activate ?? true }),
      })
      if (!res.ok) {
        throw new Error(`建立角色失敗 (${res.status})`)
      }
      const json = (await res.json()) as { data: PlayerCharacter }
      const created = json.data
      if (created.is_active) {
        characters.value = characters.value.map((c) => ({ ...c, is_active: false }))
        activeCharacterId.value = created.id
      }
      characters.value = [...characters.value, created]
      saveLocalCache(current.sub, characters.value)
      apiSynced.value = true
      await loadNpcKnowledge(created.id)
      return created
    } catch (err) {
      characterError.value = err instanceof Error ? err.message : '建立角色失敗'
      return null
    } finally {
      savingCharacter.value = false
    }
  }

  function syncActiveCharacterStarTime(nextTime: StarTime): void {
    const active = activeCharacter.value
    if (!active) return
    const nextTs = toStarTimestamp(nextTime)
    const updatedAge =
      active.birth_star_timestamp !== undefined
        ? Math.max(1, Math.floor((nextTs - active.birth_star_timestamp) / (360 * 1440)))
        : active.age
    characters.value = characters.value.map((c) =>
      c.id === active.id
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

  async function activateCharacter(characterId: string): Promise<void> {
    const current = user.value
    if (!current || characterId === activeCharacterId.value) return

    characterError.value = null
    try {
      const res = await fetch(`${apiBaseUrl}/v1/characters/${encodeURIComponent(characterId)}/activate`, {
        method: 'POST',
        headers: authHeaders(),
      })
      if (!res.ok) {
        throw new Error(`切換角色失敗 (${res.status})`)
      }
      const json = (await res.json()) as { data: PlayerCharacter }
      const activated = json.data
      characters.value = characters.value.map((c) =>
        c.id === activated.id ? activated : { ...c, is_active: false },
      )
      activeCharacterId.value = activated.id
      saveLocalCache(current.sub, characters.value)
      await loadNpcKnowledge(activated.id)
    } catch (err) {
      characterError.value = err instanceof Error ? err.message : '切換角色失敗'
    }
  }

  async function loadNpcKnowledge(characterId: string): Promise<void> {
    if (!characterId || characterId.startsWith('local-')) {
      npcKnowledge.value = []
      return
    }
    try {
      const res = await fetch(`${apiBaseUrl}/v1/characters/${encodeURIComponent(characterId)}/npc-knowledge`, {
        headers: authHeaders(),
      })
      if (!res.ok) return
      const json = (await res.json()) as { data?: NpcCharacterKnowledge[] }
      npcKnowledge.value = json.data ?? []
    } catch {
      // ignore transient errors
    }
  }

  async function recordNpcKnowledge(
    characterId: string,
    payload: {
      npc_id: string
      fact_category: KnowledgeFactCategory
      fact_content: string
      source_type: KnowledgeSourceType
      source_actor_name: string
      room_id?: string
      learned_star_time?: StarTime
    },
  ): Promise<boolean> {
    if (!characterId || characterId.startsWith('local-')) {
      characterError.value = '請先連線後端 API 再記錄 NPC 認知。'
      return false
    }
    try {
      const res = await fetch(`${apiBaseUrl}/v1/characters/${encodeURIComponent(characterId)}/npc-knowledge`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        throw new Error(`寫入 NPC 認知失敗 (${res.status})`)
      }
      const json = (await res.json()) as { data: NpcCharacterKnowledge }
      npcKnowledge.value = [json.data, ...npcKnowledge.value]
      return true
    } catch (err) {
      characterError.value = err instanceof Error ? err.message : '寫入 NPC 認知失敗'
      return false
    }
  }

  async function removeNpcKnowledge(characterId: string, knowledgeId: string): Promise<void> {
    if (!characterId || characterId.startsWith('local-')) return
    try {
      const res = await fetch(
        `${apiBaseUrl}/v1/characters/${encodeURIComponent(characterId)}/npc-knowledge/${encodeURIComponent(knowledgeId)}`,
        {
          method: 'DELETE',
          headers: authHeaders(),
        },
      )
      if (res.ok) {
        npcKnowledge.value = npcKnowledge.value.filter((k) => k.id !== knowledgeId)
      }
    } catch {
      // ignore
    }
  }

  return {
    characters,
    activeCharacter,
    activeCharacterId,
    npcKnowledge,
    calendars,
    regions,
    loadingCharacters,
    savingCharacter,
    apiSynced,
    characterError,
    loadCharacters,
    createCharacter,
    activateCharacter,
    syncActiveCharacterStarTime,
    loadNpcKnowledge,
    recordNpcKnowledge,
    removeNpcKnowledge,
  }
}
