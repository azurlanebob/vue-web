<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CharacterCardModal from '@/components/CharacterCardModal.vue'
import CharacterChatPane from '@/components/CharacterChatPane.vue'
import NpcCreationModal from '@/components/NpcCreationModal.vue'
import NpcDetailModal from '@/components/NpcDetailModal.vue'
import ParchmentWorldMapModal from '@/components/ParchmentWorldMapModal.vue'
import SceneCreationModal from '@/components/SceneCreationModal.vue'
import SceneDetailModal from '@/components/SceneDetailModal.vue'
import { getCreationMessages } from '@/i18n/creationMessages'
import { useAuth } from '@/composables/useAuth'
import { useCharacters } from '@/composables/useCharacters'
import {
  DEFAULT_SESSION_KEY,
  isSessionTurnBusy,
  useCharacterSessions,
  type CharacterChatSession,
  type PendingScenePatch,
  type StagedTimeAdvanceKey,
} from '@/composables/useCharacterSessions'
import { useLocale } from '@/composables/useLocale'
import type { SupportedLocale } from '@/i18n/locales'
import { formatFrontendVersionLabel } from '@/utils/appVersion'
import { fetchRoomMessagesWithFailover, type HotPathFetchStats } from '@/utils/hotPathRouter'
import {
  STANDARD_WEATHERS,
  translateAppearanceNotes,
  translateAtmosphere,
  translateBodyType,
  translateCardField,
  translateCharacterName,
  translateEquipment,
  translateImpressionHeading,
  translateLocationDisplay,
  translateLocationStatus,
  translateNarrativeImpressions,
  translateNpcInfo,
  translateOrigin,
  translateRaceInfo,
  translateSceneObjectName,
  translateTimeOfDay,
  translateWeather,
} from '@/i18n/gameTerms'
import {
  normalizeRoomNpcs,
  resolveActorAvatarAtTimestamp,
  resolveNpcAvatarAtTimestamp,
  TAVERN_NPCS,
  type ActorAvatar,
  type AdvancedCreationPreview,
  type CardEntry,
  type CardEntryStatus,
  type ChatMessageItem,
  type CoLocatedTraveler,
  type CreationTimePeriod,
  type ExistingLocationOption,
  type ExistingNPCOption,
  type LLMStatusSnapshot,
  type LocationDetailView,
  type NpcAvatar,
  type NPCCreationAction,
  type NpcDetailView,
  type NpcProfile,
  type SceneCreationAction,
  type SceneSnapshot,
  type StarTime,
  type TravelEstimateResponse,
  type VisibilityProfile,
  type WorldMapLocation,
  type WSEventPayload,
} from '@/types/rpg'
import { formatCompassBearing, getWorldMapMessages } from '@/i18n/worldMapMessages'
import {
  formatWalletBalance,
  resolveInventoryItemName,
  resolveInventoryStatusLabel,
} from '@/utils/currency'
import {
  applyPerspectiveSwitch,
  buildAtMentionCandidates,
  buildDisambiguatedNpcLabelMap,
  buildPerspectiveOptions,
  filterCalendarChoices,
  filterLocationChoices,
  filterPeriodChoices,
  filterSlashCommands,
  filterWeatherChoices,
  getTimePresetChoices,
  parseComposerInput,
  parseCustomTimeDelta,
  STANDARD_PERIODS,
  type PerspectiveOption,
  type SlashCommandName,
} from '@/utils/compositeComposer'
import {
  advanceStarTime,
  advanceToNextMorning,
  DEFAULT_STAR_TIME,
  formatCalendarOptionLabel,
  formatStarTimeBanner,
  formatStarTimeShort,
  normalizeStarTime,
  toStarTimestamp,
} from '@/utils/starCalendar'

const router = useRouter()
const { user, logout, isAdmin, checkAdminStatus, sessionExpired } = useAuth()
const { locale, localeOptions, storybookMessages, storyMessages, setLocale } = useLocale()
const m = storyMessages
const {
  characters,
  activeCharacter,
  activeCharacterId,
  npcKnowledge,
  calendars,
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
  characterError,
  loadWorldMap,
  estimateRemoteTravel,
  loadCharacters,
  previewAdvancedCharacter,
  createCharacter,
  activateCharacter,
  resolveSuspectedEntry,
  syncCharacterStarTime,
  knowledgeForCharacter,
  applyCharacterCardUpdated,
  applyCharacterAvatarUpdated,
  applyAssetsUpdated,
} = useCharacters()
const {
  sessions,
  openTabIds,
  mountedTabIds,
  activeSessionKey,
  activeSession,
  subscribedCharacterIds,
  getOrCreateSession,
  openAndActivateTab,
  closeTab,
} = useCharacterSessions()

const initializingLobby = ref(true)
const hasActiveCharacter = computed(() => Boolean(activeCharacter.value && activeCharacterId.value))
const isScenePending = computed(
  () => initializingLobby.value || loadingCharacters.value || (hasActiveCharacter.value && !activeSession.value.sceneLoaded),
)

const wsBaseUrl = (import.meta.env.VITE_WS_BASE_URL as string) || 'wss://ws-uat.azurlane.uk'
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL as string) || 'https://api-uat.azurlane.uk'

const WEATHERS = STANDARD_WEATHERS
const TIMES = STANDARD_PERIODS

const currentRoomId = ref('tavern-1')
const wsStatus = ref<'connecting' | 'connected' | 'disconnected'>('connecting')
const brokenAvatarUrls = ref<Record<string, boolean>>({})
const knockNoteDraft = ref('')
const circleNoticeTimers: Record<string, number> = {}
const selectedCalendarId = ref<string>('orion')
const customLocation = ref('')
const customLocationDesc = ref('')
const customTimeInput = ref('')
const worldMapOpen = ref(false)
const cm = computed(() => getCreationMessages(locale.value))
const chatHttpBase = computed(() =>
  wsBaseUrl.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:').replace(/\/$/, ''),
)
const activeWorldId = computed(() => scene.value.world_id || activeCharacter.value?.world_id || 'world_medieval')
const manualNpcModalOpen = ref(false)
const manualSceneModalOpen = ref(false)
const toolbarHelpOpen = ref<'npc' | 'scene' | null>(null)
const inspectedNpcDetailId = ref<string | null>(null)
const inspectedNpcSeed = computed(() => {
  const id = inspectedNpcDetailId.value
  if (!id) return null
  return activeSession.value.npcs.find((n) => n.id === id) ?? null
})
const inspectedNpcLiveAvatarUrl = computed(() => inspectedNpcSeed.value?.avatar || null)
const inspectedLocationDetailId = ref<string | null>(null)
const promptNpcStepIdx = ref(0)
const promptCollectedNpcActions = ref<NPCCreationAction[]>([])

const activePromptConfirmation = computed(() => activeSession.value.pendingCreationConfirmation ?? null)
const promptNpcDrafts = computed(() => activePromptConfirmation.value?.npc_drafts ?? [])
const promptSceneDraft = computed(() => activePromptConfirmation.value?.scene_draft ?? null)
const promptTotalSteps = computed(() => promptNpcDrafts.value.length + (promptSceneDraft.value ? 1 : 0))
const promptActiveStepKind = computed<'npc' | 'scene' | null>(() => {
  if (!activePromptConfirmation.value) return null
  if (promptNpcStepIdx.value < promptNpcDrafts.value.length) return 'npc'
  if (promptSceneDraft.value) return 'scene'
  return null
})
const promptCurrentNpcDraft = computed(() => promptNpcDrafts.value[promptNpcStepIdx.value] ?? null)

const manualExistingNpcOptions = computed<ExistingNPCOption[]>(() => {
  const list = activeSession.value.npcs ?? []
  const labelMap = buildDisambiguatedNpcLabelMap(list, locale.value, worldRaces.value)
  return list.map((n) => {
    const resolvedName = labelMap.get(n.id)?.name || n.name
    return {
      id: n.id,
      name: resolvedName,
      display_name: resolvedName,
      race: n.race,
      appearance_summary: n.appearanceSummary || n.bio,
      location: n.homeLocation,
      scene_tier: n.sceneTier,
    }
  })
})

const manualExistingLocationOptions = computed<ExistingLocationOption[]>(() =>
  (worldMapLocations.value ?? []).map((l) => ({
    id: l.id,
    name: l.name,
    display_name: l.display_name || l.name,
    subtitle: l.subtitle || undefined,
    map_icon: l.map_icon || '📍',
    environment_type: l.building_state,
    location_kind: l.location_kind,
  })),
)

function openManualNpcModal(): void {
  if (!hasActiveCharacter.value || isTurnBusy.value) return
  toolbarHelpOpen.value = null
  manualNpcModalOpen.value = true
}

function openManualSceneModal(): void {
  if (!hasActiveCharacter.value || isTurnBusy.value) return
  toolbarHelpOpen.value = null
  manualSceneModalOpen.value = true
}

function openNpcDetail(npc: NpcProfile): void {
  if (!npc?.id) return
  inspectedNpcDetailId.value = npc.id
}

function openSceneDetail(): void {
  if (!scene.value.location_id) return
  inspectedLocationDetailId.value = scene.value.location_id
}

function handleManualNpcCreated(created: NpcProfile): void {
  const s = activeSession.value
  if (!s.npcs.some((n) => n.id === created.id)) {
    s.npcs = [...s.npcs, created]
  }
}

function handleManualSceneCreated(loc: WorldMapLocation): void {
  void loadWorldMap(
    activeWorldId.value,
    sessionStarTimestamp(activeSession.value),
    locale.value,
  )
  void loc
}

function handleNpcDetailUpdated(view: NpcDetailView): void {
  const s = activeSession.value
  s.npcs = s.npcs.map((n) =>
    n.id === view.id
      ? {
          ...n,
          appearanceSummary: view.appearance_summary,
          bio: view.appearance_summary,
          appearanceTranslations: view.appearance_summary ? { [locale.value]: view.appearance_summary } : n.appearanceTranslations,
          mobility: (view.mobility as NpcProfile['mobility']) || n.mobility,
        }
      : n,
  )
}

function handleSceneDetailUpdated(view: LocationDetailView): void {
  const s = activeSession.value
  if (s.scene.location_id === view.location.id) {
    s.scene = {
      ...s.scene,
      location: view.display_name || view.location.name,
      location_subtitle: view.display_subtitle ?? view.location.subtitle ?? undefined,
      map_icon: view.location.map_icon ?? s.scene.map_icon,
      location_summary: view.summary ?? s.scene.location_summary,
    }
  }
}

function sendCreationResolution(npcActions: NPCCreationAction[], sceneAction: SceneCreationAction | null): void {
  const conf = activePromptConfirmation.value
  if (!conf || !socket || socket.readyState !== WebSocket.OPEN) return
  const targetCharId = conf.character_id || activeCharacterId.value || DEFAULT_SESSION_KEY
  const session = getOrCreateSession(targetCharId)
  session.pendingCreationConfirmation = null
  promptCollectedNpcActions.value = []
  promptNpcStepIdx.value = 0
  beginTurnBusyFor(targetCharId, 'thinking')
  socket.send(
    JSON.stringify({
      type: 'creation.prompt.resolve',
      character_id: activeCharacterId.value || undefined,
      creation_resolution: {
        pending_id: conf.pending_id,
        character_id: activeCharacterId.value || conf.character_id || undefined,
        npc_actions: npcActions,
        scene_action: sceneAction,
      },
    }),
  )
}

function submitPromptNpcAction(act: NPCCreationAction): void {
  const nextCollected = [...promptCollectedNpcActions.value, act]
  promptCollectedNpcActions.value = nextCollected
  if (promptNpcStepIdx.value + 1 < promptNpcDrafts.value.length) {
    promptNpcStepIdx.value += 1
    return
  }
  if (promptSceneDraft.value) {
    promptNpcStepIdx.value = promptNpcDrafts.value.length
    return
  }
  sendCreationResolution(nextCollected, null)
}

function submitPromptSceneAction(sAct: SceneCreationAction): void {
  sendCreationResolution(promptCollectedNpcActions.value, sAct)
}
const pendingMoveConfirm = ref<{
  locationName: string
  locationId?: string
  sceneDescription?: string
  estimate: TravelEstimateResponse
} | null>(null)
const chatFormRef = ref<HTMLFormElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const composerPerspective = ref<string>('me')
const silentMode = ref<boolean>(false)
const enterToSend = ref<boolean>(false)
const WRITING_GUIDE_DISMISSED_KEY = 'taleweaving_writing_guide_dismissed'
const LEGACY_WRITING_GUIDE_DISMISSED_KEY = 'storing_writing_guide_dismissed'

function loadWritingGuideDismissed(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false
    if (localStorage.getItem(WRITING_GUIDE_DISMISSED_KEY) === '1') return true
    if (localStorage.getItem(LEGACY_WRITING_GUIDE_DISMISSED_KEY) === '1') {
      localStorage.setItem(WRITING_GUIDE_DISMISSED_KEY, '1')
      localStorage.removeItem(LEGACY_WRITING_GUIDE_DISMISSED_KEY)
      return true
    }
    return false
  } catch {
    return false
  }
}

function saveWritingGuideDismissed(dismissed: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return
    if (dismissed) {
      localStorage.setItem(WRITING_GUIDE_DISMISSED_KEY, '1')
      localStorage.removeItem(LEGACY_WRITING_GUIDE_DISMISSED_KEY)
    } else {
      localStorage.removeItem(WRITING_GUIDE_DISMISSED_KEY)
      localStorage.removeItem(LEGACY_WRITING_GUIDE_DISMISSED_KEY)
    }
  } catch {
    // ignore storage quota errors
  }
}

const sceneDrawerOpen = ref<boolean>(false)
const writingGuideOpen = ref<boolean>(false)
const writingGuideDismissed = ref<boolean>(loadWritingGuideDismissed())
watch(
  writingGuideDismissed,
  (dismissed) => {
    saveWritingGuideDismissed(dismissed)
  },
  { flush: 'sync' },
)
const gmReceiptNotice = ref<string>('')
let gmReceiptTimer: number | null = null
const slashSubCmd = ref<SlashCommandName | null>(null)
const autocompleteDismissed = ref<boolean>(false)
const autocompleteActiveIdx = ref<number>(0)
const characterDrawerOpen = ref(false)
const characterSearchQuery = ref('')
const drawerSearchInputRef = ref<HTMLInputElement | null>(null)
const drawerActiveIdx = ref(0)
const tabRefs = ref<Record<string, HTMLElement | null>>({})
const chatPaneRefs = ref<Record<string, InstanceType<typeof CharacterChatPane> | null>>({})

