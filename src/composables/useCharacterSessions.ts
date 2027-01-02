import { computed, ref } from 'vue'
import {
  type ActorAvatar,
  type ChatMessageItem,
  type CircleKnockInvite,
  type CircleMember,
  type CoLocatedTraveler,
  type ConversationCircle,
  type CreationPromptConfirmation,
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
  customTimeDelta?: {
    hours?: number
    days?: number
    months?: number
    label: string
  }
  timeOfDay?: string
  locationId?: string
  location?: string
  locationTranslations?: Record<string, string>
  locationDescription?: string
  locationTravelLabel?: string
}

export interface CharacterChatSession {
  characterId: string
  messages: ChatMessageItem[]
  hasLoadedInitial: boolean
  sceneLoaded: boolean
  lastLoadedStarTimestamp: number
  loadingHistory: boolean
  loadingMoreHistory: boolean
  nextCursor: string | null
  hasMore: boolean
  scene: SceneSnapshot
  npcs: NpcProfile[]
  npcAvatarTimelineById: Record<string, NpcAvatar[]>
  characterAvatarTimelineById: Record<string, ActorAvatar[]>
  travelers: CoLocatedTraveler[]
  circle: ConversationCircle | null
  circleMembers: CircleMember[]
  pendingInvites: CircleKnockInvite[]
  outgoingInvite: CircleKnockInvite | null
  circleNotice: string | null
  locationHistory: string[]
  chapterNotice: string | null
  pendingTimeConfirmation: TimeAdvanceConfirmation | null
  pendingCreationConfirmation: CreationPromptConfirmation | null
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

function createUnloadedScene(initialStarTime?: StarTime): SceneSnapshot {
  return {
    location: '',
    weather: '',
    time_of_day: '',
    atmosphere: '',
    star_time: initialStarTime ? { ...initialStarTime } : { ...DEFAULT_STAR_TIME },
    season: '',
    calendar_id: 'orion',
    calendar_name: '奧瑞恩曆',
    calendar_year_offset: -1000,
  }
}

export function createCharacterSession(
  characterId: string,
  initialStarTime?: StarTime,
): CharacterChatSession {
  return {
    characterId,
    messages: [],
    hasLoadedInitial: false,
    sceneLoaded: false,
    lastLoadedStarTimestamp: 0,
    loadingHistory: false,
    loadingMoreHistory: false,
    nextCursor: null,
    hasMore: false,
    scene: createUnloadedScene(initialStarTime),
    npcs: [],
    npcAvatarTimelineById: {},
    characterAvatarTimelineById: {},
    travelers: [],
    circle: null,
    circleMembers: [],
    pendingInvites: [],
    outgoingInvite: null,
    circleNotice: null,
    locationHistory: [],
    chapterNotice: null,
    pendingTimeConfirmation: null,
    pendingCreationConfirmation: null,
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
  ): CharacterChatSession {
    const key = charId || DEFAULT_SESSION_KEY
    const existing = sessions.value[key]
    if (existing) {
      return existing
    }
    const created = createCharacterSession(key, initialStarTime)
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
  ): CharacterChatSession {
    if (!charId) {
      return getOrCreateSession(DEFAULT_SESSION_KEY, initialStarTime)
    }
    const session = getOrCreateSession(charId, initialStarTime)
    if (!openTabIds.value.includes(charId)) {
      openTabIds.value = [...openTabIds.value, charId]
    }
    touchMountedLRU(charId)
    activeSessionKey.value = charId
    session.unreadCount = 0
    return session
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
    closeTab,
    resetSessions,
  }
}
