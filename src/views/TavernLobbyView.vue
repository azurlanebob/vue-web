<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import CharacterCardModal from '@/components/CharacterCardModal.vue'
import { useAuth } from '@/composables/useAuth'
import { useCharacters } from '@/composables/useCharacters'
import {
  KNOWLEDGE_CATEGORY_LABELS,
  KNOWLEDGE_SOURCE_LABELS,
  normalizeRoomNpcs,
  TAVERN_NPCS,
  type CardEntryStatus,
  type ChatMessageItem,
  type LLMStatusSnapshot,
  type NpcCharacterKnowledge,
  type NpcProfile,
  type SceneSnapshot,
  type StarTime,
  type TimeAdvanceConfirmation,
  type VisibilityProfile,
  type WSEventPayload,
} from '@/types/rpg'
import {
  advanceStarTime,
  advanceToNextMorning,
  DEFAULT_STAR_TIME,
  formatCalendarOptionLabel,
  formatStarTimeBanner,
  formatStarTimeShort,
  normalizeStarTime,
} from '@/utils/starCalendar'

const router = useRouter()
const { user, logout } = useAuth()
const {
  characters,
  activeCharacter,
  activeCharacterId,
  npcKnowledge,
  calendars,
  loadingCharacters,
  savingCharacter,
  characterError,
  loadCharacters,
  createCharacter,
  activateCharacter,
  syncActiveCharacterStarTime,
  applyCharacterCardUpdated,
} = useCharacters()

const wsBaseUrl = (import.meta.env.VITE_WS_BASE_URL as string) || 'wss://ws-uat.azurlane.uk'
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL as string) || 'https://api-uat.azurlane.uk'

const WEATHERS = ['晴朗微風', '微風轉涼', '細雨綿綿', '雷鳴暴雨', '初雪飄落']
const TIMES = ['清晨', '正午', '黃昏', '深夜']

const currentRoomId = ref('tavern-1')
const wsStatus = ref<'connecting' | 'connected' | 'disconnected'>('connecting')
const scene = ref<SceneSnapshot>({
  location: '港邊酒館',
  weather: '晴朗微風',
  time_of_day: '黃昏',
  atmosphere: '溫暖熱鬧',
  star_time: { ...DEFAULT_STAR_TIME },
  season: '冬',
  calendar_id: 'orion',
  calendar_name: '奧瑞恩曆',
  calendar_year_offset: -1000,
})
const activeNpcs = ref<NpcProfile[]>([...TAVERN_NPCS])
const locationHistory = ref<string[]>(['港邊酒館'])
const chapterNotice = ref<string | null>(null)
let chapterTimer: number | null = null
const selectedCalendarId = ref<string>('orion')
const pendingTimeConfirmation = ref<TimeAdvanceConfirmation | null>(null)
const messages = ref<ChatMessageItem[]>([])
const activeSpeakerId = ref<string | null>(null)
const draftMessage = ref('')
const customLocation = ref('')
const chatScrollRef = ref<HTMLElement | null>(null)
const chatFormRef = ref<HTMLFormElement | null>(null)

// Dual-engine history loader status
const selectedEngine = ref<'go' | 'laravel-swoole'>('go')
const historyStats = ref<{ engine: string; cacheHit: boolean; ms: number; count: number } | null>(null)
const loadingHistory = ref(false)

// Live LLM provider & fallback chain status synced via /healthz & WebSocket events
const llmStatus = ref<LLMStatusSnapshot | null>(null)
const lastTurnLLM = ref<{ provider: string; model: string; fallback: boolean } | null>(null)

const activeLLMProvider = computed(() => lastTurnLLM.value?.provider || llmStatus.value?.active_provider || '')
const activeLLMModel = computed(() => lastTurnLLM.value?.model || llmStatus.value?.active_model || '')
const isFallbackActive = computed(() => Boolean(llmStatus.value?.fallback_active || lastTurnLLM.value?.fallback))

async function fetchLLMStatus(): Promise<void> {
  const httpBase = wsBaseUrl.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:').replace(/\/$/, '')
  try {
    const res = await fetch(`${httpBase}/healthz`, { headers: { Accept: 'application/json' } })
    const json = (await res.json()) as { llm?: LLMStatusSnapshot }
    if (json.llm) {
      llmStatus.value = json.llm
    }
  } catch {
    // WebSocket snapshot will populate when connected
  }
}

// IME-safe Enter state (handles macOS Safari & Chrome Traditional Chinese ZhuYin/Pinyin)
let lastCompositionEndAt: number | null = null
let socket: WebSocket | null = null
let reconnectTimer: number | null = null

const cardModalOpen = ref(false)
const cardModalMode = ref<'view' | 'create'>('view')
const expandedNpcId = ref<string | null>(null)
const cardUpdateNotice = ref<string | null>(null)
let noticeTimer: number | null = null

const activeStarTime = computed<StarTime>(() =>
  normalizeStarTime(scene.value.star_time ?? activeCharacter.value?.current_star_time ?? DEFAULT_STAR_TIME),
)

const activeCalendarConfig = computed(
  () => calendars.value.find((c) => c.id === selectedCalendarId.value) ?? calendars.value[0] ?? null,
)

const displayedStarBanner = computed(() =>
  formatStarTimeBanner(activeStarTime.value, activeCalendarConfig.value),
)

const adventurerName = computed(() => activeCharacter.value?.name || '無名旅人')

const adventurerSummary = computed(() => {
  const c = activeCharacter.value
  if (!c) return '人類 · 旅人'
  const race = c.visibility_profile.race || '人類'
  const activeTitle = c.identity_card.titles.find((t) => t.status !== 'historical')?.value
  const activeOrigin = c.identity_card.origins.find((o) => o.status !== 'historical')?.value
  const badge = activeTitle || activeOrigin || '旅人'
  return `${race} · ${badge} · ${c.age ?? 20} 歲`
})