const MAX_VISIBLE_FOOTPRINTS = 5
const scene = computed(() => activeSession.value.scene)
const activeNpcs = computed(() => activeSession.value.npcs)
const nearbyNpcsOpen = ref(false)
const nearbySearchQuery = ref('')
const focusNpcs = computed(() =>
  activeNpcs.value.filter(
    (n) => n.isActive !== false && n.sceneTier !== 'nearby' && n.sceneTier !== 'departed' && n.sceneTier !== 'errand',
  ),
)
const nearbyNpcs = computed(() =>
  activeNpcs.value.filter((n) => n.isActive !== false && n.sceneTier === 'nearby'),
)
const errandNpcs = computed(() =>
  activeNpcs.value.filter((n) => n.sceneTier === 'errand'),
)
function localizedErrandStatus(npc: NpcProfile): string {
  const err = npc.errand
  if (!err) return ''
  const errLoc =
    err.errand_location_translations?.[locale.value] ||
    err.errand_location_translations?.en ||
    err.errand_location ||
    ''
  const reunionLoc =
    err.reunion_location_translations?.[locale.value] ||
    err.reunion_location_translations?.en ||
    err.reunion_location ||
    errLoc
  switch (err.status) {
    case 'traveling_to_errand':
      return m.value.sidebar.errandTravelingTo.replace('{loc}', errLoc)
    case 'at_errand':
      return m.value.sidebar.errandAtLocation.replace('{loc}', errLoc)
    case 'traveling_to_reunion':
      return m.value.sidebar.errandReturningTo.replace('{loc}', reunionLoc)
    case 'waiting_reunion':
      return m.value.sidebar.errandWaitingAt.replace('{loc}', reunionLoc)
    case 'timed_out':
      return m.value.sidebar.errandTimedOut.replace('{loc}', reunionLoc)
    default:
      return m.value.sidebar.errandBadge
  }
}
const filteredNearbyNpcs = computed(() => {
  const q = nearbySearchQuery.value.trim().toLowerCase()
  if (!q) return nearbyNpcs.value
  return nearbyNpcs.value.filter((npc) => {
    const loc = localizedNpc(npc)
    const haystack = [
      npc.name,
      npc.canonicalName ?? '',
      loc.name,
      loc.race,
      loc.bio,
      ...Object.values(npc.translations ?? {}),
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })
})
const departedNpcs = computed(() =>
  activeNpcs.value.filter((n) => n.sceneTier === 'departed').slice(0, 5),
)
const presentNpcCount = computed(() => focusNpcs.value.length + nearbyNpcs.value.length)
const activeTravelers = computed(() => activeSession.value.travelers)
const activeCharacterAvatar = computed(() => {
  const char = activeCharacter.value
  if (!char) return null
  return getCharacterAvatarForSession(activeSession.value, char.id)
})
const activeCircleMemberLabels = computed(() => {
  const charId = activeSessionKey.value
  const labels = activeSession.value.circleMembers
    .filter((mItem) => mItem.character_id !== charId)
    .map((mItem) => mItem.display_label)
  return labels.join('、')
})
const outgoingKnockTargetLabel = computed(() => {
  const inv = activeSession.value.outgoingInvite
  if (!inv) return ''
  const matched = activeSession.value.travelers.find((t) => t.character_id === inv.target_id)
  return matched ? travelerDisplayName(matched) : translateCharacterName('無名旅人', locale.value)
})
const locationHistory = computed(() => activeSession.value.locationHistory)
const visibleLocationHistory = computed(() => locationHistory.value.slice(-MAX_VISIBLE_FOOTPRINTS))
const hasTruncatedLocationHistory = computed(() => locationHistory.value.length > MAX_VISIBLE_FOOTPRINTS)
const activeSpeakerId = computed(() => activeSession.value.activeSpeakerId)
const draftMessage = computed({
  get: () => activeSession.value.draftText,
  set: (val: string) => {
    activeSession.value.draftText = val
  },
})

const filteredDrawerCharacters = computed(() => {
  const q = characterSearchQuery.value.trim().toLowerCase()
  if (!q) return characters.value
  return characters.value.filter((char) => {
    const localizedName = translateCharacterName(char.name, locale.value).toLowerCase()
    const rawName = (char.name || '').toLowerCase()
    const race = translateRaceInfo(char.visibility_profile.race || '人類', locale.value, worldRaces.value).name.toLowerCase()
    const yearStr = String(char.current_star_time?.year ?? char.starting_star_time?.year ?? '')
    return localizedName.includes(q) || rawName.includes(q) || race.includes(q) || yearStr.includes(q)
  })
})

function setChatPaneRef(charId: string, el: unknown): void {
  if (el) {
    chatPaneRefs.value[charId] = el as InstanceType<typeof CharacterChatPane>
  } else {
    delete chatPaneRefs.value[charId]
  }
}

function setTabRef(charId: string, el: unknown): void {
  if (el) {
    tabRefs.value[charId] = el as HTMLElement
  } else {
    delete tabRefs.value[charId]
  }
}

watch(characterSearchQuery, () => {
  drawerActiveIdx.value = 0
})

watch(filteredDrawerCharacters, (list) => {
  if (drawerActiveIdx.value >= list.length) {
    drawerActiveIdx.value = Math.max(0, list.length - 1)
  }
})

function sessionStarTimestamp(session: CharacterChatSession): number {
  if (typeof session.scene.star_timestamp === 'number' && session.scene.star_timestamp > 0) {
    return session.scene.star_timestamp
  }
  const char = characters.value.find((c) => c.id === session.characterId)
  if (char?.current_star_timestamp && char.current_star_timestamp > 0) {
    return char.current_star_timestamp
  }
  return toStarTimestamp(normalizeStarTime(session.scene.star_time ?? char?.current_star_time ?? DEFAULT_STAR_TIME))
}

// Per-character turn busy guard, waiting card animation, and 200s failsafe unlock (BOB-20)
const TURN_BUSY_FAILSAFE_MS = 200_000
const TURN_WAIT_LONG_MS = 8_000
const turnLongTimers: Record<string, number> = {}
const turnFailsafeTimers: Record<string, number> = {}
const chapterTimers: Record<string, number> = {}

const isTurnBusy = computed(() => isSessionTurnBusy(activeSession.value))

function clearTurnBusyFor(charId: string): void {
  if (turnLongTimers[charId] !== undefined) {
    window.clearTimeout(turnLongTimers[charId])
    delete turnLongTimers[charId]
  }
  if (turnFailsafeTimers[charId] !== undefined) {
    window.clearTimeout(turnFailsafeTimers[charId])
    delete turnFailsafeTimers[charId]
  }
  const session = sessions.value[charId]
  if (!session) return
  session.turnBusy = false
  session.turnPhase = 'idle'
  session.turnWaitingLong = false
  session.hasStreamedInTurn = false
  session.activeSpeakerId = null
  if (session.messages.some((mItem) => mItem.streaming)) {
    session.messages = session.messages.reduce<typeof session.messages>((acc, mItem) => {
      if (mItem.streaming) {
        if (mItem.content.trim() === '') {
          // Drop orphaned empty streaming placeholder (e.g. narrator stuck after WS drop/error)
          return acc
        }
        acc.push({ ...mItem, streaming: false })
        return acc
      }
      acc.push(mItem)
      return acc
    }, [])
  }
}

function clearAllTurnBusy(): void {
  for (const key of Object.keys(sessions.value)) {
    const s = sessions.value[key]
    if (s) {
      s.activeSpeakerId = null
    }
    clearTurnBusyFor(key)
  }
}

function beginTurnBusyFor(charId: string, phase: 'thinking' | 'waiting_gpu' = 'thinking'): void {
  const session = getOrCreateSession(charId)
  session.turnBusy = true
  session.turnPhase = phase
  session.turnWaitingLong = phase === 'waiting_gpu'
  session.hasStreamedInTurn = false
  if (turnLongTimers[charId] !== undefined) {
    window.clearTimeout(turnLongTimers[charId])
  }
  turnLongTimers[charId] = window.setTimeout(() => {
    const target = sessions.value[charId]
    if (target?.turnBusy) {
      target.turnWaitingLong = true
    }
  }, TURN_WAIT_LONG_MS)
  if (turnFailsafeTimers[charId] !== undefined) {
    window.clearTimeout(turnFailsafeTimers[charId])
  }
  turnFailsafeTimers[charId] = window.setTimeout(() => {
    clearTurnBusyFor(charId)
  }, TURN_BUSY_FAILSAFE_MS)
  if (charId === activeSessionKey.value) {
    scrollToBottom()
  }
}

// Hidden ?debug=1 developer telemetry for weighted hot-path dual-engine routing
const isDebugMode = computed(
  () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === '1',
)
const lastHotPathStats = ref<HotPathFetchStats | null>(null)

// Live LLM provider, fallback chain & service versions synced via /healthz & WebSocket events
const llmStatus = ref<LLMStatusSnapshot | null>(null)
const lastTurnLLM = ref<{ provider: string; model: string; fallback: boolean } | null>(null)
const frontendVersionLabel = formatFrontendVersionLabel()
const goChatVersion = ref<string | null>(null)
const laravelApiVersion = ref<string | null>(null)

const activeLLMProvider = computed(() => lastTurnLLM.value?.provider || llmStatus.value?.active_provider || '')
const activeLLMModel = computed(() => lastTurnLLM.value?.model || llmStatus.value?.active_model || '')
const isFallbackActive = computed(() => Boolean(llmStatus.value?.fallback_active || lastTurnLLM.value?.fallback))

async function fetchLLMStatus(): Promise<void> {
  const httpBase = wsBaseUrl.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:').replace(/\/$/, '')
  const apiBase = apiBaseUrl.replace(/\/$/, '')
  const [goResult, apiResult] = await Promise.allSettled([
    fetch(`${httpBase}/healthz`, { headers: { Accept: 'application/json' } }),
    fetch(`${apiBase}/healthz`, { headers: { Accept: 'application/json' } }),
  ])
  if (goResult.status === 'fulfilled') {
    try {
      const json = (await goResult.value.json()) as { llm?: LLMStatusSnapshot; version?: string }
      if (json.llm) {
        llmStatus.value = json.llm
      }
      if (json.version) {
        goChatVersion.value = json.version
      }
    } catch {
      // WebSocket snapshot will populate when connected
    }
  }
  if (apiResult.status === 'fulfilled') {
    try {
      const json = (await apiResult.value.json()) as { version?: string }
      if (json.version) {
        laravelApiVersion.value = json.version
      }
    } catch {
      // ignore if api healthz is unavailable
    }
  }
}

// IME-safe Enter state (handles macOS Safari & Chrome Traditional Chinese ZhuYin/Pinyin)
let lastCompositionEndAt: number | null = null
let socket: WebSocket | null = null
let reconnectTimer: number | null = null

const cardModalOpen = ref(false)
const cardModalMode = ref<'view' | 'create'>('view')
const cardNoticeByCharId = ref<Record<string, string | null>>({})
const cardNoticeTimers: Record<string, number> = {}
const cardUpdateNotice = computed(() => {
  const charId = activeCharacterId.value
  if (!charId) return null
  return cardNoticeByCharId.value[charId] ?? null
})

const activeStarTime = computed<StarTime>(() =>
  normalizeStarTime(scene.value.star_time ?? activeCharacter.value?.current_star_time ?? DEFAULT_STAR_TIME),
)

const activeStarTimestamp = computed<number>(() => {
  if (typeof scene.value.star_timestamp === 'number' && scene.value.star_timestamp > 0) {
    return scene.value.star_timestamp
  }
  return toStarTimestamp(activeStarTime.value)
})

const activeCalendarConfig = computed(
  () => calendars.value.find((c) => c.id === selectedCalendarId.value) ?? calendars.value[0] ?? null,
)

const displayedStarBanner = computed(() =>
  formatStarTimeBanner(activeStarTime.value, activeCalendarConfig.value, locale.value),
)

const showOriginalById = ref<Record<string, boolean>>({})

function toggleOriginalMessage(messageId: string): void {
  showOriginalById.value = {
    ...showOriginalById.value,
    [messageId]: !showOriginalById.value[messageId],
  }
}

function displayLocation(loc?: string | null, translations?: Record<string, string> | null): string {
  const effectiveTr =
    translations !== undefined
      ? translations
      : loc && scene.value.location && loc === scene.value.location
        ? scene.value.location_translations
        : null
  return translateLocationDisplay(loc, locale.value, effectiveTr)
}

function displayLocationSubtitle(sub?: string | null, translations?: Record<string, string> | null): string {
  if (!sub) return ''
  return translations?.[locale.value] || translations?.en || sub
}

const worldMapMsg = computed(() => getWorldMapMessages(locale.value))

const currentPosX = computed(() =>
  scene.value.pos_x ?? scene.value.center_x ?? activeCharacter.value?.pos_x ?? 0,
)
const currentPosY = computed(() =>
  scene.value.pos_y ?? scene.value.center_y ?? activeCharacter.value?.pos_y ?? 0,
)
const currentPosZ = computed(() =>
  scene.value.pos_z ?? scene.value.center_z ?? activeCharacter.value?.pos_z ?? 0,
)

const compassPins = computed(() => {
  const cx = currentPosX.value
  const cy = currentPosY.value
  return worldMapLocations.value
    .filter(
      (l) => l.building_state !== 'absent' && l.lifecycle_status !== 'not_built' && l.status !== 'absent',
    )
    .filter((l) => Math.hypot(l.center_x - cx, l.center_y - cy) <= 1200)
    .slice(0, 8)
    .map((l) => {
      const dx = l.center_x - cx
      const dy = l.center_y - cy
      const scale = 30 / 1000
      const px = Math.max(-32, Math.min(32, dx * scale))
      const py = Math.max(-32, Math.min(32, -dy * scale))
      const underBuild =
        l.building_state === 'under_construction' ||
        l.lifecycle_status === 'under_construction' ||
        l.status === 'under_construction'
      const icon = underBuild ? '🚧' : l.tenancy?.map_icon || l.map_icon || '📍'
      return {
        id: l.id,
        px: 44 + px,
        py: 44 + py,
        icon,
        title: `${l.display_name || displayLocation(l.name, l.translations)} · ${formatCompassBearing(dx, dy, worldMapMsg.value)}`,
        isCurrent: (scene.value.location_id && l.id === scene.value.location_id) || l.name === scene.value.location,
      }
    })
})

function openWorldMapModal(): void {
  const worldId = activeCharacter.value?.world_id || 'world_medieval'
  worldMapOpen.value = true
  void loadWorldMap(worldId, activeStarTimestamp.value, locale.value)
}

async function estimateMapTravel(target: WorldMapLocation): Promise<TravelEstimateResponse | null> {
  const worldId = activeCharacter.value?.world_id || 'world_medieval'
  return estimateRemoteTravel({
    worldId,
    roomId: currentRoomId.value || 'tavern-1',
    characterId: activeCharacter.value?.id,
    fromX: currentPosX.value,
    fromY: currentPosY.value,
    fromZ: currentPosZ.value,
    toLocationId: target.id,
    toLocationName: target.name,
    toX: target.center_x,
    toY: target.center_y,
    toZ: target.center_z,
    locale: locale.value,
  })
}

function confirmMapMove(payload: {
  location: WorldMapLocation
  sceneDescription?: string
  estimate?: TravelEstimateResponse | null
}): void {
  if (isTurnBusy.value) return
  worldMapOpen.value = false
  sceneDrawerOpen.value = false
  pendingMoveConfirm.value = null
  const travelLabel =
    payload.estimate?.duration_label ||
    (payload.estimate && payload.estimate.travel_minutes > 0
      ? `~${Math.max(1, Math.round(payload.estimate.travel_minutes))}m`
      : undefined)
  const patch = activeSession.value.pendingScenePatch
  activeSession.value.pendingScenePatch = {
    ...patch,
    locationId: payload.location.id,
    location: payload.location.name,
    locationTranslations: payload.location.translations,
    locationDescription: payload.sceneDescription || undefined,
    locationTravelLabel: travelLabel,
  }
  void nextTick(() => {
    textareaRef.value?.focus()
  })
}

function confirmCustomMapMove(payload: { locationName: string; sceneDescription?: string }): void {
  if (isTurnBusy.value || !payload.locationName.trim()) return
  const targetName = payload.locationName.trim()
  worldMapOpen.value = false
  sceneDrawerOpen.value = false
  pendingMoveConfirm.value = null
  const patch = activeSession.value.pendingScenePatch
  activeSession.value.pendingScenePatch = {
    ...patch,
    locationId: undefined,
    location: targetName,
    locationTranslations: undefined,
    locationDescription: payload.sceneDescription || undefined,
    locationTravelLabel: undefined,
  }
  void nextTick(() => {
    textareaRef.value?.focus()
  })
}

async function selectMoveDestinationWithCheck(locationName: string, sceneDescription?: string): Promise<void> {
  const target = worldMapLocations.value.find(
    (l) => l.name === locationName || (l.translations && Object.values(l.translations).includes(locationName)),
  )
  if (!target) {
    activeSession.value.pendingScenePatch = {
      ...activeSession.value.pendingScenePatch,
      location: locationName,
      locationDescription: sceneDescription,
    }
    return
  }
  const dist = Math.hypot(target.center_x - currentPosX.value, target.center_y - currentPosY.value, target.center_z - currentPosZ.value)
  if (dist <= 300) {
    activeSession.value.pendingScenePatch = {
      ...activeSession.value.pendingScenePatch,
      location: target.name,
      locationDescription: sceneDescription,
    }
    return
  }
  const est = (await estimateMapTravel(target)) ?? {
    distance_meters: dist,
    travel_minutes: Math.max(1, Math.round(dist / 80)),
    effective_mode: 'walk',
  }
  pendingMoveConfirm.value = {
    locationName: target.name,
    locationId: target.id,
    sceneDescription,
    estimate: est,
  }
}

function approvePendingRemoteMove(): void {
  const pending = pendingMoveConfirm.value
  if (!pending || isTurnBusy.value) return
  pendingMoveConfirm.value = null
  const travelLabel =
    pending.estimate.duration_label ||
    (pending.estimate.travel_minutes > 0
      ? `~${Math.max(1, Math.round(pending.estimate.travel_minutes))}m`
      : undefined)
  activeSession.value.pendingScenePatch = {
    ...activeSession.value.pendingScenePatch,
    locationId: pending.locationId,
    location: pending.locationName,
    locationDescription: pending.sceneDescription,
    locationTravelLabel: travelLabel,
  }
  void nextTick(() => {
    textareaRef.value?.focus()
  })
}

const displayedLocationStatus = computed(() => {
  const status = (scene.value.location_status || '').trim().toLowerCase()
  if (!status || status === 'intact' || status === 'active' || status === 'rebuilt') {
    return ''
  }
  return translateLocationStatus(status, locale.value) || scene.value.location_status_label || ''
})

const usableSceneVisualUrl = computed(() => usableAvatarUrl(scene.value.location_visual_url))

const visibleSceneObjects = computed(() =>
  (scene.value.visible_objects ?? [])
    .filter((obj) => obj.placement_state !== 'hidden')
    .slice(0, 5),
)

function localizedNpc(npc: NpcProfile) {
  return translateNpcInfo(
    npc.id,
    {
      name: npc.name,
      canonicalName: npc.canonicalName,
      translations: npc.translations,
      race: npc.race,
      bio: npc.bio,
      appearanceTranslations: npc.appearanceTranslations,
    },
    locale.value,
    worldRaces.value,
  )
}

const adventurerName = computed(() => translateCharacterName(activeCharacter.value?.name, locale.value))

const activeVisibleEquipment = computed(() =>
  (activeCharacter.value?.visibility_profile.visible_equipment ?? []).filter(
    (eq) => eq.status !== 'historical',
  ),
)

type SuspectedSection =
  | 'visible_equipment'
  | 'names'
  | 'origins'
  | 'titles'
  | 'skills'
  | 'passives'
  | 'items'

type HiddenTagSummaryItem = {
  section: 'names' | 'origins' | 'titles' | 'skills' | 'passives' | 'items'
  rawValue: string
  group: string
  text: string
  status: CardEntryStatus
  recordedAt?: string | null
  recordedStarTime?: StarTime | null
  note?: string | null
  starTs: number | null
  wallTs: number | null
  localIndex: number
  groupOrder: number
}

const activeSuspectedQuickItem = ref<{
  section: SuspectedSection
  rawValue: string
  displayTitle: string
  status: 'suspected' | 'confirmed'
} | null>(null)
const confirmDeleteQuick = ref(false)
const pendingQuickAction = ref<'keep' | 'delete' | null>(null)

watch(activeCharacterId, () => {
  activeSuspectedQuickItem.value = null
  confirmDeleteQuick.value = false
  pendingQuickAction.value = null
})

const pendingSuspectedCount = computed(() => {
  const char = activeCharacter.value
  if (!char) return 0
  const equipCount = (char.visibility_profile.visible_equipment ?? []).filter((e) => e.status === 'suspected').length
  const card = char.identity_card
  const cardCount =
    card.names.filter((e) => e.status === 'suspected').length +
    card.origins.filter((e) => e.status === 'suspected').length +
    card.titles.filter((e) => e.status === 'suspected').length +
    card.skills.filter((e) => e.status === 'suspected').length +
    card.passives.filter((e) => e.status === 'suspected').length +
    card.items.filter((e) => e.status === 'suspected').length
  return equipCount + cardCount
})

function isQuickActionLoading(action: 'keep' | 'delete'): boolean {
  if (!resolvingSuspected.value) return false
  const target = resolvingSuspectedTarget.value
  const active = activeSuspectedQuickItem.value
  if (target && active) {
    return target.action === action && target.section === active.section && target.value === active.rawValue
  }
  return pendingQuickAction.value === action
}

function toggleQuickSuspected(
  section: SuspectedSection,
  rawValue: string,
  displayTitle: string,
  status: 'suspected' | 'confirmed' = 'suspected',
): void {
  if (resolvingSuspected.value) return
  const cur = activeSuspectedQuickItem.value
  if (cur && cur.section === section && cur.rawValue === rawValue) {
    activeSuspectedQuickItem.value = null
    confirmDeleteQuick.value = false
    return
  }
  activeSuspectedQuickItem.value = { section, rawValue, displayTitle, status }
  confirmDeleteQuick.value = false
}

async function handleResolveSuspected(payload: {
  section: SuspectedSection
  value: string
  action: 'keep' | 'delete'
}): Promise<void> {
  const char = activeCharacter.value
  if (!char || resolvingSuspected.value) return
  pendingQuickAction.value = payload.action
  try {
    const ok = await resolveSuspectedEntry(char.id, payload.section, payload.value, payload.action)
    if (!ok) return
    if (activeCharacterId.value === char.id) {
      activeSuspectedQuickItem.value = null
      confirmDeleteQuick.value = false
    }
    const tpl =
      payload.action === 'keep'
        ? m.value.sidebar.suspectedKeptToast
        : m.value.sidebar.suspectedDeletedToast
    showCardNoticeFor(char.id, tpl.replace('{val}', payload.value))
  } finally {
    pendingQuickAction.value = null
  }
}

const hiddenTagsSummary = computed<HiddenTagSummaryItem[]>(() => {
  const card = activeCharacter.value?.identity_card
  if (!card) return []
  const loc = locale.value
  const groups: Array<{
    key: 'names' | 'origins' | 'titles' | 'skills' | 'passives' | 'items'
    entries: CardEntry[]
    mapText: (v: string) => string
  }> = [
    { key: 'names', entries: card.names, mapText: (v) => v },
    { key: 'origins', entries: card.origins, mapText: (v) => translateOrigin(v, loc) },
    { key: 'titles', entries: card.titles, mapText: (v) => v },
    { key: 'skills', entries: card.skills, mapText: (v) => v },
    { key: 'passives', entries: card.passives, mapText: (v) => v },
    { key: 'items', entries: card.items, mapText: (v) => v },
  ]
  const collected: HiddenTagSummaryItem[] = []
  groups.forEach((g, groupOrder) => {
    const groupLabel = translateCardField(g.key, loc)
    g.entries.forEach((e, localIndex) => {
      if (e.status === 'historical') return
      const starTs = e.recorded_star_time ? toStarTimestamp(e.recorded_star_time) : null
      const parsedWall = e.recorded_at ? Date.parse(e.recorded_at) : Number.NaN
      const wallTs = Number.isFinite(parsedWall) ? parsedWall : null
      collected.push({
        section: g.key,
        rawValue: e.value,
        group: groupLabel,
        text: g.mapText(e.value),
        status: e.status,
        recordedAt: e.recorded_at,
        recordedStarTime: e.recorded_star_time,
        note: e.note,
        starTs,
        wallTs,
        localIndex,
        groupOrder,
      })
    })
  })
  collected.sort((a, b) => {
    if (a.starTs !== null && b.starTs !== null && a.starTs !== b.starTs) {
      return b.starTs - a.starTs
    }
    if (a.wallTs !== null && b.wallTs !== null && a.wallTs !== b.wallTs) {
      return b.wallTs - a.wallTs
    }
    const aHasTime = a.starTs !== null || a.wallTs !== null
    const bHasTime = b.starTs !== null || b.wallTs !== null
    if (aHasTime !== bHasTime) {
      return bHasTime ? 1 : -1
    }
    if (a.localIndex !== b.localIndex) {
      return b.localIndex - a.localIndex
    }
    return a.groupOrder - b.groupOrder
  })
  return collected
})

function openViewCardModal(): void {
  cardModalMode.value = 'view'
  cardModalOpen.value = true
}

function handleCreateNewTraveler(): void {
  cardModalMode.value = 'create'
  cardModalOpen.value = true
}

function syncCharacterToSocket(characterId: string): void {
  if (!characterId || !socket || socket.readyState !== WebSocket.OPEN) return
  if (!subscribedCharacterIds.value.has(characterId)) {
    subscribedCharacterIds.value.add(characterId)
    socket.send(
      JSON.stringify({
        type: 'character.subscribe',
        character_id: characterId,
      }),
    )
  }
  socket.send(
    JSON.stringify({
      type: 'character.sync',
      character_id: characterId,
    }),
  )
}

function subscribeCharacterOnSocket(characterId: string): void {
  if (!characterId || !socket || socket.readyState !== WebSocket.OPEN) return
  if (subscribedCharacterIds.value.has(characterId)) return
  subscribedCharacterIds.value.add(characterId)
  socket.send(
    JSON.stringify({
      type: 'character.subscribe',
      character_id: characterId,
    }),
  )
}

const advancedPreview = ref<AdvancedCreationPreview | null>(null)
const advancedPreviewError = ref<string | null>(null)

async function handlePreviewCard(payload: {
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
}): Promise<void> {
  advancedPreviewError.value = null
  const { preview, error } = await previewAdvancedCharacter(payload)
  if (preview) {
    advancedPreview.value = preview
  } else {
    advancedPreviewError.value = error
  }
}

function handleResetPreview(): void {
  advancedPreview.value = null
  advancedPreviewError.value = null
}

async function handleCreateCard(payload: {
  age: number
  time_period?: CreationTimePeriod
  starting_star_time: StarTime
  starting_location?: string
  visibility_profile?: VisibilityProfile
  preview_token?: string
}): Promise<void> {
  const created = await createCharacter(payload)
  if (created) {
    cardModalOpen.value = false
    advancedPreview.value = null
    advancedPreviewError.value = null
    openAndActivateTab(created.id, created.current_star_time)
    if (!socket || socket.readyState === WebSocket.CLOSED || socket.readyState === WebSocket.CLOSING) {
      connectWebSocket(currentRoomId.value)
    } else {
      syncCharacterToSocket(created.id)
    }
    void ensureInitialHistoryLoaded(created.id)
    showCardNoticeFor(created.id, m.value.sidebar.newTravelerCreatedNotice)
  }
}

function showCardNoticeFor(charId: string, message: string): void {
  if (!charId) return
  cardNoticeByCharId.value = {
    ...cardNoticeByCharId.value,
    [charId]: message,
  }
  if (cardNoticeTimers[charId] !== undefined) {
    window.clearTimeout(cardNoticeTimers[charId])
  }
  cardNoticeTimers[charId] = window.setTimeout(() => {
    if (cardNoticeByCharId.value[charId] !== undefined) {
      cardNoticeByCharId.value = {
        ...cardNoticeByCharId.value,
        [charId]: null,
      }
    }
    delete cardNoticeTimers[charId]
  }, 6000)
}

function switchToCharacter(characterId: string): void {
  if (!characterId) return
  const targetChar = characters.value.find((c) => c.id === characterId)
  openAndActivateTab(characterId, targetChar?.current_star_time)
  characterDrawerOpen.value = false
  void activateCharacter(characterId)
  syncCharacterToSocket(characterId)
  void ensureInitialHistoryLoaded(characterId)
}

function handleSwitchCharacter(event: Event): void {
  const select = event.target as HTMLSelectElement
  if (select.value) {
    switchToCharacter(select.value)
  }
}

function handleCloseTab(characterId: string): void {
  if (isSessionTurnBusy(sessions.value[characterId])) return
  const nextId = closeTab(characterId)
  if (nextId && nextId !== DEFAULT_SESSION_KEY) {
    void activateCharacter(nextId)
    syncCharacterToSocket(nextId)
    void ensureInitialHistoryLoaded(nextId)
  }
}

function formatLearnedAt(input?: string | null): string {
  if (!input) return ''
  const d = new Date(input)
  if (Number.isNaN(d.getTime())) return input
  return d.toLocaleString(locale.value, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

const weatherThemeClass = computed(() => {
  const w = scene.value.weather
  if (w.includes('暴雨') || w.includes('雷')) return 'weather-storm'
  if (w.includes('涼') || w.includes('雨') || w.includes('雪')) return 'weather-chilly'
  return 'weather-warm'
})

function scrollToBottom(charId: string = activeSessionKey.value): void {
  void nextTick(() => {
    chatPaneRefs.value[charId]?.scrollToBottom()
  })
}

function showChapterNoticeFor(charId: string, message: string): void {
  const session = getOrCreateSession(charId)
  session.chapterNotice = message
  if (chapterTimers[charId] !== undefined) {
    window.clearTimeout(chapterTimers[charId])
  }
  chapterTimers[charId] = window.setTimeout(() => {
    const target = sessions.value[charId]
    if (target) {
      target.chapterNotice = null
    }
  }, 6000)
}

function markAvatarBroken(url?: string | null): void {
  if (!url) return
  brokenAvatarUrls.value = { ...brokenAvatarUrls.value, [url]: true }
}

function usableAvatarUrl(url?: string | null): string | null {
  if (!url) return null
  return brokenAvatarUrls.value[url] ? null : url
}

function getNpcSidebarAvatar(npc: NpcProfile): string | null {
  const timeline = activeSession.value.npcAvatarTimelineById[npc.id] ?? npc.avatars
  const resolved = resolveNpcAvatarAtTimestamp(timeline, activeStarTimestamp.value, npc.avatar)
  return usableAvatarUrl(resolved)
}

function getCharacterAvatarForSession(
  session: CharacterChatSession,
  characterId: string,
  msg?: ChatMessageItem,
): string | null {
  const viewerTs = sessionStarTimestamp(session)
  const msgTs =
    msg?.star_timestamp && msg.star_timestamp > 0
      ? msg.star_timestamp
      : msg?.scene_snapshot?.star_timestamp && msg.scene_snapshot.star_timestamp > 0
        ? msg.scene_snapshot.star_timestamp
        : undefined
  const cap = msgTs !== undefined ? Math.min(msgTs, viewerTs) : viewerTs
  const ownChar = characters.value.find((c) => c.id === characterId)
  const traveler = session.travelers.find((t) => t.character_id === characterId)
  const timeline = session.characterAvatarTimelineById[characterId] ?? ownChar?.avatars ?? traveler?.avatars
  const fallback =
    msg?.sender_avatar_url ??
    traveler?.avatar_url ??
    session.circleMembers.find((member) => member.character_id === characterId)?.avatar_url ??
    ownChar?.avatar_url ??
    null
  if (timeline && timeline.length > 0) {
    const resolved = resolveActorAvatarAtTimestamp(timeline, cap, fallback)
    return usableAvatarUrl(resolved)
  }
  return usableAvatarUrl(fallback)
}

function travelerDisplayName(t: CoLocatedTraveler): string {
  const raw = t.known_name?.trim() || t.display_label?.trim() || ''
  if (!raw || raw === '無名旅人') {
    return translateCharacterName(raw || '無名旅人', locale.value)
  }
  return raw
}

function resolveTravelerAvatar(t: CoLocatedTraveler): string | null {
  return getCharacterAvatarForSession(activeSession.value, t.character_id)
}

function openOwnCharacterPortraitLightbox(): void {
  const char = activeCharacter.value
  if (!char) return
  const url = activeCharacterAvatar.value
  if (!url) return
  const raceName = translateRaceInfo(char.visibility_profile.race || '人類', locale.value, worldRaces.value).name
  const bio = translateAppearanceNotes(
    char.visibility_profile.appearance_template === 'custom'
      ? char.visibility_profile.appearance_notes
      : char.visibility_profile.appearance_template || char.visibility_profile.appearance_notes,
    locale.value,
    char.visibility_profile.appearance_translations,
  )
  inspectedPortrait.value = {
    npcId: char.id,
    name: translateCharacterName(char.name, locale.value),
    race: raceName,
    bio,
    selectedUrl: url,
  }
}

function openTravelerPortraitLightbox(t: CoLocatedTraveler): void {
  const url = resolveTravelerAvatar(t)
  if (!url) return
  const raceName = translateRaceInfo(t.race || '人類', locale.value, worldRaces.value).name
  inspectedPortrait.value = {
    npcId: t.character_id,
    name: travelerDisplayName(t),
    race: raceName,
    bio: t.appearance_summary || '',
    selectedUrl: url,
  }
}

function openCharacterPortraitFromChat(payload: {
  characterId: string
  imageUrl: string
  displayName: string
  isSelf: boolean
}): void {
  const usable = usableAvatarUrl(payload.imageUrl)
  if (!usable) return
  if (payload.isSelf && activeCharacter.value && activeCharacter.value.id === payload.characterId) {
    openOwnCharacterPortraitLightbox()
    return
  }
  const latestUrl = getCharacterAvatarForSession(activeSession.value, payload.characterId) ?? usable
  const traveler = activeSession.value.travelers.find((t) => t.character_id === payload.characterId)
  if (traveler) {
    inspectedPortrait.value = {
      npcId: traveler.character_id,
      name: travelerDisplayName(traveler),
      race: translateRaceInfo(traveler.race || '人類', locale.value, worldRaces.value).name,
      bio: traveler.appearance_summary || '',
      selectedUrl: latestUrl,
    }
    return
  }
  inspectedPortrait.value = {
    npcId: payload.characterId,
    name: payload.displayName,
    race: '',
    bio: '',
    selectedUrl: latestUrl,
  }
}

function showCircleNotice(charId: string, notice: string): void {
  const session = getOrCreateSession(charId)
  session.circleNotice = notice
  if (circleNoticeTimers[charId] !== undefined) {
    window.clearTimeout(circleNoticeTimers[charId])
  }
  circleNoticeTimers[charId] = window.setTimeout(() => {
    const target = sessions.value[charId]
    if (target) {
      target.circleNotice = null
    }
  }, 6000)
}

function sendCircleInvite(targetCharId: string): void {
  if (!socket || socket.readyState !== WebSocket.OPEN || activeSessionKey.value === DEFAULT_SESSION_KEY) return
  socket.send(
    JSON.stringify({
      type: 'circle.invite',
      character_id: activeSessionKey.value,
      target_character_id: targetCharId,
      locale: locale.value,
    }),
  )
}

function sendCircleKnockNote(): void {
  const inv = activeSession.value.outgoingInvite
  const note = knockNoteDraft.value.trim()
  if (!inv || !note || !socket || socket.readyState !== WebSocket.OPEN) return
  socket.send(
    JSON.stringify({
      type: 'circle.invite.note',
      character_id: activeSessionKey.value,
      invite_id: inv.id,
      knock_message: note,
      locale: locale.value,
    }),
  )
  knockNoteDraft.value = ''
}

function respondCircleInvite(inviteId: string, accept: boolean): void {
  if (!inviteId || !socket || socket.readyState !== WebSocket.OPEN || activeSessionKey.value === DEFAULT_SESSION_KEY) return
  socket.send(
    JSON.stringify({
      type: accept ? 'circle.invite.accept' : 'circle.invite.decline',
      character_id: activeSessionKey.value,
      invite_id: inviteId,
      locale: locale.value,
    }),
  )
}

function cancelCircleInvite(inviteId: string): void {
  if (!inviteId || !socket || socket.readyState !== WebSocket.OPEN || activeSessionKey.value === DEFAULT_SESSION_KEY) return
  socket.send(
    JSON.stringify({
      type: 'circle.invite.cancel',
      character_id: activeSessionKey.value,
      invite_id: inviteId,
      locale: locale.value,
    }),
  )
}

function leaveConversationCircle(): void {
  if (!socket || socket.readyState !== WebSocket.OPEN || activeSessionKey.value === DEFAULT_SESSION_KEY) return
  socket.send(
    JSON.stringify({
      type: 'circle.leave',
      character_id: activeSessionKey.value,
      locale: locale.value,
    }),
  )
}

interface InspectedNpcPortrait {
  npcId: string
  name: string
  race: string
  bio: string
  selectedUrl: string
}

const inspectedPortrait = ref<InspectedNpcPortrait | null>(null)

function openNpcPortraitLightbox(npc: NpcProfile): void {
  const url = getNpcSidebarAvatar(npc)
  if (!url) return
  const loc = localizedNpc(npc)
  inspectedPortrait.value = {
    npcId: npc.id,
    name: loc.name,
    race: loc.race,
    bio: loc.bio,
    selectedUrl: url,
  }
}

function openNpcPortraitFromChat(payload: { npcId: string; imageUrl: string; displayName: string }): void {
  const usable = usableAvatarUrl(payload.imageUrl)
  if (!usable) return
  const matched = activeNpcs.value.find((n) => n.id === payload.npcId)
  const latestUrl =
    (matched ? getNpcSidebarAvatar(matched) : getNpcAvatarForSession(activeSession.value, payload.npcId)) ?? usable
  const loc = matched ? localizedNpc(matched) : null
  inspectedPortrait.value = {
    npcId: payload.npcId,
    name: loc?.name || payload.displayName,
    race: loc?.race || '',
    bio: loc?.bio || '',
    selectedUrl: latestUrl,
  }
}

function closeNpcPortraitLightbox(): void {
  inspectedPortrait.value = null
}

function parseShortcutDigit(event: KeyboardEvent): number | null {
  const codeMatch = /^Digit([1-9])$/.exec(event.code || '')
  if (codeMatch) return Number(codeMatch[1])
  if (/^[1-9]$/.test(event.key)) return Number(event.key)
  const shiftedDigits = '!@#$%^&*('
  const shiftedIdx = shiftedDigits.indexOf(event.key)
  if (shiftedIdx >= 0) return shiftedIdx + 1
  return null
}

function focusComposerInput(): void {
  void nextTick(() => {
    textareaRef.value?.focus()
  })
}

function switchCharacterByKeyboard(characterId: string): void {
  switchToCharacter(characterId)
  focusComposerInput()
}

function cycleCharacterTab(delta: -1 | 1): void {
  const tabs = openTabIds.value
  if (tabs.length <= 1) return
  const idx = tabs.indexOf(activeSessionKey.value)
  const baseIdx = idx >= 0 ? idx : 0
  const nextIdx = (baseIdx + delta + tabs.length) % tabs.length
  const nextId = tabs[nextIdx]
  if (nextId) {
    switchCharacterByKeyboard(nextId)
  }
}

function toggleCharacterSearchDrawer(): void {
  const opening = !characterDrawerOpen.value
  characterDrawerOpen.value = opening
  if (opening) {
    sceneDrawerOpen.value = false
    writingGuideOpen.value = false
    characterSearchQuery.value = ''
    const activeIdx = characters.value.findIndex((c) => c.id === activeCharacterId.value)
    drawerActiveIdx.value = activeIdx >= 0 ? activeIdx : 0
    void nextTick(() => {
      drawerSearchInputRef.value?.focus()
    })
  } else {
    focusComposerInput()
  }
}

function handleTabKeydown(event: KeyboardEvent, idx: number): void {
  const tabs = openTabIds.value
  if (tabs.length === 0) return
  let targetIdx: number | null = null
  if (event.key === 'ArrowRight') {
    targetIdx = (idx + 1) % tabs.length
  } else if (event.key === 'ArrowLeft') {
    targetIdx = (idx - 1 + tabs.length) % tabs.length
  } else if (event.key === 'Home') {
    targetIdx = 0
  } else if (event.key === 'End') {
    targetIdx = tabs.length - 1
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    const tabId = tabs[idx]
    if (tabId) {
      switchCharacterByKeyboard(tabId)
    }
    return
  }
  if (targetIdx !== null) {
    event.preventDefault()
    const targetId = tabs[targetIdx]
    if (targetId) {
      switchToCharacter(targetId)
      void nextTick(() => {
        tabRefs.value[targetId]?.focus()
      })
    }
  }
}

function handleDrawerSearchKeydown(event: KeyboardEvent): void {
  if (event.isComposing || event.keyCode === 229) {
    return
  }
  if (lastCompositionEndAt !== null && Math.abs(event.timeStamp - lastCompositionEndAt) < 50) {
    return
  }
  const list = filteredDrawerCharacters.value
  if (event.key === 'Escape') {
    event.preventDefault()
    characterDrawerOpen.value = false
    focusComposerInput()
    return
  }
  if (list.length === 0) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    drawerActiveIdx.value = (drawerActiveIdx.value + 1) % list.length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    drawerActiveIdx.value = (drawerActiveIdx.value - 1 + list.length) % list.length
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const chosen = list[drawerActiveIdx.value] ?? list[0]
    if (chosen) {
      switchCharacterByKeyboard(chosen.id)
    }
  }
}

function handleGlobalKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    if (inspectedPortrait.value) {
      closeNpcPortraitLightbox()
      return
    }
    if (characterDrawerOpen.value) {
      e.preventDefault()
      characterDrawerOpen.value = false
      focusComposerInput()
      return
    }
    if (toolbarHelpOpen.value) {
      e.preventDefault()
      toolbarHelpOpen.value = null
      return
    }
    if (inspectedNpcDetailId.value) {
      e.preventDefault()
      inspectedNpcDetailId.value = null
      return
    }
    if (inspectedLocationDetailId.value) {
      e.preventDefault()
      inspectedLocationDetailId.value = null
      return
    }
    if (manualNpcModalOpen.value || manualSceneModalOpen.value) {
      e.preventDefault()
      manualNpcModalOpen.value = false
      manualSceneModalOpen.value = false
      return
    }
    if (sceneDrawerOpen.value || writingGuideOpen.value) {
      e.preventDefault()
      sceneDrawerOpen.value = false
      writingGuideOpen.value = false
      return
    }
  }
  if (inspectedPortrait.value || cardModalOpen.value || !hasActiveCharacter.value) {
    return
  }
  if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
    if (e.code === 'BracketLeft' || e.key === '[') {
      e.preventDefault()
      cycleCharacterTab(-1)
      return
    }
    if (e.code === 'BracketRight' || e.key === ']') {
      e.preventDefault()
      cycleCharacterTab(1)
      return
    }
    if (e.code === 'KeyK' || e.key.toLowerCase() === 'k') {
      e.preventDefault()
      toggleCharacterSearchDrawer()
      return
    }
    if (e.code === 'KeyN') {
      e.preventDefault()
      openManualNpcModal()
      return
    }
    if (e.code === 'KeyL') {
      e.preventDefault()
      openManualSceneModal()
      return
    }
  }
  if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey) {
    const digit = parseShortcutDigit(e)
    if (digit !== null) {
      e.preventDefault()
      const targetId = openTabIds.value[digit - 1]
      if (targetId) {
        switchCharacterByKeyboard(targetId)
      }
    }
  }
}

function getNpcAvatarForSession(session: CharacterChatSession, senderId: string, msg?: ChatMessageItem): string | null {
  const viewerTs = sessionStarTimestamp(session)
  const msgTs =
    msg?.star_timestamp && msg.star_timestamp > 0
      ? msg.star_timestamp
      : msg?.scene_snapshot?.star_timestamp && msg.scene_snapshot.star_timestamp > 0
        ? msg.scene_snapshot.star_timestamp
        : undefined
  const timeline = session.npcAvatarTimelineById[senderId] ?? session.npcs.find((n) => n.id === senderId)?.avatars
  if (timeline && timeline.length > 0) {
    const cap = msgTs !== undefined ? Math.min(msgTs, viewerTs) : viewerTs
    const resolved = resolveNpcAvatarAtTimestamp(timeline, cap, msg?.sender_avatar_url)
    if (resolved) return usableAvatarUrl(resolved)
  }
  if (msg?.sender_avatar_url) {
    return usableAvatarUrl(msg.sender_avatar_url)
  }
  const fromActive = session.npcs.find((n) => n.id === senderId)?.avatar
  if (fromActive) return usableAvatarUrl(fromActive)
  const fromKnown = TAVERN_NPCS.find((n) => n.id === senderId)?.avatar
  return usableAvatarUrl(fromKnown ?? null)
}

function connectWebSocket(roomId: string): void {
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (socket) {
    socket.onclose = null
    socket.close()
    socket = null
  }

  wsStatus.value = 'connecting'
  subscribedCharacterIds.value = new Set()
  const charQuery = activeCharacter.value?.id
    ? `&character_id=${encodeURIComponent(activeCharacter.value.id)}`
    : ''
  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  const tokenQuery =
    isLocalHost && user.value?.idToken
      ? `&token=${encodeURIComponent(user.value.idToken)}`
      : ''
  const wsUrl = `${wsBaseUrl.replace(/\/$/, '')}/ws/${encodeURIComponent(roomId)}?locale=${encodeURIComponent(locale.value)}${charQuery}${tokenQuery}`
  const ws = new WebSocket(wsUrl)
  socket = ws

  ws.onopen = () => {
    wsStatus.value = 'connected'
    ws.send(JSON.stringify({ type: 'session.locale', locale: locale.value }))
    for (const tabId of openTabIds.value) {
      if (tabId && tabId !== DEFAULT_SESSION_KEY) {
        subscribeCharacterOnSocket(tabId)
      }
    }
    if (activeCharacter.value?.id) {
      syncCharacterToSocket(activeCharacter.value.id)
    }
    const pendingIds = Object.values(sessions.value)
      .flatMap((s) => s.messages)
      .filter((item) => item.translation_pending)
      .map((item) => item.id)
    if (pendingIds.length > 0) {
      ws.send(
        JSON.stringify({
          type: 'messages.translate',
          locale: locale.value,
          message_ids: [...new Set(pendingIds)],
        }),
      )
    }
  }

  ws.onmessage = (event) => {
    try {
      const payload = JSON.parse(String(event.data)) as WSEventPayload
      handleWsEvent(payload)
    } catch {
      // ignore malformed frames
    }
  }

  ws.onclose = () => {
    wsStatus.value = 'disconnected'
    subscribedCharacterIds.value = new Set()
    clearAllTurnBusy()
    if (socket === ws && activeCharacterId.value) {
      reconnectTimer = window.setTimeout(() => {
        connectWebSocket(currentRoomId.value)
      }, 3000)
    }
  }

  ws.onerror = () => {
    wsStatus.value = 'disconnected'
  }
}

