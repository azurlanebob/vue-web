import { computed, ref } from 'vue'
import {
  normalizeCardEntries,
  normalizePlayerCharacter,
  type NpcCharacterKnowledge,
  type PlayerCharacter,
  type WSEventPayload,
} from '@/types/rpg'
import { useAuth } from '@/composables/useAuth'

const apiBaseUrl = ((import.meta.env.VITE_API_BASE_URL as string) || 'https://api-uat.azurlane.uk').replace(/\/$/, '')

const characters = ref<PlayerCharacter[]>([])
const activeCharacterId = ref<string>('')
const npcKnowledge = ref<NpcCharacterKnowledge[]>([])
const loadingCharacters = ref(false)
const savingCharacter = ref(false)
const apiSynced = ref(false)
const characterError = ref<string | null>(null)

function localStorageKey(sub: string): string {
  return `storing_characters_cache_v2_${sub}`
}

function makeDefaultTraveler(sub: string): PlayerCharacter {
  return {
    id: `local-${sub.slice(0, 12) || 'traveler'}`,
    user_sub: sub,
    name: '無名旅人',
    is_active: true,
    visibility_profile: {
      race: '人類',
      body_type: '',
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
          note: '初入世界的起始身分',
        },
      ],
      titles: [],
      skills: [],
      passives: [],
      items: [],
      backstory: '',
    },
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
    return Array.isArray(parsed) && parsed.length > 0 ? parsed.map(normalizePlayerCharacter) : null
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

  async function loadCharacters(): Promise<void> {
    const current = user.value
    if (!current) return

    loadingCharacters.value = true
    characterError.value = null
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
      npcKnowledge.value = []
      characterError.value = '目前處於離線快取模式，身份卡將在後端連線恢復後同步。'
    } finally {
      loadingCharacters.value = false
    }
  }

  async function createCharacter(appearanceTemplate = 'ordinary'): Promise<PlayerCharacter | null> {
    const current = user.value
    if (!current) return null

    savingCharacter.value = true
    characterError.value = null
    try {
      const res = await fetch(`${apiBaseUrl}/v1/characters`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          activate: true,
          appearance_template: appearanceTemplate,
        }),
      })
      if (!res.ok) {
        throw new Error(`建立角色失敗 (${res.status})`)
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
      await loadNpcKnowledge(created.id)
      return created
    } catch (err) {
      characterError.value = err instanceof Error ? err.message : '建立角色失敗'
      return null
    } finally {
      savingCharacter.value = false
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
      const activated = normalizePlayerCharacter(json.data)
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

    if (evt.character_id === activeCharacterId.value && Array.isArray(evt.npc_knowledge_added) && evt.npc_knowledge_added.length > 0) {
      const existingIds = new Set(npcKnowledge.value.map((k) => k.id))
      const fresh = evt.npc_knowledge_added.filter((k) => !existingIds.has(k.id))
      if (fresh.length > 0) {
        npcKnowledge.value = [...fresh, ...npcKnowledge.value]
      }
    }

    if (!evt.changes || evt.changes.length === 0) {
      return null
    }

    const summary = evt.changes
      .slice(0, 3)
      .map((ch) => (ch.status === 'suspected' ? `${ch.value}（疑似）` : ch.status === 'historical' ? `${ch.value}（過往）` : ch.value))
      .join('、')
    return `✨ 身份卡已從故事更新：${summary}`
  }

  return {
    characters,
    activeCharacter,
    activeCharacterId,
    npcKnowledge,
    loadingCharacters,
    savingCharacter,
    apiSynced,
    characterError,
    loadCharacters,
    createCharacter,
    activateCharacter,
    loadNpcKnowledge,
    applyCharacterCardUpdated,
  }
}