const hiddenTagsSummary = computed<
  { group: string; text: string; status: CardEntryStatus; recordedAt?: string | null; note?: string | null }[]
>(() => {
  const card = activeCharacter.value?.identity_card
  if (!card) return []
  return [
    ...card.names.map((e) => ({ group: '稱呼', text: e.value, status: e.status, recordedAt: e.recorded_at, note: e.note })),
    ...card.origins.map((e) => ({ group: '身分', text: e.value, status: e.status, recordedAt: e.recorded_at, note: e.note })),
    ...card.titles.map((e) => ({ group: '稱號', text: e.value, status: e.status, recordedAt: e.recorded_at, note: e.note })),
    ...card.skills.map((e) => ({ group: '能力', text: e.value, status: e.status, recordedAt: e.recorded_at, note: e.note })),
    ...card.passives.map((e) => ({ group: '特質', text: e.value, status: e.status, recordedAt: e.recorded_at, note: e.note })),
    ...card.items.map((e) => ({ group: '行囊', text: e.value, status: e.status, recordedAt: e.recorded_at, note: e.note })),
  ]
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
  socket.send(
    JSON.stringify({
      type: 'character.sync',
      character_id: characterId,
    }),
  )
}

async function handleCreateCard(payload: {
  age: number
  time_period?: 'morning' | 'noon' | 'afternoon' | 'evening'
  starting_star_time: StarTime
  visibility_profile: VisibilityProfile
}): Promise<void> {
  const created = await createCharacter(payload)
  if (created) {
    cardModalOpen.value = false
    syncCharacterToSocket(created.id)
    showCardNotice('✨ 已開啟新的無名旅人冒險槽位')
  }
}

function showCardNotice(message: string): void {
  cardUpdateNotice.value = message
  if (noticeTimer !== null) {
    window.clearTimeout(noticeTimer)
  }
  noticeTimer = window.setTimeout(() => {
    cardUpdateNotice.value = null
  }, 6000)
}

async function handleSwitchCharacter(event: Event): Promise<void> {
  const select = event.target as HTMLSelectElement
  if (select.value) {
    await activateCharacter(select.value)
    syncCharacterToSocket(select.value)
  }
}

function knowledgeForNpc(npcId: string): NpcCharacterKnowledge[] {
  return npcKnowledge.value.filter((k) => k.npc_id === npcId)
}

function toggleNpcKnowledge(npcId: string): void {
  expandedNpcId.value = expandedNpcId.value === npcId ? null : npcId
}

function formatLearnedAt(input?: NpcCharacterKnowledge | string | null): string {
  if (!input) return ''
  if (typeof input !== 'string') {
    if (input.learned_star_time) {
      return formatStarTimeShort(input.learned_star_time)
    }
    return formatLearnedAt(input.learned_at)
  }
  const d = new Date(input)
  if (Number.isNaN(d.getTime())) return input
  return d.toLocaleString('zh-TW', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

function formatMessageStarTime(msg: ChatMessageItem): string {
  if (msg.scene_snapshot?.star_time) {
    return formatStarTimeShort(msg.scene_snapshot.star_time)
  }
  return ''
}

const weatherThemeClass = computed(() => {
  const w = scene.value.weather
  if (w.includes('暴雨') || w.includes('雷')) return 'weather-storm'
  if (w.includes('涼') || w.includes('雨') || w.includes('雪')) return 'weather-chilly'
  return 'weather-warm'
})

function scrollToBottom(): void {
  void nextTick(() => {
    if (chatScrollRef.value) {
      chatScrollRef.value.scrollTop = chatScrollRef.value.scrollHeight
    }
  })
}

function showChapterNotice(message: string): void {
  chapterNotice.value = message
  if (chapterTimer !== null) {
    window.clearTimeout(chapterTimer)
  }
  chapterTimer = window.setTimeout(() => {
    chapterNotice.value = null
  }, 6000)
}

function getNpcAvatar(senderId: string): string | null {
  const fromActive = activeNpcs.value.find((n) => n.id === senderId)?.avatar
  if (fromActive) return fromActive
  const fromKnown = TAVERN_NPCS.find((n) => n.id === senderId)?.avatar
  return fromKnown ?? null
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
  const wsUrl = `${wsBaseUrl.replace(/\/$/, '')}/ws/${encodeURIComponent(roomId)}`
  const ws = new WebSocket(wsUrl)
  socket = ws

  ws.onopen = () => {
    wsStatus.value = 'connected'
    if (activeCharacter.value?.id) {
      syncCharacterToSocket(activeCharacter.value.id)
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
    activeSpeakerId.value = null
    if (socket === ws) {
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

  switch (evt.type) {
    case 'scene.snapshot':
    case 'scene.updated': {
      const prevLocation = scene.value.location
      if (evt.scene) {
        scene.value = { ...scene.value, ...evt.scene }
        if (evt.scene.calendar_id && !selectedCalendarId.value) {
          selectedCalendarId.value = evt.scene.calendar_id
        }
        if (evt.scene.star_time) {
          syncActiveCharacterStarTime(evt.scene.star_time)
        }
      }
      if (Array.isArray(evt.npcs)) {
        activeNpcs.value = normalizeRoomNpcs(evt.npcs)
      }
      if (Array.isArray(evt.location_history) && evt.location_history.length > 0) {
        locationHistory.value = evt.location_history
      } else if (evt.scene?.location) {
        const last = locationHistory.value[locationHistory.value.length - 1]
        if (last !== evt.scene.location) {
          locationHistory.value = [...locationHistory.value, evt.scene.location].slice(-20)
        }
      }
      if (evt.type === 'scene.updated' && evt.scene?.location && evt.scene.location !== prevLocation) {
        showChapterNotice(`🧭 踏入新章節：${evt.scene.location}`)
      }
      break
    }

    case 'time.advance.confirm_required':
      if (evt.time_confirmation) {
        pendingTimeConfirmation.value = evt.time_confirmation
        scrollToBottom()
      }
      break

    case 'message.created':
      if (!evt.message_id || !evt.content) break
      if (!messages.value.some((m) => m.id === evt.message_id)) {
        messages.value.push({
          id: evt.message_id,
          room_id: evt.room_id ?? currentRoomId.value,
          sender_type: evt.sender_type ?? 'user',
          sender_id: evt.sender_id ?? 'player',
          sender_name: evt.sender_name ?? '旅人',
          content: evt.content,
          scene_snapshot: evt.scene ?? null,
          created_at: evt.created_at ?? new Date().toISOString(),
        })
        scrollToBottom()
      }
      break

    case 'message.stream.start':
      if (!evt.message_id) break
      activeSpeakerId.value = evt.sender_id ?? null
      messages.value.push({
        id: evt.message_id,
        room_id: evt.room_id ?? currentRoomId.value,
        sender_type: evt.sender_type ?? 'npc',
        sender_id: evt.sender_id ?? 'npc',
        sender_name: evt.sender_name ?? 'NPC',
        content: '',
        scene_snapshot: evt.scene ?? null,
        created_at: new Date().toISOString(),
        streaming: true,
        llm_provider: evt.llm_provider,
        llm_model: evt.llm_model,
        llm_fallback: evt.llm_fallback,
      })
      scrollToBottom()
      break

    case 'message.stream.delta': {
      if (!evt.message_id || !evt.chunk) break
      const target = messages.value.find((m) => m.id === evt.message_id)
      if (target) {
        target.content += evt.chunk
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
        scrollToBottom()
      }
      break
    }

    case 'character.card.updated': {
      const notice = applyCharacterCardUpdated(evt)
      if (notice) {
        showCardNotice(notice)
      }
      break
    }

    case 'message.stream.end': {
      if (!evt.message_id) break
      const target = messages.value.find((m) => m.id === evt.message_id)
      if (target) {
        target.content = evt.content ?? target.content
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
      }
      if (activeSpeakerId.value === evt.sender_id) {
        activeSpeakerId.value = null
      }
      scrollToBottom()
      break
    }
  }
}

function sendChatMessage(): void {
  const text = draftMessage.value.trim()
  if (!text || !socket || socket.readyState !== WebSocket.OPEN) return

  socket.send(
    JSON.stringify({
      type: 'user.message',
      sender_id: user.value?.sub ?? 'player-1',
      sender_name: adventurerName.value,
      character_id: activeCharacter.value?.id ?? '',
      visibility_profile: activeCharacter.value?.visibility_profile,
      content: text,
    }),
  )
  draftMessage.value = ''
}

function triggerSceneChange(partial: Partial<SceneSnapshot>): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) return
  const nextScene: SceneSnapshot = {
    ...scene.value,
    ...partial,
  }
  if (partial.weather) {
    nextScene.atmosphere = partial.weather.includes('涼')
      ? '微風滲入酒館，眾人拉緊斗篷'
      : partial.weather.includes('暴雨')
        ? '窗外雷聲滾滾，魔力隱隱躁動'
        : '爐火暖意流轉'
  }

  socket.send(
    JSON.stringify({
      type: 'scene.update',
      character_id: activeCharacter.value?.id ?? '',
      scene: nextScene,
    }),
  )
}

function advanceQuickTime(delta: { months?: number; days?: number; hours?: number }): void {
  const nextST = advanceStarTime(activeStarTime.value, delta)
  triggerSceneChange({ star_time: nextST })
}

function advanceNextMorning(): void {
  const nextST = advanceToNextMorning(activeStarTime.value)
  triggerSceneChange({ star_time: nextST })
}

function confirmTimeAdvance(optionId: string): void {
  const pending = pendingTimeConfirmation.value
  if (!pending || !socket || socket.readyState !== WebSocket.OPEN) return
  socket.send(
    JSON.stringify({
      type: 'time.advance.confirm',
      time_confirmation: {
        ...pending,
        chosen_option_id: optionId,
      },
    }),
  )
  pendingTimeConfirmation.value = null
}

function applyCustomLocation(): void {
  const loc = customLocation.value.trim()
  if (!loc) return
  triggerSceneChange({ location: loc })
  customLocation.value = ''
}

async function fetchHistory(): Promise<void> {
  loadingHistory.value = true
  const base = selectedEngine.value === 'go' ? wsBaseUrl.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:') : apiBaseUrl
  const started = performance.now()
  try {
    const res = await fetch(`${base.replace(/\/$/, '')}/v1/rooms/${encodeURIComponent(currentRoomId.value)}/messages?limit=30`, {
      headers: { Accept: 'application/json' },
    })
    const json = (await res.json()) as {
      data?: ChatMessageItem[]
      meta?: { engine?: string; cache_hit?: boolean }
    }
    const elapsed = Math.round(performance.now() - started)
    const loaded = (json.data ?? []).slice().reverse()
    if (loaded.length > 0) {
      messages.value = loaded.map((m) => ({
        ...m,
        sender_name: m.sender_name || m.sender_id,
      }))
      scrollToBottom()
    }
    historyStats.value = {
      engine: json.meta?.engine ?? selectedEngine.value,
      cacheHit: Boolean(json.meta?.cache_hit),
      ms: elapsed,
      count: loaded.length,
    }
  } catch {
    historyStats.value = null
  } finally {
    loadingHistory.value = false
  }
}

function handleCompositionEnd(event: CompositionEvent): void {
  lastCompositionEndAt = event.timeStamp
}

function handleTextareaKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()

    // IME-safe check (covers Chrome, Firefox, and Safari WebKit bug 165004)
    if (event.isComposing || event.keyCode === 229) {
      return
    }
    if (lastCompositionEndAt !== null && Math.abs(event.timeStamp - lastCompositionEndAt) < 50) {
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
  logout()
  void router.push({ name: 'login' })
}

onMounted(() => {
  if (typeof HTMLElement !== 'undefined' && !Object.hasOwn(HTMLElement.prototype, 'popover')) {
    const popoverPolyfillUrl = 'https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js'
    void import(/* @vite-ignore */ popoverPolyfillUrl).catch(() => {})
  }
  if (typeof HTMLButtonElement !== 'undefined' && !('commandForElement' in HTMLButtonElement.prototype)) {
    const invokerPolyfillUrl = 'https://esm.run/invokers-polyfill'
    void import(/* @vite-ignore */ invokerPolyfillUrl).catch(() => {})
  }
  void loadCharacters()
  void fetchLLMStatus()
  connectWebSocket(currentRoomId.value)
})

onBeforeUnmount(() => {
  if (reconnectTimer !== null) window.clearTimeout(reconnectTimer)
  if (noticeTimer !== null) window.clearTimeout(noticeTimer)
  if (chapterTimer !== null) window.clearTimeout(chapterTimer)
  if (socket) {
    socket.onclose = null
    socket.close()
  }
})
</script>

<template>
  <div class="tavern-shell" :class="weatherThemeClass">
    <!-- Top Header: Adventurer Profile & Live World Scene Status -->
    <header class="top-bar">
      <div class="brand-group">
        <img src="/favicon.svg" alt="Storing 徽章" class="brand-logo" />
        <div>
          <h1 class="brand-title">Storing</h1>
          <p class="brand-sub">中世紀劍與魔法多 NPC 冒險物語</p>
        </div>
      </div>

      <div class="scene-banner" aria-live="polite">
        <span class="scene-chip is-calendar">📅 {{ displayedStarBanner }}</span>
        <span class="scene-chip">📍 {{ scene.location }}</span>
        <span class="scene-chip">🌤️ {{ scene.weather }}</span>
        <span class="scene-chip">🕰️ {{ scene.time_of_day }}</span>
        <button
          v-if="activeLLMModel"
          type="button"
          class="model-pill"
          :class="{ fallback: isFallbackActive }"
          commandfor="llm-chain-popover"
          command="toggle-popover"
          title="點擊查看即時 AI 模型與備援鏈狀態"
        >
          <span class="model-dot" aria-hidden="true"></span>
          <span>{{ isFallbackActive ? '⚡ 備援' : '🧠' }} {{ activeLLMProvider }} · {{ activeLLMModel }}</span>
        </button>
        <div id="llm-chain-popover" popover class="llm-popover">
          <div class="llm-popover-head">
            <strong>🧠 即時 LLM 備援鏈狀態</strong>
            <button type="button" class="llm-popover-close" commandfor="llm-chain-popover" command="hide-popover" aria-label="關閉">✕</button>
          </div>
          <p class="llm-popover-desc">依 Infisical 順位路由，遇 429 / 402 / 5xx 自動冷卻並切換下一層：</p>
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
                    ? `冷卻 ${node.cooldown_remaining_sec ?? 0}s`
                    : node.name === activeLLMProvider
                      ? '使用中'
                      : '待命'
                }}
              </span>
            </li>
          </ol>
        </div>
        <span class="ws-pill" :class="wsStatus">
          <span class="ws-dot" aria-hidden="true"></span>
          {{ wsStatus === 'connected' ? '酒館傳訊連線中' : wsStatus === 'connecting' ? '連線傳送門…' : '重連中…' }}
        </span>
      </div>

      <div class="adventurer-bar" v-if="user">
        <img v-if="user.picture" :src="user.picture" :alt="user.name" class="user-avatar" referrerpolicy="no-referrer" />
        <div class="user-meta">
          <span class="user-name">{{ adventurerName }}</span>
          <span class="user-role">{{ adventurerSummary }}</span>
        </div>
        <button type="button" class="btn-logout" @click="handleSignOut">離開公會</button>
      </div>
    </header>

    <!-- 3-Column RPG Stage -->
    <div class="workspace-grid">
      <!-- Left Column: Character Sheet, Rooms & Active NPCs -->
      <aside class="panel left-panel" aria-label="冒險者與在場角色">
        <section class="panel-block">
          <div class="panel-head-row">
            <h2 class="panel-heading">🪪 玩家身份卡</h2>
            <button type="button" class="btn-mini-action" :disabled="savingCharacter" @click="handleCreateNewTraveler">
              {{ savingCharacter ? '建立中…' : '＋ 新角色' }}
            </button>
          </div>

          <div class="character-switcher">
            <label for="character-select" class="visually-hidden">切換當前扮演角色</label>
            <select
              id="character-select"
              class="rpg-select"
              :value="activeCharacterId"
              :disabled="loadingCharacters || characters.length === 0"
              @change="handleSwitchCharacter"
            >
              <option v-for="char in characters" :key="char.id" :value="char.id">
                {{ char.name }}（{{ char.visibility_profile.race || '人類' }}）
              </option>
            </select>
          </div>

          <div v-if="activeCharacter" class="identity-preview-card">
            <div class="preview-header">
              <div>
                <strong class="preview-name">{{ activeCharacter.name }}</strong>
                <span class="preview-sub">
                  {{ activeCharacter.visibility_profile.race || '人類' }}
                  <template v-if="activeCharacter.visibility_profile.body_type"> · {{ activeCharacter.visibility_profile.body_type }}</template>
                  · {{ activeCharacter.age ?? 20 }} 歲
                </span>
                <span class="preview-time">📅 {{ formatStarTimeShort(activeCharacter.current_star_time ?? activeStarTime) }}</span>
              </div>
              <button type="button" class="btn-edit-card" @click="openViewCardModal">查看詳情</button>
            </div>

            <div class="preview-zone">
              <span class="zone-label is-public">👁️ 公開外觀（NPC 肉眼可見）</span>
              <p class="zone-note">
                {{ activeCharacter.visibility_profile.appearance_notes || '一般長相' }}
              </p>
              <div v-if="activeCharacter.visibility_profile.visible_equipment.length" class="mini-tags">
                <span
                  v-for="(eq, idx) in activeCharacter.visibility_profile.visible_equipment"
                  :key="`${eq.value}-${idx}`"
                  class="mini-tag is-public"
                  :class="{ 'is-suspected': eq.status === 'suspected', 'is-historical': eq.status === 'historical' }"
                  :title="eq.recorded_at ? `記錄時間：${formatLearnedAt(eq.recorded_at)}` : undefined"
                >
                  {{ eq.value }}
                  <sup v-if="eq.status === 'suspected'">疑</sup>
                  <sup v-else-if="eq.status === 'historical'">舊</sup>
                </span>
              </div>
            </div>

            <div class="preview-zone">
              <span class="zone-label is-private">🔒 身份與經歷（純故事只增不刪）</span>
              <div v-if="hiddenTagsSummary.length" class="mini-tags">
                <span
                  v-for="(item, idx) in hiddenTagsSummary.slice(0, 10)"
                  :key="`${item.group}-${item.text}-${idx}`"
                  class="mini-tag"
                  :class="{ 'is-suspected': item.status === 'suspected', 'is-historical': item.status === 'historical' }"
                  :title="item.recordedAt ? `${formatLearnedAt(item.recordedAt)}${item.note ? ' · ' + item.note : ''}` : item.note || undefined"
                >
                  <em>{{ item.group }}</em> {{ item.text }}
                  <sup v-if="item.status === 'suspected'">疑似</sup>
                  <sup v-else-if="item.status === 'historical'">過往</sup>
                </span>
                <span v-if="hiddenTagsSummary.length > 10" class="mini-more">+{{ hiddenTagsSummary.length - 10 }} 項</span>
              </div>
              <p v-else class="zone-empty">無名旅人狀態——在聊天對話中寫下你的名字與傳奇吧</p>
              <p v-if="activeCharacter.identity_card.backstory" class="zone-backstory">
                {{ activeCharacter.identity_card.backstory }}
              </p>
            </div>

            <p v-if="cardUpdateNotice" class="card-toast" role="status">{{ cardUpdateNotice }}</p>
            <p v-if="characterError" class="sync-hint">{{ characterError }}</p>
          </div>
        </section>

        <section class="panel-block">
          <h2 class="panel-heading">📖 當前章節與冒險足跡</h2>
          <div class="chapter-card">
            <div class="chapter-current">
              <span class="chapter-loc">📍 {{ scene.location }}</span>
              <span class="chapter-meta">{{ scene.weather }} · {{ scene.time_of_day }}</span>
              <p v-if="scene.atmosphere" class="chapter-atmo">{{ scene.atmosphere }}</p>
            </div>
            <div v-if="locationHistory.length" class="footprint-trail" aria-label="冒險足跡">
              <span class="footprint-label">冒險足跡</span>
              <ol class="footprint-list">
                <li
                  v-for="(loc, idx) in locationHistory"
                  :key="`${loc}-${idx}`"
                  class="footprint-step"
                  :class="{ current: idx === locationHistory.length - 1 }"
                >
                  <span>{{ loc }}</span>
                </li>
              </ol>
            </div>
          </div>
        </section>

        <section class="panel-block">
          <h2 class="panel-heading">🧙 在場 NPC（{{ activeNpcs.length }}）</h2>
          <div class="npc-list">
            <article
              v-for="npc in activeNpcs"
              :key="npc.id"
              class="npc-card"
              :class="{ speaking: activeSpeakerId === npc.id, passive: npc.isEngaged === false }"
            >
              <div class="npc-main-row">
                <img v-if="npc.avatar" :src="npc.avatar" :alt="npc.name" class="npc-avatar" />
                <div v-else class="npc-avatar npc-avatar-monogram" :style="{ borderColor: npc.badgeColor }">
                  {{ npc.name.slice(0, 1) }}
                </div>
                <div class="npc-info">
                  <div class="npc-title-row">
                    <strong>{{ npc.name }}</strong>
                    <span v-if="activeSpeakerId === npc.id" class="speaking-tag">詠唱回覆中…</span>
                    <span v-else-if="npc.mobility === 'companion'" class="npc-role-pill is-companion">隨行</span>
                    <span v-else-if="npc.isEngaged === false" class="npc-role-pill is-passive">在旁留意</span>
                  </div>
                  <span class="npc-tags">{{ npc.race }} · {{ npc.rpgClass }}</span>
                  <span v-if="npc.personalityHint" class="npc-personality">{{ npc.personalityHint }}</span>
                  <p class="npc-bio">{{ npc.bio }}</p>
                </div>
              </div>

              <div class="npc-knowledge-bar">
                <button
                  type="button"
                  class="btn-knowledge-toggle"
                  :aria-expanded="expandedNpcId === npc.id"
                  @click="toggleNpcKnowledge(npc.id)"
                >
                  <span>🧠 對你的已知情報（{{ knowledgeForNpc(npc.id).length }}）</span>
                  <span>{{ expandedNpcId === npc.id ? '收起 ▲' : '查看 ▼' }}</span>
                </button>

                <div v-if="expandedNpcId === npc.id" class="npc-knowledge-drawer">
                  <ul v-if="knowledgeForNpc(npc.id).length" class="knowledge-list">
                    <li
                      v-for="fact in knowledgeForNpc(npc.id)"
                      :key="fact.id"
                      class="knowledge-item"
                      :class="{ 'is-suspicion': fact.fact_category === 'suspicion' || fact.is_suspected }"
                    >
                      <div class="knowledge-meta">
                        <span class="k-cat" :class="{ 'is-suspicion': fact.fact_category === 'suspicion' }">
                          {{ KNOWLEDGE_CATEGORY_LABELS[fact.fact_category] ?? fact.fact_category }}
                        </span>
                        <span class="k-src">{{ KNOWLEDGE_SOURCE_LABELS[fact.source_type] ?? fact.source_type }} · {{ fact.source_actor_name }}</span>
                        <time class="k-time">{{ formatLearnedAt(fact) }}</time>
                      </div>
                      <p class="k-content">
                        {{ fact.fact_content }}
                        <em v-if="fact.is_suspected" class="k-suspected-tag">（懷疑）</em>
                      </p>
                    </li>
                  </ul>
                  <p v-else class="knowledge-empty">
                    {{ npc.name }} 目前只看得到你的公開外觀，尚未得知你的姓名、能力或秘密。
                  </p>
                </div>
              </div>
            </article>
          </div>
        </section>
      </aside>

      <!-- Center Column: Live Multi-NPC Streaming Chat -->
      <main class="panel chat-stage">
        <div class="history-toolbar">
          <div class="engine-switch">
            <span class="toolbar-label">熱點歷史引擎：</span>
            <button
              type="button"
              class="engine-pill"
              :class="{ active: selectedEngine === 'go' }"
              @click="selectedEngine = 'go'"
            >
              Go (go-chat)
            </button>
            <button
              type="button"
              class="engine-pill"
              :class="{ active: selectedEngine === 'laravel-swoole' }"
              @click="selectedEngine = 'laravel-swoole'"
            >
              Laravel Swoole
            </button>
            <button type="button" class="btn-history" :disabled="loadingHistory" @click="fetchHistory">
              {{ loadingHistory ? '讀取中…' : '載入歷史紀錄' }}
            </button>
          </div>
          <span v-if="historyStats" class="history-metric">
            engine: <b>{{ historyStats.engine }}</b> · cache_hit: <b>{{ historyStats.cacheHit }}</b> · {{ historyStats.ms }}ms
          </span>
        </div>

        <div ref="chatScrollRef" class="chat-feed" aria-live="polite">
          <div v-if="chapterNotice" class="chapter-transition-pill" role="status">{{ chapterNotice }}</div>
          <div v-if="messages.length === 0" class="empty-chronicle">
            <p class="empty-rune">✦ 冒險日誌已展開 ✦</p>
            <p>向眼前的夥伴打聲招呼，或在對話中描寫離開據點、冒雨前行，讓故事書隨你的步伐展開新章節！</p>
          </div>

          <template v-for="msg in messages" :key="msg.id">
            <!-- Scene Narrator Banner -->
            <article v-if="msg.sender_type === 'narrator'" class="msg-narrator">
              <div class="narrator-label">
                <span>✦ 場景旁白 · {{ msg.scene_snapshot?.location || scene.location }} · {{ msg.scene_snapshot?.weather || scene.weather }} ✦</span>
                <time v-if="formatMessageStarTime(msg)" class="msg-star-time">{{ formatMessageStarTime(msg) }}</time>
                <span v-if="msg.llm_model" class="msg-model-tag" :class="{ fallback: msg.llm_fallback }">
                  {{ msg.llm_fallback ? '備援 · ' : '' }}{{ msg.llm_provider }} / {{ msg.llm_model }}
                </span>
              </div>
              <p class="narrator-text">
                {{ msg.content }}<span v-if="msg.streaming" class="stream-cursor" aria-hidden="true">▍</span>
              </p>
            </article>

            <!-- Player Bubble -->
            <article v-else-if="msg.sender_type === 'user'" class="msg-row is-user">
              <div class="bubble user-bubble">
                <div class="bubble-header">
                  <span>{{ msg.sender_name }}</span>
                  <time v-if="formatMessageStarTime(msg)" class="msg-star-time">{{ formatMessageStarTime(msg) }}</time>
                </div>
                <p class="bubble-body">{{ msg.content }}</p>
              </div>
            </article>

            <!-- NPC Character Card -->
            <article v-else class="msg-row is-npc">
              <img v-if="getNpcAvatar(msg.sender_id)" :src="getNpcAvatar(msg.sender_id)!" :alt="msg.sender_name" class="msg-avatar" />
              <div v-else class="msg-avatar npc-avatar-monogram">{{ msg.sender_name.slice(0, 1) }}</div>
              <div class="bubble npc-bubble">
                <div class="bubble-header">
                  <span>{{ msg.sender_name }}</span>
                  <time v-if="formatMessageStarTime(msg)" class="msg-star-time">{{ formatMessageStarTime(msg) }}</time>
                  <span v-if="msg.llm_model" class="msg-model-tag" :class="{ fallback: msg.llm_fallback }">
                    {{ msg.llm_fallback ? '備援 · ' : '' }}{{ msg.llm_provider }} · {{ msg.llm_model }}
                  </span>
                  <span v-if="msg.streaming" class="typing-indicator">述說中…</span>
                </div>
                <p class="bubble-body">
                  {{ msg.content }}<span v-if="msg.streaming" class="stream-cursor" aria-hidden="true">▍</span>
                </p>
              </div>
            </article>
          </template>

          <!-- Fuzzy Time Advance Confirmation Card (Paused until player confirms) -->
          <aside v-if="pendingTimeConfirmation" class="time-confirm-card" role="status" aria-live="polite">
            <div class="time-confirm-head">
              <strong>⏳ 時間推進確認（旁白與 NPC 已暫停等待確認）</strong>
              <span class="time-confirm-reason">{{ pendingTimeConfirmation.reason }}</span>
            </div>
            <p class="time-confirm-quote">「{{ pendingTimeConfirmation.original_text }}」</p>
            <p class="time-confirm-current">
              目前時間：<b>{{ formatStarTimeShort(pendingTimeConfirmation.current_time) }}</b>
            </p>
            <div class="time-confirm-actions">
              <button
                v-for="opt in pendingTimeConfirmation.options"
                :key="opt.id"
                type="button"
                class="time-confirm-btn"
                :class="{ recommended: opt.next_morning }"
                @click="confirmTimeAdvance(opt.id)"
              >
                {{ opt.next_morning ? '★ 推薦：' : '' }}{{ opt.label }}
              </button>
            </div>
          </aside>
        </div>

        <form ref="chatFormRef" class="composer" @submit.prevent="sendChatMessage">
          <label for="rpg-chat-input" class="visually-hidden">對酒館裡的 NPC 說點什麼</label>
          <textarea
            id="rpg-chat-input"
            v-model="draftMessage"
            rows="2"
            class="composer-input"
            placeholder="輸入對話內容…（Enter 送出，Shift+Enter 換行，完整支援繁中輸入法）"
            @compositionend="handleCompositionEnd"
            @keydown="handleTextareaKeydown"
          ></textarea>
          <button
            type="submit"
            class="btn-send"
            :disabled="wsStatus !== 'connected' || !draftMessage.trim()"
          >
            發言 ⚔️
          </button>
        </form>
      </main>

      <!-- Right Column: Scene Director Controls -->
      <aside class="panel right-panel" aria-label="場景導演控制面板">
        <section class="panel-block">
          <h2 class="panel-heading">🌩️ 觸發天氣變化</h2>
          <p class="director-hint">點擊立即切換現場天候，喚醒場景旁白並讓在場 NPC 依序回應。</p>
          <div class="chip-grid">
            <button
              v-for="w in WEATHERS"
              :key="w"
              type="button"
              class="director-btn"
              :class="{ active: scene.weather === w }"
              :disabled="wsStatus !== 'connected'"
              @click="triggerSceneChange({ weather: w })"
            >
              {{ w }}
            </button>
          </div>
        </section>

        <section class="panel-block">
          <h2 class="panel-heading">📅 星歷推進與王國年歷</h2>
          <p class="director-hint">手動快轉遊戲星歷時間（或直接於聊天敘事「過了三個月」）：</p>
          <div class="chip-grid">
            <button type="button" class="director-btn" :disabled="wsStatus !== 'connected'" @click="advanceQuickTime({ hours: 1 })">
              +1 小時
            </button>
            <button type="button" class="director-btn" :disabled="wsStatus !== 'connected'" @click="advanceNextMorning">
              隔天清晨 06:00
            </button>
            <button type="button" class="director-btn" :disabled="wsStatus !== 'connected'" @click="advanceQuickTime({ days: 1 })">
              +1 天
            </button>
            <button type="button" class="director-btn" :disabled="wsStatus !== 'connected'" @click="advanceQuickTime({ months: 1 })">
              +1 個月
            </button>
            <button type="button" class="director-btn" :disabled="wsStatus !== 'connected'" @click="advanceQuickTime({ months: 3 })">
              +3 個月
            </button>
          </div>
          <label class="field-label calendar-switch-label">
            <span>切換顯示王國曆法</span>
            <select v-model="selectedCalendarId" class="rpg-select">
              <option v-for="cal in calendars" :key="cal.id" :value="cal.id">
                {{ formatCalendarOptionLabel(cal, activeStarTime.year) }}
              </option>
            </select>
          </label>
        </section>

        <section class="panel-block">
          <h2 class="panel-heading">🕰️ 切換時辰</h2>
          <div class="chip-grid">
            <button
              v-for="t in TIMES"
              :key="t"
              type="button"
              class="director-btn"
              :class="{ active: scene.time_of_day === t }"
              :disabled="wsStatus !== 'connected'"
              @click="triggerSceneChange({ time_of_day: t })"
            >
              {{ t }}
            </button>
          </div>
        </section>

        <section class="panel-block">
          <h2 class="panel-heading">🏰 自訂場景地點</h2>
          <form class="location-form" @submit.prevent="applyCustomLocation">
            <label for="custom-location" class="visually-hidden">輸入新地點</label>
            <input
              id="custom-location"
              v-model="customLocation"
              type="text"
              class="rpg-input"
              placeholder="例如：古老地下城入口"
            />
            <button type="submit" class="btn-secondary" :disabled="wsStatus !== 'connected' || !customLocation.trim()">
              切換場景
            </button>
          </form>
        </section>

        <section class="panel-block atmosphere-box">
          <h2 class="panel-heading">✨ 當前世界氛圍</h2>
          <p class="atmosphere-text">{{ scene.atmosphere }}</p>
        </section>

        <section v-if="llmStatus" class="panel-block llm-panel-box">
          <h2 class="panel-heading">🧠 即時 AI 模型引擎</h2>
          <div class="llm-active-line" :class="{ fallback: isFallbackActive }">
            <span class="model-dot" aria-hidden="true"></span>
            <span class="llm-active-name">{{ activeLLMProvider }}</span>
            <code class="llm-active-model">{{ activeLLMModel }}</code>
          </div>
          <ol class="llm-mini-chain">
            <li
              v-for="(node, idx) in llmStatus.chain"
              :key="node.name"
              :class="{ active: node.name === activeLLMProvider && node.healthy, cooling: !node.healthy }"
            >
              <span>{{ idx + 1 }}. {{ node.name }}</span>
              <span class="mini-status">
                {{ !node.healthy ? `冷卻 ${node.cooldown_remaining_sec ?? 0}s` : node.name === activeLLMProvider ? '主力運作' : '備援待命' }}
              </span>
            </li>
          </ol>
        </section>
      </aside>
    </div>
    <CharacterCardModal
      :open="cardModalOpen"
      :mode="cardModalMode"
      :character="activeCharacter"
      :saving="savingCharacter"
      @close="cardModalOpen = false"
      @create="handleCreateCard"
    />
  </div>
</template>

<style scoped>
.tavern-shell {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(circle at 18% 12%, rgba(224, 122, 61, 0.14), transparent 42%),
    radial-gradient(circle at 82% 8%, rgba(76, 201, 240, 0.12), transparent 40%),
    linear-gradient(180deg, #0f0c14 0%, #0a080d 100%);
  transition: background 0.6s ease;
}

.tavern-shell.weather-chilly {
  background:
    radial-gradient(circle at 20% 10%, rgba(76, 201, 240, 0.18), transparent 45%),
    radial-gradient(circle at 82% 14%, rgba(120, 150, 220, 0.14), transparent 42%),
    linear-gradient(180deg, #0b101a 0%, #090a12 100%);
}

.tavern-shell.weather-storm {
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
  font-family: var(--font-display);
  font-size: 1.15rem;
  letter-spacing: 0.08em;
  color: var(--accent-gold);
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

.user-avatar {
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 50%;
  border: 1.5px solid var(--accent-gold);
  object-fit: cover;
}

.user-meta {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}

.user-name {
  font-size: 0.88rem;
  font-weight: 600;
}

.user-role {
  font-size: 0.74rem;
  color: var(--accent-gold);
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

.workspace-grid {
  flex: 1;
  display: grid;
  grid-template-columns: 19rem minmax(0, 1fr) 17.5rem;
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

.left-panel,
.right-panel {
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

.knowledge-item.is-suspicion {
  background: rgba(156, 163, 175, 0.12);
  border-style: dashed;
  border-color: rgba(240, 173, 78, 0.45);
}

.k-cat.is-suspicion {
  background: rgba(240, 173, 78, 0.2);
  color: #f6c97a;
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

.npc-knowledge-bar {
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  padding-top: 0.45rem;
}

.btn-knowledge-toggle {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.3rem 0.5rem;
  border-radius: 0.45rem;
  border: 1px solid rgba(76, 201, 240, 0.25);
  background: rgba(76, 201, 240, 0.08);
  color: #bceeff;
  font-size: 0.73rem;
  cursor: pointer;
}

.npc-knowledge-drawer {
  margin-top: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.knowledge-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.knowledge-item {
  padding: 0.45rem 0.55rem;
  border-radius: 0.5rem;
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.knowledge-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.68rem;
  color: var(--text-muted);
}

.k-cat {
  padding: 0.05rem 0.35rem;
  border-radius: 999px;
  background: rgba(214, 168, 86, 0.16);
  color: var(--accent-gold);
}

.k-src {
  color: #cdeeff;
}

.k-time {
  margin-left: auto;
}

.k-del {
  border: 0;
  background: transparent;
  color: #ff9c9c;
  cursor: pointer;
  padding: 0 0.2rem;
  font-size: 0.85rem;
}

.k-content {
  margin: 0.25rem 0 0;
  font-size: 0.76rem;
  color: var(--text-parchment);
}

.knowledge-empty {
  margin: 0;
  font-size: 0.72rem;
  color: var(--text-muted);
}

.knowledge-add-form {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding-top: 0.35rem;
  border-top: 1px dashed rgba(255, 255, 255, 0.1);
}

.k-form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.3rem;
}

.k-form-submit-row {
  display: flex;
  gap: 0.3rem;
}

.k-select,
.k-input {
  width: 100%;
  padding: 0.32rem 0.45rem;
  border-radius: 0.42rem;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: rgba(10, 8, 14, 0.9);
  font-size: 0.74rem;
}

.k-btn-add {
  padding: 0 0.65rem;
  border-radius: 0.42rem;
  border: 1px solid var(--border-gold);
  background: rgba(214, 168, 86, 0.2);
  color: var(--text-parchment);
  font-size: 0.74rem;
  cursor: pointer;
  flex-shrink: 0;
}

.k-btn-add:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.npc-card.speaking {
  border-color: var(--accent-arcane);
  box-shadow: 0 0 18px rgba(76, 201, 240, 0.28);
}

.npc-avatar {
  width: 3.2rem;
  height: 3.2rem;
  border-radius: 0.65rem;
  object-fit: cover;
  border: 1px solid var(--border-gold);
  flex-shrink: 0;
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

.history-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.65rem 1rem;
  border-bottom: 1px solid rgba(214, 168, 86, 0.2);
  background: rgba(12, 10, 17, 0.65);
}

.engine-switch {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.toolbar-label {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.engine-pill,
.btn-history {
  padding: 0.28rem 0.65rem;
  border-radius: 999px;
  font-size: 0.76rem;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: transparent;
  cursor: pointer;
}

.engine-pill.active {
  background: rgba(214, 168, 86, 0.22);
  border-color: var(--accent-gold);
  color: var(--text-parchment);
}

.btn-history {
  border-color: var(--border-arcane);
  color: #bceeff;
}

.history-metric {
  font-size: 0.76rem;
  color: var(--accent-emerald);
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

@media (max-width: 1120px) {
  .workspace-grid {
    grid-template-columns: 1fr;
  }

  .left-panel,
  .right-panel,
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

.knowledge-item.is-suspected {
  filter: grayscale(100%);
  opacity: 0.7;
  border-style: dashed;
}

.k-suspected-tag {
  font-style: normal;
  font-size: 0.68rem;
  color: #cfcfcf;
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
  opacity: 0.86;
  border-style: dashed;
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
</style>