function handleWsEvent(evt: WSEventPayload): void {
  if (evt.llm) {
    llmStatus.value = evt.llm
  }

  const targetCharId = evt.character_id || activeSessionKey.value || DEFAULT_SESSION_KEY

  switch (evt.type) {
    case 'scene.snapshot':
    case 'scene.updated': {
      const session = getOrCreateSession(targetCharId)
      const prevLocation = session.scene.location
      const incomingStarTs = evt.scene?.star_timestamp ?? 0
      let locChanged = false
      if (evt.scene) {
        locChanged = Boolean(evt.scene.location && evt.scene.location !== prevLocation)
        session.scene = {
          ...session.scene,
          ...(locChanged
            ? {
                location_id: undefined,
                location_subtitle: undefined,
                location_subtitle_translations: undefined,
                location_translations: undefined,
                location_visual_url: undefined,
                location_status: undefined,
                location_status_label: undefined,
                location_summary: undefined,
                map_icon: undefined,
              }
            : {}),
          ...evt.scene,
        }
        if (evt.scene.calendar_id && !selectedCalendarId.value) {
          selectedCalendarId.value = evt.scene.calendar_id
        }
        if (
          incomingStarTs > 0 &&
          session.hasLoadedInitial &&
          !session.loadingHistory &&
          !isSessionTurnBusy(session) &&
          session.lastLoadedStarTimestamp > 0 &&
          incomingStarTs > session.lastLoadedStarTimestamp
        ) {
          void ensureInitialHistoryLoaded(targetCharId, true)
        }
        if (evt.scene.star_time && targetCharId !== DEFAULT_SESSION_KEY) {
          syncCharacterStarTime(targetCharId, evt.scene.star_time)
        }
      }
      if (Array.isArray(evt.npcs)) {
        const normalized = normalizeRoomNpcs(evt.npcs)
        const nextTimeline: Record<string, NpcAvatar[]> = { ...session.npcAvatarTimelineById }
        const viewerTs = sessionStarTimestamp(session)
        for (const n of normalized) {
          if (Array.isArray(n.avatars)) {
            const safeAvatars = n.avatars.filter((av) => av.effective_star_timestamp <= viewerTs)
            nextTimeline[n.id] = safeAvatars
            const resolved = resolveNpcAvatarAtTimestamp(safeAvatars, viewerTs, n.avatar)
            n.avatar = resolved ?? ''
            n.avatars = safeAvatars
          }
        }
        session.npcAvatarTimelineById = nextTimeline
        session.npcs = normalized
      } else if (evt.type === 'scene.snapshot' || locChanged) {
        session.npcs = []
      }
      if (Array.isArray(evt.location_history) && evt.location_history.length > 0) {
        session.locationHistory = evt.location_history
      } else if (evt.scene?.location) {
        if (evt.type === 'scene.snapshot' && session.locationHistory.length === 0) {
          session.locationHistory = [evt.scene.location]
        } else {
          const last = session.locationHistory[session.locationHistory.length - 1]
          if (last !== evt.scene.location) {
            session.locationHistory = [...session.locationHistory, evt.scene.location].slice(-20)
          }
        }
      }
      session.sceneLoaded = true
      if (
        targetCharId === activeCharacterId.value &&
        (evt.type === 'scene.snapshot' || locChanged)
      ) {
        const wId = activeCharacter.value?.world_id || 'world_medieval'
        void loadWorldMap(wId, sessionStarTimestamp(session), locale.value)
      }
      if (evt.type === 'scene.updated' && prevLocation && evt.scene?.location && evt.scene.location !== prevLocation) {
        showChapterNoticeFor(
          targetCharId,
          `${m.value.chat.chapterEnteredPrefix}${displayLocation(evt.scene.location, evt.scene.location_translations)}`,
        )
      }
      break
    }

    case 'location.visual.updated': {
      const effTs = evt.location_visual?.effective_star_timestamp ?? evt.effective_star_timestamp ?? 0
      const imageUrl = evt.location_visual?.image_url || evt.image_url
      const locId = evt.location_visual?.location_id || evt.location_id
      if (!imageUrl) break

      const targetKeys = evt.character_id ? [evt.character_id] : Object.keys(sessions.value)
      for (const key of targetKeys) {
        const session = sessions.value[key]
        if (!session) continue
        const viewerTs = sessionStarTimestamp(session)
        if (viewerTs > 0 && effTs > viewerTs) continue
        if (!session.scene.location_id || !locId || session.scene.location_id === locId) {
          session.scene = {
            ...session.scene,
            location_id: locId || session.scene.location_id,
            location_visual_url: imageUrl,
            location_status: evt.location_visual?.status || session.scene.location_status,
          }
        }
      }
      break
    }

    case 'npc.identity.updated': {
      const npcId = evt.npc_id || evt.sender_id
      const effTs = evt.effective_star_timestamp ?? 0
      const nextName = evt.sender_name?.trim()
      if (!npcId || !nextName) break
      const witnesses = Array.isArray(evt.witness_character_ids) ? evt.witness_character_ids : []

      const targetKeys = evt.character_id ? [evt.character_id] : Object.keys(sessions.value)
      for (const key of targetKeys) {
        const session = sessions.value[key]
        if (!session) continue
        if (witnesses.length > 0 && !witnesses.includes(session.characterId)) continue
        const viewerTs = sessionStarTimestamp(session)
        if (viewerTs > 0 && effTs > viewerTs) continue

        session.npcs = session.npcs.map((npc) => {
          if (npc.id !== npcId) return npc
          const nextAliases = Array.isArray(evt.aliases) && evt.aliases.length > 0
            ? evt.aliases
            : Array.from(new Set([...(npc.aliases ?? []), npc.name, ...(npc.canonicalName ? [npc.canonicalName] : [])]))
          const nextTimeline = Array.isArray(evt.name_timeline) && evt.name_timeline.length > 0
            ? evt.name_timeline
            : [
                ...(npc.nameTimeline ?? [
                  {
                    effective_star_timestamp: 0,
                    name: npc.name,
                    canonical_name: npc.canonicalName,
                    translations: npc.translations,
                  },
                ]),
                {
                  effective_star_timestamp: effTs,
                  name: nextName,
                  canonical_name: evt.canonical_name,
                  translations: evt.translations,
                  aliases: nextAliases,
                },
              ]
          return {
            ...npc,
            name: nextName,
            canonicalName: evt.canonical_name?.trim() || npc.canonicalName,
            translations: evt.translations && Object.keys(evt.translations).length > 0 ? evt.translations : npc.translations,
            aliases: nextAliases,
            nameTimeline: nextTimeline,
          }
        })
      }
      break
    }

    case 'npc.appearance.updated': {
      const npcId = evt.npc_id || evt.sender_id
      const effTs = evt.effective_star_timestamp ?? 0
      const nextSummary = evt.appearance_summary?.trim()
      if (!npcId || (!nextSummary && !evt.appearance_translations)) break

      const targetKeys = evt.character_id ? [evt.character_id] : Object.keys(sessions.value)
      for (const key of targetKeys) {
        const session = sessions.value[key]
        if (!session) continue
        const viewerTs = sessionStarTimestamp(session)
        if (viewerTs > 0 && effTs > viewerTs) continue

        session.npcs = session.npcs.map((npc) => {
          if (npc.id !== npcId) return npc
          const resolvedSummary = nextSummary || npc.appearanceSummary || npc.bio
          return {
            ...npc,
            bio: resolvedSummary,
            appearanceSummary: resolvedSummary,
            appearanceTranslations:
              evt.appearance_translations && Object.keys(evt.appearance_translations).length > 0
                ? evt.appearance_translations
                : npc.appearanceTranslations,
          }
        })
      }
      break
    }

    case 'npc.avatar.updated': {
      const npcId = evt.npc_id || evt.sender_id
      const av = evt.avatar
      const effTs = av?.effective_star_timestamp ?? evt.effective_star_timestamp ?? 0
      const imageUrl = av?.image_url || evt.avatar_url
      if (!npcId || !imageUrl) break

      const entry: NpcAvatar = av ?? {
        id: `${npcId}-${effTs}`,
        npc_id: npcId,
        effective_star_timestamp: effTs,
        image_url: imageUrl,
        trigger_reason: 'initial_spawn',
      }

      const targetKeys = evt.character_id ? [evt.character_id] : Object.keys(sessions.value)
      for (const key of targetKeys) {
        const session = sessions.value[key]
        if (!session) continue
        const viewerTs = sessionStarTimestamp(session)
        if (viewerTs > 0 && effTs > viewerTs) continue

        const prevList = session.npcAvatarTimelineById[npcId] ?? []
        const merged = prevList.some((item) => item.id === entry.id)
          ? prevList
          : [...prevList, entry].sort(
              (a, b) => a.effective_star_timestamp - b.effective_star_timestamp || a.id.localeCompare(b.id),
            )
        session.npcAvatarTimelineById = {
          ...session.npcAvatarTimelineById,
          [npcId]: merged,
        }
        session.npcs = session.npcs.map((npc) => {
          if (npc.id !== npcId) return npc
          const nextUrl = resolveNpcAvatarAtTimestamp(merged, viewerTs, imageUrl) ?? imageUrl
          return { ...npc, avatar: nextUrl, avatars: merged }
        })
        session.messages = session.messages.map((mItem) => {
          if (mItem.sender_type !== 'npc' || mItem.sender_id !== npcId) return mItem
          const msgTs = mItem.star_timestamp || mItem.scene_snapshot?.star_timestamp || 0
          if (msgTs >= effTs || !mItem.sender_avatar_url) {
            const cap = msgTs > 0 ? Math.min(msgTs, viewerTs) : viewerTs
            const nextUrl = resolveNpcAvatarAtTimestamp(merged, cap, mItem.sender_avatar_url)
            if (nextUrl) {
              return { ...mItem, sender_avatar_url: nextUrl }
            }
          }
          return mItem
        })
      }
      break
    }

    case 'character.avatar.updated': {
      const charId = evt.actor_id || evt.character_id
      const av = evt.avatar
      const effTs = av?.effective_star_timestamp ?? evt.effective_star_timestamp ?? 0
      const imageUrl = av?.image_url || evt.avatar_url
      if (!charId || !imageUrl) break

      const entry: ActorAvatar = av ?? {
        id: `${charId}-${effTs}`,
        actor_type: 'character',
        actor_id: charId,
        effective_star_timestamp: effTs,
        image_url: imageUrl,
        trigger_reason: 'initial_spawn',
      }
      applyCharacterAvatarUpdated(charId, entry, imageUrl)

      for (const session of Object.values(sessions.value)) {
        const viewerTs = sessionStarTimestamp(session)
        if (viewerTs > 0 && effTs > viewerTs) continue

        const prevList = session.characterAvatarTimelineById[charId] ?? []
        const merged = prevList.some((item) => item.id === entry.id)
          ? prevList
          : [...prevList, entry].sort(
              (a, b) => a.effective_star_timestamp - b.effective_star_timestamp || a.id.localeCompare(b.id),
            )
        session.characterAvatarTimelineById = {
          ...session.characterAvatarTimelineById,
          [charId]: merged,
        }
        const resolvedForViewer = resolveActorAvatarAtTimestamp(merged, viewerTs, imageUrl) ?? imageUrl
        if (session.travelers.some((t) => t.character_id === charId)) {
          session.travelers = session.travelers.map((t) =>
            t.character_id === charId ? { ...t, avatar_url: resolvedForViewer, avatars: merged } : t,
          )
        }
        if (session.circleMembers.some((member) => member.character_id === charId)) {
          session.circleMembers = session.circleMembers.map((member) =>
            member.character_id === charId ? { ...member, avatar_url: resolvedForViewer } : member,
          )
        }
        session.messages = session.messages.map((mItem) => {
          if (mItem.sender_type !== 'user') return mItem
          const matchesOwn = session.characterId === charId && !mItem.sender_id.startsWith('char:')
          const matchesPeer = mItem.sender_id === `char:${charId}`
          if (!matchesOwn && !matchesPeer) return mItem
          const msgTs = mItem.star_timestamp || mItem.scene_snapshot?.star_timestamp || 0
          if (msgTs >= effTs || !mItem.sender_avatar_url) {
            const cap = msgTs > 0 ? Math.min(msgTs, viewerTs) : viewerTs
            const nextUrl = resolveActorAvatarAtTimestamp(merged, cap, mItem.sender_avatar_url)
            if (nextUrl) {
              return { ...mItem, sender_avatar_url: nextUrl }
            }
          }
          return mItem
        })
      }
      break
    }

    case 'presence.updated': {
      const session = getOrCreateSession(targetCharId)
      const viewerTs = sessionStarTimestamp(session)
      const nextTimelines: Record<string, ActorAvatar[]> = { ...session.characterAvatarTimelineById }
      const rawTravelers = Array.isArray(evt.travelers) ? evt.travelers : []
      session.travelers = rawTravelers.map((t) => {
        const safeAvatars = Array.isArray(t.avatars)
          ? t.avatars
              .filter((av) => viewerTs <= 0 || av.effective_star_timestamp <= viewerTs)
              .sort((a, b) => a.effective_star_timestamp - b.effective_star_timestamp || a.id.localeCompare(b.id))
          : undefined
        if (safeAvatars && safeAvatars.length > 0) {
          nextTimelines[t.character_id] = safeAvatars
        }
        const resolvedUrl =
          safeAvatars !== undefined
            ? (resolveActorAvatarAtTimestamp(safeAvatars, viewerTs, t.avatar_url) ?? '')
            : (t.avatar_url ?? '')
        return {
          ...t,
          avatar_url: resolvedUrl,
          avatars: safeAvatars,
        }
      })
      session.characterAvatarTimelineById = nextTimelines
      session.circle = evt.circle ?? null
      session.circleMembers = Array.isArray(evt.circle_members) ? evt.circle_members : []
      session.pendingInvites = Array.isArray(evt.pending_invites) ? evt.pending_invites : []
      session.outgoingInvite = evt.outgoing_invite ?? null
      if (evt.circle?.sync_star_time && targetCharId !== DEFAULT_SESSION_KEY) {
        session.scene = {
          ...session.scene,
          star_time: evt.circle.sync_star_time,
          star_timestamp: evt.circle.sync_star_timestamp,
        }
        syncCharacterStarTime(targetCharId, evt.circle.sync_star_time)
      }
      break
    }

    case 'circle.notice': {
      if (evt.notice) {
        showCircleNotice(targetCharId, evt.notice)
      }
      break
    }

    case 'turn.status': {
      const session = getOrCreateSession(targetCharId)
      if (evt.turn_state === 'idle') {
        clearTurnBusyFor(targetCharId)
      } else if (evt.turn_state === 'waiting_gpu') {
        if (!session.turnBusy) {
          beginTurnBusyFor(targetCharId, 'waiting_gpu')
        } else {
          session.turnPhase = 'waiting_gpu'
          session.turnWaitingLong = true
        }
      } else if (evt.turn_state === 'thinking') {
        if (!session.turnBusy) {
          beginTurnBusyFor(targetCharId, 'thinking')
        } else {
          session.turnPhase = 'thinking'
        }
      }
      break
    }

    case 'time.advance.confirm_required':
      if (evt.time_confirmation) {
        const session = getOrCreateSession(targetCharId)
        session.pendingTimeConfirmation = evt.time_confirmation
        clearTurnBusyFor(targetCharId)
        if (targetCharId === activeSessionKey.value) {
          scrollToBottom(targetCharId)
        }
      }
      break

    case 'creation.prompt_required':
      if (evt.creation_confirmation) {
        const session = getOrCreateSession(targetCharId)
        session.pendingCreationConfirmation = evt.creation_confirmation
        promptNpcStepIdx.value = 0
        promptCollectedNpcActions.value = []
        clearTurnBusyFor(targetCharId)
      }
      break

    case 'message.created': {
      if (!evt.message_id || !evt.content) break
      const session = getOrCreateSession(targetCharId)
      if (!session.messages.some((mItem) => mItem.id === evt.message_id)) {
        const createdItem: ChatMessageItem = {
          id: evt.message_id,
          room_id: evt.room_id ?? currentRoomId.value,
          sender_type: evt.sender_type ?? 'user',
          entry_type: evt.entry_type,
          beat_type: evt.beat_type,
          sender_id: evt.sender_id ?? 'player',
          sender_name: evt.sender_name ?? translateCharacterName('無名旅人', locale.value),
          sender_avatar_url: evt.sender_avatar_url ?? null,
          star_timestamp: evt.star_timestamp ?? evt.scene?.star_timestamp,
          content: evt.content,
          source_locale: evt.source_locale,
          original_content: evt.original_content,
          canonical_content: evt.canonical_content,
          locale: evt.locale,
          is_translated: evt.is_translated,
          translation_pending: evt.translation_pending,
          scene_snapshot: evt.scene ?? null,
          created_at: evt.created_at ?? new Date().toISOString(),
        }
        // Replace matching optimistic local bubble if present (never match peer circle messages)
        const optIdx = !createdItem.sender_id.startsWith('char:')
          ? session.messages.findIndex(
              (mItem) =>
                mItem.id.startsWith('local-') &&
                mItem.sender_type === createdItem.sender_type &&
                (mItem.content === (evt.original_content || evt.content) || mItem.content === evt.content),
            )
          : -1
        if (optIdx >= 0) {
          session.messages.splice(optIdx, 1, createdItem)
        } else {
          session.messages.push(createdItem)
        }
        if (targetCharId !== activeSessionKey.value && evt.sender_type !== 'user') {
          session.unreadCount += 1
        } else if (targetCharId === activeSessionKey.value) {
          scrollToBottom(targetCharId)
        }
      }
      break
    }

    case 'message.stream.start': {
      if (!evt.message_id) break
      const session = getOrCreateSession(targetCharId)
      session.hasStreamedInTurn = true
      session.activeSpeakerId = evt.sender_id ?? null
      if (!session.messages.some((mItem) => mItem.id === evt.message_id)) {
        session.messages.push({
          id: evt.message_id,
          room_id: evt.room_id ?? currentRoomId.value,
          sender_type: evt.sender_type ?? 'npc',
          entry_type: evt.entry_type,
          beat_type: evt.beat_type,
          sender_id: evt.sender_id ?? 'npc',
          sender_name: evt.sender_name ?? 'NPC',
          sender_avatar_url: evt.sender_avatar_url ?? null,
          star_timestamp: evt.star_timestamp ?? evt.scene?.star_timestamp,
          content: '',
          source_locale: evt.source_locale ?? 'en',
          scene_snapshot: evt.scene ?? null,
          created_at: new Date().toISOString(),
          streaming: true,
          llm_provider: evt.llm_provider,
          llm_model: evt.llm_model,
          llm_fallback: evt.llm_fallback,
        })
      }
      if (targetCharId === activeSessionKey.value) {
        scrollToBottom(targetCharId)
      }
      break
    }

    case 'message.stream.delta': {
      if (!evt.message_id || !evt.chunk) break
      const session = getOrCreateSession(targetCharId)
      const target = session.messages.find((mItem) => mItem.id === evt.message_id)
      if (target) {
        if (evt.is_translated && target.content && !target.content.endsWith(' ')) {
          target.content += ' '
        }
        target.content += evt.chunk
        if (evt.is_translated) {
          target.is_translated = true
        }
        if (evt.llm_provider) {
          target.llm_provider = evt.llm_provider
          target.llm_model = evt.llm_model
          target.llm_fallback = evt.llm_fallback
          lastTurnLLM.value = {
            provider: evt.llm_provider,
            model: evt.llm_model ?? '',
            fallback: Boolean(evt.llm_fallback),
          }
        }
        if (targetCharId === activeSessionKey.value) {
          scrollToBottom(targetCharId)
        }
      }
      break
    }

    case 'character.card.updated': {
      const notice = applyCharacterCardUpdated(evt)
      if (notice && targetCharId && targetCharId !== DEFAULT_SESSION_KEY) {
        showCardNoticeFor(targetCharId, notice)
      }
      break
    }

    case 'assets_updated': {
      const notice = applyAssetsUpdated(evt)
      if (notice && targetCharId && targetCharId !== DEFAULT_SESSION_KEY) {
        showCardNoticeFor(targetCharId, notice)
      }
      break
    }

    case 'message.stream.end': {
      if (!evt.message_id) break
      const session = getOrCreateSession(targetCharId)
      let target = session.messages.find((mItem) => mItem.id === evt.message_id)
      if (!target) {
        target = {
          id: evt.message_id,
          room_id: evt.room_id ?? currentRoomId.value,
          sender_type: evt.sender_type ?? 'npc',
          entry_type: evt.entry_type,
          beat_type: evt.beat_type,
          sender_id: evt.sender_id ?? 'npc',
          sender_name: evt.sender_name ?? 'NPC',
          sender_avatar_url: evt.sender_avatar_url ?? null,
          star_timestamp: evt.star_timestamp ?? evt.scene?.star_timestamp,
          content: evt.content ?? '',
          source_locale: evt.source_locale ?? 'en',
          scene_snapshot: evt.scene ?? null,
          created_at: evt.created_at ?? new Date().toISOString(),
          streaming: false,
        }
        session.messages.push(target)
      }
      target.content = evt.content ?? target.content
      target.entry_type = evt.entry_type ?? target.entry_type
      target.beat_type = evt.beat_type ?? target.beat_type
      target.sender_avatar_url = evt.sender_avatar_url ?? target.sender_avatar_url
      target.star_timestamp = evt.star_timestamp ?? target.star_timestamp
      target.source_locale = evt.source_locale ?? target.source_locale
      target.original_content = evt.original_content ?? target.original_content
      target.canonical_content = evt.canonical_content ?? target.canonical_content
      target.locale = evt.locale ?? target.locale
      if (evt.translation_pending !== undefined) {
        target.translation_pending = evt.translation_pending
      } else if (evt.is_translated === undefined && evt.locale !== undefined && evt.locale !== locale.value) {
        target.translation_pending = true
      } else {
        target.translation_pending = false
      }
      if (evt.is_translated !== undefined) {
        target.is_translated = evt.is_translated
      } else if (evt.locale !== undefined && evt.locale !== locale.value) {
        target.is_translated = false
      }
      target.created_at = evt.created_at ?? target.created_at
      target.streaming = false
      if (evt.llm_provider) {
        target.llm_provider = evt.llm_provider
        target.llm_model = evt.llm_model
        target.llm_fallback = evt.llm_fallback
        lastTurnLLM.value = {
          provider: evt.llm_provider,
          model: evt.llm_model ?? '',
          fallback: Boolean(evt.llm_fallback),
        }
      }
      if (session.activeSpeakerId === evt.sender_id) {
        session.activeSpeakerId = null
      }
      if (targetCharId !== activeSessionKey.value) {
        session.unreadCount += 1
      } else {
        scrollToBottom(targetCharId)
      }
      break
    }

    case 'message.stream.error': {
      const session = getOrCreateSession(targetCharId)
      if (evt.message_id) {
        const target = session.messages.find((mItem) => mItem.id === evt.message_id)
        if (target) {
          target.streaming = false
        }
      }
      session.activeSpeakerId = null
      clearTurnBusyFor(targetCharId)
      break
    }

    case 'message.translation.ready': {
      if (!evt.message_id || !evt.content) break
      if (evt.locale && evt.locale !== locale.value) break
      for (const session of Object.values(sessions.value)) {
        const target = session.messages.find((mItem) => mItem.id === evt.message_id)
        if (target) {
          target.content = evt.content
          target.canonical_content = evt.canonical_content ?? target.canonical_content
          target.original_content = evt.original_content ?? target.original_content
          target.source_locale = evt.source_locale ?? target.source_locale
          target.locale = evt.locale ?? locale.value
          target.is_translated = evt.is_translated ?? true
          target.translation_pending = false
        }
      }
      break
    }
  }
}

function handleLocaleChange(event: Event): void {
  const select = event.target as HTMLSelectElement
  const next = select.value as SupportedLocale
  setLocale(next)
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: 'session.locale', locale: next }))
  }
  for (const key of Object.keys(sessions.value)) {
    if (key !== activeSessionKey.value && sessions.value[key]) {
      sessions.value[key]!.hasLoadedInitial = false
    }
  }
  if (activeSession.value.messages.length > 0 || activeSession.value.hasLoadedInitial) {
    void ensureInitialHistoryLoaded(activeSessionKey.value, true)
  }
}

function publicSenderLabelForWire(charId: string = activeSessionKey.value): string {
  const char = characters.value.find((c) => c.id === charId) ?? activeCharacter.value
  const rawName = (char?.name || '').trim()
  if (!rawName || rawName === '無名旅人' || rawName === 'nameless_traveler') {
    return translateCharacterName('無名旅人', locale.value)
  }
  const lowerName = rawName.toLowerCase()
  const session = getOrCreateSession(charId)
  const knowledge = charId === activeCharacterId.value ? npcKnowledge.value : knowledgeForCharacter(charId)
  const disclosedToPresentNpc = session.npcs.some((npc) =>
    knowledge.some((k) => k.npc_id === npc.id && k.fact_content.toLowerCase().includes(lowerName)),
  )
  return disclosedToPresentNpc ? rawName : translateCharacterName('無名旅人', locale.value)
}

const pendingScenePatch = computed<PendingScenePatch>(() => activeSession.value.pendingScenePatch)
const hasPendingScenePatch = computed<boolean>(() => {
  const p = pendingScenePatch.value
  return Boolean(p.weather || p.timeAdvanceKey || p.customTimeDelta || p.timeOfDay || p.location)
})

const perspectiveOptions = computed(() =>
  buildPerspectiveOptions(activeNpcs.value, locale.value, m.value.chat, worldRaces.value),
)
const activePerspectiveOption = computed(
  () => perspectiveOptions.value.find((opt) => opt.key === composerPerspective.value) ?? null,
)

watch(perspectiveOptions, (opts) => {
  if (!opts.some((opt) => opt.key === composerPerspective.value)) {
    composerPerspective.value = 'me'
  }
})

const parsedDraft = computed(() =>
  parseComposerInput(
    draftMessage.value,
    composerPerspective.value,
    activeNpcs.value,
    locale.value,
    m.value.chat,
    publicSenderLabelForWire(activeSessionKey.value),
    worldRaces.value,
  ),
)

const caretIndex = ref<number>(0)

watch(draftMessage, (next) => {
  autocompleteDismissed.value = false
  autocompleteActiveIdx.value = 0
  if (caretIndex.value > next.length) {
    caretIndex.value = next.length
  }
  void nextTick(() => {
    adjustTextareaHeight()
  })
})

function adjustTextareaHeight(): void {
  const el = textareaRef.value
  if (!el) return
  el.style.height = 'auto'
  const scrollH = el.scrollHeight
  if (scrollH > 0) {
    el.style.height = `${Math.min(Math.max(scrollH, 48), 184)}px`
  }
}

function syncCaretFromTextarea(): void {
  const el = textareaRef.value
  caretIndex.value = el ? (el.selectionStart ?? draftMessage.value.length) : draftMessage.value.length
}

function handleSelectPerspective(opt: PerspectiveOption): void {
  if (isTurnBusy.value) return
  syncCaretFromTextarea()
  const result = applyPerspectiveSwitch({
    draftText: draftMessage.value,
    caretIndex: caretIndex.value,
    currentPerspective: composerPerspective.value,
    targetOption: opt,
    perspectiveOptions: perspectiveOptions.value,
    locale: locale.value,
    activeNpcs: activeNpcs.value,
    publicProtagonistLabel: publicSenderLabelForWire(activeSessionKey.value),
    worldRaces: worldRaces.value,
  })
  composerPerspective.value = result.nextPerspective
  draftMessage.value = result.nextDraftText
  caretIndex.value = result.nextCaretIndex
  void nextTick(() => {
    adjustTextareaHeight()
    if (textareaRef.value) {
      textareaRef.value.focus()
      textareaRef.value.setSelectionRange(result.nextCaretIndex, result.nextCaretIndex)
    }
  })
}

const activeTrigger = computed<{
  mode: 'none' | 'at' | 'slash' | 'slash-sub'
  subCmd?: SlashCommandName
  query: string
  replaceStart: number
  replaceEnd: number
  atLineStart?: boolean
}>(() => {
  if (autocompleteDismissed.value) {
    return { mode: 'none', query: '', replaceStart: 0, replaceEnd: 0 }
  }
  const text = draftMessage.value
  const pos = Math.min(Math.max(caretIndex.value, 0), text.length)
  const usePos = document.activeElement === textareaRef.value ? pos : text.length
  const lineStart = text.lastIndexOf('\n', usePos - 1) + 1
  const linePrefix = text.slice(lineStart, usePos)

  const atMatch = linePrefix.match(/@([^\s@/:：]*)$/)
  if (atMatch && atMatch.index !== undefined) {
    const beforeAt = linePrefix.slice(0, atMatch.index).trim()
    return {
      mode: 'at',
      query: atMatch[1],
      replaceStart: lineStart + atMatch.index,
      replaceEnd: usePos,
      atLineStart: beforeAt.length === 0,
    }
  }

  const subMatch = linePrefix.match(/^\/(weather|time|period|move|calendar)\s+(.*)$/i)
  if (subMatch) {
    return {
      mode: 'slash-sub',
      subCmd: subMatch[1].toLowerCase() as SlashCommandName,
      query: subMatch[2],
      replaceStart: lineStart,
      replaceEnd: usePos,
    }
  }
  if (slashSubCmd.value) {
    return {
      mode: 'slash-sub',
      subCmd: slashSubCmd.value,
      query: linePrefix.replace(/^\/\S*\s*/, ''),
      replaceStart: lineStart,
      replaceEnd: usePos,
    }
  }

  const slashMatch = linePrefix.match(/^\/([^\s]*)$/)
  if (slashMatch) {
    return {
      mode: 'slash',
      query: slashMatch[1],
      replaceStart: lineStart,
      replaceEnd: usePos,
    }
  }

  return { mode: 'none', query: '', replaceStart: usePos, replaceEnd: usePos }
})

const atMentionItems = computed(() =>
  activeTrigger.value.mode === 'at'
    ? buildAtMentionCandidates(activeNpcs.value, locale.value, activeTrigger.value.query, worldRaces.value)
    : [],
)

const slashCommandItems = computed(() =>
  activeTrigger.value.mode === 'slash' ? filterSlashCommands(activeTrigger.value.query, m.value.chat) : [],
)

interface AutocompleteSubOption {
  id: string
  label: string
  badge?: string
  apply: () => void
}

const slashSubOptions = computed<AutocompleteSubOption[]>(() => {
  if (activeTrigger.value.mode !== 'slash-sub') return []
  const cmd = activeTrigger.value.subCmd
  const q = activeTrigger.value.query
  if (cmd === 'weather') {
    return filterWeatherChoices(q, locale.value).map((w) => ({
      id: w.value,
      label: w.label,
      apply: () => stageWeather(w.value),
    }))
  }
  if (cmd === 'period') {
    return filterPeriodChoices(q, locale.value).map((p) => ({
      id: p.value,
      label: p.label,
      apply: () => stageTimeOfDay(p.value),
    }))
  }
  if (cmd === 'time') {
    const presets: AutocompleteSubOption[] = getTimePresetChoices(m.value.director)
      .filter((p) => !q.trim() || [p.label, ...p.aliases].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
      .map((p) => ({
        id: p.key,
        label: p.label,
        apply: () => stageTimeAdvance(p.key),
      }))
    const custom = parseCustomTimeDelta(q, locale.value)
    if (custom) {
      presets.unshift({
        id: `custom-${custom.label}`,
        label: custom.label,
        badge: '+',
        apply: () => stageCustomTimeDelta(custom),
      })
    }
    return presets
  }
  if (cmd === 'move') {
    return filterLocationChoices(q, worldLocations.value, locale.value).map((loc) => ({
      id: loc.value,
      label: loc.label,
      badge: loc.isCustom ? '+' : undefined,
      apply: () => {
        void selectMoveDestinationWithCheck(loc.value)
      },
    }))
  }
  if (cmd === 'calendar') {
    return filterCalendarChoices(q, calendars.value, activeStarTime.value.year, locale.value).map((cal) => ({
      id: cal.id,
      label: cal.label,
      apply: () => {
        selectedCalendarId.value = cal.id
      },
    }))
  }
  return []
})

const currentAutocompleteCount = computed(() => {
  if (activeTrigger.value.mode === 'at') return atMentionItems.value.length
  if (activeTrigger.value.mode === 'slash') return slashCommandItems.value.length
  if (activeTrigger.value.mode === 'slash-sub') return slashSubOptions.value.length
  return 0
})

function removeTriggerFragmentAndRefocus(nextTextToInsert = ''): void {
  const trig = activeTrigger.value
  const text = draftMessage.value
  const before = text.slice(0, trig.replaceStart)
  const after = text.slice(trig.replaceEnd)
  draftMessage.value = before + nextTextToInsert + after
  const targetCaret = before.length + nextTextToInsert.length
  caretIndex.value = targetCaret
  slashSubCmd.value = null
  void nextTick(() => {
    if (textareaRef.value) {
      textareaRef.value.focus()
      textareaRef.value.setSelectionRange(targetCaret, targetCaret)
    }
  })
}

function engageNearbyNpc(npc: NpcProfile): void {
  const session = activeSession.value
  session.npcs = session.npcs.map((item) =>
    item.id === npc.id ? { ...item, sceneTier: 'focus', isEngaged: true, isActive: true } : item,
  )
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(
      JSON.stringify({
        type: 'npc.engage',
        npc_id: npc.id,
        character_id: activeSessionKey.value === DEFAULT_SESSION_KEY ? '' : activeSessionKey.value,
      }),
    )
  }
}

