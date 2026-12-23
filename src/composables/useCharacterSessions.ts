import { computed, ref } from 'vue'
import {
  TAVERN_NPCS,
  type ChatMessageItem,
  type NpcAvatar,
  type NpcProfile,
  type SceneSnapshot,
  type StarTime,
  type TimeAdvanceConfirmation,
} from '@/types/rpg'
import { DEFAULT_STAR_TIME } from '@/utils/starCalendar'

export const MAX_MOUNTED_CHAT_TABS = 6
export const DEFAULT_SESSION_KEY = '_default'

export type StagedTimeAdvanceKey = 'plus1h' | 'nextMorning' | 'plus1d' | 'plus1m' | 'plus3m'

export interface PendingScenePatch {
  weather?: string
  timeAdvanceKey?: StagedTimeAdvanceKey
  timeOfDay?: string
  location?: string
}

export interface CharacterChatSession {
  characterId: string
  messages: ChatMessageItem[]
  hasLoadedInitial: boolean
  lastLoadedStarTimestamp: number
  loadingHistory: boolean
  loadingMoreHistory: boolean
  nextCursor: string | null
  hasMore: boolean
  scene: SceneSnapshot
  npcs: NpcProfile[]
  npcAvatarTimelineById: Record<string, NpcAvatar[]>
  locationHistory: string[]
  chapterNotice: string | null
  pendingTimeConfirmation: TimeAdvanceConfirmation | null
  pendingScenePatch: PendingScenePatch
  draftText: string
  scrollTop: number
  isAtBottom: boolean
  turnBusy: boolean
  turnPhase: 'idle' | 'thinking' | 'waiting_gpu'
  turnWaitingLong: boolean
  hasStreamedInTurn: boolean
  activeSpeakerId: string | null
  unreadCount: number
}

function createDefaultScene(initialStarTime?: StarTime, initialLocation?: string | null): SceneSnapshot {
  const loc = initialLocation?.trim() || '港邊酒館'
  return {
    location: loc,
    weather: '晴朗微風',
    time_of_day: '黃昏',
    atmosphere: loc === '港邊酒館' ? '溫暖熱鬧' : '靜謐微涼',
    star_time: initialStarTime ? { ...initialStarTime } : { ...DEFAULT_STAR_TIME },
    season: '冬',
    calendar_id: 'orion',
    calendar_name: '奧瑞恩曆',
    calendar_year_offset: -1000,
  }
}

export function createCharacterSession(
  characterId: string,
  initialStarTime?: StarTime,
  initialLocation?: string | null,
): CharacterChatSession {
  const loc = initialLocation?.trim() || '港邊酒館'
  const isDefaultTavern = loc === '港邊酒館'
  return {
    characterId,
    messages: [],
    hasLoadedInitial: false,
    lastLoadedStarTimestamp: 0,
    loadingHistory: false,
    loadingMoreHistory: false,
    nextCursor: null,
    hasMore: false,
    scene: createDefaultScene(initialStarTime, loc),
    npcs: isDefaultTavern ? TAVERN_NPCS.map((n) => ({ ...n })) : [],
    npcAvatarTimelineById: {
      'npc-innkeeper': TAVERN_NPCS[0]?.avatars ?? [],
      'npc-knight': TAVERN_NPCS[1]?.avatars ?? [],
    },
    locationHistory: [loc],
    chapterNotice: null,
    pendingTimeConfirmation: null,
    pendingScenePatch: {},
    draftText: '',
    scrollTop: 0,
    isAtBottom: true,
    turnBusy: false,
    turnPhase: 'idle',
    turnWaitingLong: false,
    hasStreamedInTurn: false,
    activeSpeakerId: null,
    unreadCount: 0,
  }
}

export function isSessionTurnBusy(session: CharacterChatSession | null | undefined): boolean {
  if (!session) return false
  return Boolean(
    session.turnBusy ||
      session.activeSpeakerId !== null ||
      session.messages.some((m) => m.streaming),
  )
}