function selectAtMention(item: { id: string; name: string; sceneTier?: NpcProfile['sceneTier'] }): void {
  if (item.sceneTier === 'nearby') {
    const matched = activeSession.value.npcs.find((n) => n.id === item.id)
    if (matched) {
      engageNearbyNpc(matched)
    }
  }
  const insertion = activeTrigger.value.atLineStart ? `@${item.name}：` : `@${item.name} `
  removeTriggerFragmentAndRefocus(insertion)
}

function selectSlashCommand(cmdName: SlashCommandName, hasSubmenu: boolean): void {
  if (hasSubmenu) {
    const trig = activeTrigger.value
    const text = draftMessage.value
    const before = text.slice(0, trig.replaceStart)
    const after = text.slice(trig.replaceEnd)
    const inserted = `/${cmdName} `
    draftMessage.value = before + inserted + after
    caretIndex.value = before.length + inserted.length
    slashSubCmd.value = cmdName
    autocompleteActiveIdx.value = 0
    void nextTick(() => textareaRef.value?.focus())
    return
  }
  if (cmdName === 'silent') {
    silentMode.value = true
    removeTriggerFragmentAndRefocus('')
    return
  }
  removeTriggerFragmentAndRefocus(`/${cmdName} `)
}

function selectSlashSubOption(opt: AutocompleteSubOption): void {
  opt.apply()
  removeTriggerFragmentAndRefocus('')
}

function applyAutocompleteIndex(idx: number): boolean {
  const mode = activeTrigger.value.mode
  if (mode === 'at') {
    const item = atMentionItems.value[idx]
    if (!item) return false
    selectAtMention(item)
    return true
  }
  if (mode === 'slash') {
    const cmd = slashCommandItems.value[idx]
    if (!cmd) return false
    selectSlashCommand(cmd.name, cmd.hasSubmenu)
    return true
  }
  if (mode === 'slash-sub') {
    const opt = slashSubOptions.value[idx]
    if (!opt) return false
    selectSlashSubOption(opt)
    return true
  }
  return false
}

function showGmReceipt(): void {
  if (gmReceiptTimer !== null) {
    window.clearTimeout(gmReceiptTimer)
  }
  gmReceiptNotice.value = m.value.chat.gmReceiptNotice
  gmReceiptTimer = window.setTimeout(() => {
    gmReceiptNotice.value = ''
    gmReceiptTimer = null
  }, 4500)
}

function fillWritingExample(): void {
  draftMessage.value = m.value.chat.writingGuideExampleText
  writingGuideOpen.value = false
  void nextTick(() => {
    caretIndex.value = draftMessage.value.length
    adjustTextareaHeight()
    textareaRef.value?.focus()
  })
}

function stageCustomTimeDelta(spec: { hours?: number; days?: number; months?: number; label: string }): void {
  if (isTurnBusy.value) return
  const patch = activeSession.value.pendingScenePatch
  activeSession.value.pendingScenePatch = {
    ...patch,
    timeAdvanceKey: undefined,
    timeOfDay: undefined,
    customTimeDelta: spec,
  }
}

function applyCustomTimeInput(): void {
  const parsed = parseCustomTimeDelta(customTimeInput.value, locale.value)
  if (!parsed) return
  stageCustomTimeDelta(parsed)
  customTimeInput.value = ''
}

function stagedTimeAdvanceLabel(key: StagedTimeAdvanceKey | undefined): string {
  switch (key) {
    case 'plus1h':
      return m.value.director.plusOneHour
    case 'nextMorning':
      return m.value.director.nextMorning
    case 'plus1d':
      return m.value.director.plusOneDay
    case 'plus1m':
      return m.value.director.plusOneMonth
    case 'plus3m':
      return m.value.director.plusThreeMonths
    default:
      return ''
  }
}

function stageWeather(w: string): void {
  if (isTurnBusy.value) return
  const patch = activeSession.value.pendingScenePatch
  activeSession.value.pendingScenePatch = {
    ...patch,
    weather: patch.weather === w ? undefined : w,
  }
}

function stageTimeAdvance(key: StagedTimeAdvanceKey): void {
  if (isTurnBusy.value) return
  const patch = activeSession.value.pendingScenePatch
  const nextKey = patch.timeAdvanceKey === key ? undefined : key
  activeSession.value.pendingScenePatch = {
    ...patch,
    timeAdvanceKey: nextKey,
    customTimeDelta: nextKey ? undefined : patch.customTimeDelta,
    timeOfDay: nextKey ? undefined : patch.timeOfDay,
  }
}

function stageTimeOfDay(t: string): void {
  if (isTurnBusy.value) return
  const patch = activeSession.value.pendingScenePatch
  const nextT = patch.timeOfDay === t ? undefined : t
  activeSession.value.pendingScenePatch = {
    ...patch,
    timeOfDay: nextT,
    timeAdvanceKey: nextT ? undefined : patch.timeAdvanceKey,
    customTimeDelta: nextT ? undefined : patch.customTimeDelta,
  }
}

function clearStagedField(field: keyof PendingScenePatch): void {
  const patch = activeSession.value.pendingScenePatch
  if (field === 'location') {
    activeSession.value.pendingScenePatch = {
      ...patch,
      location: undefined,
      locationId: undefined,
      locationTranslations: undefined,
      locationDescription: undefined,
      locationTravelLabel: undefined,
    }
    return
  }
  activeSession.value.pendingScenePatch = {
    ...patch,
    [field]: undefined,
  }
}

function clearAllStagedScene(): void {
  activeSession.value.pendingScenePatch = {}
}

function buildStagedScenePayload(session: CharacterChatSession): Partial<SceneSnapshot> | null {
  const p = session.pendingScenePatch
  if (!p.weather && !p.timeAdvanceKey && !p.customTimeDelta && !p.timeOfDay && !p.location) {
    return null
  }
  const baseStarTime = session.scene.star_time ?? activeStarTime.value
  const partial: Partial<SceneSnapshot> = {}
  if (p.locationId) {
    partial.location_id = p.locationId
  }
  if (p.location) {
    partial.location = p.location
  }
  if (p.locationDescription) {
    partial.location_description = p.locationDescription
  }
  if (p.weather) {
    partial.weather = p.weather
    partial.atmosphere = p.weather.includes('涼')
      ? '微風滲入，眾人拉緊斗篷'
      : p.weather.includes('暴雨')
        ? '雷聲滾滾，空氣躁動'
        : undefined
  }
  if (p.customTimeDelta) {
    partial.star_time = advanceStarTime(baseStarTime, p.customTimeDelta)
  } else if (p.timeAdvanceKey) {
    if (p.timeAdvanceKey === 'nextMorning') {
      partial.star_time = advanceToNextMorning(baseStarTime)
    } else if (p.timeAdvanceKey === 'plus1h') {
      partial.star_time = advanceStarTime(baseStarTime, { hours: 1 })
    } else if (p.timeAdvanceKey === 'plus1d') {
      partial.star_time = advanceStarTime(baseStarTime, { days: 1 })
    } else if (p.timeAdvanceKey === 'plus1m') {
      partial.star_time = advanceStarTime(baseStarTime, { months: 1 })
    } else if (p.timeAdvanceKey === 'plus3m') {
      partial.star_time = advanceStarTime(baseStarTime, { months: 3 })
    }
  } else if (p.timeOfDay) {
    partial.time_of_day = p.timeOfDay
  }
  return partial
}

function sendChatMessage(): void {
  const charId = activeSessionKey.value
  const session = activeSession.value
  const text = session.draftText.trim()
  const staged = buildStagedScenePayload(session)
  if ((!text && !staged) || !socket || socket.readyState !== WebSocket.OPEN || isSessionTurnBusy(session)) return

  if (!text && staged) {
    session.pendingScenePatch = {}
    sceneDrawerOpen.value = false
    triggerSceneChange(staged)
    return
  }

  const parsed = parsedDraft.value
  const effectiveSilent = silentMode.value || parsed.inlineSilent
  if (!parsed.hasStorySegments && !parsed.hasGmDirectives && !staged) {
    return
  }
  const targetCharacter = characters.value.find((c) => c.id === charId) ?? activeCharacter.value
  const wireSenderName = publicSenderLabelForWire(charId)
  socket.send(
    JSON.stringify({
      type: 'user.message',
      sender_id: user.value?.sub ?? 'player-1',
      sender_name: wireSenderName,
      character_id: targetCharacter?.id ?? '',
      visibility_profile: targetCharacter?.visibility_profile,
      locale: locale.value,
      content: text,
      ...(parsed.segments.length > 0 ? { segments: parsed.segments } : {}),
      ...(effectiveSilent ? { silent_mode: true } : {}),
      ...(staged ? { scene: staged } : {}),
    }),
  )

  const previewScene: SceneSnapshot = {
    ...session.scene,
    ...(staged ?? {}),
  }
  const previewStarTs = staged?.star_time ? toStarTimestamp(staged.star_time) : sessionStarTimestamp(session)
  const storySegs = parsed.segments.filter((s) => s.kind !== 'gm')
  if (storySegs.length > 0) {
    storySegs.forEach((seg, idx) => {
      const id = `local-${seg.kind}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`
      if (seg.kind === 'narrator') {
        session.messages.push({
          id,
          room_id: currentRoomId.value,
          sender_type: 'narrator',
          beat_type: 'narrator',
          sender_id: 'narrator',
          sender_name: m.value.chat.narratorName,
          star_timestamp: previewStarTs,
          content: seg.content,
          original_content: seg.content,
          source_locale: locale.value,
          locale: locale.value,
          is_translated: false,
          scene_snapshot: previewScene,
          created_at: new Date().toISOString(),
        })
      } else if (seg.kind === 'npc') {
        const matchedNpc = seg.speaker_id ? session.npcs.find((n) => n.id === seg.speaker_id) : undefined
        session.messages.push({
          id,
          room_id: currentRoomId.value,
          sender_type: 'npc',
          beat_type: 'dialogue',
          sender_id: seg.speaker_id ?? 'npc',
          sender_name: seg.speaker_name ?? matchedNpc?.name ?? 'NPC',
          sender_avatar_url: matchedNpc?.avatar ?? null,
          star_timestamp: previewStarTs,
          content: seg.content,
          original_content: seg.content,
          source_locale: locale.value,
          locale: locale.value,
          is_translated: false,
          scene_snapshot: previewScene,
          created_at: new Date().toISOString(),
        })
      } else {
        session.messages.push({
          id,
          room_id: currentRoomId.value,
          sender_type: 'user',
          entry_type: seg.kind === 'action' ? 'action' : 'dialogue',
          beat_type: seg.kind === 'action' ? 'action_only' : 'dialogue',
          sender_id: user.value?.sub ?? 'player-1',
          sender_name: wireSenderName,
          star_timestamp: previewStarTs,
          content: seg.content,
          original_content: seg.content,
          source_locale: locale.value,
          locale: locale.value,
          is_translated: false,
          scene_snapshot: previewScene,
          created_at: new Date().toISOString(),
        })
      }
    })
  } else if (!parsed.hasGmDirectives) {
    session.messages.push({
      id: `local-user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      room_id: currentRoomId.value,
      sender_type: 'user',
      sender_id: user.value?.sub ?? 'player-1',
      sender_name: wireSenderName,
      star_timestamp: previewStarTs,
      content: text,
      original_content: text,
      source_locale: locale.value,
      locale: locale.value,
      is_translated: false,
      scene_snapshot: previewScene,
      created_at: new Date().toISOString(),
    })
  }

  if (parsed.hasGmDirectives) {
    showGmReceipt()
  }

  session.draftText = ''
  session.pendingScenePatch = {}
  sceneDrawerOpen.value = false
  slashSubCmd.value = null
  if (!effectiveSilent && (parsed.hasStorySegments || parsed.hasGmDirectives || staged)) {
    beginTurnBusyFor(charId, 'thinking')
  }
  scrollToBottom(charId)
}

function triggerSceneChange(partial: Partial<SceneSnapshot>): void {
  const charId = activeSessionKey.value
  const session = activeSession.value
  if (!socket || socket.readyState !== WebSocket.OPEN || isSessionTurnBusy(session)) return
  const nextScene: SceneSnapshot = {
    ...session.scene,
    ...partial,
  }
  if (partial.star_time === undefined) {
    delete nextScene.star_time
    delete nextScene.star_timestamp
  }
  if (partial.weather) {
    nextScene.atmosphere = partial.weather.includes('涼')
      ? '微風滲入酒館，眾人拉緊斗篷'
      : partial.weather.includes('暴雨')
        ? '窗外雷聲滾滾，魔力隱隱躁動'
        : '爐火暖意流轉'
  }

  const targetCharacter = characters.value.find((c) => c.id === charId) ?? activeCharacter.value
  socket.send(
    JSON.stringify({
      type: 'scene.update',
      character_id: targetCharacter?.id ?? '',
      scene: nextScene,
    }),
  )
  beginTurnBusyFor(charId, 'thinking')
}

function confirmTimeAdvance(charId: string, optionId: string): void {
  const session = getOrCreateSession(charId)
  const pending = session.pendingTimeConfirmation
  if (!pending || !socket || socket.readyState !== WebSocket.OPEN || isSessionTurnBusy(session)) return
  socket.send(
    JSON.stringify({
      type: 'time.advance.confirm',
      time_confirmation: {
        ...pending,
        chosen_option_id: optionId,
      },
    }),
  )
  session.pendingTimeConfirmation = null
  beginTurnBusyFor(charId, 'thinking')
}

function applyCustomLocation(): void {
  if (isTurnBusy.value) return
  const loc = customLocation.value.trim()
  if (!loc) return
  const desc = customLocationDesc.value.trim() || undefined
  customLocation.value = ''
  customLocationDesc.value = ''
  void selectMoveDestinationWithCheck(loc, desc)
}

function requestBackfillTranslations(items: ChatMessageItem[]): void {
  const pendingIds = items.filter((item) => item.translation_pending).map((item) => item.id)
  if (pendingIds.length > 0 && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(
      JSON.stringify({
        type: 'messages.translate',
        locale: locale.value,
        message_ids: pendingIds,
      }),
    )
  }
}

async function ensureInitialHistoryLoaded(sessionKey: string, forceReload = false): Promise<void> {
  const session = getOrCreateSession(sessionKey)
  if ((session.hasLoadedInitial && !forceReload) || session.loadingHistory) {
    return
  }
  session.loadingHistory = true
  const reqStarTs = sessionStarTimestamp(session)
  try {
    const res = await fetchRoomMessagesWithFailover({
      roomId: currentRoomId.value,
      characterId: sessionKey,
      locale: locale.value,
      viewerStarTimestamp: reqStarTs,
      limit: 50,
      wsBaseUrl,
      apiBaseUrl,
    })
    lastHotPathStats.value = res.stats
    const chronological = res.data.slice().reverse()
    if (chronological.length > 0 || forceReload) {
      const existingById = new Set(chronological.map((item) => item.id))
      const liveTail = forceReload ? [] : session.messages.filter((item) => !existingById.has(item.id))
      session.messages = [...chronological, ...liveTail]
    }
    session.nextCursor = res.nextCursor
    session.hasMore = res.hasMore
    session.hasLoadedInitial = true
    session.lastLoadedStarTimestamp = Math.max(session.lastLoadedStarTimestamp, reqStarTs)
    if (chronological.length > 0) {
      requestBackfillTranslations(chronological)
      if (sessionKey === activeSessionKey.value) {
        scrollToBottom(sessionKey)
      }
    }
  } catch {
    // Keep current messages quietly without disrupting immersion
  } finally {
    session.loadingHistory = false
  }
}

async function loadOlderMessages(sessionKey: string): Promise<void> {
  const session = getOrCreateSession(sessionKey)
  if (!session.hasMore || !session.nextCursor || session.loadingMoreHistory) {
    return
  }
  session.loadingMoreHistory = true
  try {
    const res = await fetchRoomMessagesWithFailover({
      roomId: currentRoomId.value,
      characterId: sessionKey,
      locale: locale.value,
      viewerStarTimestamp: sessionStarTimestamp(session),
      beforeId: session.nextCursor,
      limit: 50,
      wsBaseUrl,
      apiBaseUrl,
    })
    lastHotPathStats.value = res.stats
    const olderChronological = res.data.slice().reverse()
    if (olderChronological.length > 0) {
      const existingIds = new Set(session.messages.map((item) => item.id))
      const dedupedOlder = olderChronological.filter((item) => !existingIds.has(item.id))
      if (dedupedOlder.length > 0) {
        session.isAtBottom = false
        session.messages = [...dedupedOlder, ...session.messages]
      }
      requestBackfillTranslations(olderChronological)
    }
    session.nextCursor = res.nextCursor
    session.hasMore = res.hasMore
  } catch {
    // Keep existing scroll & chronicle undisturbed
  } finally {
    session.loadingMoreHistory = false
  }
}

function handleCompositionEnd(event: CompositionEvent): void {
  lastCompositionEndAt = event.timeStamp
}

function handleTextareaKeydown(event: KeyboardEvent): void {
  // Alt + 1/2/3... (without Shift) switches default perspective quickly
  if (event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
    const digit = parseShortcutDigit(event)
    if (digit !== null) {
      const opt = perspectiveOptions.value[digit - 1]
      if (opt) {
        event.preventDefault()
        handleSelectPerspective(opt)
      }
      return
    }
  }

  // IME-safe guard (covers Chrome, Firefox, and Safari WebKit bug 165004)
  if (event.isComposing || event.keyCode === 229) {
    return
  }
  if (lastCompositionEndAt !== null && Math.abs(event.timeStamp - lastCompositionEndAt) < 50) {
    return
  }

  const menuCount = currentAutocompleteCount.value
  if (activeTrigger.value.mode !== 'none' && menuCount > 0) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      autocompleteActiveIdx.value = (autocompleteActiveIdx.value + 1) % menuCount
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      autocompleteActiveIdx.value = (autocompleteActiveIdx.value - 1 + menuCount) % menuCount
      return
    }
    if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.metaKey)) {
      event.preventDefault()
      applyAutocompleteIndex(autocompleteActiveIdx.value)
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      autocompleteDismissed.value = true
      slashSubCmd.value = null
      return
    }
  } else if (event.key === 'Escape' && (sceneDrawerOpen.value || writingGuideOpen.value)) {
    event.preventDefault()
    sceneDrawerOpen.value = false
    writingGuideOpen.value = false
    return
  }

  const submitShortcut = (event.metaKey || event.ctrlKey) && event.key === 'Enter'
  const enterSubmit = enterToSend.value && event.key === 'Enter' && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey
  if (submitShortcut || enterSubmit) {
    event.preventDefault()
    if (isTurnBusy.value) {
      return
    }
    chatFormRef.value?.requestSubmit()
  }
}

function handleSignOut(): void {
  if (socket) {
    socket.onclose = null
    socket.close()
  }
  logout(apiBaseUrl)
  void router.push({ name: 'login' })
}

if (sessionExpired) {
  watch(sessionExpired, (expired) => {
    if (expired) {
      if (socket) {
        socket.onclose = null
        socket.close()
        socket = null
      }
      void router.push({ name: 'login' })
    }
  })
}

onMounted(async () => {
  if (typeof HTMLElement !== 'undefined' && !Object.hasOwn(HTMLElement.prototype, 'popover')) {
    const popoverPolyfillUrl = 'https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js'
    void import(/* @vite-ignore */ popoverPolyfillUrl).catch(() => {})
  }
  if (typeof HTMLButtonElement !== 'undefined' && !('commandForElement' in HTMLButtonElement.prototype)) {
    const invokerPolyfillUrl = 'https://esm.run/invokers-polyfill'
    void import(/* @vite-ignore */ invokerPolyfillUrl).catch(() => {})
  }
  wsStatus.value = 'disconnected'
  void fetchLLMStatus()
  void checkAdminStatus?.(apiBaseUrl)
  try {
    await loadCharacters()
    if (activeCharacterId.value) {
      openAndActivateTab(activeCharacterId.value, activeCharacter.value?.current_star_time)
      connectWebSocket(currentRoomId.value)
      void ensureInitialHistoryLoaded(activeCharacterId.value)
    } else {
      handleCreateNewTraveler()
    }
  } finally {
    initializingLobby.value = false
  }
  window.addEventListener('keydown', handleGlobalKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
  if (reconnectTimer !== null) window.clearTimeout(reconnectTimer)
  for (const t of Object.values(cardNoticeTimers)) window.clearTimeout(t)
  for (const t of Object.values(chapterTimers)) window.clearTimeout(t)
  for (const t of Object.values(turnLongTimers)) window.clearTimeout(t)
  for (const t of Object.values(turnFailsafeTimers)) window.clearTimeout(t)
  if (socket) {
    socket.onclose = null
    socket.close()
  }
})
</script>

<template>
  <div class="story-shell" :class="weatherThemeClass">
    <!-- Top Header: Adventurer Profile & Live World Scene Status -->
    <header class="top-bar">
      <div class="brand-group">
        <img src="/favicon.svg" alt="Taleweaving Crest" class="brand-logo" />
        <div>
          <h1 class="brand-title">
            Taleweaving
            <span class="brand-version" :title="`Web ${frontendVersionLabel}`">{{ frontendVersionLabel }}</span>
          </h1>
          <p class="brand-sub">{{ m.header.subtitle }}</p>
        </div>
      </div>

      <div class="scene-banner" aria-live="polite">
        <span v-if="isScenePending" class="scene-chip is-loading">🧭 {{ m.header.locatingScene }}</span>
        <template v-else-if="hasActiveCharacter && activeSession.sceneLoaded">
          <span class="scene-chip is-calendar">📅 {{ displayedStarBanner }}</span>
          <span class="scene-chip">
            {{ scene.map_icon || '📍' }} {{ displayLocation(scene.location, scene.location_translations) }}<template v-if="displayLocationSubtitle(scene.location_subtitle, scene.location_subtitle_translations)"> · {{ displayLocationSubtitle(scene.location_subtitle, scene.location_subtitle_translations) }}</template><template v-if="displayedLocationStatus">（{{ displayedLocationStatus }}）</template>
          </span>
          <span v-if="scene.weather" class="scene-chip">🌤️ {{ translateWeather(scene.weather, locale) }}</span>
          <span v-if="scene.time_of_day" class="scene-chip">🕰️ {{ translateTimeOfDay(scene.time_of_day, locale) }}</span>
        </template>
        <button
          v-if="activeLLMModel"
          type="button"
          class="model-pill"
          :class="{ fallback: isFallbackActive }"
          commandfor="llm-chain-popover"
          command="toggle-popover"
          :title="m.header.llmTitle"
        >
          <span class="model-dot" aria-hidden="true"></span>
          <span>{{ isFallbackActive ? m.header.llmFallbackBadge : '🧠' }} {{ activeLLMProvider }} · {{ activeLLMModel }}</span>
        </button>
        <div id="llm-chain-popover" popover class="llm-popover">
          <div class="llm-popover-head">
            <strong>{{ m.header.llmPanelTitle }}</strong>
            <button type="button" class="llm-popover-close" commandfor="llm-chain-popover" command="hide-popover" aria-label="Close">✕</button>
          </div>
          <p class="llm-popover-desc">{{ m.header.llmDesc }}</p>
          <ol v-if="llmStatus?.chain?.length" class="llm-chain-list">
            <li
              v-for="(node, i) in llmStatus.chain"
              :key="node.name"
              class="llm-chain-item"
              :class="{
                active: node.name === activeLLMProvider && node.healthy,
                cooling: !node.healthy,
              }"
            >
              <span class="chain-rank">{{ i + 1 }}</span>
              <div class="chain-meta">
                <strong>{{ node.name }}</strong>
                <code>{{ node.model }}</code>
              </div>
              <span class="chain-state">
                {{
                  !node.healthy
                    ? `${m.header.llmCooling} ${node.cooldown_remaining_sec ?? 0}s`
                    : node.name === activeLLMProvider
                      ? m.header.llmActive
                      : m.header.llmStandby
                }}
              </span>
            </li>
          </ol>
          <div class="version-meta-grid">
            <span>Web: <code>{{ frontendVersionLabel }}</code></span>
            <span v-if="goChatVersion">go-chat: <code>{{ goChatVersion }}</code></span>
            <span v-if="laravelApiVersion">laravel-api: <code>{{ laravelApiVersion }}</code></span>
          </div>
        </div>
        <span class="ws-pill" :class="wsStatus">
          <span class="ws-dot" aria-hidden="true"></span>
          {{ wsStatus === 'connected' ? m.header.wsConnected : wsStatus === 'connecting' ? m.header.wsConnecting : m.header.wsDisconnected }}
        </span>
      </div>

      <div class="adventurer-bar">
        <label for="story-locale-select" class="visually-hidden">{{ m.localeSelectorLabel }}</label>
        <select
          id="story-locale-select"
          class="locale-select"
          :value="locale"
          :aria-label="m.localeSelectorLabel"
          @change="handleLocaleChange"
        >
          <option v-for="opt in localeOptions" :key="opt.code" :value="opt.code">
            🌐 {{ opt.label }}
          </option>
        </select>
        <template v-if="user">
          <div class="google-account-pill" :title="user.email || user.name">
            <img
              v-if="user.picture"
              :src="user.picture"
              :alt="user.name || user.email"
              class="user-avatar"
              referrerpolicy="no-referrer"
            />
            <div class="user-meta">
              <span class="user-name">{{ user.name || user.email }}</span>
              <span v-if="user.email && user.email !== user.name" class="user-email">{{ user.email }}</span>
            </div>
          </div>
          <button
            v-if="isAdmin"
            type="button"
            class="btn-logout"
            data-testid="admin-console-entry"
            @click="void router.push({ name: 'admin-npcs' })"
          >
            🛡️ 世界觀測台
          </button>
          <button type="button" class="btn-logout" @click="void router.push({ name: 'storybook-library' })">
            📖 {{ storybookMessages.libraryTitle }}
          </button>
          <button type="button" class="btn-logout" @click="handleSignOut">{{ m.header.signOut }}</button>
        </template>
      </div>
    </header>

    <!-- 2-Column RPG Stage -->
    <div class="workspace-grid">
      <!-- Left Column: Character Sheet, Rooms & Active NPCs -->
      <aside class="panel left-panel" :aria-label="m.sidebar.identityCardHeading">
        <section class="panel-block">
          <div class="panel-head-row">
            <h2 class="panel-heading">{{ m.sidebar.identityCardHeading }}</h2>
            <button type="button" class="btn-mini-action" :disabled="savingCharacter" @click="handleCreateNewTraveler">
              {{ savingCharacter ? m.sidebar.creatingBtn : m.sidebar.newCharacterBtn }}
            </button>
          </div>

          <div class="character-switcher">
            <label for="character-select" class="visually-hidden">{{ m.sidebar.switchCharacterLabel }}</label>
            <select
              id="character-select"
              class="rpg-select"
              :value="activeCharacterId"
              :disabled="loadingCharacters || characters.length === 0"
              @change="handleSwitchCharacter"
            >
              <option v-for="char in characters" :key="char.id" :value="char.id">
                {{ translateCharacterName(char.name, locale) }} ({{ translateRaceInfo(char.visibility_profile.race || '人類', locale).name }})
              </option>
            </select>
          </div>

          <div v-if="activeCharacter" class="identity-preview-card">
            <div class="preview-header">
              <div class="identity-header-main">
                <button
                  v-if="activeCharacterAvatar"
                  type="button"
                  class="identity-portrait-btn"
                  :title="m.sidebar.expandPortraitHint"
                  @click="openOwnCharacterPortraitLightbox"
                >
                  <img
                    :src="activeCharacterAvatar"
                    :alt="translateCharacterName(activeCharacter.name, locale)"
                    class="identity-portrait-img"
                    @error="markAvatarBroken(activeCharacterAvatar)"
                  />
                </button>
                <div
                  v-else
                  class="identity-portrait-placeholder"
                  role="img"
                  :aria-label="m.sidebar.portraitPreparingHint"
                  :title="m.sidebar.portraitPreparingHint"
                >
                  <span class="identity-portrait-monogram">{{ translateCharacterName(activeCharacter.name, locale).slice(0, 1) }}</span>
                </div>
                <div>
                  <strong class="preview-name">{{ translateCharacterName(activeCharacter.name, locale) }}</strong>
                  <span class="preview-sub">
                    {{ translateRaceInfo(activeCharacter.visibility_profile.race || '人類', locale, worldRaces).name }}
                    <template v-if="activeCharacter.visibility_profile.body_type"> · {{ translateBodyType(activeCharacter.visibility_profile.body_type, locale) }}</template>
                    · {{ m.sidebar.yearsOld.replace('{age}', String(activeCharacter.age ?? 20)) }}
                  </span>
                  <span class="preview-time">📅 {{ formatStarTimeShort(activeCharacter.current_star_time ?? activeStarTime, locale) }}</span>
                </div>
              </div>
              <button type="button" class="btn-edit-card" @click="openViewCardModal">{{ m.sidebar.viewDetailsBtn }}</button>
            </div>

            <div class="preview-zone">
              <span class="zone-label is-public">{{ m.sidebar.publicAppearanceLabel }}</span>
              <p class="zone-note">
                {{
                  translateAppearanceNotes(
                    activeCharacter.visibility_profile.appearance_template === 'custom'
                      ? activeCharacter.visibility_profile.appearance_notes
                      : activeCharacter.visibility_profile.appearance_template || activeCharacter.visibility_profile.appearance_notes,
                    locale,
                    activeCharacter.visibility_profile.appearance_translations,
                  )
                }}
              </p>
              <div
                v-if="translateNarrativeImpressions(activeCharacter.narrative_impressions, locale).length"
                class="mini-tags impression-tags"
                :title="translateImpressionHeading(locale)"
              >
                <span
                  v-for="(note, idx) in translateNarrativeImpressions(activeCharacter.narrative_impressions, locale)"
                  :key="`sb-imp-${idx}`"
                  class="mini-tag is-impression"
                >
                  {{ note }}
                </span>
              </div>
              <div v-if="activeVisibleEquipment.length" class="mini-tags">
                <template v-for="(eq, idx) in activeVisibleEquipment" :key="`${eq.value}-${idx}`">
                  <button
                    v-if="eq.status === 'suspected'"
                    type="button"
                    class="mini-tag is-public is-suspected is-interactive"
                    :disabled="resolvingSuspected"
                    :aria-expanded="
                      activeSuspectedQuickItem?.section === 'visible_equipment' &&
                      activeSuspectedQuickItem?.rawValue === eq.value
                    "
                    :title="
                      eq.recorded_star_time
                        ? `${m.sidebar.recordedAtPrefix}${formatStarTimeShort(eq.recorded_star_time, locale)}`
                        : eq.recorded_at
                          ? `${m.sidebar.recordedAtPrefix}${formatLearnedAt(eq.recorded_at)}`
                          : undefined
                    "
                    @click="toggleQuickSuspected('visible_equipment', eq.value, translateEquipment(eq.value, locale), 'suspected')"
                  >
                    {{ translateEquipment(eq.value, locale) }}
                    <sup>{{ m.sidebar.suspectedShort }} ▾</sup>
                  </button>
                  <span
                    v-else
                    class="mini-tag is-public"
                    :title="
                      eq.recorded_star_time
                        ? `${m.sidebar.recordedAtPrefix}${formatStarTimeShort(eq.recorded_star_time, locale)}`
                        : eq.recorded_at
                          ? `${m.sidebar.recordedAtPrefix}${formatLearnedAt(eq.recorded_at)}`
                          : undefined
                    "
                  >
                    {{ translateEquipment(eq.value, locale) }}
                  </span>
                </template>
              </div>
              <div
                v-if="activeSuspectedQuickItem && activeSuspectedQuickItem.section === 'visible_equipment'"
                class="suspected-quick-popover"
                role="region"
                :aria-busy="resolvingSuspected ? 'true' : undefined"
              >
                <div class="suspected-quick-title">
                  {{ activeSuspectedQuickItem.displayTitle }}<template v-if="activeSuspectedQuickItem.status === 'suspected'">（{{ m.sidebar.suspectedBadge }}）</template>
                </div>
                <p class="suspected-quick-hint">
                  ✦ {{ activeSuspectedQuickItem.status === 'suspected' ? m.sidebar.suspectedQuickHint : m.sidebar.confirmedNoteQuickHint }}
                </p>
                <div class="suspected-quick-actions">
                  <template v-if="confirmDeleteQuick">
                    <button
                      type="button"
                      class="btn-quick-confirm-delete"
                      :class="{ 'is-loading': isQuickActionLoading('delete') }"
                      :disabled="resolvingSuspected"
                      @click="
                        handleResolveSuspected({
                          section: activeSuspectedQuickItem.section,
                          value: activeSuspectedQuickItem.rawValue,
                          action: 'delete',
                        })
                      "
                    >
                      <span
                        v-if="isQuickActionLoading('delete')"
                        class="suspected-quick-spinner"
                        aria-hidden="true"
                      />
                      {{ isQuickActionLoading('delete') ? m.sidebar.suspectedDeletingBtn : m.sidebar.suspectedConfirmDeleteBtn }}
                    </button>
                    <button
                      type="button"
                      class="btn-quick-cancel"
                      :disabled="resolvingSuspected"
                      @click="confirmDeleteQuick = false"
                    >
                      {{ m.sidebar.suspectedCancelBtn }}
                    </button>
                  </template>
                  <template v-else>
                    <button
                      v-if="activeSuspectedQuickItem.status === 'suspected'"
                      type="button"
                      class="btn-quick-keep"
                      :class="{ 'is-loading': isQuickActionLoading('keep') }"
                      :disabled="resolvingSuspected"
                      @click="
                        handleResolveSuspected({
                          section: activeSuspectedQuickItem.section,
                          value: activeSuspectedQuickItem.rawValue,
                          action: 'keep',
                        })
                      "
                    >
                      <span
                        v-if="isQuickActionLoading('keep')"
                        class="suspected-quick-spinner"
                        aria-hidden="true"
                      />
                      {{ isQuickActionLoading('keep') ? m.sidebar.suspectedKeepingBtn : m.sidebar.suspectedKeepBtn }}
                    </button>
                    <button
                      type="button"
                      class="btn-quick-delete"
                      :disabled="resolvingSuspected"
                      @click="confirmDeleteQuick = true"
                    >
                      {{ m.sidebar.suspectedDeleteBtn }}
                    </button>
                  </template>
                </div>
              </div>
            </div>

            <div class="preview-zone">
              <span class="zone-label is-private">{{ m.sidebar.coinPurseLabel }}</span>
              <div v-if="activeCharacter.wallets?.length" class="mini-tags">
                <span
                  v-for="w in activeCharacter.wallets"
                  :key="w.id || w.currency_id"
                  class="mini-tag is-public"
                >
                  {{ formatWalletBalance(w, locale) }}
                </span>
              </div>
              <p v-else class="zone-empty">{{ m.sidebar.emptyPurseHint }}</p>

              <span class="zone-label is-private">{{ m.sidebar.satchelLabel }}</span>
              <div v-if="activeCharacter.inventories?.length" class="mini-tags">
                <span
                  v-for="item in activeCharacter.inventories"
                  :key="item.id"
                  class="mini-tag"
                >
                  {{ resolveInventoryItemName(item, locale) }}<template v-if="item.quantity > 1"> ×{{ item.quantity }}</template><em> · {{ resolveInventoryStatusLabel(item.item_status, locale) }}</em>
                </span>
              </div>
              <p v-else class="zone-empty">{{ m.sidebar.emptySatchelHint }}</p>
            </div>

            <div class="preview-zone">
              <div class="zone-header-row">
                <span class="zone-label is-private">{{ m.sidebar.privateHistoryLabel }}</span>
                <span v-if="pendingSuspectedCount > 0" class="pending-suspected-badge">
                  {{ m.sidebar.pendingConfirmCount.replace('{n}', String(pendingSuspectedCount)) }}
                </span>
              </div>
              <div v-if="hiddenTagsSummary.length" class="mini-tags">
                <template v-for="(item, idx) in hiddenTagsSummary.slice(0, 10)" :key="`${item.section}-${item.rawValue}-${idx}`">
                  <button
                    v-if="item.status === 'suspected'"
                    type="button"
                    class="mini-tag is-suspected is-interactive"
                    :disabled="resolvingSuspected"
                    :aria-expanded="
                      activeSuspectedQuickItem?.section === item.section &&
                      activeSuspectedQuickItem?.rawValue === item.rawValue
                    "
                    :title="
                      item.recordedStarTime
                        ? `${formatStarTimeShort(item.recordedStarTime, locale)}${item.note ? ' · ' + item.note : ''}`
                        : item.recordedAt
                          ? `${formatLearnedAt(item.recordedAt)}${item.note ? ' · ' + item.note : ''}`
                          : item.note || undefined
                    "
                    @click="toggleQuickSuspected(item.section, item.rawValue, `${item.group}：${item.text}`, 'suspected')"
                  >
                    <em>{{ item.group }}</em> {{ item.text }}
                    <sup>{{ m.sidebar.suspectedBadge }} ▾</sup>
                  </button>
                  <button
                    v-else
                    type="button"
                    class="mini-tag is-removable is-interactive"
                    :disabled="resolvingSuspected"
                    :aria-expanded="
                      activeSuspectedQuickItem?.section === item.section &&
                      activeSuspectedQuickItem?.rawValue === item.rawValue
                    "
                    :title="
                      item.recordedStarTime
                        ? `${formatStarTimeShort(item.recordedStarTime, locale)}${item.note ? ' · ' + item.note : ''}`
                        : item.recordedAt
                          ? `${formatLearnedAt(item.recordedAt)}${item.note ? ' · ' + item.note : ''}`
                          : item.note || undefined
                    "
                    @click="toggleQuickSuspected(item.section, item.rawValue, `${item.group}：${item.text}`, 'confirmed')"
                  >
                    <em>{{ item.group }}</em> {{ item.text }}
                  </button>
                </template>
                <span v-if="hiddenTagsSummary.length > 10" class="mini-more">{{ m.sidebar.moreCount.replace('{n}', String(hiddenTagsSummary.length - 10)) }}</span>
              </div>
              <p v-else class="zone-empty">{{ m.sidebar.emptyIdentityHint }}</p>
              <div
                v-if="activeSuspectedQuickItem && activeSuspectedQuickItem.section !== 'visible_equipment'"
                class="suspected-quick-popover"
                role="region"
                :aria-busy="resolvingSuspected ? 'true' : undefined"
              >
                <div class="suspected-quick-title">
                  {{ activeSuspectedQuickItem.displayTitle }}<template v-if="activeSuspectedQuickItem.status === 'suspected'">（{{ m.sidebar.suspectedBadge }}）</template>
                </div>
                <p class="suspected-quick-hint">
                  ✦ {{ activeSuspectedQuickItem.status === 'suspected' ? m.sidebar.suspectedQuickHint : m.sidebar.confirmedNoteQuickHint }}
                </p>
                <div class="suspected-quick-actions">
                  <template v-if="confirmDeleteQuick">
                    <button
                      type="button"
                      class="btn-quick-confirm-delete"
                      :class="{ 'is-loading': isQuickActionLoading('delete') }"
                      :disabled="resolvingSuspected"
                      @click="
                        handleResolveSuspected({
                          section: activeSuspectedQuickItem.section,
                          value: activeSuspectedQuickItem.rawValue,
                          action: 'delete',
                        })
                      "
                    >
                      <span
                        v-if="isQuickActionLoading('delete')"
                        class="suspected-quick-spinner"
                        aria-hidden="true"
                      />
                      {{ isQuickActionLoading('delete') ? m.sidebar.suspectedDeletingBtn : m.sidebar.suspectedConfirmDeleteBtn }}
                    </button>
                    <button
                      type="button"
                      class="btn-quick-cancel"
                      :disabled="resolvingSuspected"
                      @click="confirmDeleteQuick = false"
                    >
                      {{ m.sidebar.suspectedCancelBtn }}
                    </button>
                  </template>
                  <template v-else>
                    <button
                      v-if="activeSuspectedQuickItem.status === 'suspected'"
                      type="button"
                      class="btn-quick-keep"
                      :class="{ 'is-loading': isQuickActionLoading('keep') }"
                      :disabled="resolvingSuspected"
                      @click="
                        handleResolveSuspected({
                          section: activeSuspectedQuickItem.section,
                          value: activeSuspectedQuickItem.rawValue,
                          action: 'keep',
                        })
                      "
                    >
                      <span
                        v-if="isQuickActionLoading('keep')"
                        class="suspected-quick-spinner"
                        aria-hidden="true"
                      />
                      {{ isQuickActionLoading('keep') ? m.sidebar.suspectedKeepingBtn : m.sidebar.suspectedKeepBtn }}
                    </button>
                    <button
                      type="button"
                      class="btn-quick-delete"
                      :disabled="resolvingSuspected"
                      @click="confirmDeleteQuick = true"
                    >
                      {{ m.sidebar.suspectedDeleteBtn }}
                    </button>
                  </template>
                </div>
              </div>
              <p v-if="activeCharacter.identity_card.backstory" class="zone-backstory">
                {{ activeCharacter.identity_card.backstory }}
              </p>
            </div>

            <p v-if="cardUpdateNotice" class="card-toast" role="status">{{ cardUpdateNotice }}</p>
            <p v-if="characterError" class="sync-hint">{{ characterError }}</p>
          </div>
        </section>

        <section class="panel-block">
          <h2 class="panel-heading">{{ m.sidebar.currentChapterHeading }}</h2>
          <div v-if="isScenePending" class="chapter-card is-loading-skeleton" aria-busy="true">
            <div class="skeleton-line is-wide"></div>
            <div class="skeleton-line is-medium"></div>
            <p class="scene-loading-hint">{{ m.sidebar.locatingChapterHint }}</p>
          </div>
          <div
            v-else-if="hasActiveCharacter && activeSession.sceneLoaded"
            class="chapter-card"
            :class="{ 'is-clickable': Boolean(scene.location_id) }"
            :role="scene.location_id ? 'button' : undefined"
            :tabindex="scene.location_id ? 0 : undefined"
            @click="openSceneDetail"
            @keydown.enter.prevent="openSceneDetail"
          >
            <div v-if="usableSceneVisualUrl" class="chapter-visual-frame">
              <img
                :src="usableSceneVisualUrl"
                :alt="displayLocation(scene.location, scene.location_translations)"
                class="chapter-visual-img"
                @error="markAvatarBroken(usableSceneVisualUrl)"
              />
              <div class="chapter-visual-overlay">
                <span class="chapter-visual-title">{{ displayLocation(scene.location, scene.location_translations) }}</span>
                <span v-if="displayedLocationStatus" class="chapter-visual-status">{{ displayedLocationStatus }}</span>
              </div>
            </div>
            <div class="chapter-current">
              <span class="chapter-loc">
                {{ scene.map_icon || '📍' }} {{ displayLocation(scene.location, scene.location_translations) }}<template v-if="displayLocationSubtitle(scene.location_subtitle, scene.location_subtitle_translations)"> · {{ displayLocationSubtitle(scene.location_subtitle, scene.location_subtitle_translations) }}</template><template v-if="displayedLocationStatus">（{{ displayedLocationStatus }}）</template>
              </span>
              <span class="chapter-meta">{{ translateWeather(scene.weather, locale) }} · {{ translateTimeOfDay(scene.time_of_day, locale) }}</span>
              <p v-if="scene.atmosphere" class="chapter-atmo">{{ translateAtmosphere(scene.atmosphere, locale) }}</p>
            </div>
            <div class="mini-compass-card">
              <svg class="mini-compass-svg" viewBox="0 0 88 88" role="img" :aria-label="worldMapMsg.compassTitle">
                <circle cx="44" cy="44" r="39" fill="#efe0bd" stroke="#8f6c3d" stroke-width="1.5" />
                <circle cx="44" cy="44" r="24" fill="none" stroke="#9e7a48" stroke-opacity="0.35" stroke-dasharray="3 3" />
                <text x="44" y="13" text-anchor="middle" font-size="8.5" font-weight="700" fill="#5c3b19">{{ worldMapMsg.bearingNorth }}</text>
                <text x="44" y="82" text-anchor="middle" font-size="8" fill="#7a5730">{{ worldMapMsg.bearingSouth }}</text>
                <text x="10" y="47" text-anchor="middle" font-size="8" fill="#7a5730">{{ worldMapMsg.bearingWest }}</text>
                <text x="78" y="47" text-anchor="middle" font-size="8" fill="#7a5730">{{ worldMapMsg.bearingEast }}</text>
                <g v-for="pin in compassPins" :key="pin.id">
                  <title>{{ pin.title }}</title>
                  <text :x="pin.px" :y="pin.py + 3" text-anchor="middle" font-size="10">{{ pin.icon }}</text>
                </g>
                <circle cx="44" cy="44" r="3.8" fill="#9c2c18" stroke="#fdf5e4" stroke-width="1.4" />
              </svg>
              <div class="mini-compass-meta">
                <span class="mini-compass-title">{{ worldMapMsg.compassTitle }}</span>
                <button
                  type="button"
                  class="btn-mini-compass"
                  :disabled="!hasActiveCharacter || !activeSession.sceneLoaded"
                  @click.stop="openWorldMapModal"
                >
                  🗺️ {{ worldMapMsg.openAtlasBtn }}
                </button>
              </div>
            </div>
            <div v-if="scene.location_summary || visibleSceneObjects.length" class="chapter-insight">
              <span class="insight-label">{{ m.sidebar.sceneInsightHeading }}</span>
              <p v-if="scene.location_summary" class="chapter-summary">{{ scene.location_summary }}</p>
              <div v-if="visibleSceneObjects.length" class="chapter-objects">
                <span class="insight-sub">{{ m.sidebar.sceneObjectsLabel }}</span>
                <div class="mini-tags">
                  <span
                    v-for="obj in visibleSceneObjects"
                    :key="obj.id"
                    class="mini-tag is-public"
                  >
                    {{ translateSceneObjectName(obj, locale) }}
                  </span>
                </div>
              </div>
            </div>
            <div v-if="visibleLocationHistory.length" class="footprint-trail" :aria-label="m.sidebar.footprintsLabel">
              <span class="footprint-label">{{ m.sidebar.footprintsLabel }}</span>
              <ol class="footprint-list">
                <li
                  v-if="hasTruncatedLocationHistory"
                  class="footprint-step footprint-ellipsis"
                  aria-hidden="true"
                >
                  <span>…</span>
                </li>
                <li
                  v-for="(loc, idx) in visibleLocationHistory"
                  :key="`${loc}-${idx}`"
                  class="footprint-step"
                  :class="{ current: idx === visibleLocationHistory.length - 1 }"
                >
                  <span>{{ displayLocation(loc) }}</span>
                </li>
              </ol>
            </div>
          </div>
          <div v-else class="chapter-card is-empty">
            <p class="scene-empty-hint">{{ m.sidebar.noCharacterChapterHint }}</p>
          </div>
        </section>

        <section class="panel-block">
          <h2 class="panel-heading">
            {{
              isScenePending
                ? m.sidebar.presentNpcsLoadingHeading
                : m.sidebar.presentNpcsHeading.replace('{n}', String(presentNpcCount))
            }}
          </h2>
          <div v-if="isScenePending" class="npc-list" aria-busy="true">
            <div class="skeleton-npc-card">
              <div class="skeleton-avatar"></div>
              <div class="skeleton-npc-lines">
                <div class="skeleton-line is-medium"></div>
                <div class="skeleton-line is-wide"></div>
              </div>
            </div>
            <p class="scene-loading-hint">{{ m.sidebar.scoutingNpcsHint }}</p>
          </div>
          <div v-else-if="focusNpcs.length > 0 || nearbyNpcs.length > 0 || departedNpcs.length > 0 || errandNpcs.length > 0" class="npc-tiered-stack">
            <div v-if="focusNpcs.length > 0" class="npc-list">
              <article
                v-for="npc in focusNpcs"
                :key="npc.id"
                class="npc-card is-clickable"
                :class="{ speaking: activeSpeakerId === npc.id, passive: npc.isEngaged === false }"
                role="button"
                tabindex="0"
                @click="openNpcDetail(npc)"
                @keydown.enter.prevent="openNpcDetail(npc)"
              >
                <div class="npc-main-row">
                  <button
                    v-if="getNpcSidebarAvatar(npc)"
                    type="button"
                    class="npc-avatar-btn"
                    :title="m.sidebar.expandPortraitHint"
                    @click.stop="openNpcPortraitLightbox(npc)"
                  >
                    <img
                      :src="getNpcSidebarAvatar(npc)!"
                      :alt="localizedNpc(npc).name"
                      class="npc-avatar"
                      @error="markAvatarBroken(getNpcSidebarAvatar(npc))"
                    />
                  </button>
                  <div v-else class="npc-avatar npc-avatar-monogram" :style="{ borderColor: npc.badgeColor }">
                    {{ localizedNpc(npc).name.slice(0, 1) }}
                  </div>
                  <div class="npc-info">
                    <div class="npc-title-row">
                      <strong>{{ localizedNpc(npc).name }}</strong>
                      <span v-if="activeSpeakerId === npc.id" class="speaking-tag">{{ m.sidebar.speakingStatus }}</span>
                      <span v-else-if="npc.mobility === 'companion'" class="npc-role-pill is-companion">{{ m.sidebar.companionBadge }}</span>
                      <span v-else-if="npc.isEngaged === false" class="npc-role-pill is-passive">{{ m.sidebar.passiveBadge }}</span>
                    </div>
                    <span class="npc-tags">{{ localizedNpc(npc).race }}</span>
                    <p v-if="localizedNpc(npc).bio" class="npc-bio">{{ localizedNpc(npc).bio }}</p>
                  </div>
                </div>
              </article>
            </div>

            <div v-if="nearbyNpcs.length > 0" class="nearby-npcs-section">
              <button
                type="button"
                class="nearby-toggle-btn"
                :aria-expanded="nearbyNpcsOpen"
                @click="nearbyNpcsOpen = !nearbyNpcsOpen"
              >
                <span>{{ m.sidebar.nearbyNpcsHeading.replace('{n}', String(nearbyNpcs.length)) }}</span>
                <span class="nearby-chevron">{{ nearbyNpcsOpen ? '▴' : '▾' }}</span>
              </button>
              <div v-if="nearbyNpcsOpen" class="nearby-npcs-body">
                <input
                  v-model="nearbySearchQuery"
                  type="search"
                  class="nearby-search-input"
                  :placeholder="m.sidebar.nearbySearchPlaceholder"
                  :aria-label="m.sidebar.nearbySearchPlaceholder"
                />
                <div v-if="filteredNearbyNpcs.length > 0" class="npc-list">
                  <article
                    v-for="npc in filteredNearbyNpcs"
                    :key="npc.id"
                    class="npc-card is-nearby"
                    role="button"
                    tabindex="0"
                    :title="m.sidebar.nearbyPullToFocusHint"
                    @click="engageNearbyNpc(npc)"
                    @keydown.enter.prevent="engageNearbyNpc(npc)"
                  >
                    <div class="npc-main-row">
                      <button
                        v-if="getNpcSidebarAvatar(npc)"
                        type="button"
                        class="npc-avatar-btn"
                        :title="m.sidebar.expandPortraitHint"
                        @click.stop="openNpcPortraitLightbox(npc)"
                      >
                        <img
                          :src="getNpcSidebarAvatar(npc)!"
                          :alt="localizedNpc(npc).name"
                          class="npc-avatar"
                          @error="markAvatarBroken(getNpcSidebarAvatar(npc))"
                        />
                      </button>
                      <div v-else class="npc-avatar npc-avatar-monogram" :style="{ borderColor: npc.badgeColor }">
                        {{ localizedNpc(npc).name.slice(0, 1) }}
                      </div>
                      <div class="npc-info">
                        <div class="npc-title-row">
                          <strong>{{ localizedNpc(npc).name }}</strong>
                          <span class="npc-role-pill is-nearby">{{ m.sidebar.nearbyPullToFocusHint }}</span>
                          <button
                            type="button"
                            class="npc-info-icon-btn"
                            :aria-label="cm.npcDetailTitle"
                            @click.stop="openNpcDetail(npc)"
                          >
                            ⓘ
                          </button>
                        </div>
                        <span class="npc-tags">{{ localizedNpc(npc).race }}</span>
                        <p v-if="localizedNpc(npc).bio" class="npc-bio">{{ localizedNpc(npc).bio }}</p>
                      </div>
                    </div>
                  </article>
                </div>
                <p v-else class="scene-empty-hint">{{ m.sidebar.nearbyNoSearchResults }}</p>
              </div>
            </div>

            <div v-if="departedNpcs.length > 0" class="departed-npcs-section">
              <div class="departed-subheading">{{ m.sidebar.departedNpcsHeading }}</div>
              <div class="npc-list">
                <article
                  v-for="npc in departedNpcs"
                  :key="npc.id"
                  class="npc-card is-departed is-clickable"
                  role="button"
                  tabindex="0"
                  @click="openNpcDetail(npc)"
                  @keydown.enter.prevent="openNpcDetail(npc)"
                >
                  <div class="npc-main-row">
                    <button
                      v-if="getNpcSidebarAvatar(npc)"
                      type="button"
                      class="npc-avatar-btn"
                      :title="m.sidebar.expandPortraitHint"
                      @click.stop="openNpcPortraitLightbox(npc)"
                    >
                      <img
                        :src="getNpcSidebarAvatar(npc)!"
                        :alt="localizedNpc(npc).name"
                        class="npc-avatar"
                        @error="markAvatarBroken(getNpcSidebarAvatar(npc))"
                      />
                    </button>
                    <div v-else class="npc-avatar npc-avatar-monogram" :style="{ borderColor: npc.badgeColor }">
                      {{ localizedNpc(npc).name.slice(0, 1) }}
                    </div>
                    <div class="npc-info">
                      <div class="npc-title-row">
                        <strong>{{ localizedNpc(npc).name }}</strong>
                        <span class="npc-role-pill is-departed">{{ m.sidebar.departedBadge }}</span>
                      </div>
                      <span class="npc-tags">{{ localizedNpc(npc).race }}</span>
                      <p v-if="localizedNpc(npc).bio" class="npc-bio">{{ localizedNpc(npc).bio }}</p>
                    </div>
                  </div>
                </article>
              </div>
            </div>

            <div v-if="errandNpcs.length > 0" class="departed-npcs-section errand-npcs-section">
              <div class="departed-subheading">{{ m.sidebar.errandNpcsHeading }}</div>
              <div class="npc-list">
                <article
                  v-for="npc in errandNpcs"
                  :key="npc.id"
                  class="npc-card is-errand"
                >
                  <div class="npc-main-row">
                    <button
                      v-if="getNpcSidebarAvatar(npc)"
                      type="button"
                      class="npc-avatar-btn"
                      :title="m.sidebar.expandPortraitHint"
                      @click="openNpcPortraitLightbox(npc)"
                    >
                      <img
                        :src="getNpcSidebarAvatar(npc)!"
                        :alt="localizedNpc(npc).name"
                        class="npc-avatar"
                        @error="markAvatarBroken(getNpcSidebarAvatar(npc))"
                      />
                    </button>
                    <div v-else class="npc-avatar npc-avatar-monogram" :style="{ borderColor: npc.badgeColor }">
                      {{ localizedNpc(npc).name.slice(0, 1) }}
                    </div>
                    <div class="npc-info">
                      <div class="npc-title-row">
                        <strong>{{ localizedNpc(npc).name }}</strong>
                        <span class="npc-role-pill is-errand">{{ m.sidebar.errandBadge }}</span>
                      </div>
                      <span class="npc-tags">{{ localizedNpc(npc).race }}</span>
                      <p v-if="localizedErrandStatus(npc)" class="npc-errand-status">{{ localizedErrandStatus(npc) }}</p>
                    </div>
                  </div>
                </article>
              </div>
            </div>
          </div>
          <p v-else class="scene-empty-hint">{{ m.sidebar.noNpcsPresentHint }}</p>
        </section>

        <!-- Co-Located Present Travelers (Consent-Gated Encounter Circles) -->
        <section v-if="hasActiveCharacter" class="panel-block">
          <h2 class="panel-heading">
            {{ m.sidebar.presentTravelersHeading.replace('{n}', String(activeTravelers.length)) }}
          </h2>
          <p v-if="activeSession.circleNotice" class="circle-notice-pill" role="status">
            {{ activeSession.circleNotice }}
          </p>
          <div v-if="activeTravelers.length > 0" class="npc-list">
            <article
              v-for="traveler in activeTravelers"
              :key="traveler.character_id"
              class="npc-card traveler-card"
              :class="{
                'is-in-circle': traveler.status === 'in_your_circle',
                'is-knocking': traveler.status === 'knocking_you',
                'is-outgoing': traveler.status === 'outgoing_knock',
              }"
              @click="
                (traveler.status === 'solo' || traveler.status === 'in_other_circle') &&
                  sendCircleInvite(traveler.character_id)
              "
            >
              <div class="npc-main-row">
                <div class="traveler-portrait-slot">
                  <button
                    v-if="resolveTravelerAvatar(traveler)"
                    type="button"
                    class="npc-avatar-btn traveler-avatar-btn"
                    :title="m.sidebar.expandPortraitHint"
                    @click.stop="openTravelerPortraitLightbox(traveler)"
                  >
                    <img
                      :src="resolveTravelerAvatar(traveler)!"
                      :alt="travelerDisplayName(traveler)"
                      class="npc-avatar"
                      @error="markAvatarBroken(resolveTravelerAvatar(traveler))"
                    />
                    <span class="portrait-zoom-badge" aria-hidden="true">🔍</span>
                  </button>
                  <div v-else class="npc-avatar npc-avatar-monogram traveler-monogram">
                    {{ travelerDisplayName(traveler).slice(0, 1) }}
                  </div>
                </div>
                <div class="npc-info">
                  <div class="npc-title-row">
                    <strong>{{ travelerDisplayName(traveler) }}</strong>
                    <span v-if="traveler.status === 'in_your_circle'" class="traveler-badge is-circle">
                      {{ m.sidebar.travelerInYourCircleBadge }}
                    </span>
                    <span v-else-if="traveler.status === 'knocking_you'" class="traveler-badge is-knock">
                      {{ m.sidebar.travelerKnockingYouBadge }}
                    </span>
                    <span v-else-if="traveler.status === 'outgoing_knock'" class="traveler-badge is-outgoing">
                      {{ m.sidebar.travelerOutgoingKnockBadge }}
                    </span>
                    <span v-else-if="traveler.status === 'in_other_circle'" class="traveler-badge is-other">
                      {{ m.sidebar.travelerInOtherCircleBadge }}
                    </span>
                  </div>
                  <span class="npc-tags">{{ translateRaceInfo(traveler.race || '人類', locale, worldRaces).name }}</span>
                  <p v-if="traveler.appearance_summary" class="npc-bio">{{ traveler.appearance_summary }}</p>
                  <div class="traveler-actions">
                    <template v-if="traveler.status === 'knocking_you' && traveler.invite_id">
                      <button
                        type="button"
                        class="btn-traveler-action is-accept"
                        @click.stop="respondCircleInvite(traveler.invite_id!, true)"
                      >
                        {{ m.sidebar.travelerAcceptBtn }}
                      </button>
                      <button
                        type="button"
                        class="btn-traveler-action is-decline"
                        @click.stop="respondCircleInvite(traveler.invite_id!, false)"
                      >
                        {{ m.sidebar.travelerDeclineBtn }}
                      </button>
                    </template>
                    <button
                      v-else-if="traveler.status === 'outgoing_knock' && traveler.invite_id"
                      type="button"
                      class="btn-traveler-action is-cancel"
                      @click.stop="cancelCircleInvite(traveler.invite_id!)"
                    >
                      {{ m.sidebar.travelerCancelKnockBtn }}
                    </button>
                    <button
                      v-else-if="traveler.status === 'in_your_circle'"
                      type="button"
                      class="btn-traveler-action is-leave"
                      @click.stop="leaveConversationCircle()"
                    >
                      {{ m.sidebar.travelerLeaveCircleBtn }}
                    </button>
                    <button
                      v-else
                      type="button"
                      class="btn-traveler-action is-knock"
                      @click.stop="sendCircleInvite(traveler.character_id)"
                    >
                      {{ m.sidebar.travelerKnockBtn }}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </div>
          <p v-else class="scene-empty-hint">{{ m.sidebar.noTravelersPresentHint }}</p>
        </section>

        <div class="service-version-bar">
          <span>Web <code>{{ frontendVersionLabel }}</code></span>
          <span v-if="goChatVersion">go-chat <code>{{ goChatVersion }}</code></span>
          <span v-if="laravelApiVersion">api <code>{{ laravelApiVersion }}</code></span>
        </div>
      </aside>

      <!-- Center Column: Multi-Character Persistent Tabs & Live Multi-NPC Streaming Chat -->
      <main class="panel chat-stage">
        <div class="character-tabs-bar">
          <div class="character-tabs-scroll" role="tablist" :aria-label="m.sidebar.switchCharacterLabel">
            <template v-for="(tabId, idx) in openTabIds" :key="tabId">
              <div
                :ref="(el) => setTabRef(tabId, el)"
                class="character-tab"
                :class="{ active: tabId === activeSessionKey, streaming: isSessionTurnBusy(sessions[tabId]) }"
                role="tab"
                :aria-selected="tabId === activeSessionKey"
                tabindex="0"
                @click="switchToCharacter(tabId)"
                @auxclick.middle.prevent="handleCloseTab(tabId)"
                @mousedown.middle.prevent
                @keydown="handleTabKeydown($event, idx)"
              >
                <span v-if="idx < 9" class="tab-index-badge" aria-hidden="true">{{ idx + 1 }}</span>
                <span class="tab-name">
                  {{ translateCharacterName(characters.find((c) => c.id === tabId)?.name, locale) }}
                </span>
                <span v-if="isSessionTurnBusy(sessions[tabId])" class="tab-streaming-badge">
                  <span class="tab-pulse-dot" aria-hidden="true"></span>{{ m.chat.tabStreamingBadge }}
                </span>
                <span
                  v-else-if="(sessions[tabId]?.unreadCount ?? 0) > 0 && tabId !== activeSessionKey"
                  class="tab-unread-badge"
                >
                  ● {{ sessions[tabId]!.unreadCount }}
                </span>
                <span
                  v-if="(sessions[tabId]?.draftText ?? '').trim() && tabId !== activeSessionKey"
                  class="tab-draft-badge"
                  :title="m.chat.draftBadgeTitle"
                >✎</span>
                <button
                  v-if="openTabIds.length > 1 && !isSessionTurnBusy(sessions[tabId])"
                  type="button"
                  class="tab-close-btn"
                  :aria-label="m.chat.closeTabAria"
                  @click.stop="handleCloseTab(tabId)"
                >
                  ×
                </button>
              </div>
            </template>
          </div>

          <div class="character-drawer-anchor">
            <button
              type="button"
              class="btn-character-drawer"
              :aria-expanded="characterDrawerOpen"
              @click="toggleCharacterSearchDrawer"
            >
              ＋ {{ m.chat.searchCharactersBtn }} ({{ characters.length }})
              <kbd class="pill-kbd tab-drawer-kbd">Alt+K</kbd>
            </button>
            <div v-if="characterDrawerOpen" class="character-drawer-popover" role="dialog">
              <input
                ref="drawerSearchInputRef"
                v-model="characterSearchQuery"
                type="search"
                class="rpg-input drawer-search-input"
                :placeholder="m.chat.searchCharactersPlaceholder"
                @keydown="handleDrawerSearchKeydown"
                @compositionend="handleCompositionEnd"
              />
              <ul v-if="filteredDrawerCharacters.length" class="drawer-character-list">
                <li v-for="(char, idx) in filteredDrawerCharacters" :key="char.id">
                  <button
                    type="button"
                    class="drawer-character-item"
                    :class="{ active: char.id === activeCharacterId, highlighted: idx === drawerActiveIdx }"
                    @click="switchCharacterByKeyboard(char.id)"
                  >
                    <span class="drawer-char-name">{{ translateCharacterName(char.name, locale) }}</span>
                    <span class="drawer-char-meta">
                      {{ translateRaceInfo(char.visibility_profile.race || '人類', locale, worldRaces).name }}
                      · {{ formatStarTimeShort(char.current_star_time ?? char.starting_star_time ?? DEFAULT_STAR_TIME, locale) }}
                    </span>
                    <span v-if="isSessionTurnBusy(sessions[char.id])" class="tab-streaming-badge">
                      <span class="tab-pulse-dot" aria-hidden="true"></span>
                    </span>
                    <span v-else-if="(sessions[char.id]?.unreadCount ?? 0) > 0" class="tab-unread-badge">
                      ● {{ sessions[char.id]!.unreadCount }}
                    </span>
                  </button>
                </li>
              </ul>
              <p v-else class="drawer-empty">{{ m.chat.noCharactersMatch }}</p>
            </div>
          </div>
        </div>

        <!-- Empty Traveler Stage (when account has 0 characters) -->
        <div v-if="!initializingLobby && !loadingCharacters && !hasActiveCharacter" class="empty-traveler-stage">
          <div class="empty-traveler-card">
            <p class="empty-rune">{{ m.chat.noTravelerStageTitle }}</p>
            <p class="empty-traveler-body">{{ m.chat.noTravelerStageBody }}</p>
            <button type="button" class="btn-create-first-traveler" @click="handleCreateNewTraveler">
              {{ m.chat.createFirstTravelerBtn }}
            </button>
          </div>
        </div>

        <!-- Persistent Multi-Character Chat Panes (LRU DOM retention with v-show) -->
        <CharacterChatPane
          v-else-if="mountedTabIds.length === 0"
          :ref="(el) => setChatPaneRef(activeSessionKey, el)"
          :session="activeSession"
          :active="true"
          :locale="locale"
          :ws-status="wsStatus"
          :adventurer-name="adventurerName"
          :user-sub="user?.sub"
          :user-avatar-url="activeCharacterAvatar"
          :show-original-by-id="showOriginalById"
          :messages-copy="m.chat"
          :get-npc-avatar="getNpcAvatarForSession"
          :get-character-avatar="getCharacterAvatarForSession"
          @load-older="loadOlderMessages"
          @confirm-time="confirmTimeAdvance"
          @toggle-original="toggleOriginalMessage"
          @avatar-broken="markAvatarBroken"
          @inspect-npc="openNpcPortraitFromChat"
          @inspect-character="openCharacterPortraitFromChat"
        />
        <template v-else>
          <CharacterChatPane
            v-for="tabId in mountedTabIds"
            :key="tabId"
            :ref="(el) => setChatPaneRef(tabId, el)"
            :session="getOrCreateSession(tabId)"
            :active="tabId === activeSessionKey"
            :locale="locale"
            :ws-status="wsStatus"
            :adventurer-name="translateCharacterName(characters.find((c) => c.id === tabId)?.name, locale)"
            :user-sub="user?.sub"
            :user-avatar-url="getCharacterAvatarForSession(getOrCreateSession(tabId), tabId)"
            :show-original-by-id="showOriginalById"
            :messages-copy="m.chat"
            :get-npc-avatar="getNpcAvatarForSession"
            :get-character-avatar="getCharacterAvatarForSession"
            @load-older="loadOlderMessages"
            @confirm-time="confirmTimeAdvance"
            @toggle-original="toggleOriginalMessage"
            @avatar-broken="markAvatarBroken"
            @inspect-npc="openNpcPortraitFromChat"
            @inspect-character="openCharacterPortraitFromChat"
          />
        </template>

        <div v-if="pendingMoveConfirm" class="remote-move-confirm-banner" role="dialog" :aria-label="worldMapMsg.travelEstimateHeading">
          <div class="remote-move-confirm-info">
            <strong>🗺️ {{ worldMapMsg.travelEstimateHeading }} · {{ displayLocation(pendingMoveConfirm.locationName) }}</strong>
            <span>
              {{ worldMapMsg.estimatedTimeLabel }}：{{
                pendingMoveConfirm.estimate.duration_label || `~${Math.max(1, Math.round(pendingMoveConfirm.estimate.travel_minutes))}m`
              }}
              （{{ worldMapMsg.modeLabels[pendingMoveConfirm.estimate.effective_mode] || pendingMoveConfirm.estimate.mode_label || worldMapMsg.modeLabels.walk }}）
            </span>
          </div>
          <div class="remote-move-confirm-actions">
            <button type="button" class="btn-secondary" @click="approvePendingRemoteMove">{{ worldMapMsg.confirmMoveBtn }}</button>
            <button type="button" class="staged-clear-all" @click="pendingMoveConfirm = null">{{ worldMapMsg.cancelMoveBtn }}</button>
          </div>
        </div>

        <div v-if="hasPendingScenePatch" class="composer-staged-bar" role="status" aria-live="polite">
          <span class="staged-bar-title">✦ {{ m.chat.stagedBannerTitle }}</span>
          <div class="staged-chips">
            <span v-if="pendingScenePatch.location" class="staged-chip is-location">
              📍 {{ displayLocation(pendingScenePatch.location, pendingScenePatch.locationTranslations ?? null) }}
              <small v-if="pendingScenePatch.locationTravelLabel" class="staged-chip-meta">
                · {{ pendingScenePatch.locationTravelLabel }}
              </small>
              <button type="button" class="staged-chip-remove" aria-label="Remove location" @click="clearStagedField('location')">✕</button>
            </span>
            <span v-if="pendingScenePatch.weather" class="staged-chip is-weather">
              🌦 {{ translateWeather(pendingScenePatch.weather, locale) }}
              <button type="button" class="staged-chip-remove" aria-label="Remove weather" @click="clearStagedField('weather')">✕</button>
            </span>
            <span v-if="pendingScenePatch.customTimeDelta" class="staged-chip is-time">
              ⏳ {{ pendingScenePatch.customTimeDelta.label }}
              <button type="button" class="staged-chip-remove" aria-label="Remove custom time advance" @click="clearStagedField('customTimeDelta')">✕</button>
            </span>
            <span v-else-if="pendingScenePatch.timeAdvanceKey" class="staged-chip is-time">
              ⏳ {{ stagedTimeAdvanceLabel(pendingScenePatch.timeAdvanceKey) }}
              <button type="button" class="staged-chip-remove" aria-label="Remove time advance" @click="clearStagedField('timeAdvanceKey')">✕</button>
            </span>
            <span v-if="pendingScenePatch.timeOfDay" class="staged-chip is-time">
              🕰 {{ translateTimeOfDay(pendingScenePatch.timeOfDay, locale) }}
              <button type="button" class="staged-chip-remove" aria-label="Remove time of day" @click="clearStagedField('timeOfDay')">✕</button>
            </span>
          </div>
          <button type="button" class="staged-clear-all" @click="clearAllStagedScene">
            {{ m.chat.stagedClearBtn }}
          </button>
        </div>

        <div
          v-if="hasActiveCharacter && (activeSession.circle || activeSession.outgoingInvite)"
          class="circle-status-banner"
          :class="activeSession.circle ? 'is-active' : 'is-knocking'"
          role="status"
        >
          <template v-if="activeSession.circle">
            <span class="circle-banner-text">
              💬 {{ m.chat.circleActiveBanner.replace('{names}', activeCircleMemberLabels || '…') }}
            </span>
            <button type="button" class="btn-traveler-action is-leave" @click="leaveConversationCircle">
              {{ m.chat.circleLeaveBtn }}
            </button>
          </template>
          <template v-else-if="activeSession.outgoingInvite">
            <span class="circle-banner-text">
              🔔 {{ m.chat.circleKnockSentBanner.replace('{target}', outgoingKnockTargetLabel) }}
            </span>
            <div class="circle-knock-note-row">
              <input
                v-model="knockNoteDraft"
                type="text"
                class="circle-knock-note-input"
                :placeholder="m.chat.circleKnockNotePlaceholder"
                @keydown.enter.prevent="sendCircleKnockNote"
              />
              <button
                type="button"
                class="btn-traveler-action is-knock"
                :disabled="!knockNoteDraft.trim()"
                @click="sendCircleKnockNote"
              >
                {{ m.chat.circleKnockNoteBtn }}
              </button>
              <button
                type="button"
                class="btn-traveler-action is-cancel"
                @click="cancelCircleInvite(activeSession.outgoingInvite!.id)"
              >
                {{ m.sidebar.travelerCancelKnockBtn }}
              </button>
            </div>
          </template>
        </div>

        <div v-if="gmReceiptNotice" class="gm-receipt-banner" role="status" aria-live="polite">
          ✧ {{ gmReceiptNotice }}
        </div>

        <section class="composer-shell">
          <!-- Collapsible Scene & Time Drawer (replaces right sidebar) -->
          <div v-if="sceneDrawerOpen" class="scene-drawer" role="region" :aria-label="m.chat.sceneDrawerBtn">
            <div class="scene-drawer-head">
              <strong>🧭 {{ m.chat.sceneDrawerBtn }}</strong>
              <span v-if="scene.atmosphere && !isScenePending" class="scene-drawer-atmosphere">
                {{ m.chat.atmospherePrefix }}{{ translateAtmosphere(scene.atmosphere, locale) }}
              </span>
              <button type="button" class="scene-drawer-close" :aria-label="m.modal.closeAria" @click="sceneDrawerOpen = false">✕</button>
            </div>
            <div class="scene-drawer-grid">
              <div class="scene-drawer-group">
                <span class="scene-drawer-label">{{ m.director.weatherHeading }}</span>
                <div class="scene-chip-row">
                  <button
                    v-for="w in WEATHERS"
                    :key="w"
                    type="button"
                    class="director-btn"
                    :class="{ active: scene.weather === w && !pendingScenePatch.weather, 'is-staged': pendingScenePatch.weather === w }"
                    :disabled="!hasActiveCharacter || !activeSession.sceneLoaded || wsStatus !== 'connected' || isTurnBusy"
                    @click="stageWeather(w)"
                  >
                    {{ translateWeather(w, locale) }}
                  </button>
                </div>
              </div>
              <div class="scene-drawer-group">
                <span class="scene-drawer-label">{{ m.director.calendarHeading }} & {{ m.director.timeOfDayHeading }}</span>
                <div class="scene-chip-row">
                  <button type="button" class="director-btn" :class="{ 'is-staged': pendingScenePatch.timeAdvanceKey === 'plus1h' }" :disabled="!hasActiveCharacter || !activeSession.sceneLoaded || wsStatus !== 'connected' || isTurnBusy" @click="stageTimeAdvance('plus1h')">
                    {{ m.director.plusOneHour }}
                  </button>
                  <button type="button" class="director-btn" :class="{ 'is-staged': pendingScenePatch.timeAdvanceKey === 'nextMorning' }" :disabled="!hasActiveCharacter || !activeSession.sceneLoaded || wsStatus !== 'connected' || isTurnBusy" @click="stageTimeAdvance('nextMorning')">
                    {{ m.director.nextMorning }}
                  </button>
                  <button type="button" class="director-btn" :class="{ 'is-staged': pendingScenePatch.timeAdvanceKey === 'plus1d' }" :disabled="!hasActiveCharacter || !activeSession.sceneLoaded || wsStatus !== 'connected' || isTurnBusy" @click="stageTimeAdvance('plus1d')">
                    {{ m.director.plusOneDay }}
                  </button>
                  <button type="button" class="director-btn" :class="{ 'is-staged': pendingScenePatch.timeAdvanceKey === 'plus1m' }" :disabled="!hasActiveCharacter || !activeSession.sceneLoaded || wsStatus !== 'connected' || isTurnBusy" @click="stageTimeAdvance('plus1m')">
                    {{ m.director.plusOneMonth }}
                  </button>
                  <button type="button" class="director-btn" :class="{ 'is-staged': pendingScenePatch.timeAdvanceKey === 'plus3m' }" :disabled="!hasActiveCharacter || !activeSession.sceneLoaded || wsStatus !== 'connected' || isTurnBusy" @click="stageTimeAdvance('plus3m')">
                    {{ m.director.plusThreeMonths }}
                  </button>
                </div>
                <div class="scene-chip-row" style="margin-top: 0.35rem;">
                  <button
                    v-for="t in TIMES"
                    :key="t"
                    type="button"
                    class="director-btn"
                    :class="{ active: scene.time_of_day === t && !pendingScenePatch.timeOfDay, 'is-staged': pendingScenePatch.timeOfDay === t }"
                    :disabled="!hasActiveCharacter || !activeSession.sceneLoaded || wsStatus !== 'connected' || isTurnBusy"
                    @click="stageTimeOfDay(t)"
                  >
                    {{ translateTimeOfDay(t, locale) }}
                  </button>
                </div>
                <form class="scene-inline-form" @submit.prevent="applyCustomTimeInput">
                  <input
                    v-model="customTimeInput"
                    type="text"
                    class="rpg-input scene-inline-input"
                    :placeholder="m.chat.customTimePlaceholder"
                  />
                  <button type="submit" class="btn-secondary" :disabled="!hasActiveCharacter || !activeSession.sceneLoaded || wsStatus !== 'connected' || !parseCustomTimeDelta(customTimeInput, locale) || isTurnBusy">
                    {{ m.chat.customTimeApplyBtn }}
                  </button>
                </form>
              </div>
              <div class="scene-drawer-group">
                <label class="field-label">
                  <span class="scene-drawer-label">{{ m.director.switchCalendarLabel }}</span>
                  <select v-model="selectedCalendarId" class="rpg-select">
                    <option v-for="cal in calendars" :key="cal.id" :value="cal.id">
                      {{ formatCalendarOptionLabel(cal, activeStarTime.year, locale) }}
                    </option>
                  </select>
                </label>
                <form class="scene-inline-form scene-location-form" style="margin-top: 0.45rem;" @submit.prevent="applyCustomLocation">
                  <label for="custom-location" class="visually-hidden">{{ m.director.customLocationHeading }}</label>
                  <input
                    id="custom-location"
                    v-model="customLocation"
                    type="text"
                    class="rpg-input scene-inline-input"
                    :placeholder="m.director.customLocationPlaceholder"
                  />
                  <button type="submit" class="btn-secondary" :disabled="!hasActiveCharacter || !activeSession.sceneLoaded || wsStatus !== 'connected' || !customLocation.trim() || isTurnBusy">
                    {{ m.director.switchLocationBtn }}
                  </button>
                  <textarea
                    v-model="customLocationDesc"
                    rows="2"
                    class="rpg-input scene-location-desc-input"
                    :placeholder="worldMapMsg.sceneDescPlaceholder"
                  />
                </form>
              </div>
            </div>
          </div>

          <!-- Writing Guide Parchment Panel (?) -->
          <div v-if="writingGuideOpen" class="writing-guide-panel" role="dialog" :aria-label="m.chat.writingGuideTitle">
            <div class="scene-drawer-head">
              <strong>{{ m.chat.writingGuideTitle }}</strong>
              <button type="button" class="scene-drawer-close" :aria-label="m.modal.closeAria" @click="writingGuideOpen = false">✕</button>
            </div>
            <p class="writing-guide-intro">{{ m.chat.writingGuideIntro }}</p>
            <p class="writing-guide-shortcuts-hint">{{ m.chat.tabShortcutsHint }}</p>
            <div class="writing-guide-cols">
              <div class="writing-guide-commands">
                <h3 class="writing-guide-sub">{{ m.chat.writingGuideCommandsTitle }}</h3>
                <ul class="writing-guide-list">
                  <li v-for="cmd in filterSlashCommands('', m.chat)" :key="cmd.name" class="writing-guide-item">
                    <code>{{ cmd.syntax }}</code>
                    <span>{{ cmd.description }}</span>
                    <em class="writing-guide-sample">{{ cmd.example }}</em>
                  </li>
                </ul>
              </div>
              <div class="writing-guide-example-box">
                <h3 class="writing-guide-sub">{{ m.chat.writingGuideExampleTitle }}</h3>
                <pre class="writing-guide-pre">{{ m.chat.writingGuideExampleText }}</pre>
                <button type="button" class="btn-fill-example" @click="fillWritingExample">
                  ✦ {{ m.chat.writingGuideFillBtn }}
                </button>
              </div>
            </div>
            <div class="writing-guide-footer">
              <label for="writing-guide-dismiss-checkbox" class="writing-guide-dismiss-label">
                <input
                  id="writing-guide-dismiss-checkbox"
                  v-model="writingGuideDismissed"
                  type="checkbox"
                  class="writing-guide-dismiss-checkbox"
                />
                <span>{{ m.chat.writingGuideDismissReminder }}</span>
              </label>
            </div>
          </div>

          <!-- Composer Top Bar: Perspective Pills + Scene/Guide Triggers + Toggles -->
          <div class="composer-toolbar">
            <div class="perspective-pills" role="group" :aria-label="m.chat.perspectiveHeading">
              <button
                v-for="opt in perspectiveOptions"
                :key="opt.key"
                type="button"
                class="perspective-pill"
                :class="{ active: composerPerspective === opt.key, [`kind-${opt.kind}`]: true, 'is-creature': opt.canSpeak === false }"
                :disabled="isTurnBusy"
                @click="handleSelectPerspective(opt)"
              >
                <span>{{ opt.label }}</span>
                <span v-if="opt.canSpeak === false" class="pill-action-hint">*{{ m.chat.perspectiveAction }}*</span>
                <kbd class="pill-kbd">{{ opt.hotkeyLabel }}</kbd>
              </button>
            </div>
            <div class="composer-toolbar-actions">
              <div class="creation-btn-pair">
                <button
                  type="button"
                  class="composer-tool-btn btn-create-npc"
                  :disabled="!hasActiveCharacter || isTurnBusy"
                  @click="openManualNpcModal"
                >
                  {{ cm.toolbarNewNpcBtn }}
                </button>
                <button
                  type="button"
                  class="composer-tool-btn btn-create-help"
                  :aria-label="cm.toolbarHelpAriaNpc"
                  :aria-expanded="toolbarHelpOpen === 'npc'"
                  @click="toolbarHelpOpen = toolbarHelpOpen === 'npc' ? null : 'npc'"
                >
                  ?
                </button>
              </div>
              <div class="creation-btn-pair">
                <button
                  type="button"
                  class="composer-tool-btn btn-create-scene"
                  :disabled="!hasActiveCharacter || isTurnBusy"
                  @click="openManualSceneModal"
                >
                  {{ cm.toolbarNewSceneBtn }}
                </button>
                <button
                  type="button"
                  class="composer-tool-btn btn-create-help"
                  :aria-label="cm.toolbarHelpAriaScene"
                  :aria-expanded="toolbarHelpOpen === 'scene'"
                  @click="toolbarHelpOpen = toolbarHelpOpen === 'scene' ? null : 'scene'"
                >
                  ?
                </button>
              </div>
              <button
                type="button"
                class="composer-tool-btn btn-scene-drawer"
                :class="{ active: sceneDrawerOpen || hasPendingScenePatch }"
                :aria-expanded="sceneDrawerOpen"
                @click="sceneDrawerOpen = !sceneDrawerOpen; writingGuideOpen = false"
              >
                🧭 {{ m.chat.sceneDrawerBtn }}
              </button>
              <button
                type="button"
                class="composer-tool-btn btn-silent-toggle"
                :class="{ active: silentMode }"
                :aria-pressed="silentMode"
                @click="silentMode = !silentMode"
              >
                {{ silentMode ? `☾ ${m.chat.silentModeLabel}` : `✦ ${m.chat.autoReplyLabel}` }}
              </button>
              <button
                type="button"
                class="composer-tool-btn btn-enter-toggle"
                :aria-pressed="!enterToSend"
                @click="enterToSend = !enterToSend"
              >
                {{ enterToSend ? m.chat.enterSendLabel : m.chat.enterNewlineLabel }}
              </button>
              <button
                type="button"
                class="composer-tool-btn btn-writing-guide"
                :class="{ active: writingGuideOpen, 'is-highlighted': !writingGuideDismissed && !writingGuideOpen }"
                :aria-expanded="writingGuideOpen"
                :aria-label="m.chat.writingGuideBtn"
                :title="m.chat.writingGuideBtn"
                @click="writingGuideOpen = !writingGuideOpen; sceneDrawerOpen = false"
              >
                ?
              </button>
            </div>
          </div>

          <!-- Creation Button Help Popover -->
          <div v-if="toolbarHelpOpen" class="composer-help-popover" role="region">
            <div class="help-popover-head">
              <strong>{{ toolbarHelpOpen === 'npc' ? cm.toolbarHelpNpcTitle : cm.toolbarHelpSceneTitle }}</strong>
              <button type="button" class="help-popover-close" :aria-label="cm.closeBtn" @click="toolbarHelpOpen = null">✕</button>
            </div>
            <p>{{ toolbarHelpOpen === 'npc' ? cm.toolbarHelpNpcBody : cm.toolbarHelpSceneBody }}</p>
            <p class="help-popover-kb">{{ cm.keyboardHint }}</p>
          </div>

          <!-- Live Paragraph Attribution Strip -->
          <div v-if="parsedDraft.previewItems.length > 0" class="composer-preview-strip" aria-live="polite">
            <span
              v-for="seg in parsedDraft.previewItems"
              :key="`${seg.lineNumber}-${seg.kind}`"
              class="preview-badge"
              :class="`kind-${seg.kind}`"
            >
              <strong>{{ seg.displayLabel }}</strong>
              <span class="preview-snippet">{{ seg.content.length > 22 ? seg.content.slice(0, 22) + '…' : seg.content }}</span>
            </span>
          </div>

          <!-- @ / / Two-Tier Live Autocomplete Popover -->
          <div
            v-if="activeTrigger.mode !== 'none' && currentAutocompleteCount > 0"
            class="composer-autocomplete"
            role="listbox"
          >
            <template v-if="activeTrigger.mode === 'at'">
              <button
                v-for="(item, idx) in atMentionItems"
                :key="item.id"
                type="button"
                role="option"
                class="autocomplete-item"
                :class="{ active: idx === autocompleteActiveIdx, 'is-departed': item.sceneTier === 'departed' }"
                :aria-selected="idx === autocompleteActiveIdx"
                @mousedown.prevent="selectAtMention(item)"
              >
                <span class="autocomplete-name">@{{ item.name }}</span>
                <span class="autocomplete-meta">
                  <span v-if="item.sceneTier === 'departed'" class="autocomplete-tier is-departed">{{ m.sidebar.departedBadge }}</span>
                  <span v-else-if="item.sceneTier === 'nearby'" class="autocomplete-tier is-nearby">{{ m.sidebar.nearbyBadge }}</span>
                  {{ item.raceLabel }}
                  <span v-if="item.appearanceHint" class="autocomplete-appearance">· {{ item.appearanceHint }}</span>
                </span>
              </button>
            </template>
            <template v-else-if="activeTrigger.mode === 'slash'">
              <button
                v-for="(cmd, idx) in slashCommandItems"
                :key="cmd.name"
                type="button"
                role="option"
                class="autocomplete-item"
                :class="{ active: idx === autocompleteActiveIdx }"
                :aria-selected="idx === autocompleteActiveIdx"
                @mousedown.prevent="selectSlashCommand(cmd.name, cmd.hasSubmenu)"
              >
                <span class="autocomplete-name"><code>{{ cmd.command }}</code></span>
                <span class="autocomplete-meta">{{ cmd.description }}</span>
              </button>
            </template>
            <template v-else-if="activeTrigger.mode === 'slash-sub'">
              <button
                v-for="(opt, idx) in slashSubOptions"
                :key="opt.id"
                type="button"
                role="option"
                class="autocomplete-item"
                :class="{ active: idx === autocompleteActiveIdx }"
                :aria-selected="idx === autocompleteActiveIdx"
                @mousedown.prevent="selectSlashSubOption(opt)"
              >
                <span class="autocomplete-name">{{ opt.badge ? `${opt.badge} ` : '' }}{{ opt.label }}</span>
              </button>
            </template>
          </div>

          <form ref="chatFormRef" class="composer" @submit.prevent="sendChatMessage">
            <label for="rpg-chat-input" class="visually-hidden">{{ m.chat.inputLabel }}</label>
            <textarea
              id="rpg-chat-input"
              ref="textareaRef"
              v-model="draftMessage"
              rows="2"
              class="composer-input"
              :disabled="!hasActiveCharacter || !activeSession.sceneLoaded"
              :placeholder="activePerspectiveOption?.canSpeak === false ? m.chat.creatureActionPlaceholder.replace('{name}', activePerspectiveOption.label) : (enterToSend ? m.chat.inputPlaceholder : m.chat.inputPlaceholderNewline)"
              @compositionend="handleCompositionEnd"
              @input="syncCaretFromTextarea"
              @click="syncCaretFromTextarea"
              @keyup="syncCaretFromTextarea"
              @keydown="handleTextareaKeydown"
            ></textarea>
            <button
              type="submit"
              class="btn-send"
              :disabled="!hasActiveCharacter || !activeSession.sceneLoaded || wsStatus !== 'connected' || (!(parsedDraft.hasStorySegments || parsedDraft.hasGmDirectives) && !hasPendingScenePatch) || isTurnBusy"
            >
              <template v-if="isTurnBusy">
                <svg class="btn-send-spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity="0.3" stroke-width="2.2" />
                  <path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
                </svg>
                <span>{{ m.chat.turnBusyBtn }}</span>
              </template>
              <template v-else>{{ m.chat.sendBtn }}</template>
            </button>
          </form>
          <p v-if="isTurnBusy" class="composer-busy-hint" role="status">{{ m.chat.turnBusyHint }}</p>
        </section>
        <div v-if="isDebugMode && lastHotPathStats" class="debug-hotpath-strip">
          <span>[debug] engine: {{ lastHotPathStats.engine }}</span>
          <span>primary: {{ lastHotPathStats.primaryEngine }}</span>
          <span>cache_hit: {{ lastHotPathStats.cacheHit }}</span>
          <span>failover: {{ lastHotPathStats.failoverUsed }}</span>
          <span>{{ lastHotPathStats.ms }}ms ({{ lastHotPathStats.count }})</span>
        </div>
      </main>
    </div>
    <CharacterCardModal
      :open="cardModalOpen"
      :mode="cardModalMode"
      :character="activeCharacter"
      :saving="savingCharacter"
      :resolving-suspected="resolvingSuspected"
      :resolving-suspected-target="resolvingSuspectedTarget"
      :suspected-error="characterError"
      :world-races="worldRaces"
      :world-locations="worldLocations"
      :previewing="previewingCharacter"
      :preview-error="advancedPreviewError"
      :preview-result="advancedPreview"
      @close="cardModalOpen = false"
      @preview="handlePreviewCard"
      @reset-preview="handleResetPreview"
      @create="handleCreateCard"
      @resolve-suspected="handleResolveSuspected"
    />

    <ParchmentWorldMapModal
      :open="worldMapOpen"
      :locale="locale"
      :locations="worldMapLocations"
      :regions="worldMapRegions"
      :loading="loadingWorldMap"
      :current-location-id="scene.location_id"
      :current-location-name="scene.location"
      :current-x="currentPosX"
      :current-y="currentPosY"
      :current-z="currentPosZ"
      :estimate-fn="estimateMapTravel"
      @close="worldMapOpen = false"
      @confirm-move="confirmMapMove"
      @confirm-custom-move="confirmCustomMapMove"
    />

    <NpcCreationModal
      :open="manualNpcModalOpen || promptActiveStepKind === 'npc'"
      :mode="promptActiveStepKind === 'npc' ? 'prompt' : 'manual'"
      :draft="promptActiveStepKind === 'npc' ? promptCurrentNpcDraft : null"
      :step-index="promptActiveStepKind === 'npc' ? promptNpcStepIdx + 1 : 1"
      :total-steps="promptActiveStepKind === 'npc' ? promptTotalSteps : 1"
      :next-scene-name="promptSceneDraft?.location_name || ''"
      :world-races="worldRaces"
      :existing-npcs="manualExistingNpcOptions"
      :world-id="activeWorldId"
      :room-id="currentRoomId"
      :character-id="activeCharacterId"
      :star-timestamp="sessionStarTimestamp(activeSession)"
      :locale="locale"
      :api-base-url="chatHttpBase"
      :token="user?.idToken || null"
      :busy="isTurnBusy"
      @close="manualNpcModalOpen = false"
      @created="handleManualNpcCreated"
      @submit-prompt="submitPromptNpcAction"
    />

    <SceneCreationModal
      :open="manualSceneModalOpen || promptActiveStepKind === 'scene'"
      :mode="promptActiveStepKind === 'scene' ? 'prompt' : 'manual'"
      :draft="promptActiveStepKind === 'scene' ? promptSceneDraft : null"
      :step-index="promptActiveStepKind === 'scene' ? promptTotalSteps : 1"
      :total-steps="promptActiveStepKind === 'scene' ? promptTotalSteps : 1"
      :existing-locations="manualExistingLocationOptions"
      :world-id="activeWorldId"
      :room-id="currentRoomId"
      :character-id="activeCharacterId"
      :star-timestamp="sessionStarTimestamp(activeSession)"
      :locale="locale"
      :api-base-url="chatHttpBase"
      :token="user?.idToken || null"
      :busy="isTurnBusy"
      @close="manualSceneModalOpen = false"
      @created="handleManualSceneCreated"
      @submit-prompt="submitPromptSceneAction"
    />

    <NpcDetailModal
      :open="Boolean(inspectedNpcDetailId)"
      :npc-id="inspectedNpcDetailId || ''"
      :world-id="activeWorldId"
      :room-id="currentRoomId"
      :character-id="activeCharacterId"
      :star-timestamp="sessionStarTimestamp(activeSession)"
      :world-races="worldRaces"
      :initial-npc="inspectedNpcSeed"
      :locale="locale"
      :api-base-url="chatHttpBase"
      :token="user?.idToken || null"
      :live-avatar-url="inspectedNpcLiveAvatarUrl"
      @close="inspectedNpcDetailId = null"
      @updated="handleNpcDetailUpdated"
    />

    <SceneDetailModal
      :open="Boolean(inspectedLocationDetailId)"
      :location-id="inspectedLocationDetailId || ''"
      :world-id="activeWorldId"
      :room-id="currentRoomId"
      :character-id="activeCharacterId"
      :star-timestamp="sessionStarTimestamp(activeSession)"
      :initial-scene="scene"
      :locale="locale"
      :api-base-url="chatHttpBase"
      :token="user?.idToken || null"
      @close="inspectedLocationDetailId = null"
      @updated="handleSceneDetailUpdated"
    />

    <!-- Full-Body NPC Portrait Lightbox (Click avatar to expand full vertical portrait) -->
    <div
      v-if="inspectedPortrait"
      class="portrait-lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      :aria-label="inspectedPortrait.name"
      @click.self="closeNpcPortraitLightbox"
    >
      <div class="portrait-lightbox-card">
        <button
          type="button"
          class="portrait-lightbox-close"
          :aria-label="locale.startsWith('zh') ? '關閉全身立繪' : 'Close full-body portrait'"
          @click="closeNpcPortraitLightbox"
        >
          ✕
        </button>
        <div class="portrait-lightbox-stage">
          <img
            :src="inspectedPortrait.selectedUrl"
            :alt="inspectedPortrait.name"
            class="portrait-lightbox-img"
          />
        </div>
        <div class="portrait-lightbox-meta">
          <div class="portrait-lightbox-title-row">
            <strong>{{ inspectedPortrait.name }}</strong>
            <span v-if="inspectedPortrait.race" class="portrait-lightbox-race">{{ inspectedPortrait.race }}</span>
          </div>
          <p v-if="inspectedPortrait.bio" class="portrait-lightbox-bio">{{ inspectedPortrait.bio }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.story-shell {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(circle at 18% 12%, rgba(224, 122, 61, 0.14), transparent 42%),
    radial-gradient(circle at 82% 8%, rgba(76, 201, 240, 0.12), transparent 40%),
    linear-gradient(180deg, #0f0c14 0%, #0a080d 100%);
  transition: background 0.6s ease;
}

.story-shell.weather-chilly {
  background:
    radial-gradient(circle at 20% 10%, rgba(76, 201, 240, 0.18), transparent 45%),
    radial-gradient(circle at 82% 14%, rgba(120, 150, 220, 0.14), transparent 42%),
    linear-gradient(180deg, #0b101a 0%, #090a12 100%);
}

.story-shell.weather-storm {
  background:
    radial-gradient(circle at 50% 0%, rgba(114, 137, 218, 0.22), transparent 48%),
    linear-gradient(180deg, #090b14 0%, #07070c 100%);
}

.top-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem 1.25rem;
  padding: 0.85rem 1.4rem;
  background: rgba(16, 13, 22, 0.9);
  border-bottom: 1px solid var(--border-gold);
  backdrop-filter: blur(12px);
}

.brand-group {
  display: flex;
  align-items: center;
  gap: 0.7rem;
}

.brand-logo {
  width: 2.2rem;
  height: 2.2rem;
  flex-shrink: 0;
  filter: drop-shadow(0 2px 8px rgba(214, 168, 86, 0.35));
}

.brand-title {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-family: var(--font-display);
  font-size: 1.15rem;
  letter-spacing: 0.08em;
  color: var(--accent-gold);
}

.brand-version {
  font-family: var(--font-sans, sans-serif);
  font-size: 0.68rem;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: rgba(236, 224, 200, 0.72);
  padding: 0.1rem 0.42rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: rgba(214, 168, 86, 0.08);
  font-variant-numeric: tabular-nums;
}

.brand-sub {
  margin: 0;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.scene-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.scene-chip {
  padding: 0.3rem 0.72rem;
  border-radius: 999px;
  font-size: 0.8rem;
  background: rgba(214, 168, 86, 0.1);
  border: 1px solid rgba(214, 168, 86, 0.26);
}

.ws-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.3rem 0.75rem;
  border-radius: 999px;
  font-size: 0.78rem;
  border: 1px solid rgba(255, 255, 255, 0.14);
}

.ws-dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: var(--accent-gold);
}

.ws-pill.connected {
  color: #9bf0c5;
  border-color: rgba(82, 209, 149, 0.4);
  background: rgba(82, 209, 149, 0.1);
}

.ws-pill.connected .ws-dot {
  background: var(--accent-emerald);
  box-shadow: 0 0 8px var(--accent-emerald);
}

.ws-pill.disconnected .ws-dot {
  background: #ef6f6c;
}

.adventurer-bar {
  display: flex;
  align-items: center;
  gap: 0.7rem;
}

.google-account-pill {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.user-avatar {
  width: 2.1rem;
  height: 2.1rem;
  border-radius: 50%;
  border: 1.5px solid rgba(214, 168, 86, 0.55);
  object-fit: cover;
}

.user-meta {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}

.user-name {
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text-primary, #f4ead6);
}

.user-email {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.btn-logout {
  padding: 0.38rem 0.8rem;
  border-radius: 0.5rem;
  border: 1px solid rgba(240, 120, 120, 0.38);
  background: rgba(180, 50, 50, 0.18);
  color: #ffcccc;
  font-size: 0.8rem;
  cursor: pointer;
}

.btn-logout:hover {
  background: rgba(180, 50, 50, 0.32);
}

.locale-select {
  padding: 0.34rem 0.65rem;
  border-radius: 999px;
  border: 1px solid var(--border-gold);
  background: rgba(16, 13, 22, 0.85);
  color: var(--text-parchment);
  font-size: 0.78rem;
  cursor: pointer;
}

.btn-toggle-original {
  margin-left: auto;
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.38);
  background: rgba(214, 168, 86, 0.1);
  color: var(--accent-gold);
  font-size: 0.7rem;
  cursor: pointer;
}

.btn-toggle-original:hover {
  background: rgba(214, 168, 86, 0.22);
}

.workspace-grid {
  flex: 1;
  display: grid;
  grid-template-columns: 19rem minmax(0, 1fr);
  gap: 1rem;
  padding: 1rem 1.25rem;
  min-height: 0;
}

.panel {
  border-radius: 1rem;
  background: var(--bg-surface);
  border: 1px solid var(--border-gold);
  box-shadow: inset 0 1px 0 rgba(240, 201, 122, 0.12);
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.left-panel {
  padding: 1rem;
  gap: 1.15rem;
  overflow-y: auto;
  max-height: calc(100dvh - 6.2rem);
}

.panel-heading {
  margin: 0 0 0.65rem;
  font-family: var(--font-serif);
  font-size: 0.92rem;
  color: var(--accent-gold);
  letter-spacing: 0.05em;
}

.select-grid {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.field-label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.78rem;
  color: var(--text-muted);
}

.rpg-select,
.rpg-input {
  width: 100%;
  padding: 0.5rem 0.65rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(214, 168, 86, 0.3);
  background: rgba(12, 10, 17, 0.88);
  font-size: 0.84rem;
}

.room-list,
.npc-list {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.room-btn {
  text-align: left;
  padding: 0.65rem 0.75rem;
  border-radius: 0.65rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.03);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  transition: border-color 0.2s, background 0.2s;
}

.room-btn.active,
.room-btn:hover {
  border-color: var(--border-gold-strong);
  background: rgba(214, 168, 86, 0.12);
}

.room-name {
  font-size: 0.86rem;
  font-weight: 600;
}

.room-desc {
  font-size: 0.74rem;
  color: var(--text-muted);
}

.npc-card {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  padding: 0.65rem;
  border-radius: 0.75rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(13, 10, 18, 0.7);
  transition: border-color 0.25s, box-shadow 0.25s;
}

.npc-main-row {
  display: flex;
  gap: 0.7rem;
}

.panel-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.55rem;
}

.panel-head-row .panel-heading {
  margin: 0;
}

.btn-mini-action,
.btn-edit-card {
  padding: 0.26rem 0.6rem;
  border-radius: 0.48rem;
  border: 1px solid var(--border-gold);
  background: rgba(214, 168, 86, 0.14);
  color: var(--text-parchment);
  font-size: 0.74rem;
  cursor: pointer;
}

.btn-mini-action:hover,
.btn-edit-card:hover {
  border-color: var(--accent-gold);
  background: rgba(214, 168, 86, 0.24);
}

.character-switcher {
  margin-bottom: 0.6rem;
}

.identity-preview-card {
  padding: 0.75rem;
  border-radius: 0.75rem;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: rgba(12, 10, 17, 0.78);
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.preview-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
}

.identity-header-main {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
  min-width: 0;
}

.identity-portrait-btn,
.identity-portrait-placeholder {
  width: 3.3rem;
  height: 4.4rem;
  border-radius: 0.6rem;
  flex-shrink: 0;
  overflow: hidden;
  border: 1px solid var(--border-gold);
  padding: 0;
}

.identity-portrait-btn {
  background: transparent;
  cursor: pointer;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}

.identity-portrait-btn:hover {
  transform: scale(1.04);
  box-shadow: 0 0 0 2px rgba(214, 168, 86, 0.58);
}

.identity-portrait-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 14%;
  display: block;
}

.identity-portrait-placeholder {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(
    120deg,
    rgba(42, 34, 24, 0.9) 25%,
    rgba(196, 152, 74, 0.24) 50%,
    rgba(42, 34, 24, 0.9) 75%
  );
  background-size: 200% 100%;
  animation: parchmentShimmer 2.4s ease-in-out infinite;
  color: rgba(246, 224, 175, 0.78);
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 1.2rem;
}

@keyframes parchmentShimmer {
  0% {
    background-position: 100% 0;
  }
  100% {
    background-position: -100% 0;
  }
}

.preview-name {
  display: block;
  font-size: 0.9rem;
  color: var(--text-parchment);
}

.preview-sub {
  display: block;
  font-size: 0.74rem;
  color: var(--accent-gold);
}

.preview-zone {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding-top: 0.45rem;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.zone-label {
  font-size: 0.72rem;
  font-weight: 700;
}

.zone-label.is-public {
  color: var(--accent-arcane);
}

.zone-label.is-private {
  color: var(--accent-gold);
}

.zone-note,
.zone-empty,
.zone-backstory {
  margin: 0;
  font-size: 0.74rem;
  color: var(--text-muted);
  line-height: 1.4;
}

.zone-backstory {
  font-style: italic;
  color: #dcd1be;
}

.mini-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}

.mini-tag {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.14rem 0.45rem;
  border-radius: 999px;
  font-size: 0.7rem;
  background: rgba(214, 168, 86, 0.13);
  border: 1px solid rgba(214, 168, 86, 0.32);
  color: #f3e6ca;
}

.mini-tag em {
  font-style: normal;
  color: var(--accent-gold);
  font-weight: 600;
}

.mini-tag.is-public {
  background: rgba(76, 201, 240, 0.12);
  border-color: rgba(76, 201, 240, 0.36);
  color: #cdeeff;
}

.mini-tag.is-suspected {
  background: rgba(130, 134, 148, 0.16);
  border: 1px dashed rgba(168, 174, 190, 0.5);
  color: #b5bac9;
}

.mini-tag.is-suspected em {
  color: #a3a8b8;
}

.mini-tag.is-historical {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.14);
  color: #888494;
  text-decoration: line-through;
}

.mini-tag sup {
  font-size: 0.62rem;
  opacity: 0.85;
}

.zone-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
}

.pending-suspected-badge {
  padding: 0.08rem 0.45rem;
  border-radius: 999px;
  border: 1px dashed rgba(214, 168, 86, 0.45);
  background: rgba(214, 168, 86, 0.1);
  color: #f0d7a2;
  font-size: 0.66rem;
  font-weight: 600;
  white-space: nowrap;
}

.mini-tag.is-interactive {
  cursor: pointer;
  font-family: inherit;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.mini-tag.is-interactive:hover {
  border-color: rgba(214, 168, 86, 0.68);
  background: rgba(154, 159, 174, 0.24);
}

.mini-tag.is-removable.is-interactive:hover {
  border-color: rgba(214, 168, 86, 0.55);
  background: rgba(214, 168, 86, 0.14);
}

.suspected-quick-popover {
  margin-top: 0.35rem;
  padding: 0.6rem 0.68rem;
  border-radius: 0.6rem;
  border: 1px solid rgba(214, 168, 86, 0.48);
  background: rgba(18, 14, 26, 0.96);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.48);
  display: flex;
  flex-direction: column;
  gap: 0.38rem;
}

.suspected-quick-title {
  font-size: 0.76rem;
  font-weight: 700;
  color: var(--accent-gold);
}

.suspected-quick-hint {
  margin: 0;
  font-size: 0.7rem;
  line-height: 1.4;
  color: var(--text-muted);
}

.suspected-quick-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.15rem;
}

.btn-quick-keep,
.btn-quick-delete,
.btn-quick-confirm-delete,
.btn-quick-cancel {
  flex: 1 1 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  padding: 0.28rem 0.5rem;
  border-radius: 0.45rem;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.15s ease, background 0.15s ease;
}

.btn-quick-keep {
  border: 1px solid rgba(52, 211, 153, 0.5);
  background: rgba(16, 185, 129, 0.18);
  color: #a7f3d0;
}

.btn-quick-delete {
  border: 1px solid rgba(248, 113, 113, 0.46);
  background: rgba(239, 68, 68, 0.15);
  color: #fecaca;
}

.btn-quick-confirm-delete {
  border: 1px solid rgba(248, 113, 113, 0.85);
  background: rgba(220, 38, 38, 0.85);
  color: #ffffff;
}

.btn-quick-cancel {
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.06);
  color: #e2e8f0;
}

.mini-tag.is-interactive:disabled,
.btn-quick-keep:disabled,
.btn-quick-delete:disabled,
.btn-quick-confirm-delete:disabled,
.btn-quick-cancel:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.btn-quick-keep.is-loading:disabled,
.btn-quick-confirm-delete.is-loading:disabled {
  opacity: 0.85;
  cursor: wait;
}

.suspected-quick-spinner {
  width: 0.7rem;
  height: 0.7rem;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  display: inline-block;
  flex-shrink: 0;
  animation: suspected-quick-spin 0.7s linear infinite;
}

@keyframes suspected-quick-spin {
  to {
    transform: rotate(360deg);
  }
}

.card-toast {
  margin: 0;
  padding: 0.38rem 0.55rem;
  border-radius: 0.45rem;
  background: rgba(82, 209, 149, 0.14);
  border: 1px solid rgba(82, 209, 149, 0.4);
  color: #9bf0c5;
  font-size: 0.72rem;
  line-height: 1.35;
}

.npc-personality {
  display: block;
  font-size: 0.68rem;
  color: #9bb8d3;
  margin-top: 0.1rem;
}

.mini-more {
  font-size: 0.7rem;
  color: var(--text-muted);
  align-self: center;
}

.sync-hint {
  margin: 0;
  font-size: 0.72rem;
  color: #f0ad4e;
}

.npc-card.speaking {
  border-color: var(--accent-arcane);
  box-shadow: 0 0 18px rgba(76, 201, 240, 0.28);
}

.npc-avatar-btn {
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  flex-shrink: 0;
  border-radius: 0.65rem;
  line-height: 0;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}

.npc-avatar-btn:hover {
  transform: scale(1.05);
  box-shadow: 0 0 0 2px rgba(214, 168, 86, 0.58);
}

.npc-avatar {
  width: 3.2rem;
  height: 3.2rem;
  border-radius: 0.65rem;
  object-fit: cover;
  object-position: center 14%;
  border: 1px solid var(--border-gold);
  flex-shrink: 0;
  display: block;
}

.traveler-card {
  cursor: pointer;
}

.traveler-card.is-in-circle {
  border-color: rgba(94, 212, 198, 0.52);
  background: rgba(20, 42, 46, 0.55);
}

.traveler-card.is-knocking {
  border-color: rgba(240, 201, 122, 0.65);
  box-shadow: 0 0 0 1px rgba(240, 201, 122, 0.24);
}

.traveler-portrait-slot {
  position: relative;
  flex-shrink: 0;
}

.traveler-avatar-btn {
  position: relative;
}

.portrait-zoom-badge {
  position: absolute;
  right: -0.25rem;
  bottom: -0.25rem;
  font-size: 0.62rem;
  line-height: 1;
  padding: 0.16rem;
  border-radius: 999px;
  background: rgba(18, 14, 24, 0.92);
  border: 1px solid var(--border-gold);
}

.traveler-monogram {
  background: radial-gradient(circle at 30% 30%, rgba(94, 212, 198, 0.25), rgba(18, 30, 38, 0.92));
  color: #ccf6ee;
}

.traveler-badge {
  font-size: 0.66rem;
  padding: 0.08rem 0.42rem;
  border-radius: 999px;
  font-weight: 600;
}

.traveler-badge.is-circle {
  background: rgba(94, 212, 198, 0.18);
  color: #8ce9dc;
  border: 1px solid rgba(94, 212, 198, 0.4);
}

.traveler-badge.is-knock {
  background: rgba(240, 201, 122, 0.22);
  color: #ffe39b;
  border: 1px solid rgba(240, 201, 122, 0.48);
}

.traveler-badge.is-outgoing {
  background: rgba(147, 197, 253, 0.16);
  color: #bfdbfe;
  border: 1px solid rgba(147, 197, 253, 0.35);
}

.traveler-badge.is-other {
  background: rgba(255, 255, 255, 0.08);
  color: var(--text-muted);
}

.traveler-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.38rem;
}

.btn-traveler-action {
  padding: 0.22rem 0.56rem;
  border-radius: 0.45rem;
  border: 1px solid rgba(214, 168, 86, 0.36);
  background: rgba(26, 21, 35, 0.88);
  color: var(--text-parchment);
  font-size: 0.72rem;
  cursor: pointer;
}

.btn-traveler-action.is-accept,
.btn-traveler-action.is-knock {
  border-color: rgba(94, 212, 198, 0.45);
  color: #9ff1e4;
}

.btn-traveler-action.is-decline,
.btn-traveler-action.is-leave,
.btn-traveler-action.is-cancel {
  border-color: rgba(248, 113, 113, 0.38);
  color: #fecaca;
}

.circle-notice-pill {
  margin: 0 0 0.5rem;
  padding: 0.4rem 0.6rem;
  border-radius: 0.55rem;
  background: rgba(94, 212, 198, 0.12);
  border: 1px solid rgba(94, 212, 198, 0.28);
  font-size: 0.75rem;
  color: #ccf6ee;
}

.circle-status-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.48rem 0.78rem;
  border-radius: 0.65rem;
  margin-bottom: 0.45rem;
  font-size: 0.78rem;
  border: 1px solid rgba(94, 212, 198, 0.35);
  background: rgba(20, 42, 46, 0.62);
  color: #d8f8f2;
}

.circle-status-banner.is-knocking {
  border-color: rgba(240, 201, 122, 0.42);
  background: rgba(45, 34, 18, 0.62);
  color: #f6e7c3;
}

.circle-banner-text {
  flex: 1 1 auto;
}

.circle-knock-note-row {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex: 1 1 16rem;
}

.circle-knock-note-input {
  flex: 1 1 auto;
  min-width: 0;
  padding: 0.26rem 0.55rem;
  border-radius: 0.45rem;
  border: 1px solid rgba(240, 201, 122, 0.32);
  background: rgba(12, 10, 17, 0.72);
  color: var(--text-parchment);
  font-size: 0.75rem;
}

.portrait-lightbox-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.25rem;
  background: rgba(7, 5, 12, 0.84);
  backdrop-filter: blur(8px);
}

.portrait-lightbox-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.85rem;
  max-width: min(92vw, 34rem);
  max-height: 92dvh;
  padding: 1rem 1.15rem 1.1rem;
  border-radius: 1rem;
  border: 1px solid rgba(214, 168, 86, 0.45);
  background: linear-gradient(165deg, rgba(24, 19, 34, 0.96), rgba(12, 10, 18, 0.98));
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.72);
  overflow-y: auto;
}

.portrait-lightbox-close {
  position: absolute;
  top: 0.65rem;
  right: 0.65rem;
  width: 2rem;
  height: 2rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.4);
  background: rgba(16, 13, 22, 0.88);
  color: var(--text-parchment);
  font-size: 0.92rem;
  cursor: pointer;
  z-index: 2;
}

.portrait-lightbox-close:hover {
  background: rgba(214, 168, 86, 0.24);
}

.portrait-lightbox-stage {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  background: rgba(8, 6, 12, 0.72);
  border-radius: 0.75rem;
  border: 1px solid rgba(214, 168, 86, 0.22);
  overflow: hidden;
}

.portrait-lightbox-img {
  display: block;
  max-width: 100%;
  max-height: 70dvh;
  width: auto;
  height: auto;
  object-fit: contain;
}

.portrait-lightbox-meta {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.portrait-lightbox-title-row {
  display: flex;
  align-items: baseline;
  gap: 0.55rem;
  font-size: 1rem;
  color: var(--text-parchment);
}

.portrait-lightbox-race {
  font-size: 0.78rem;
  color: var(--accent-gold);
}

.portrait-lightbox-bio {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.5;
  color: rgba(236, 224, 200, 0.85);
}

.npc-info {
  min-width: 0;
}

.npc-title-row {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.86rem;
}

.speaking-tag {
  font-size: 0.68rem;
  padding: 0.1rem 0.45rem;
  border-radius: 999px;
  background: rgba(76, 201, 240, 0.2);
  color: var(--accent-arcane);
}

.npc-tags {
  display: block;
  font-size: 0.74rem;
  color: var(--accent-gold);
}

.npc-bio {
  margin: 0.25rem 0 0;
  font-size: 0.74rem;
  color: var(--text-muted);
  line-height: 1.45;
}

.chat-stage {
  max-height: calc(100dvh - 6.2rem);
  overflow: hidden;
}

.character-tabs-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.85rem;
  border-bottom: 1px solid rgba(214, 168, 86, 0.22);
  background: rgba(12, 10, 17, 0.72);
}

.character-tabs-scroll {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  overflow-x: auto;
  min-width: 0;
  flex: 1;
}

.character-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.32rem 0.62rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.24);
  background: rgba(255, 255, 255, 0.03);
  color: var(--text-muted);
  font-size: 0.78rem;
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
  transition: border-color 0.2s, background 0.2s, color 0.2s;
}

.character-tab.active {
  gap: 0.5rem;
  border-color: var(--accent-gold);
  background: rgba(214, 168, 86, 0.18);
  color: #f9e8be;
  font-weight: 600;
}

.tab-index-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 0.95rem;
  height: 0.95rem;
  padding: 0 0.2rem;
  border-radius: 999px;
  background: rgba(214, 168, 86, 0.12);
  border: 1px solid rgba(214, 168, 86, 0.25);
  font-size: 0.64rem;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  color: rgba(244, 217, 152, 0.78);
}

.character-tab.active .tab-index-badge {
  background: rgba(214, 168, 86, 0.28);
  border-color: rgba(244, 217, 152, 0.55);
  color: #fff2ce;
}

.character-tab:hover:not(.active) {
  border-color: rgba(214, 168, 86, 0.46);
  color: var(--text-parchment);
}

.tab-streaming-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  font-size: 0.7rem;
  color: #9ae6ff;
}

.tab-pulse-dot {
  width: 0.44rem;
  height: 0.44rem;
  border-radius: 50%;
  background: var(--accent-arcane);
  animation: rune-pulse 1.2s ease-in-out infinite;
}

.tab-unread-badge {
  font-size: 0.68rem;
  padding: 0.05rem 0.38rem;
  border-radius: 999px;
  background: rgba(82, 209, 149, 0.18);
  border: 1px solid rgba(82, 209, 149, 0.42);
  color: #9bf0c5;
}

.tab-draft-badge {
  font-size: 0.72rem;
  color: var(--accent-gold);
}

.tab-close-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  margin-left: 0.2rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: rgba(255, 255, 255, 0.08);
  color: inherit;
  font-size: 0.84rem;
  line-height: 1;
  padding: 0;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.16s, background 0.16s, border-color 0.16s, color 0.16s;
}

.character-tab:not(.active) .tab-close-btn {
  width: 0;
  height: 0;
  margin-left: 0;
  border: 0;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}

.character-tab.active:hover .tab-close-btn,
.character-tab.active:focus-within .tab-close-btn {
  opacity: 0.9;
  pointer-events: auto;
}

.character-tab.active .tab-close-btn:hover,
.character-tab.active .tab-close-btn:focus-visible {
  opacity: 1;
  background: rgba(226, 98, 98, 0.28);
  border-color: rgba(242, 132, 132, 0.72);
  color: #ffd4d4;
}

@media (hover: none) {
  .character-tab.active .tab-close-btn {
    opacity: 0.85;
    pointer-events: auto;
  }
}

.btn-character-drawer {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.36);
  background: rgba(214, 168, 86, 0.1);
  color: var(--accent-gold);
  font-size: 0.76rem;
  cursor: pointer;
  white-space: nowrap;
}

.tab-drawer-kbd {
  font-size: 0.64rem;
  opacity: 0.8;
}

.character-drawer-anchor {
  position: relative;
  flex-shrink: 0;
}

.btn-character-drawer:hover {
  background: rgba(214, 168, 86, 0.22);
}

.character-drawer-popover {
  position: absolute;
  top: calc(100% + 0.45rem);
  right: 0;
  z-index: 40;
  width: min(21rem, 85vw);
  max-height: 22rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.7rem;
  border-radius: 0.8rem;
  border: 1px solid var(--border-gold);
  background: rgba(16, 13, 22, 0.98);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.58);
}

.drawer-character-list {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.drawer-character-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  text-align: left;
  padding: 0.45rem 0.6rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.03);
  color: var(--text-parchment);
  cursor: pointer;
}

.drawer-character-item.active,
.drawer-character-item.highlighted,
.drawer-character-item:hover {
  border-color: var(--accent-gold);
  background: rgba(214, 168, 86, 0.14);
}

.drawer-char-name {
  font-size: 0.82rem;
  font-weight: 600;
}

.drawer-char-meta {
  font-size: 0.72rem;
  color: var(--text-muted);
  margin-left: auto;
}

.drawer-empty {
  margin: 0.4rem 0;
  font-size: 0.78rem;
  color: var(--text-muted);
  text-align: center;
}

.debug-hotpath-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  padding: 0.25rem 1rem 0.45rem;
  font-size: 0.68rem;
  color: var(--text-muted);
  background: rgba(14, 11, 20, 0.9);
  border-top: 1px dashed rgba(255, 255, 255, 0.08);
}

.chat-feed {
  flex: 1;
  overflow-y: auto;
  padding: 1.15rem 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.empty-chronicle {
  margin: auto;
  max-width: 28rem;
  text-align: center;
  padding: 1.5rem;
  border-radius: 0.9rem;
  border: 1px dashed rgba(214, 168, 86, 0.35);
  color: var(--text-muted);
}

.empty-rune {
  margin: 0 0 0.5rem;
  font-family: var(--font-serif);
  color: var(--accent-gold);
  letter-spacing: 0.14em;
}

.msg-narrator {
  margin: 0.25rem auto;
  width: min(100%, 42rem);
  padding: 0.85rem 1.25rem;
  border-radius: 0.85rem;
  text-align: center;
  background: linear-gradient(90deg, rgba(214, 168, 86, 0.06), rgba(214, 168, 86, 0.16), rgba(214, 168, 86, 0.06));
  border-top: 1px solid rgba(214, 168, 86, 0.38);
  border-bottom: 1px solid rgba(214, 168, 86, 0.38);
}

.narrator-label {
  font-size: 0.74rem;
  letter-spacing: 0.16em;
  color: var(--accent-gold);
  margin-bottom: 0.3rem;
}

.narrator-text {
  margin: 0;
  font-family: var(--font-serif);
  font-style: italic;
  color: #f6eedc;
}

.msg-row {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
}

.msg-row.is-user {
  justify-content: flex-end;
}

.msg-avatar {
  width: 2.6rem;
  height: 2.6rem;
  border-radius: 0.65rem;
  object-fit: cover;
  border: 1px solid var(--border-gold);
  flex-shrink: 0;
}

.bubble {
  max-width: min(82%, 38rem);
  padding: 0.75rem 1rem;
  border-radius: 0.9rem;
}

.npc-bubble {
  background: rgba(29, 24, 39, 0.9);
  border: 1px solid rgba(214, 168, 86, 0.28);
}

.npc-bubble.is-action-only {
  background: rgba(24, 21, 33, 0.65);
  border-style: dashed;
  border-color: rgba(214, 168, 86, 0.22);
}

.npc-bubble.is-action-only .bubble-body {
  font-style: italic;
  color: rgba(236, 224, 200, 0.86);
}

.npc-bubble.is-interrupt {
  border-color: rgba(224, 145, 69, 0.62);
  box-shadow: 0 0 0 1px rgba(224, 145, 69, 0.18);
}

.beat-tag {
  font-size: 0.68rem;
  font-weight: 600;
  padding: 0.08rem 0.42rem;
  border-radius: 999px;
  letter-spacing: 0.03em;
}

.beat-tag.is-action {
  color: rgba(236, 224, 200, 0.82);
  background: rgba(214, 168, 86, 0.12);
  border: 1px solid rgba(214, 168, 86, 0.26);
}

.beat-tag.is-interrupt {
  color: #ffd6a5;
  background: rgba(224, 145, 69, 0.18);
  border: 1px solid rgba(224, 145, 69, 0.46);
}

.user-bubble {
  background: linear-gradient(135deg, rgba(164, 112, 42, 0.34), rgba(114, 72, 30, 0.44));
  border: 1px solid rgba(240, 201, 122, 0.48);
}

.bubble-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--accent-gold);
  margin-bottom: 0.25rem;
}

.typing-indicator {
  font-size: 0.68rem;
  color: var(--accent-arcane);
}

.bubble-body {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 0.94rem;
}

.stream-cursor {
  display: inline-block;
  margin-left: 2px;
  color: var(--accent-arcane);
  animation: blink 0.85s steps(2, start) infinite;
}

@keyframes blink {
  to {
    visibility: hidden;
  }
}

.composer {
  display: flex;
  gap: 0.65rem;
  padding: 0.85rem 1rem;
  border-top: 1px solid rgba(214, 168, 86, 0.24);
  background: rgba(14, 11, 20, 0.9);
}

.composer-input {
  flex: 1;
  resize: none;
  padding: 0.65rem 0.85rem;
  border-radius: 0.7rem;
  border: 1px solid rgba(214, 168, 86, 0.32);
  background: rgba(9, 7, 13, 0.92);
  font-size: 0.92rem;
}

.btn-send {
  padding: 0 1.25rem;
  border-radius: 0.7rem;
  border: 1px solid var(--border-gold-strong);
  background: linear-gradient(135deg, #c9923b, #9c6622);
  color: #16100a;
  font-weight: 700;
  cursor: pointer;
}

.btn-send:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.director-hint {
  margin: 0 0 0.7rem;
  font-size: 0.76rem;
  color: var(--text-muted);
}

.chip-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.5rem;
}

.director-btn {
  padding: 0.5rem 0.55rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  font-size: 0.8rem;
  cursor: pointer;
}

.director-btn.active,
.director-btn:hover:not(:disabled) {
  border-color: var(--accent-arcane);
  background: rgba(76, 201, 240, 0.15);
}

.director-btn.is-staged {
  border-color: #f4c469;
  background: rgba(244, 196, 105, 0.22);
  color: #fff3d1;
  box-shadow: 0 0 0 1px rgba(244, 196, 105, 0.45);
  font-weight: 600;
}

.composer-staged-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.65rem;
  border: 1px solid rgba(244, 196, 105, 0.55);
  background: linear-gradient(90deg, rgba(244, 196, 105, 0.16), rgba(76, 201, 240, 0.08));
  box-shadow: 0 2px 12px rgba(244, 196, 105, 0.14);
}

.staged-bar-title {
  font-size: 0.78rem;
  font-weight: 600;
  color: #f4c469;
  white-space: nowrap;
}

.staged-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  flex: 1;
}

.staged-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.22rem 0.55rem;
  border-radius: 999px;
  font-size: 0.8rem;
  font-weight: 600;
  color: #fff6de;
  background: rgba(244, 196, 105, 0.24);
  border: 1px solid rgba(244, 196, 105, 0.65);
}

.staged-chip.is-weather {
  background: rgba(76, 201, 240, 0.2);
  border-color: rgba(76, 201, 240, 0.6);
  color: #dff7ff;
}

.staged-chip.is-location {
  background: rgba(168, 128, 255, 0.22);
  border-color: rgba(168, 128, 255, 0.6);
  color: #efe5ff;
}

.staged-chip-remove {
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 0 0.1rem;
  font-size: 0.75rem;
  opacity: 0.8;
}

.staged-chip-remove:hover {
  opacity: 1;
}

.staged-clear-all {
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(0, 0, 0, 0.25);
  color: var(--text-muted);
  border-radius: 0.4rem;
  padding: 0.18rem 0.5rem;
  font-size: 0.74rem;
  cursor: pointer;
}

.staged-clear-all:hover {
  color: #fff;
  border-color: rgba(255, 255, 255, 0.45);
}

.location-form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.btn-secondary {
  padding: 0.48rem 0.75rem;
  border-radius: 0.55rem;
  border: 1px solid var(--border-gold);
  background: rgba(214, 168, 86, 0.14);
  font-size: 0.82rem;
  cursor: pointer;
}

.atmosphere-box {
  padding: 0.75rem;
  border-radius: 0.75rem;
  background: rgba(214, 168, 86, 0.07);
  border: 1px solid rgba(214, 168, 86, 0.24);
}

.atmosphere-text {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 0.88rem;
  color: #efe2c6;
}

.model-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.3rem 0.78rem;
  border-radius: 999px;
  font-size: 0.78rem;
  color: #cdeeff;
  background: rgba(76, 201, 240, 0.12);
  border: 1px solid rgba(76, 201, 240, 0.38);
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease;
}

.model-pill:hover {
  background: rgba(76, 201, 240, 0.2);
  border-color: var(--accent-arcane);
}

.model-pill.fallback {
  color: #ffe2a8;
  background: rgba(240, 173, 78, 0.16);
  border-color: rgba(240, 173, 78, 0.55);
}

.model-dot {
  width: 0.48rem;
  height: 0.48rem;
  border-radius: 50%;
  background: var(--accent-arcane);
  box-shadow: 0 0 8px var(--accent-arcane);
  flex-shrink: 0;
}

.model-pill.fallback .model-dot,
.llm-active-line.fallback .model-dot {
  background: #f0ad4e;
  box-shadow: 0 0 8px #f0ad4e;
}

@supports not selector(:popover-open) {
  .llm-popover:not(.\:popover-open) {
    display: none;
  }
}

.llm-popover {
  margin: auto;
  padding: 1rem 1.15rem;
  width: min(92vw, 24rem);
  border-radius: 0.9rem;
  border: 1px solid var(--border-gold-strong);
  background: rgba(18, 14, 26, 0.96);
  color: var(--text-parchment);
  box-shadow: 0 20px 48px rgba(0, 0, 0, 0.65);
}

.llm-popover:is(:popover-open, .\:popover-open) {
  display: block;
}

.llm-popover::backdrop {
  background: rgba(5, 4, 9, 0.55);
  backdrop-filter: blur(4px);
}

.llm-popover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.4rem;
  color: var(--accent-gold);
}

.llm-popover-close {
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: transparent;
  color: var(--text-muted);
  border-radius: 0.4rem;
  padding: 0.15rem 0.45rem;
  cursor: pointer;
}

.llm-popover-desc {
  margin: 0 0 0.75rem;
  font-size: 0.78rem;
  color: var(--text-muted);
}

.llm-chain-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.llm-chain-item {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.55rem 0.7rem;
  border-radius: 0.65rem;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.llm-chain-item.active {
  background: rgba(76, 201, 240, 0.12);
  border-color: rgba(76, 201, 240, 0.45);
}

.llm-chain-item.cooling {
  background: rgba(240, 173, 78, 0.1);
  border-color: rgba(240, 173, 78, 0.4);
  opacity: 0.82;
}

.chain-rank {
  width: 1.35rem;
  height: 1.35rem;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 0.74rem;
  font-weight: 700;
  background: rgba(214, 168, 86, 0.2);
  color: var(--accent-gold);
  flex-shrink: 0;
}

.chain-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.chain-meta strong {
  font-size: 0.84rem;
}

.chain-meta code {
  font-size: 0.72rem;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chain-state {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--accent-emerald);
  flex-shrink: 0;
}

.llm-chain-item.cooling .chain-state {
  color: #f0ad4e;
}

.narrator-label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
}

.msg-model-tag {
  font-size: 0.67rem;
  font-weight: 500;
  letter-spacing: 0.02em;
  padding: 0.12rem 0.48rem;
  border-radius: 999px;
  color: #bceeff;
  background: rgba(76, 201, 240, 0.12);
  border: 1px solid rgba(76, 201, 240, 0.3);
}

.msg-model-tag.fallback {
  color: #ffe2a8;
  background: rgba(240, 173, 78, 0.16);
  border-color: rgba(240, 173, 78, 0.45);
}

.llm-panel-box {
  padding: 0.75rem;
  border-radius: 0.75rem;
  background: rgba(76, 201, 240, 0.06);
  border: 1px solid rgba(76, 201, 240, 0.25);
}

.llm-active-line {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  margin-bottom: 0.55rem;
  font-size: 0.8rem;
}

.llm-active-name {
  font-weight: 700;
  color: #cdeeff;
}

.llm-active-model {
  font-size: 0.72rem;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.llm-mini-chain {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
  font-size: 0.75rem;
}

.llm-mini-chain li {
  display: flex;
  justify-content: space-between;
  gap: 0.4rem;
  color: var(--text-muted);
}

.llm-mini-chain li.active {
  color: #cdeeff;
  font-weight: 600;
}

.llm-mini-chain li.cooling {
  color: #f0ad4e;
}

.mini-status {
  font-size: 0.7rem;
}

.version-meta-grid,
.service-version-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.65rem;
  margin-top: 0.55rem;
  padding-top: 0.45rem;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  font-size: 0.68rem;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.version-meta-grid code,
.service-version-bar code {
  color: rgba(240, 224, 188, 0.85);
}

@media (max-width: 1120px) {
  .workspace-grid {
    grid-template-columns: 1fr;
  }

  .left-panel,
  .chat-stage {
    max-height: none;
  }

  .chat-stage {
    min-height: 62dvh;
  }
}

.scene-chip.is-calendar {
  border-color: rgba(214, 168, 86, 0.55);
  background: rgba(214, 168, 86, 0.16);
  color: #f9e8be;
  font-weight: 600;
}

.preview-time {
  display: block;
  margin-top: 0.12rem;
  font-size: 0.7rem;
  color: var(--text-muted);
}

.msg-star-time {
  font-size: 0.68rem;
  color: rgba(246, 224, 175, 0.72);
  font-variant-numeric: tabular-nums;
}

.bubble-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.calendar-switch-label {
  margin-top: 0.55rem;
}

.time-confirm-card {
  margin: 0.75rem 0;
  padding: 0.85rem 1rem;
  border-radius: 0.85rem;
  border: 1px solid rgba(214, 168, 86, 0.6);
  background: linear-gradient(150deg, rgba(44, 32, 18, 0.85), rgba(20, 15, 28, 0.92));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.time-confirm-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.4rem;
  font-size: 0.86rem;
  color: var(--accent-gold);
}

.time-confirm-reason {
  font-size: 0.74rem;
  color: var(--text-muted);
}

.time-confirm-quote {
  margin: 0;
  font-size: 0.84rem;
  font-style: italic;
  color: var(--text-parchment);
}

.time-confirm-current {
  margin: 0;
  font-size: 0.78rem;
  color: var(--text-muted);
}

.time-confirm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-top: 0.25rem;
}

.time-confirm-btn {
  padding: 0.38rem 0.75rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(214, 168, 86, 0.36);
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-parchment);
  font-size: 0.78rem;
  cursor: pointer;
}

.time-confirm-btn.recommended {
  border-color: var(--accent-gold);
  background: rgba(214, 168, 86, 0.22);
  color: #fff2cf;
  font-weight: 700;
}

.time-confirm-btn:hover {
  border-color: var(--accent-gold);
  background: rgba(214, 168, 86, 0.28);
}

.chapter-card {
  padding: 0.72rem 0.8rem;
  border-radius: 0.75rem;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(214, 168, 86, 0.26);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.scene-chip.is-loading {
  color: var(--accent-gold);
  border-style: dashed;
}

.skeleton-line {
  height: 0.75rem;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(214, 168, 86, 0.08), rgba(214, 168, 86, 0.22), rgba(214, 168, 86, 0.08));
  background-size: 200% 100%;
  animation: scene-shimmer 1.6s ease-in-out infinite;
}

.skeleton-line.is-wide {
  width: 85%;
}

.skeleton-line.is-medium {
  width: 58%;
}

.skeleton-npc-card {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.65rem;
  border-radius: 0.75rem;
  border: 1px solid rgba(214, 168, 86, 0.16);
  background: rgba(13, 10, 18, 0.55);
}

.skeleton-avatar {
  width: 3.2rem;
  height: 3.2rem;
  border-radius: 0.65rem;
  flex-shrink: 0;
  background: linear-gradient(90deg, rgba(214, 168, 86, 0.08), rgba(214, 168, 86, 0.22), rgba(214, 168, 86, 0.08));
  background-size: 200% 100%;
  animation: scene-shimmer 1.6s ease-in-out infinite;
}

.skeleton-npc-lines {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.scene-loading-hint,
.scene-empty-hint {
  margin: 0.15rem 0 0;
  font-size: 0.75rem;
  color: var(--text-muted);
  line-height: 1.45;
}

.empty-traveler-stage {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem 1.25rem;
}

.empty-traveler-card {
  max-width: 28rem;
  text-align: center;
  padding: 1.8rem 1.5rem;
  border-radius: 1rem;
  border: 1px dashed rgba(214, 168, 86, 0.4);
  background: rgba(16, 13, 22, 0.72);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.empty-traveler-body {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.55;
  color: var(--text-muted);
}

.btn-create-first-traveler {
  margin-top: 0.35rem;
  padding: 0.58rem 1.15rem;
  border-radius: 0.65rem;
  border: 1px solid var(--accent-gold);
  background: linear-gradient(135deg, rgba(214, 168, 86, 0.26), rgba(214, 168, 86, 0.12));
  color: var(--text-parchment);
  font-size: 0.88rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s, transform 0.15s;
}

.btn-create-first-traveler:hover {
  background: linear-gradient(135deg, rgba(214, 168, 86, 0.38), rgba(214, 168, 86, 0.2));
  transform: translateY(-1px);
}

@keyframes scene-shimmer {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}

.chapter-current {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.chapter-loc {
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--accent-gold);
}

.chapter-meta {
  font-size: 0.74rem;
  color: #cdeeff;
}

.chapter-atmo {
  margin: 0.1rem 0 0;
  font-size: 0.75rem;
  color: var(--text-muted);
  line-height: 1.4;
}

.chapter-visual-frame {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  border-radius: 0.6rem;
  overflow: hidden;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: rgba(12, 10, 18, 0.9);
}

.chapter-visual-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.chapter-visual-overlay {
  position: absolute;
  inset: auto 0 0 0;
  padding: 0.35rem 0.55rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
  background: linear-gradient(180deg, transparent, rgba(10, 8, 14, 0.88));
}

.chapter-visual-title {
  font-size: 0.74rem;
  font-weight: 700;
  color: #f9e8be;
}

.chapter-visual-status {
  font-size: 0.66rem;
  padding: 0.08rem 0.42rem;
  border-radius: 999px;
  background: rgba(224, 122, 61, 0.25);
  border: 1px solid rgba(224, 122, 61, 0.5);
  color: #ffd8b8;
}

.chapter-insight {
  border-top: 1px dashed rgba(255, 255, 255, 0.12);
  padding-top: 0.45rem;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.insight-label,
.insight-sub {
  font-size: 0.7rem;
  color: var(--accent-arcane);
  font-weight: 600;
}

.chapter-summary {
  margin: 0;
  font-size: 0.74rem;
  color: var(--text-parchment);
  line-height: 1.45;
}

.chapter-objects {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.footprint-trail {
  border-top: 1px dashed rgba(255, 255, 255, 0.12);
  padding-top: 0.45rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.footprint-label {
  font-size: 0.7rem;
  color: var(--text-muted);
  letter-spacing: 0.04em;
}

.footprint-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
}

.footprint-step {
  font-size: 0.72rem;
  color: var(--text-muted);
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}

.footprint-step + .footprint-step::before {
  content: '➔';
  font-size: 0.65rem;
  opacity: 0.55;
}

.footprint-step.current {
  color: #f9e8be;
  font-weight: 600;
}

.footprint-step.footprint-ellipsis {
  opacity: 0.65;
  user-select: none;
}

.npc-avatar-monogram {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 30% 30%, rgba(167, 139, 250, 0.28), rgba(20, 15, 32, 0.92));
  color: #f3e8ff;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 1.1rem;
  border: 1px solid var(--border-gold);
}

.npc-card.passive {
  border-style: dashed;
  opacity: 0.92;
}

.npc-tiered-stack {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.nearby-npcs-section {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.nearby-toggle-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.42rem 0.65rem;
  border-radius: 0.6rem;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: rgba(20, 15, 30, 0.72);
  color: #e6d7b8;
  font-size: 0.76rem;
  cursor: pointer;
  transition: border-color 0.2s, background 0.2s;
}

.nearby-toggle-btn:hover {
  border-color: rgba(214, 168, 86, 0.55);
  background: rgba(28, 21, 42, 0.85);
}

.nearby-npcs-body {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.nearby-search-input {
  width: 100%;
  padding: 0.36rem 0.6rem;
  border-radius: 0.5rem;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(10, 8, 15, 0.85);
  color: #f3e8d2;
  font-size: 0.76rem;
}

.npc-card.is-nearby {
  cursor: pointer;
  border-color: rgba(214, 168, 86, 0.22);
}

.npc-card.is-nearby:hover {
  border-color: rgba(214, 168, 86, 0.55);
}

.npc-role-pill.is-nearby {
  background: rgba(214, 168, 86, 0.14);
  color: #f5d89a;
  border-color: rgba(214, 168, 86, 0.32);
}

.departed-npcs-section {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding-top: 0.25rem;
  border-top: 1px dashed rgba(255, 255, 255, 0.1);
}

.departed-subheading {
  font-size: 0.7rem;
  color: var(--text-muted);
  letter-spacing: 0.04em;
}

.npc-card.is-departed {
  opacity: 0.56;
  filter: grayscale(65%);
  border-style: dashed;
}

.npc-card.is-departed:hover {
  opacity: 0.76;
}

.npc-role-pill.is-departed {
  background: rgba(148, 163, 184, 0.16);
  color: #cbd5e1;
  border-color: rgba(148, 163, 184, 0.3);
}

.npc-card.is-errand {
  opacity: 0.68;
  border-style: dashed;
  border-color: rgba(214, 168, 86, 0.35);
}

.npc-role-pill.is-errand {
  background: rgba(214, 168, 86, 0.16);
  color: #f5d89a;
  border-color: rgba(214, 168, 86, 0.34);
}

.npc-errand-status {
  margin: 0.18rem 0 0;
  font-size: 0.74rem;
  color: #e6d5a9;
  line-height: 1.35;
}

.autocomplete-item.is-departed {
  opacity: 0.68;
}

.autocomplete-tier {
  display: inline-block;
  margin-right: 0.35rem;
  padding: 0.06rem 0.35rem;
  border-radius: 0.35rem;
  font-size: 0.68rem;
}

.autocomplete-tier.is-nearby {
  background: rgba(214, 168, 86, 0.16);
  color: #f5d89a;
}

.autocomplete-tier.is-departed {
  background: rgba(148, 163, 184, 0.18);
  color: #cbd5e1;
}

.npc-role-pill {
  font-size: 0.66rem;
  padding: 0.08rem 0.42rem;
  border-radius: 999px;
}

.npc-role-pill.is-companion {
  background: rgba(76, 201, 240, 0.16);
  color: #9ae6ff;
  border: 1px solid rgba(76, 201, 240, 0.32);
}

.npc-role-pill.is-passive {
  background: rgba(214, 168, 86, 0.14);
  color: #f6d58e;
  border: 1px solid rgba(214, 168, 86, 0.28);
}

.chapter-transition-pill {
  align-self: center;
  padding: 0.32rem 0.85rem;
  border-radius: 999px;
  font-size: 0.78rem;
  background: rgba(214, 168, 86, 0.16);
  border: 1px solid rgba(214, 168, 86, 0.42);
  color: #f9e8be;
  margin-bottom: 0.4rem;
}

.turn-waiting-card {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  margin: 0.25rem 0;
  padding: 0.75rem 1rem;
  border-radius: 0.85rem;
  border: 1px solid rgba(214, 168, 86, 0.38);
  background: linear-gradient(120deg, rgba(28, 22, 42, 0.88), rgba(42, 31, 22, 0.78));
  color: #f5e6c4;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.32);
}

.turn-waiting-sigil {
  width: 2.3rem;
  height: 2.3rem;
  color: var(--accent-gold);
  flex-shrink: 0;
  display: grid;
  place-items: center;
}

.waiting-compass-svg {
  width: 100%;
  height: 100%;
  animation: astral-spin 9s linear infinite;
}

.turn-waiting-copy {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  flex-wrap: wrap;
}

.turn-waiting-text {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 0.88rem;
  color: #f5e6c4;
}

.turn-waiting-dots {
  display: inline-flex;
  gap: 0.25rem;
}

.turn-waiting-dots span {
  width: 0.35rem;
  height: 0.35rem;
  border-radius: 50%;
  background: var(--accent-gold);
  animation: rune-pulse 1.4s ease-in-out infinite;
}

.turn-waiting-dots span:nth-child(2) {
  animation-delay: 0.2s;
}

.turn-waiting-dots span:nth-child(3) {
  animation-delay: 0.4s;
}

.btn-send {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
}

.btn-send-spinner {
  width: 1rem;
  height: 1rem;
  animation: astral-spin 1s linear infinite;
}

.composer-busy-hint {
  margin: 0;
  padding: 0 1rem 0.65rem;
  font-size: 0.74rem;
  color: rgba(240, 214, 156, 0.82);
  background: rgba(14, 11, 20, 0.9);
}

.gm-receipt-banner {
  margin: 0.35rem 1rem 0;
  padding: 0.36rem 0.75rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(168, 128, 255, 0.45);
  background: rgba(168, 128, 255, 0.12);
  color: #e9dcff;
  font-size: 0.78rem;
}

.composer-shell {
  position: relative;
  display: flex;
  flex-direction: column;
  border-top: 1px solid rgba(214, 168, 86, 0.24);
  background: rgba(14, 11, 20, 0.92);
}

.composer-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.45rem;
  padding: 0.55rem 1rem 0.25rem;
}

.perspective-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.perspective-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.24rem 0.6rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.26);
  background: rgba(255, 255, 255, 0.04);
  color: #e8dcc2;
  font-size: 0.76rem;
  cursor: pointer;
}

.perspective-pill.active {
  border-color: #f4c469;
  background: rgba(244, 196, 105, 0.22);
  color: #fff6de;
  font-weight: 600;
}

.perspective-pill.active.kind-narrator {
  border-color: rgba(76, 201, 240, 0.75);
  background: rgba(76, 201, 240, 0.18);
  color: #ddf7ff;
}

.pill-kbd {
  font-size: 0.66rem;
  opacity: 0.68;
  font-family: inherit;
}

.pill-action-hint {
  font-size: 0.66rem;
  opacity: 0.78;
  font-style: italic;
}

.composer-toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}

.composer-tool-btn {
  padding: 0.24rem 0.58rem;
  border-radius: 0.5rem;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.04);
  color: #d9cfbc;
  font-size: 0.74rem;
  cursor: pointer;
}

.composer-tool-btn.active {
  border-color: rgba(244, 196, 105, 0.7);
  background: rgba(244, 196, 105, 0.18);
  color: #fff3d1;
}

.btn-writing-guide {
  position: relative;
  min-width: 1.65rem;
  min-height: 1.65rem;
  padding: 0;
  border-radius: 999px;
  font-weight: 700;
}

.btn-writing-guide:focus-visible {
  outline: 2px solid var(--accent-gold);
  outline-offset: 2px;
}

.btn-writing-guide.is-highlighted {
  border-color: rgba(244, 196, 105, 0.92);
  background: rgba(214, 168, 86, 0.24);
  color: #fff6d6;
  box-shadow: 0 0 10px rgba(244, 196, 105, 0.45), 0 0 20px rgba(244, 196, 105, 0.22);
}

.creation-btn-pair {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
}

.btn-create-npc,
.btn-create-scene {
  border-color: rgba(214, 168, 86, 0.42);
  background: rgba(214, 168, 86, 0.12);
  color: #f3e4c3;
  font-weight: 500;
}

.btn-create-npc:hover:not(:disabled),
.btn-create-scene:hover:not(:disabled) {
  border-color: rgba(244, 196, 105, 0.72);
  background: rgba(214, 168, 86, 0.22);
}

.btn-create-help {
  min-width: 1.45rem;
  min-height: 1.45rem;
  padding: 0 0.25rem;
  border-radius: 999px;
  font-weight: 700;
  font-size: 0.7rem;
}

.composer-help-popover {
  margin: 0.35rem 1rem 0.2rem;
  padding: 0.6rem 0.8rem;
  border-radius: 0.6rem;
  border: 1px solid rgba(214, 168, 86, 0.36);
  background: rgba(28, 22, 34, 0.96);
  color: #e9dec7;
  font-size: 0.82rem;
}

.help-popover-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.3rem;
}

.help-popover-close {
  background: transparent;
  border: none;
  color: #cbbba0;
  cursor: pointer;
}

.composer-help-popover p {
  margin: 0 0 0.25rem;
}

.help-popover-kb {
  color: #b7a68d;
  font-size: 0.75rem;
}

.is-clickable {
  cursor: pointer;
}

.is-clickable:hover {
  border-color: rgba(244, 196, 105, 0.45);
}

.npc-info-icon-btn {
  background: transparent;
  border: none;
  color: #cbbba0;
  cursor: pointer;
  padding: 0 0.25rem;
  font-size: 0.82rem;
}

@media (prefers-reduced-motion: no-preference) {
  .btn-writing-guide.is-highlighted::before,
  .btn-writing-guide.is-highlighted::after {
    content: '';
    position: absolute;
    inset: -2px;
    border-radius: 999px;
    pointer-events: none;
  }

  .btn-writing-guide.is-highlighted::before {
    box-shadow: 0 0 14px 3px rgba(244, 196, 105, 0.68);
    animation: writing-guide-glow 2.2s ease-in-out infinite;
  }

  .btn-writing-guide.is-highlighted::after {
    border: 2px solid rgba(244, 196, 105, 0.85);
    animation: writing-guide-halo 2.2s ease-out infinite;
  }
}

.composer-preview-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  padding: 0.3rem 1rem 0.15rem;
}

.preview-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.32rem;
  padding: 0.14rem 0.5rem;
  border-radius: 0.45rem;
  font-size: 0.72rem;
  border: 1px solid rgba(214, 168, 86, 0.3);
  background: rgba(214, 168, 86, 0.1);
  color: #f4e7cb;
}

.preview-badge.kind-narrator {
  border-color: rgba(76, 201, 240, 0.45);
  background: rgba(76, 201, 240, 0.12);
  color: #d7f5ff;
}

.preview-badge.kind-npc {
  border-color: rgba(124, 219, 149, 0.45);
  background: rgba(124, 219, 149, 0.12);
  color: #dcfce7;
}

.preview-badge.kind-gm {
  border-color: rgba(168, 128, 255, 0.5);
  background: rgba(168, 128, 255, 0.14);
  color: #eadfff;
}

.preview-snippet {
  opacity: 0.78;
}

.composer-autocomplete {
  margin: 0.25rem 1rem 0;
  max-height: 13.5rem;
  overflow-y: auto;
  border-radius: 0.7rem;
  border: 1px solid rgba(214, 168, 86, 0.48);
  background: rgba(18, 14, 26, 0.98);
  box-shadow: 0 -8px 24px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
}

.autocomplete-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  padding: 0.45rem 0.75rem;
  border: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  background: transparent;
  color: #f3e8d2;
  text-align: left;
  font-size: 0.8rem;
  cursor: pointer;
}

.autocomplete-item.active,
.autocomplete-item:hover {
  background: rgba(244, 196, 105, 0.16);
}

.autocomplete-meta {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.autocomplete-appearance {
  color: rgba(242, 224, 189, 0.78);
  margin-left: 0.2rem;
}

.scene-drawer,
.writing-guide-panel {
  margin: 0.65rem 1rem 0.2rem;
  padding: 0.85rem 1rem;
  border-radius: 0.8rem;
  border: 1px solid rgba(214, 168, 86, 0.5);
  background: rgba(22, 17, 30, 0.97);
  max-height: 22rem;
  overflow-y: auto;
}

.scene-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  margin-bottom: 0.6rem;
  color: var(--accent-gold);
  font-size: 0.88rem;
}

.scene-drawer-atmosphere {
  margin-left: auto;
  font-size: 0.76rem;
  color: #e6d7b8;
}

.scene-drawer-close {
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  font-size: 0.9rem;
}

.scene-drawer-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
  gap: 0.8rem;
}

.scene-drawer-label {
  display: block;
  font-size: 0.76rem;
  color: var(--accent-gold);
  margin-bottom: 0.35rem;
  font-weight: 600;
}

.scene-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.scene-inline-form {
  display: flex;
  gap: 0.4rem;
  margin-top: 0.45rem;
}

.scene-inline-input {
  flex: 1;
  min-width: 0;
}

.writing-guide-intro {
  margin: 0 0 0.45rem;
  font-size: 0.8rem;
  color: #e5d8bd;
  line-height: 1.5;
}

.writing-guide-shortcuts-hint {
  margin: 0 0 0.65rem;
  padding: 0.38rem 0.6rem;
  border-radius: 0.5rem;
  border: 1px solid rgba(214, 168, 86, 0.25);
  background: rgba(214, 168, 86, 0.08);
  font-size: 0.76rem;
  color: #f4dfb0;
  line-height: 1.45;
}

.writing-guide-cols {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: 0.85rem;
}

.writing-guide-sub {
  margin: 0 0 0.4rem;
  font-size: 0.78rem;
  color: var(--accent-gold);
}

.writing-guide-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.writing-guide-item {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
  font-size: 0.74rem;
  color: #e2d8c5;
}

.writing-guide-item code {
  color: #9be7ff;
  font-weight: 600;
}

.writing-guide-sample {
  font-style: normal;
  font-size: 0.7rem;
  color: var(--text-muted);
}

.writing-guide-pre {
  margin: 0 0 0.55rem;
  padding: 0.65rem;
  border-radius: 0.55rem;
  background: rgba(8, 6, 12, 0.85);
  border: 1px solid rgba(214, 168, 86, 0.28);
  color: #f4ead6;
  font-size: 0.75rem;
  white-space: pre-wrap;
  line-height: 1.5;
}

.btn-fill-example {
  padding: 0.42rem 0.8rem;
  border-radius: 0.55rem;
  border: 1px solid var(--border-gold-strong);
  background: rgba(214, 168, 86, 0.2);
  color: #fff2ce;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-fill-example:hover {
  background: rgba(214, 168, 86, 0.34);
}

.writing-guide-footer {
  margin-top: 0.75rem;
  padding-top: 0.6rem;
  border-top: 1px solid rgba(214, 168, 86, 0.22);
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.writing-guide-dismiss-label {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 1.5rem;
  font-size: 0.76rem;
  color: #e6d7b8;
  cursor: pointer;
  user-select: none;
}

.writing-guide-dismiss-checkbox {
  width: 0.95rem;
  height: 0.95rem;
  accent-color: var(--accent-gold);
  cursor: pointer;
}

.director-btn:disabled,
.btn-secondary:disabled,
.time-confirm-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

@keyframes astral-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes rune-pulse {
  0%,
  80%,
  100% {
    opacity: 0.28;
    transform: scale(0.82);
  }
  40% {
    opacity: 1;
    transform: scale(1.1);
  }
}

@keyframes writing-guide-glow {
  0%,
  100% {
    opacity: 0.35;
    transform: scale(0.95);
  }
  50% {
    opacity: 1;
    transform: scale(1.08);
  }
}

@keyframes writing-guide-halo {
  0% {
    opacity: 0.85;
    transform: scale(1);
  }
  75%,
  100% {
    opacity: 0;
    transform: scale(1.55);
  }
}

.mini-compass-card {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin-top: 0.55rem;
  padding: 0.45rem 0.6rem;
  border-radius: 10px;
  border: 1px solid rgba(188, 152, 92, 0.35);
  background: rgba(34, 24, 14, 0.45);
}
.mini-compass-svg {
  width: 64px;
  height: 64px;
  flex-shrink: 0;
}
.mini-compass-meta {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  min-width: 0;
}
.mini-compass-title {
  font-size: 0.78rem;
  color: #e6d2aa;
  font-weight: 600;
}
.btn-mini-compass {
  border: 1px solid rgba(208, 170, 104, 0.5);
  background: rgba(124, 78, 32, 0.4);
  color: #f9ead0;
  border-radius: 7px;
  padding: 0.28rem 0.55rem;
  font-size: 0.76rem;
  cursor: pointer;
}
.remote-move-confirm-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  margin-bottom: 0.45rem;
  border-radius: 10px;
  border: 1px solid rgba(212, 175, 108, 0.55);
  background: rgba(54, 37, 19, 0.9);
  color: #f7e6c4;
  font-size: 0.82rem;
}
.remote-move-confirm-info {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}
.remote-move-confirm-actions {
  display: flex;
  gap: 0.45rem;
}
.scene-location-form {
  flex-wrap: wrap;
}
.scene-location-desc-input {
  flex-basis: 100%;
  margin-top: 0.35rem;
  resize: vertical;
  font-size: 0.82rem;
}
</style>