export function useCharacterSessions() {
  const sessions = ref<Record<string, CharacterChatSession>>({
    [DEFAULT_SESSION_KEY]: createCharacterSession(DEFAULT_SESSION_KEY),
  })
  const openTabIds = ref<string[]>([])
  const mountedTabIds = ref<string[]>([])
  const activeSessionKey = ref<string>(DEFAULT_SESSION_KEY)
  const subscribedCharacterIds = ref<Set<string>>(new Set())

  const activeSession = computed<CharacterChatSession>(() => {
    const key = activeSessionKey.value || DEFAULT_SESSION_KEY
    if (!sessions.value[key]) {
      sessions.value = {
        ...sessions.value,
        [key]: createCharacterSession(key),
      }
    }
    return sessions.value[key]!
  })

  function getOrCreateSession(
    charId: string,
    initialStarTime?: StarTime,
    initialLocation?: string | null,
  ): CharacterChatSession {
    const key = charId || DEFAULT_SESSION_KEY
    const existing = sessions.value[key]
    if (existing) {
      return existing
    }
    const created = createCharacterSession(key, initialStarTime, initialLocation)
    sessions.value = {
      ...sessions.value,
      [key]: created,
    }
    return created
  }

  function touchMountedLRU(charId: string): void {
    const filtered = mountedTabIds.value.filter((id) => id !== charId)
    filtered.push(charId)
    if (filtered.length > MAX_MOUNTED_CHAT_TABS) {
      filtered.splice(0, filtered.length - MAX_MOUNTED_CHAT_TABS)
    }
    mountedTabIds.value = filtered
  }

  function openAndActivateTab(
    charId: string,
    initialStarTime?: StarTime,
    initialLocation?: string | null,
  ): CharacterChatSession {
    if (!charId) {
      return getOrCreateSession(DEFAULT_SESSION_KEY, initialStarTime, initialLocation)
    }
    const session = getOrCreateSession(charId, initialStarTime, initialLocation)
    if (!openTabIds.value.includes(charId)) {
      openTabIds.value = [...openTabIds.value, charId]
    }
    touchMountedLRU(charId)
    activeSessionKey.value = charId
    session.unreadCount = 0
    return session
  }

  function migrateDefaultSessionToCharacter(charId: string, initialStarTime?: StarTime): CharacterChatSession {
    if (!charId) {
      return getOrCreateSession(DEFAULT_SESSION_KEY, initialStarTime)
    }
    const existingTarget = sessions.value[charId]
    const defaultSession = sessions.value[DEFAULT_SESSION_KEY]
    if (!existingTarget && defaultSession && activeSessionKey.value === DEFAULT_SESSION_KEY) {
      const migrated: CharacterChatSession = {
        ...defaultSession,
        characterId: charId,
        unreadCount: 0,
      }
      if (initialStarTime && !defaultSession.scene.star_timestamp) {
        migrated.scene = {
          ...migrated.scene,
          star_time: { ...initialStarTime },
        }
      }
      sessions.value = {
        ...sessions.value,
        [charId]: migrated,
      }
    }
    return openAndActivateTab(charId, initialStarTime)
  }

  function closeTab(charId: string): string | null {
    if (!openTabIds.value.includes(charId) || openTabIds.value.length <= 1) {
      return activeSessionKey.value
    }
    const idx = openTabIds.value.indexOf(charId)
    const nextTabs = openTabIds.value.filter((id) => id !== charId)
    openTabIds.value = nextTabs
    mountedTabIds.value = mountedTabIds.value.filter((id) => id !== charId)

    if (activeSessionKey.value === charId) {
      const fallbackId = nextTabs[Math.min(idx, nextTabs.length - 1)] ?? nextTabs[0] ?? DEFAULT_SESSION_KEY
      activeSessionKey.value = fallbackId
      const target = sessions.value[fallbackId]
      if (target) {
        target.unreadCount = 0
      }
      return fallbackId
    }
    return activeSessionKey.value
  }

  function resetSessions(): void {
    sessions.value = {
      [DEFAULT_SESSION_KEY]: createCharacterSession(DEFAULT_SESSION_KEY),
    }
    openTabIds.value = []
    mountedTabIds.value = []
    activeSessionKey.value = DEFAULT_SESSION_KEY
    subscribedCharacterIds.value = new Set()
  }

  return {
    sessions,
    openTabIds,
    mountedTabIds,
    activeSessionKey,
    activeSession,
    subscribedCharacterIds,
    getOrCreateSession,
    openAndActivateTab,
    migrateDefaultSessionToCharacter,
    closeTab,
    resetSessions,
  }
}
