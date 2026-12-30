<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { formatRelativeTimeZh, useAdminInspector } from '@/composables/useAdminInspector'
import { useAuth } from '@/composables/useAuth'
import type {
  AdminHistoricalItemGroup,
  AdminNpcSummary,
  AdminPersonalityProfile,
  AdminPlayerCharacterSummary,
} from '@/types/admin'

const route = useRoute()
const router = useRouter()
const { user } = useAuth()

const {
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
} = useAdminInspector()

const customStarYear = ref(1100)
const customStarMonth = ref(1)
const customStarDay = ref(1)
const customStarHour = ref(8)
const customStarMinute = ref(0)
const customStarTsInput = ref('')
const debugKeyDraft = ref('')
const copyNotice = ref('')
const activeReservedNotice = ref('')

const PERSONALITY_LABELS: Array<{ key: keyof Pick<AdminPersonalityProfile, 'courage' | 'suspicion' | 'proactivity' | 'altruism' | 'extroversion' | 'directness' | 'integrity'>; label: string }> = [
  { key: 'courage', label: '勇氣 (courage)' },
  { key: 'suspicion', label: '疑心 (suspicion)' },
  { key: 'proactivity', label: '行動力 (proactivity)' },
  { key: 'altruism', label: '利他性 (altruism)' },
  { key: 'extroversion', label: '外向度 (extroversion)' },
  { key: 'directness', label: '直率度 (directness)' },
  { key: 'integrity', label: '廉潔守信 (integrity)' },
]

const ATTRIBUTE_LABELS: Array<{ key: 'strength' | 'constitution' | 'agility' | 'magic'; label: string }> = [
  { key: 'strength', label: '力量 (strength)' },
  { key: 'constitution', label: '體質 (constitution)' },
  { key: 'agility', label: '敏捷 (agility)' },
  { key: 'magic', label: '魔力 (magic)' },
]

const selectedNpcId = computed(() => (typeof route.params.npcId === 'string' ? route.params.npcId : ''))
const selectedCharacterId = computed(() => (typeof route.params.characterId === 'string' ? route.params.characterId : ''))

function syncStateFromRoute(): void {
  if (route.name === 'admin-characters' || route.name === 'admin-character-detail') {
    entityKind.value = 'character'
  } else if (route.name === 'admin-creatures' || route.name === 'admin-creature-detail') {
    entityKind.value = 'creature'
  } else {
    entityKind.value = 'sentient'
  }

  const qWorld = typeof route.query.world_id === 'string' ? route.query.world_id : ''
  if (qWorld) worldId.value = qWorld

  const qSort = route.query.sort_by === 'created_at' ? 'created_at' : 'star_time'
  sortBy.value = qSort

  const qChar = typeof route.query.as_of_character_id === 'string' ? route.query.as_of_character_id : ''
  const qTs = typeof route.query.as_of_star_timestamp === 'string' ? Number(route.query.as_of_star_timestamp) : NaN
  if (qChar) {
    anchorMode.value = 'character'
    asOfCharacterId.value = qChar
    asOfStarTimestamp.value = null
  } else if (!Number.isNaN(qTs) && qTs >= 0) {
    anchorMode.value = 'timestamp'
    asOfStarTimestamp.value = qTs
    asOfCharacterId.value = ''
    customStarTsInput.value = String(qTs)
  } else {
    anchorMode.value = 'omniscient'
    asOfCharacterId.value = ''
    asOfStarTimestamp.value = null
  }
}

function syncUrlQuery(): void {
  const query: Record<string, string> = {
    world_id: worldId.value,
    sort_by: sortBy.value,
  }
  if (anchorMode.value === 'character' && asOfCharacterId.value) {
    query.as_of_character_id = asOfCharacterId.value
  } else if (anchorMode.value === 'timestamp' && asOfStarTimestamp.value !== null) {
    query.as_of_star_timestamp = String(asOfStarTimestamp.value)
  }
  void router.replace({
    name:
      route.name ??
      (entityKind.value === 'character'
        ? 'admin-characters'
        : entityKind.value === 'creature'
          ? 'admin-creatures'
          : 'admin-npcs'),
    params: route.params,
    query,
  })
}

async function reloadAll(): Promise<void> {
  if (entityKind.value === 'character') {
    if (selectedCharacterId.value) {
      await Promise.all([fetchCharacters(), fetchCharacterDetail(selectedCharacterId.value)])
      return
    }
    const list = await fetchCharacters()
    if (list.length > 0 && !forbidden.value) {
      const first = list[0]
      if (first) {
        await router.replace({
          name: 'admin-character-detail',
          params: { characterId: first.id },
          query: Object.fromEntries(buildSliceQueryParams(false).entries()),
        })
      }
    }
    return
  }
  if (selectedNpcId.value) {
    await Promise.all([fetchNpcs(), fetchNpcDetail(selectedNpcId.value)])
    return
  }
  const list = await fetchNpcs()
  if (list.length > 0 && !forbidden.value) {
    const first = list[0]
    if (first) {
      await router.replace({
        name: entityKind.value === 'creature' ? 'admin-creature-detail' : 'admin-npc-detail',
        params: { npcId: first.id },
        query: Object.fromEntries(buildSliceQueryParams(false).entries()),
      })
    }
  }
}

function switchEntityKind(kind: 'sentient' | 'creature' | 'character'): void {
  activeReservedNotice.value = ''
  entityKind.value = kind
  const targetName =
    kind === 'character' ? 'admin-characters' : kind === 'creature' ? 'admin-creatures' : 'admin-npcs'
  void router.push({
    name: targetName,
    query: Object.fromEntries(buildSliceQueryParams(false).entries()),
  })
}

function selectNpc(npc: AdminNpcSummary): void {
  void router.push({
    name: entityKind.value === 'creature' ? 'admin-creature-detail' : 'admin-npc-detail',
    params: { npcId: npc.id },
    query: Object.fromEntries(buildSliceQueryParams(false).entries()),
  })
}

function selectCharacter(ch: AdminPlayerCharacterSummary): void {
  void router.push({
    name: 'admin-character-detail',
    params: { characterId: ch.id },
    query: Object.fromEntries(buildSliceQueryParams(false).entries()),
  })
}

function handleModeChange(mode: 'character' | 'timestamp' | 'omniscient'): void {
  anchorMode.value = mode
  if (mode === 'character' && !asOfCharacterId.value && characters.value.length > 0) {
    asOfCharacterId.value = characters.value[0]?.id ?? ''
  }
  if (mode === 'timestamp' && asOfStarTimestamp.value === null) {
    const fallbackTs = detail.value?.meta.eval_star_timestamp ?? characters.value[0]?.current_star_timestamp ?? 570240480
    asOfStarTimestamp.value = fallbackTs
    customStarTsInput.value = String(fallbackTs)
  }
  if (mode === 'omniscient') {
    asOfCharacterId.value = ''
    asOfStarTimestamp.value = null
  }
  syncUrlQuery()
  void reloadAll()
}

function handleCharacterAnchorChange(ev: Event): void {
  asOfCharacterId.value = (ev.target as HTMLSelectElement).value
  anchorMode.value = 'character'
  syncUrlQuery()
  void reloadAll()
}

function applyTimestampAnchor(ts: number): void {
  const safeTs = Math.max(0, Math.floor(ts))
  anchorMode.value = 'timestamp'
  asOfCharacterId.value = ''
  asOfStarTimestamp.value = safeTs
  customStarTsInput.value = String(safeTs)
  syncUrlQuery()
  if (entityKind.value === 'character' && selectedCharacterId.value) {
    void fetchCharacterDetail(selectedCharacterId.value)
  } else if (selectedNpcId.value) {
    void fetchNpcDetail(selectedNpcId.value)
  } else {
    void reloadAll()
  }
}

function applyManualStarDate(): void {
  const totalDays = (customStarYear.value * 360) + ((customStarMonth.value - 1) * 30) + (customStarDay.value - 1)
  const ts = (totalDays * 1440) + (customStarHour.value * 60) + customStarMinute.value
  applyTimestampAnchor(ts)
}

function applyRawTimestampInput(): void {
  const parsed = Number(customStarTsInput.value)
  if (!Number.isNaN(parsed) && parsed >= 0) {
    applyTimestampAnchor(parsed)
  }
}

function stepKeyframe(delta: -1 | 1): void {
  const kfs =
    entityKind.value === 'character'
      ? (characterDetail.value?.meta.keyframes ?? [])
      : (detail.value?.meta.keyframes ?? [])
  if (kfs.length === 0) return
  const currentTs =
    entityKind.value === 'character'
      ? characterDetail.value?.meta.anchor.as_of_star_timestamp
      : detail.value?.meta.anchor.as_of_star_timestamp
  if (currentTs === null || currentTs === undefined) {
    const target = delta > 0 ? kfs[0] : kfs[kfs.length - 1]
    if (target) applyTimestampAnchor(target.star_timestamp)
    return
  }
  if (delta > 0) {
    const nextKf = kfs.find((kf) => kf.star_timestamp > currentTs) ?? kfs[kfs.length - 1]
    if (nextKf) applyTimestampAnchor(nextKf.star_timestamp)
    return
  }
  let prevKf = kfs[0]
  for (const kf of kfs) {
    if (kf.star_timestamp < currentTs) {
      prevKf = kf
    }
  }
  if (prevKf) applyTimestampAnchor(prevKf.star_timestamp)
}

function toggleSortBy(nextSort: 'star_time' | 'created_at'): void {
  sortBy.value = nextSort
  syncUrlQuery()
  if (entityKind.value === 'character' && selectedCharacterId.value) {
    void fetchCharacterDetail(selectedCharacterId.value)
  } else if (selectedNpcId.value) {
    void fetchNpcDetail(selectedNpcId.value)
  }
}

function handleDialogueCharacterChange(ev: Event): void {
  dialogueCharacterId.value = (ev.target as HTMLSelectElement).value
  if (selectedNpcId.value) {
    void fetchNpcDetail(selectedNpcId.value)
  }
}

async function handleCopyJson(): Promise<void> {
  if (!rawDetailJson.value) return
  try {
    await navigator.clipboard.writeText(rawDetailJson.value)
    copyNotice.value = '已複製同源 API JSON 快照'
  } catch {
    copyNotice.value = '複製失敗（請檢查剪貼簿權限）'
  }
  window.setTimeout(() => {
    copyNotice.value = ''
  }, 2600)
}

async function handleCopySliceLink(): Promise<void> {
  try {
    await navigator.clipboard.writeText(window.location.href)
    copyNotice.value = '已複製當前時空切片連結'
  } catch {
    copyNotice.value = '複製失敗'
  }
  window.setTimeout(() => {
    copyNotice.value = ''
  }, 2600)
}

function submitDebugKey(): void {
  debugKey.value = debugKeyDraft.value.trim()
  void reloadAll()
}

function openReservedSlotNotice(label: string): void {
  activeReservedNotice.value = `「${label}」為模組化擴充預留分頁；本單先於 NPC / 獸類視圖提供單一道具履歷展開。`
}

function mortalityBadgeLabel(status: string): string {
  switch (status) {
    case 'natural_death':
      return '自然壽終'
    case 'story_death':
      return '劇情死亡'
    default:
      return '存活'
  }
}

function presenceBadgeLabel(status: string): string {
  switch (status) {
    case 'errand':
      return '分頭辦事中'
    case 'departed':
    case 'absent':
      return '已離場'
    case 'traveling':
      return '移動中'
    case 'dead':
      return '已死亡'
    default:
      return '在場'
  }
}

function errandPhaseLabel(phase: string): string {
  switch (phase) {
    case 'traveling_to_errand':
      return '前往辦事地點途中'
    case 'at_errand':
      return '位於辦事地點執行中'
    case 'returning_to_reunion':
      return '返程前往會合點'
    case 'waiting_reunion':
      return '於會合點等候中'
    case 'timed_out':
      return '逾時未會合 · 已先行離開'
    default:
      return phase
  }
}

function itemGroupLabel(group: AdminHistoricalItemGroup): string {
  return group.currently_held_by_npc ? '目前持有' : '曾經持有（已轉出／離手）'
}

watch(
  () => [route.name, route.params.npcId, route.params.characterId],
  () => {
    syncStateFromRoute()
    void reloadAll()
  },
)

watch([statusFilter, searchQuery], () => {
  if (entityKind.value === 'character') {
    void fetchCharacters()
  } else {
    void fetchNpcs()
  }
})

onMounted(() => {
  syncStateFromRoute()
  void reloadAll()
})
</script>

<template>
  <div class="admin-shell">
    <!-- Top Modular Multi-Entity Navigation Bar -->
    <header class="admin-topbar">
      <div class="topbar-brand">
        <span class="brand-badge">GOD MODE</span>
        <div>
          <h1 class="brand-title">Taleweaving 世界實體觀測台</h1>
          <p class="brand-sub">Admin World Inspector · Single Source of Truth Time-Slice Console</p>
        </div>
      </div>

      <nav class="entity-tabs" aria-label="後台實體模組分頁">
        <button
          type="button"
          class="entity-tab"
          :class="{ active: entityKind === 'sentient' && !activeReservedNotice }"
          @click="switchEntityKind('sentient')"
        >
          智慧 NPC ({{ counts.sentient }})
        </button>
        <button
          type="button"
          class="entity-tab"
          :class="{ active: entityKind === 'creature' && !activeReservedNotice }"
          @click="switchEntityKind('creature')"
        >
          獸類・坐騎・怪物 ({{ counts.creature }})
        </button>
        <button
          type="button"
          class="entity-tab"
          :class="{ active: entityKind === 'character' && !activeReservedNotice }"
          data-testid="tab-player-characters"
          @click="switchEntityKind('character')"
        >
          玩家角色 ({{ counts.characters ?? characters.length }})
        </button>
        <button
          type="button"
          class="entity-tab reserved"
          title="由右側 NPC 持有/歷史道具點擊展開"
          @click="openReservedSlotNotice('道具履歷總覽')"
        >
          道具履歷 <span class="slot-pill">預留</span>
        </button>
        <button
          type="button"
          class="entity-tab reserved"
          @click="openReservedSlotNotice('場景與商號時代')"
        >
          場景時代 <span class="slot-pill">預留</span>
        </button>
        <button
          type="button"
          class="entity-tab reserved"
          @click="openReservedSlotNotice('LLM 推論日誌')"
        >
          LLM 日誌 <span class="slot-pill">預留</span>
        </button>
      </nav>

      <div class="topbar-actions">
        <button
          type="button"
          class="btn-action primary"
          :disabled="!rawDetailJson"
          data-testid="copy-json-btn"
          @click="void handleCopyJson()"
        >
          📋 複製同源 JSON
        </button>
        <button
          type="button"
          class="btn-action"
          data-testid="copy-link-btn"
          @click="void handleCopySliceLink()"
        >
          🔗 複製切片連結
        </button>
        <button type="button" class="btn-action" @click="void router.push({ name: 'story' })">
          ← 返回冒險舞台
        </button>
      </div>
    </header>

    <div v-if="copyNotice" class="toast-banner" role="status">{{ copyNotice }}</div>
    <div v-if="activeReservedNotice" class="reserved-banner" role="note">
      <span>{{ activeReservedNotice }}</span>
      <button type="button" class="btn-mini" @click="activeReservedNotice = ''">關閉</button>
    </div>

    <!-- 403 Forbidden / Auth Gate -->
    <section v-if="forbidden" class="forbidden-card" data-testid="admin-forbidden">
      <h2>🔒 僅限世界擁有者與授權除錯代理存取（403 Forbidden）</h2>
      <p>
        當前帳號（{{ user?.email || '未登入' }}）未通過 Google JWKS 管理員白名單驗證。
        所有 <code>/v1/admin/*</code> 端點嚴禁未授權或未驗簽存取。
      </p>
      <div class="debug-unlock-row">
        <input
          v-model="debugKeyDraft"
          type="password"
          class="admin-input"
          placeholder="選填：輸入 Infisical ADMIN_DEBUG_API_KEY（Agent / 本機除錯）"
          @keydown.enter="submitDebugKey"
        />
        <button type="button" class="btn-action primary" @click="submitDebugKey">以 Debug Key 驗證</button>
      </div>
    </section>

    <div v-else class="admin-layout">
      <!-- Left Directory Sidebar -->
      <aside class="directory-sidebar" aria-label="實體清單">
        <div class="sidebar-controls">
          <div class="world-row">
            <label for="admin-world-select" class="ctrl-label">世界</label>
            <select id="admin-world-select" v-model="worldId" class="admin-select" @change="void reloadAll()">
              <option v-for="w in worlds" :key="w.id" :value="w.id">{{ w.name }} ({{ w.id }})</option>
              <option v-if="worlds.length === 0" value="world_medieval">Taleweaving (world_medieval)</option>
            </select>
          </div>
          <input
            v-model="searchQuery"
            type="search"
            class="admin-input"
            placeholder="搜尋中英名 / 別名 / ID / 種族 / 職業…"
          />
          <div v-if="entityKind !== 'character'" class="status-pills">
            <button
              v-for="opt in [
                { key: 'all', label: `全部 (${counts.total})` },
                { key: 'present', label: `在場 (${counts.present})` },
                { key: 'errand', label: `分頭 (${counts.errand})` },
                { key: 'departed', label: `離場 (${counts.departed})` },
                { key: 'dead', label: `死亡 (${counts.dead})` },
              ]"
              :key="opt.key"
              type="button"
              class="pill-btn"
              :class="{ active: statusFilter === opt.key }"
              @click="statusFilter = opt.key as typeof statusFilter"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div v-if="loadingList" class="sidebar-empty">載入世界實體中…</div>
        <template v-else-if="entityKind === 'character'">
          <div v-if="playerCharacters.length === 0" class="sidebar-empty">查無符合條件的玩家角色</div>
          <ul v-else class="npc-list" data-testid="character-list">
            <li
              v-for="ch in playerCharacters"
              :key="ch.id"
              class="npc-list-item"
              :class="{ selected: ch.id === selectedCharacterId }"
              @click="selectCharacter(ch)"
            >
              <div class="npc-thumb">
                <img v-if="ch.avatar_url" :src="ch.avatar_url" :alt="ch.name" />
                <span v-else class="thumb-fallback">🧭</span>
              </div>
              <div class="npc-list-meta">
                <div class="npc-list-title">
                  <strong class="npc-list-name" :title="ch.name">{{ ch.name }}</strong>
                </div>
                <div class="npc-list-id mono-id" :title="ch.id">{{ ch.id }}</div>
                <div class="npc-list-sub">
                  <span>{{ ch.race }} · {{ ch.gender }} · {{ ch.lifespan.age_at_anchor_years }} 歲</span>
                </div>
                <div class="npc-list-badges">
                  <span v-if="ch.is_active" class="mini-badge present">使用中</span>
                  <span class="mini-badge neutral">{{ ch.starting_location || '未知地點' }}</span>
                  <span v-if="ch.base_attributes" class="mini-badge neutral">
                    力{{ ch.base_attributes.strength ?? 50 }} 體{{ ch.base_attributes.constitution ?? 50 }} 敏{{ ch.base_attributes.agility ?? 50 }} 魔{{ ch.base_attributes.magic ?? 50 }}
                  </span>
                </div>
              </div>
            </li>
          </ul>
        </template>
        <div v-else-if="npcs.length === 0" class="sidebar-empty">查無符合條件的實體</div>
        <ul v-else class="npc-list">
          <li
            v-for="npc in npcs"
            :key="npc.id"
            class="npc-list-item"
            :class="{ selected: npc.id === selectedNpcId }"
            @click="selectNpc(npc)"
          >
            <div class="npc-thumb">
              <img v-if="npc.avatar_url" :src="npc.avatar_url" :alt="npc.effective_name" />
              <span v-else class="thumb-fallback">{{ npc.entity_kind === 'creature' ? '🐾' : '🎭' }}</span>
            </div>
            <div class="npc-list-meta">
              <div class="npc-list-title">
                <strong class="npc-list-name" :title="npc.effective_name">{{ npc.effective_name }}</strong>
              </div>
              <div class="npc-list-id mono-id" :title="npc.id">{{ npc.id }}</div>
              <div class="npc-list-sub">
                <template v-if="npc.effective_canonical_name || npc.canonical_name">
                  <span>{{ npc.effective_canonical_name || npc.canonical_name }}</span>
                  <span> · </span>
                </template>
                <span>{{ npc.race }} · {{ npc.lifespan.age_at_anchor_years }} 歲</span>
              </div>
              <div class="npc-list-badges">
                <span class="mini-badge" :class="npc.filter_status">{{ presenceBadgeLabel(npc.presence_status) }}</span>
                <span v-if="npc.lifespan.mortality_status !== 'alive'" class="mini-badge dead">
                  {{ mortalityBadgeLabel(npc.lifespan.mortality_status) }}
                </span>
                <span class="mini-badge neutral">{{ npc.rpg_class || npc.entity_kind }}</span>
              </div>
            </div>
          </li>
        </ul>
      </aside>

      <!-- Main Time-Slice Inspector Workspace -->
      <main class="inspector-main">
        <!-- Sticky Top Time-Anchor Bar -->
        <section class="time-anchor-bar" aria-label="時空觀測錨點列">
          <div class="anchor-modes">
            <label v-if="entityKind !== 'character'" class="mode-radio" :class="{ active: anchorMode === 'character' }">
              <input
                type="radio"
                name="anchor_mode"
                value="character"
                :checked="anchorMode === 'character'"
                @change="handleModeChange('character')"
              />
              <span>跟隨角色視角</span>
              <select
                v-if="characters.length > 0"
                class="admin-select compact"
                :value="asOfCharacterId"
                :disabled="anchorMode !== 'character'"
                data-testid="anchor-character-select"
                @change="handleCharacterAnchorChange"
              >
                <option v-for="ch in characters" :key="ch.id" :value="ch.id">
                  {{ ch.name }} · {{ ch.current_star_label }} ({{ ch.starting_location || '未知地點' }})
                </option>
              </select>
            </label>

            <label class="mode-radio" :class="{ active: anchorMode === 'timestamp' }">
              <input
                type="radio"
                name="anchor_mode"
                value="timestamp"
                :checked="anchorMode === 'timestamp'"
                @change="handleModeChange('timestamp')"
              />
              <span>自由／事件切面</span>
            </label>

            <label class="mode-radio" :class="{ active: anchorMode === 'omniscient' }">
              <input
                type="radio"
                name="anchor_mode"
                value="omniscient"
                :checked="anchorMode === 'omniscient'"
                @change="handleModeChange('omniscient')"
              />
              <span>上帝全知總覽（T = ∞）</span>
            </label>

            <div class="sort-toggle" role="group" aria-label="時間排序切換">
              <button
                type="button"
                class="sort-btn"
                :class="{ active: sortBy === 'star_time' }"
                data-testid="sort-star-btn"
                @click="toggleSortBy('star_time')"
              >
                依星歷時間
              </button>
              <button
                type="button"
                class="sort-btn"
                :class="{ active: sortBy === 'created_at' }"
                data-testid="sort-created-btn"
                @click="toggleSortBy('created_at')"
              >
                依現實寫入時間
              </button>
            </div>
          </div>

          <!-- Keyframe Scrubber + Custom Timestamp Input (Player Character) -->
          <div v-if="entityKind === 'character' && characterDetail" class="scrubber-row">
            <div class="anchor-readout">
              <span class="anchor-badge" :class="characterDetail.meta.anchor.is_omniscient ? 'omniscient' : 'sliced'">
                🕰️ 錨點 T：{{ characterDetail.meta.anchor.is_omniscient ? `角色當前進度 (${characterDetail.meta.eval_star_label})` : characterDetail.meta.anchor.as_of_star_label }}
              </span>
              <span class="mono-dim">ts={{ characterDetail.meta.eval_star_timestamp }}</span>
            </div>

            <div class="keyframe-strip">
              <button type="button" class="btn-mini" @click="stepKeyframe(-1)">◀ 上一事件</button>
              <div class="keyframe-nodes">
                <button
                  v-for="(kf, idx) in characterDetail.meta.keyframes"
                  :key="`${kf.kind}-${kf.star_timestamp}-${idx}`"
                  type="button"
                  class="kf-node"
                  :class="{ future: kf.is_future, current: characterDetail.meta.anchor.as_of_star_timestamp === kf.star_timestamp }"
                  :title="`${kf.star_label} · ${kf.label}`"
                  @click="applyTimestampAnchor(kf.star_timestamp)"
                >
                  <span class="kf-dot">●</span>
                  <span class="kf-label">{{ kf.label }}</span>
                </button>
              </div>
              <button type="button" class="btn-mini" @click="stepKeyframe(1)">下一事件 ▶</button>
            </div>

            <div v-if="anchorMode === 'timestamp'" class="manual-ts-row">
              <input v-model.number="customStarYear" type="number" class="ts-num" aria-label="星歷年" /> 年
              <input v-model.number="customStarMonth" type="number" min="1" max="12" class="ts-num sm" aria-label="月" /> 月
              <input v-model.number="customStarDay" type="number" min="1" max="30" class="ts-num sm" aria-label="日" /> 日
              <input v-model.number="customStarHour" type="number" min="0" max="23" class="ts-num sm" aria-label="時" />:
              <input v-model.number="customStarMinute" type="number" min="0" max="59" class="ts-num sm" aria-label="分" />
              <button type="button" class="btn-mini" @click="applyManualStarDate">套用日期</button>
              <span class="divider-pipe">|</span>
              <input
                v-model="customStarTsInput"
                type="text"
                class="ts-raw"
                placeholder="star_timestamp"
                @keydown.enter="applyRawTimestampInput"
              />
              <button type="button" class="btn-mini" @click="applyRawTimestampInput">跳轉 ts</button>
            </div>
          </div>

          <!-- Keyframe Scrubber + Custom Timestamp Input (NPC / Creature) -->
          <div v-else-if="entityKind !== 'character' && detail" class="scrubber-row">
            <div class="anchor-readout">
              <span class="anchor-badge" :class="detail.meta.anchor.is_omniscient ? 'omniscient' : 'sliced'">
                🕰️ 錨點 T：{{ detail.meta.anchor.as_of_star_label }}
              </span>
              <span v-if="detail.meta.anchor.as_of_star_timestamp !== null" class="mono-dim">
                ts={{ detail.meta.anchor.as_of_star_timestamp }}
              </span>
            </div>

            <div class="keyframe-strip">
              <button type="button" class="btn-mini" @click="stepKeyframe(-1)">◀ 上一事件</button>
              <div class="keyframe-nodes">
                <button
                  v-for="kf in detail.meta.keyframes"
                  :key="kf.id"
                  type="button"
                  class="kf-node"
                  :class="{ future: kf.is_future, current: detail.meta.anchor.as_of_star_timestamp === kf.star_timestamp }"
                  :title="`${kf.star_label} · ${kf.summary}`"
                  @click="applyTimestampAnchor(kf.star_timestamp)"
                >
                  <span class="kf-dot">●</span>
                  <span class="kf-label">{{ kf.label }}</span>
                </button>
              </div>
              <button type="button" class="btn-mini" @click="stepKeyframe(1)">下一事件 ▶</button>
            </div>

            <div v-if="anchorMode === 'timestamp'" class="manual-ts-row">
              <input v-model.number="customStarYear" type="number" class="ts-num" aria-label="星歷年" /> 年
              <input v-model.number="customStarMonth" type="number" min="1" max="12" class="ts-num sm" aria-label="月" /> 月
              <input v-model.number="customStarDay" type="number" min="1" max="30" class="ts-num sm" aria-label="日" /> 日
              <input v-model.number="customStarHour" type="number" min="0" max="23" class="ts-num sm" aria-label="時" />:
              <input v-model.number="customStarMinute" type="number" min="0" max="59" class="ts-num sm" aria-label="分" />
              <button type="button" class="btn-mini" @click="applyManualStarDate">套用日期</button>
              <span class="divider-pipe">|</span>
              <input
                v-model="customStarTsInput"
                type="text"
                class="ts-raw"
                placeholder="star_timestamp"
                @keydown.enter="applyRawTimestampInput"
              />
              <button type="button" class="btn-mini" @click="applyRawTimestampInput">跳轉 ts</button>
            </div>

            <!-- 3-Stage Errand Trajectory Ruler when NPC is on an errand at T -->
            <div v-if="detail.snapshot.presence.errand_progress" class="errand-ruler" data-testid="errand-ruler">
              <div class="errand-head">
                <strong>🚚 分頭辦事三段進度尺</strong>
                <span>{{ errandPhaseLabel(detail.snapshot.presence.errand_progress.phase) }}</span>
                <span class="mono-dim">({{ detail.snapshot.presence.errand_progress.progress_pct }}%)</span>
              </div>
              <div class="errand-track">
                <div class="errand-fill" :style="{ width: `${detail.snapshot.presence.errand_progress.progress_pct}%` }" />
              </div>
              <div class="errand-legs">
                <span>出發 {{ detail.snapshot.presence.errand_progress.t_split_label }}</span>
                <span>
                  進店 {{ detail.snapshot.presence.errand_progress.errand_location_name || '辦事點' }}
                  ({{ detail.snapshot.presence.errand_progress.t_arrive_label }} ~ {{ detail.snapshot.presence.errand_progress.t_leave_label }})
                </span>
                <span>
                  會合 {{ detail.snapshot.presence.errand_progress.reunion_location_name || '會合點' }}
                  ({{ detail.snapshot.presence.errand_progress.t_reunion_label }})
                </span>
              </div>
            </div>
          </div>
        </section>

        <div v-if="error" class="error-banner">{{ error }}</div>

        <!-- Player Character Dual-Pane View -->
        <template v-if="entityKind === 'character'">
          <div v-if="loadingDetail && !characterDetail" class="empty-stage">載入玩家角色時空切片中…</div>
          <div v-else-if="!characterDetail" class="empty-stage">請於左側選擇一位玩家角色以檢視完整素質與時空切片</div>
          <div v-else class="dual-pane" data-testid="character-inspector-pane">
            <div class="snapshot-pane">
              <div class="pane-banner">
                <h2>🧭 【錨點 T 玩家角色完整素質快照】</h2>
                <span class="pane-sub">含四維基礎能力、後天鍛鍊、外部加成、身高體重、身份卡、資產與 NPC 評價（前台玩家完全隱藏）</span>
              </div>

              <!-- Character Hero Summary Card -->
              <section class="panel-card hero-card">
                <div class="hero-avatar">
                  <img
                    v-if="characterDetail.snapshot.identity.avatar_url"
                    :src="characterDetail.snapshot.identity.avatar_url"
                    :alt="characterDetail.snapshot.identity.name"
                  />
                  <div v-else class="hero-avatar-fallback">🧭</div>
                </div>
                <div class="hero-meta">
                  <div class="hero-title-row">
                    <h3>{{ characterDetail.snapshot.identity.name }}</h3>
                    <span class="mini-badge present">{{ characterDetail.snapshot.identity.is_active ? '使用中' : '封存/未啟用' }}</span>
                    <span class="mini-badge neutral">{{ characterDetail.snapshot.identity.race }}</span>
                    <span class="mini-badge neutral">{{ characterDetail.snapshot.identity.gender }}</span>
                  </div>
                  <p class="hero-sub">
                    ID: <span class="mono-id">{{ characterDetail.snapshot.identity.id }}</span>
                    · User: <span class="mono-id">{{ characterDetail.snapshot.identity.user_sub }}</span>
                  </p>
                  <p class="hero-sub">
                    起始地點：<strong>{{ characterDetail.snapshot.identity.starting_location || '—' }}</strong>
                    · 座標：<code>({{ characterDetail.snapshot.identity.pos_x }}, {{ characterDetail.snapshot.identity.pos_y }}, {{ characterDetail.snapshot.identity.pos_z }})</code>
                    · 移動方式：{{ characterDetail.snapshot.identity.travel_mode }}
                  </p>
                  <p class="hero-sub">
                    起始星歷：{{ characterDetail.snapshot.identity.starting_star_label }}
                    · 當前進度：<strong>{{ characterDetail.snapshot.identity.current_star_label }}</strong>
                  </p>
                </div>
              </section>

              <!-- Panel 1: Lifespan, Physical & 4D Attributes -->
              <section class="panel-card">
                <h4>1. 壽命年齡、體格與四維基礎能力</h4>
                <div class="lifespan-box">
                  <div class="lifespan-head">
                    <strong>⏳ 壽命與成長階段</strong>
                    <span>
                      {{ characterDetail.snapshot.lifespan.age_at_anchor }} 歲
                      （{{ characterDetail.snapshot.lifespan.is_adult ? '已成年定型' : `成長期 · 成年歲數 ${characterDetail.snapshot.lifespan.adult_age} 歲` }}）
                    </span>
                  </div>
                  <div class="progress-track">
                    <div
                      class="progress-fill gold"
                      :style="{ width: `${characterDetail.snapshot.lifespan.lifespan_progress_pct}%` }"
                    />
                  </div>
                  <div class="kv-grid">
                    <div>
                      <span>創角歲數</span>
                      <strong>{{ characterDetail.snapshot.lifespan.age_at_spawn ?? '—' }} 歲</strong>
                    </div>
                    <div>
                      <span>出生星歷</span>
                      <strong>{{ characterDetail.snapshot.lifespan.birth_star_label || '—' }}</strong>
                    </div>
                    <div>
                      <span>天生自然壽限</span>
                      <strong>{{ characterDetail.snapshot.lifespan.natural_lifespan_years }} 年</strong>
                    </div>
                    <div>
                      <span>預計壽終（剩餘 {{ characterDetail.snapshot.lifespan.remaining_years }} 年）</span>
                      <strong>{{ characterDetail.snapshot.lifespan.expected_death_star_label || '—' }}</strong>
                    </div>
                  </div>
                </div>

                <h5>📏 體格與四維能力（Strength / Constitution / Agility / Magic）</h5>
                <div class="kv-grid">
                  <div>
                    <span>身高 / 體重（當下 ⇐ 成年）</span>
                    <strong>
                      {{ characterDetail.snapshot.physical.effective_height_cm ?? '—' }} cm /
                      {{ characterDetail.snapshot.physical.effective_weight_kg ?? '—' }} kg
                      <span v-if="characterDetail.snapshot.physical.adult_height_cm" class="mono-dim">
                        (成年 {{ characterDetail.snapshot.physical.adult_height_cm }}cm / {{ characterDetail.snapshot.physical.adult_weight_kg }}kg)
                      </span>
                    </strong>
                  </div>
                  <div>
                    <span>體型 / 外觀模板</span>
                    <strong>{{ characterDetail.snapshot.identity.body_type }} · {{ characterDetail.snapshot.identity.appearance_template }}</strong>
                  </div>
                  <div>
                    <span>外觀備註</span>
                    <strong>{{ characterDetail.snapshot.identity.appearance_notes }}</strong>
                  </div>
                  <div>
                    <span>Visual Seed</span>
                    <strong class="mono-id">{{ characterDetail.snapshot.identity.visual_seed ?? '—' }}</strong>
                  </div>
                </div>

                <div class="attr-grid" data-testid="character-attributes-grid">
                  <div v-for="attr in ATTRIBUTE_LABELS" :key="attr.key" class="attr-cell">
                    <div class="attr-head">
                      <span>{{ attr.label }}</span>
                      <strong>{{ characterDetail.snapshot.attributes.stats[attr.key].effective }}</strong>
                    </div>
                    <div class="progress-track">
                      <div
                        class="progress-fill teal"
                        :style="{ width: `${Math.min(100, characterDetail.snapshot.attributes.stats[attr.key].effective)}%` }"
                      />
                    </div>
                    <div class="attr-sub">
                      基礎 {{ characterDetail.snapshot.attributes.stats[attr.key].base }}
                      · 鍛鍊 {{ characterDetail.snapshot.attributes.stats[attr.key].training_delta >= 0 ? '+' : '' }}{{ characterDetail.snapshot.attributes.stats[attr.key].training_delta }}
                      (上限 ±{{ characterDetail.snapshot.attributes.stats[attr.key].training_cap }})
                      · 外部 {{ characterDetail.snapshot.attributes.stats[attr.key].external_bonus >= 0 ? '+' : '' }}{{ characterDetail.snapshot.attributes.stats[attr.key].external_bonus }}
                    </div>
                  </div>
                </div>

                <div v-if="characterDetail.snapshot.attributes.external_bonuses.length > 0" class="sub-block">
                  <h5>✨ 外部能力加成紀錄</h5>
                  <ul class="mini-list">
                    <li v-for="eb in characterDetail.snapshot.attributes.external_bonuses" :key="eb.id">
                      <span class="causal-pill" :class="eb.is_future ? 'future' : 'active'">
                        {{ eb.is_future ? 'FUTURE > T' : (eb.is_expired ? '已過期' : '生效中') }}
                      </span>
                      <strong>{{ eb.source_label }}</strong>
                      <span class="mono-dim">
                        力{{ eb.bonuses.strength }} 體{{ eb.bonuses.constitution }} 敏{{ eb.bonuses.agility }} 魔{{ eb.bonuses.magic }}
                      </span>
                    </li>
                  </ul>
                </div>
              </section>

              <!-- Panel 2: Identity Card & Avatars -->
              <section class="panel-card">
                <h4>2. 身份卡明細、生圖基底與歷代立繪</h4>
                <div class="kv-grid">
                  <div>
                    <span>可見裝備（visible_equipment）</span>
                    <strong>
                      {{ characterDetail.snapshot.identity_card.visible_equipment.map((e) => e.value).join('、') || '—' }}
                    </strong>
                  </div>
                  <div>
                    <span>名稱紀錄（names）</span>
                    <strong>
                      {{ characterDetail.snapshot.identity_card.names.map((e) => `${e.value}(${e.status})`).join('、') || '—' }}
                    </strong>
                  </div>
                  <div>
                    <span>出身（origins）</span>
                    <strong>
                      {{ characterDetail.snapshot.identity_card.origins.map((e) => `${e.value}(${e.status})`).join('、') || '—' }}
                    </strong>
                  </div>
                  <div>
                    <span>稱號（titles）</span>
                    <strong>
                      {{ characterDetail.snapshot.identity_card.titles.map((e) => `${e.value}(${e.status})`).join('、') || '—' }}
                    </strong>
                  </div>
                  <div>
                    <span>技能（skills）</span>
                    <strong>
                      {{ characterDetail.snapshot.identity_card.skills.map((e) => `${e.value}(${e.status})`).join('、') || '—' }}
                    </strong>
                  </div>
                  <div>
                    <span>被動（passives）</span>
                    <strong>
                      {{ characterDetail.snapshot.identity_card.passives.map((e) => `${e.value}(${e.status})`).join('、') || '—' }}
                    </strong>
                  </div>
                </div>
                <div v-if="characterDetail.snapshot.identity_card.backstory" class="prompt-box">
                  <span class="prompt-label">背景故事（backstory）</span>
                  <p>{{ characterDetail.snapshot.identity_card.backstory }}</p>
                </div>
                <div v-if="characterDetail.snapshot.identity.appearance_seed_prompt" class="prompt-box">
                  <span class="prompt-label">先天不可變生圖基底（appearance_seed_prompt）</span>
                  <p class="mono-dim">{{ characterDetail.snapshot.identity.appearance_seed_prompt }}</p>
                </div>
                <div v-if="characterDetail.snapshot.avatars.length > 0" class="avatar-gallery">
                  <div
                    v-for="av in characterDetail.snapshot.avatars"
                    :key="av.id"
                    class="avatar-card"
                    :class="{ future: av.is_future, active: av.is_active_at_anchor }"
                  >
                    <img :src="av.image_url" :alt="av.trigger_reason" />
                    <div class="avatar-card-meta">
                      <span class="causal-pill" :class="av.is_future ? 'future' : 'active'">
                        {{ av.is_active_at_anchor ? '當前生效' : (av.is_future ? 'FUTURE > T' : '歷史') }}
                      </span>
                      <span class="mono-dim">{{ av.effective_star_label }}</span>
                      <span>{{ av.trigger_reason }}</span>
                    </div>
                  </div>
                </div>
              </section>

              <!-- Panel 3: Wallets & Inventories -->
              <section class="panel-card">
                <h4>3. 錢包資產、持有道具與歷史道具流向</h4>
                <div class="wallet-strip">
                  <div v-if="characterDetail.snapshot.assets.wallets.length === 0" class="empty-inline">尚無錢包紀錄</div>
                  <div v-for="w in characterDetail.snapshot.assets.wallets" :key="w.id" class="wallet-chip">
                    <span>{{ w.currency?.name || w.currency_id }}</span>
                    <strong>{{ w.formatted || w.balance }}</strong>
                  </div>
                </div>

                <h5>🎒 目前持有道具 ({{ characterDetail.snapshot.assets.current_inventories.length }})</h5>
                <div v-if="characterDetail.snapshot.assets.current_inventories.length === 0" class="empty-inline">目前無持有道具</div>
                <ul v-else class="mini-list">
                  <li v-for="inv in characterDetail.snapshot.assets.current_inventories" :key="inv.id">
                    <button type="button" class="link-btn" @click="void fetchItemProvenance(inv.id)">
                      📦 {{ inv.custom_name || inv.original_name || inv.canonical_name }} ×{{ inv.quantity }}
                    </button>
                    <span class="mini-badge neutral">{{ inv.category }} · {{ inv.item_status }}</span>
                    <span v-if="inv.condition_score !== null" class="mono-dim">耐用 {{ inv.condition_score }}</span>
                  </li>
                </ul>

                <h5>📜 歷史曾持有道具履歷 ({{ characterDetail.snapshot.assets.historical_items.length }})</h5>
                <div v-if="characterDetail.snapshot.assets.historical_items.length === 0" class="empty-inline">尚無歷史道具流向</div>
                <ul v-else class="mini-list">
                  <li v-for="grp in characterDetail.snapshot.assets.historical_items" :key="grp.inventory_id">
                    <button type="button" class="link-btn" @click="void fetchItemProvenance(grp.inventory_id)">
                      📦 {{ grp.item_name }}
                    </button>
                    <span class="mini-badge neutral">{{ grp.currently_held ? '目前持有' : '曾經持有' }} · {{ grp.events.length }} 筆流向</span>
                  </li>
                </ul>
              </section>

              <!-- Panel 4: NPC Relationships & Knowledge about this character -->
              <section class="panel-card">
                <h4>4. NPC 對該角色之關係態度 ({{ characterDetail.snapshot.npc_relationships.length }}) 與認知 ({{ characterDetail.snapshot.npc_knowledge.length }})</h4>
                <div v-if="characterDetail.snapshot.npc_relationships.length === 0" class="empty-inline">尚無 NPC 互動關係</div>
                <div v-else class="rel-list">
                  <div v-for="rel in characterDetail.snapshot.npc_relationships" :key="rel.npc_id" class="rel-card">
                    <div class="rel-head">
                      <strong>{{ rel.npc_name }}</strong>
                      <span class="mini-badge neutral">{{ rel.acquaintance_status }}</span>
                      <span>好感 <strong>{{ rel.affinity }}</strong> · 信任 <strong>{{ rel.trust }}</strong></span>
                    </div>
                    <p v-if="rel.evaluation_summary" class="rel-summary">{{ rel.evaluation_summary }}</p>
                    <div v-if="rel.impression_tags.length > 0" class="tag-row">
                      <span v-for="t in rel.impression_tags" :key="t" class="mini-badge neutral">{{ t }}</span>
                    </div>
                    <p v-if="rel.active_agenda || rel.pending_hook" class="rel-meta">
                      <span v-if="rel.active_agenda">🎯 盤算：{{ rel.active_agenda }}</span>
                      <span v-if="rel.pending_hook"> · 🪝 鉤子：{{ rel.pending_hook }}</span>
                    </p>
                    <div v-if="rel.recent_thoughts.length > 0" class="thought-box">
                      <span class="prompt-label">💭 NPC 私密內心獨白</span>
                      <p v-for="(th, idx) in rel.recent_thoughts" :key="idx">{{ th }}</p>
                    </div>
                  </div>
                </div>

                <h5>🧠 NPC 已知情報庫（關於此角色）</h5>
                <div v-if="characterDetail.snapshot.npc_knowledge.length === 0" class="empty-inline">尚無 NPC 認知紀錄</div>
                <ul v-else class="mini-list">
                  <li v-for="k in characterDetail.snapshot.npc_knowledge" :key="k.id">
                    <span class="causal-pill" :class="k.is_future ? 'future' : 'active'">
                      {{ k.is_future ? 'FUTURE > T' : 'ACTIVE' }}
                    </span>
                    <strong>[{{ k.npc_name }}]</strong>
                    <span>{{ k.fact_key }}: {{ k.fact_value }}</span>
                    <span v-if="k.is_suspected" class="mini-badge dead">懷疑</span>
                    <span class="mono-dim">{{ k.learned_star_label }}</span>
                  </li>
                </ul>
              </section>
            </div>

            <!-- Right Dual-Timeline Event Stream -->
            <aside class="ledger-pane" aria-label="玩家角色全星歷因果事件流">
              <div class="pane-banner">
                <h2>📜 【角色全星歷因果事件流】</h2>
                <span class="pane-sub">
                  共 {{ characterDetail.timeline_events.length }} 筆（{{ sortBy === 'star_time' ? '依星歷時間' : '依現實寫入時間' }}）
                </span>
              </div>
              <div v-if="characterDetail.timeline_events.length === 0" class="empty-inline">尚無時間軸事件</div>
              <div v-else class="ledger-list">
                <div
                  v-for="ev in characterDetail.timeline_events"
                  :key="ev.id"
                  class="ledger-card"
                  :class="{ future: ev.is_future, active: !ev.is_future }"
                >
                  <div class="ledger-head">
                    <span class="causal-pill" :class="ev.is_future ? 'future' : 'active'">
                      {{ ev.is_future ? '⏳ FUTURE (> T) · 已因果隔離' : '✅ ACTIVE (<= T)' }}
                    </span>
                    <span class="ledger-cat">{{ ev.category }}</span>
                  </div>
                  <div class="ledger-times">
                    <strong>{{ ev.star_label }}</strong>
                    <span class="mono-dim">ts={{ ev.star_timestamp }}</span>
                    <span v-if="ev.created_at" class="real-time">寫入於 {{ formatRelativeTimeZh(ev.created_at) }}</span>
                  </div>
                  <div class="ledger-title">{{ ev.title }}</div>
                  <p class="ledger-summary">{{ ev.summary }}</p>
                </div>
              </div>
            </aside>
          </div>
        </template>

        <!-- NPC / Creature Dual-Pane View -->
        <template v-else>
        <div v-if="loadingDetail && !detail" class="empty-stage">載入實體時空切片中…</div>
        <div v-else-if="!detail" class="empty-stage">請於左側選擇一位智慧 NPC 或生物以檢視時空切片</div>

        <!-- Dual-Column Split Main Stage: Left Active Snapshot (<= T) vs Right Causal Event Ledger (<= T + > T) -->
        <div v-else class="dual-stage">
          <!-- LEFT COLUMN: Effective Snapshot at Anchor T -->
          <div class="snapshot-column">
            <h2 class="column-heading">📍 錨點 T 當下生效快照（此刻真正餵給 AI 的生效狀態）</h2>

            <!-- Panel 1: Core Attributes, Lifespan & Mortality, Personality, Persona & Avatars -->
            <article class="inspector-panel">
              <header class="panel-header">
                <h3>1. 核心屬性、完整壽命生死與底牌數值</h3>
                <span class="panel-tag">{{ detail.snapshot.identity.entity_kind }}</span>
              </header>

              <div class="identity-banner">
                <img
                  v-if="detail.snapshot.identity.avatar_url"
                  :src="detail.snapshot.identity.avatar_url"
                  :alt="detail.snapshot.identity.effective_name"
                  class="detail-portrait"
                />
                <div class="identity-fields">
                  <div class="id-title-row">
                    <h4>{{ detail.snapshot.identity.effective_name }}</h4>
                    <span class="mono-dim">({{ detail.snapshot.identity.effective_canonical_name || detail.snapshot.identity.canonical_name }})</span>
                    <span class="mini-badge" :class="detail.snapshot.presence.status">
                      {{ presenceBadgeLabel(detail.snapshot.presence.status) }}
                    </span>
                  </div>
                  <p v-if="detail.snapshot.identity.identity_isolated_reason" class="isolation-warn">
                    🛡️ 認知隔離生效：{{ detail.snapshot.identity.identity_isolated_reason }}
                  </p>
                  <div class="kv-grid">
                    <div><span>原名</span><strong>{{ detail.snapshot.identity.base_name }}</strong></div>
                    <div><span>種族 / 性別</span><strong>{{ detail.snapshot.identity.race }} / {{ detail.snapshot.identity.gender || '未指定' }}</strong></div>
                    <div><span>體型 / 體階</span><strong>{{ detail.snapshot.identity.body_type || '—' }} / {{ detail.snapshot.identity.size_tier }}</strong></div>
                    <div><span>職業 / 定位</span><strong>{{ detail.snapshot.identity.rpg_class || '—' }} · {{ detail.snapshot.identity.mobility }}</strong></div>
                    <div><span>隨行層級</span><strong>{{ detail.snapshot.identity.companion_tier || '—' }} {{ detail.snapshot.identity.companion_purpose ? `(${detail.snapshot.identity.companion_purpose})` : '' }}</strong></div>
                    <div><span>當下所在</span><strong>{{ detail.snapshot.presence.location_name || '未知' }}</strong></div>
                  </div>
                </div>
              </div>

              <!-- Lifespan & Mortality Progress Bar -->
              <div class="sub-section" data-testid="lifespan-panel">
                <div class="sub-title-row">
                  <h5>⏳ 壽命與生死進度尺（Lifespan & Mortality）</h5>
                  <span class="mini-badge" :class="detail.snapshot.lifespan.mortality_status === 'alive' ? 'present' : 'dead'">
                    {{ mortalityBadgeLabel(detail.snapshot.lifespan.mortality_status) }}
                  </span>
                </div>
                <div class="lifespan-bar-wrap">
                  <div class="lifespan-bar-fill" :style="{ width: `${detail.snapshot.lifespan.lifespan_progress_pct}%` }" />
                </div>
                <div class="kv-grid">
                  <div>
                    <span>初登場 / 當下歲數</span>
                    <strong>
                      {{ detail.snapshot.lifespan.age_at_spawn ?? '—' }} 歲 ➔ {{ detail.snapshot.lifespan.age_at_anchor }} 歲
                    </strong>
                  </div>
                  <div>
                    <span>生理成長狀態</span>
                    <strong>
                      {{ detail.snapshot.lifespan.is_adult ? '成年定型' : '成長期未定型' }}
                      (adult_age = {{ detail.snapshot.lifespan.adult_age }} 歲, {{ detail.snapshot.lifespan.growth_progress_pct }}%)
                    </strong>
                  </div>
                  <div><span>出生星歷</span><strong>{{ detail.snapshot.lifespan.birth_star_label || '—' }}</strong></div>
                  <div>
                    <span>自然壽限 / 剩餘陽壽</span>
                    <strong>{{ detail.snapshot.lifespan.natural_lifespan_years }} 年（剩 {{ detail.snapshot.lifespan.remaining_years }} 年）</strong>
                  </div>
                  <div><span>預計自然壽終</span><strong>{{ detail.snapshot.lifespan.expected_death_star_label || '—' }}</strong></div>
                  <div><span>實際死亡星歷</span><strong>{{ detail.snapshot.lifespan.death_star_label || '未死亡' }}</strong></div>
                </div>
                <p v-if="detail.snapshot.lifespan.death_summary" class="note-box warn">
                  死亡事件摘要：{{ detail.snapshot.lifespan.death_summary }}
                </p>
              </div>

              <!-- Physical, 4 Core Attributes, 3-Axis Charm & Mobility -->
              <div class="sub-section">
                <h5>📏 體格、四維能力、三軸影響力與坐騎／移動參數</h5>
                <div class="kv-grid">
                  <div>
                    <span>身高 / 體重（當下 ⇐ 成年）</span>
                    <strong>
                      {{ detail.snapshot.physical.effective_height_cm ?? '—' }} cm / {{ detail.snapshot.physical.effective_weight_kg ?? '—' }} kg
                      <small v-if="detail.snapshot.physical.adult_height_cm">
                        （成年 {{ detail.snapshot.physical.adult_height_cm }} cm / {{ detail.snapshot.physical.adult_weight_kg }} kg）
                      </small>
                    </strong>
                  </div>
                  <div>
                    <span>外顯影響力三軸基底</span>
                    <strong>
                      allure {{ detail.snapshot.charm_profile.base_allure ?? '—' }} ·
                      presence {{ detail.snapshot.charm_profile.base_presence ?? '—' }} ·
                      threat {{ detail.snapshot.charm_profile.base_threat ?? '—' }}
                    </strong>
                  </div>
                  <div>
                    <span>移動 / 快衝速度</span>
                    <strong>
                      {{ detail.snapshot.mobility_profile.base_speed_m_per_min ?? '預設' }} m/min
                      <span v-if="detail.snapshot.mobility_profile.sprint_multiplier">
                        · ×{{ detail.snapshot.mobility_profile.sprint_multiplier }}（上限 {{ detail.snapshot.mobility_profile.sprint_max_duration_minutes }} 分）
                      </span>
                    </strong>
                  </div>
                  <div>
                    <span>坐騎 / 飛行 / 冷卻</span>
                    <strong>
                      {{ detail.snapshot.mobility_profile.is_mountable ? '可騎乘' : '不可騎' }} ·
                      {{ detail.snapshot.mobility_profile.can_fly ? '可飛行' : '陸行' }} ·
                      {{ detail.snapshot.mobility_profile.is_on_cooldown_at_anchor ? `冷卻中至 ${detail.snapshot.mobility_profile.active_cooldown_until_label}` : '無冷卻' }}
                    </strong>
                  </div>
                </div>

                <div class="attr-grid">
                  <div v-for="attr in ATTRIBUTE_LABELS" :key="attr.key" class="attr-cell">
                    <span class="attr-name">{{ attr.label }}</span>
                    <strong class="attr-val">{{ detail.snapshot.attributes.stats[attr.key].effective }}</strong>
                    <small class="attr-formula">
                      基礎 {{ detail.snapshot.attributes.stats[attr.key].base }}
                      {{ detail.snapshot.attributes.stats[attr.key].training_delta >= 0 ? '+' : '' }}{{ detail.snapshot.attributes.stats[attr.key].training_delta }} 鍛鍊
                      <template v-if="detail.snapshot.attributes.stats[attr.key].external_bonus !== 0">
                        + {{ detail.snapshot.attributes.stats[attr.key].external_bonus }} 外部
                      </template>
                    </small>
                  </div>
                </div>
              </div>

              <!-- 7D Personality & Surface Mask -->
              <div class="sub-section" data-testid="personality-panel">
                <div class="sub-title-row">
                  <h5>🧠 性格維度（0–100）{{ detail.snapshot.effective_personality_for_anchor ? 'vs 對當前錨點角色有效偏心值' : '' }}</h5>
                  <span v-if="detail.snapshot.personality.surface_persona" class="mini-badge warn">
                    外顯面具：{{ detail.snapshot.personality.surface_persona }}
                  </span>
                </div>
                <div class="trait-bars">
                  <div v-for="dim in PERSONALITY_LABELS" :key="dim.key" class="trait-row">
                    <span class="trait-label">{{ dim.label }}</span>
                    <div class="trait-track">
                      <div class="trait-fill base" :style="{ width: `${detail.snapshot.personality[dim.key]}%` }" />
                      <div
                        v-if="detail.snapshot.effective_personality_for_anchor"
                        class="trait-marker"
                        :style="{ left: `${detail.snapshot.effective_personality_for_anchor[dim.key]}%` }"
                        :title="`對錨點角色有效值：${detail.snapshot.effective_personality_for_anchor[dim.key]}`"
                      />
                    </div>
                    <span class="trait-num">
                      {{ detail.snapshot.personality[dim.key] }}
                      <template v-if="detail.snapshot.effective_personality_for_anchor && detail.snapshot.effective_personality_for_anchor[dim.key] !== detail.snapshot.personality[dim.key]">
                        ➔ <strong>{{ detail.snapshot.effective_personality_for_anchor[dim.key] }}</strong>
                      </template>
                    </span>
                  </div>
                </div>
                <div v-if="detail.snapshot.personality.anomalies?.length" class="anomalies-list">
                  <span>異常經歷：</span>
                  <span v-for="(an, idx) in detail.snapshot.personality.anomalies" :key="idx" class="chip">
                    {{ typeof an === 'string' ? an : JSON.stringify(an) }}
                  </span>
                </div>
              </div>

              <!-- Dedicated 3-Layer Goals & Per-Character Short-Term Agendas Section -->
              <div class="sub-section goals-section" data-testid="npc-goals-section">
                <h5>🎯 三層目標與短期盤算（長期目標 / 當下事務 / 全域短期目標 / 對玩家盤算）</h5>
                <div class="kv-grid">
                  <div>
                    <span>長期人生目標 (life_goal)</span>
                    <strong>{{ detail.snapshot.goals_and_persona.life_goal || '—' }}</strong>
                  </div>
                  <div>
                    <span>當下生活事務 (current_activity)</span>
                    <strong>{{ detail.snapshot.goals_and_persona.current_activity || '—' }}</strong>
                  </div>
                  <div>
                    <span>手邊動作進度 (activity_state)</span>
                    <strong>{{ detail.snapshot.goals_and_persona.activity_state || '—' }}</strong>
                  </div>
                  <div>
                    <span>全域短期目標 (effective_short_term_goal)</span>
                    <strong>
                      {{ detail.snapshot.goals_and_persona.effective_short_term_goal || '—' }}
                      <span
                        v-if="detail.snapshot.goals_and_persona.base_short_term_goal && detail.snapshot.goals_and_persona.base_short_term_goal !== detail.snapshot.goals_and_persona.effective_short_term_goal"
                        class="mono-dim"
                      >
                        （初始基準：{{ detail.snapshot.goals_and_persona.base_short_term_goal }}）
                      </span>
                    </strong>
                  </div>
                </div>
                <div class="agenda-summary-box" data-testid="npc-short-term-agendas-summary">
                  <div class="agenda-summary-title">📌 對特定玩家的短期盤算與未解鉤子（依角色隔離）</div>
                  <div v-if="detail.snapshot.relationships.character_relationships.length === 0" class="empty-inline">
                    尚無對特定玩家的短期盤算紀錄
                  </div>
                  <ul v-else class="agenda-summary-list">
                    <li
                      v-for="rel in detail.snapshot.relationships.character_relationships"
                      :key="`goal-rel-${rel.target_id}`"
                      class="agenda-summary-item"
                    >
                      <div class="agenda-target-row">
                        <strong>{{ rel.target_name }}</strong>
                        <span class="mono-dim">{{ rel.target_id }}</span>
                      </div>
                      <div class="agenda-detail-row">
                        <span><strong>短期盤算：</strong>{{ rel.active_agenda || '—' }}</span>
                        <span><strong>未解鉤子：</strong>{{ rel.pending_hook || '—' }}</span>
                        <span v-if="rel.pending_debt !== 0"><strong>待結欠款：</strong>{{ rel.pending_debt }} ({{ rel.pending_debt_currency_id || 'base' }})</span>
                      </div>
                    </li>
                  </ul>
                </div>
              </div>

              <!-- Hidden Persona, Identity/Appearance/Avatars -->
              <div class="sub-section">
                <h5>🎭 隱藏人設與外觀／立繪時間軸</h5>
                <div class="text-stack">
                  <div><strong>persona_prompt：</strong>{{ detail.snapshot.goals_and_persona.persona_prompt || '—' }}</div>
                  <div><strong>outward_demeanor：</strong>{{ detail.snapshot.goals_and_persona.outward_demeanor || '—' }}</div>
                  <div><strong>inner_motivation：</strong>{{ detail.snapshot.goals_and_persona.inner_motivation || '—' }}</div>
                  <div><strong>effective_appearance_summary：</strong>{{ detail.snapshot.goals_and_persona.effective_appearance_summary || '—' }}</div>
                  <div><strong>appearance_seed_prompt：</strong><code class="prompt-code">{{ detail.snapshot.goals_and_persona.appearance_seed_prompt || '—' }}</code></div>
                </div>

                <div v-if="detail.snapshot.avatars.length" class="avatar-gallery">
                  <div
                    v-for="av in detail.snapshot.avatars"
                    :key="av.id"
                    class="avatar-card"
                    :class="{ active: av.is_active_at_anchor, future: av.is_future }"
                  >
                    <img :src="av.image_url" :alt="av.trigger_reason" />
                    <div class="avatar-meta">
                      <span>{{ av.effective_star_label }} · {{ av.trigger_reason }}</span>
                      <span class="mini-badge" :class="av.is_future ? 'future' : av.is_active_at_anchor ? 'present' : 'neutral'">
                        {{ av.is_future ? 'FUTURE > T' : av.is_active_at_anchor ? 'ACTIVE AT T' : 'PAST' }}
                      </span>
                    </div>
                    <p class="prompt-mini">{{ av.visual_prompt }}</p>
                  </div>
                </div>
              </div>
            </article>

            <!-- Panel 2: Interpersonal Evaluations (NPC -> Character & NPC -> NPC) -->
            <article class="inspector-panel">
              <header class="panel-header">
                <h3>2. 人際評價與態度面板（對玩家角色 ＆ 對其他 NPC）</h3>
                <span class="panel-tag">
                  {{ detail.snapshot.relationships.character_relationships.length }} 角色 /
                  {{ detail.snapshot.relationships.npc_relationships.length }} NPC
                </span>
              </header>

              <div v-if="detail.snapshot.relationships.character_relationships.length === 0 && detail.snapshot.relationships.npc_relationships.length === 0" class="empty-inline">
                尚無互動關係紀錄
              </div>

              <div
                v-for="rel in [...detail.snapshot.relationships.character_relationships, ...detail.snapshot.relationships.npc_relationships]"
                :key="`${rel.target_type}-${rel.target_id}`"
                class="rel-card"
                :class="{ future: rel.is_future }"
              >
                <div class="rel-head">
                  <div>
                    <span class="mini-badge neutral">{{ rel.target_type === 'npc' ? 'NPC' : '玩家角色' }}</span>
                    <strong>{{ rel.target_name }}</strong>
                    <span class="mono-dim">{{ rel.target_id }}</span>
                  </div>
                  <div class="rel-scores">
                    <span>關係：{{ rel.acquaintance_status }}</span>
                    <span>好感 <strong>{{ rel.affinity }}</strong></span>
                    <span>信任 <strong>{{ rel.trust }}</strong></span>
                    <span>偏心修正 <strong>{{ rel.effective_personality.affinity_mod >= 0 ? '+' : '' }}{{ rel.effective_personality.affinity_mod }}</strong></span>
                    <span class="mini-badge" :class="rel.is_future ? 'future' : 'present'">
                      {{ rel.is_future ? 'FUTURE > T' : 'ACTIVE <= T' }}
                    </span>
                  </div>
                </div>
                <div class="rel-body">
                  <div v-if="rel.evaluation_summary"><strong>主觀評價：</strong>{{ rel.evaluation_summary }}</div>
                  <div><strong>短期盤算 (active_agenda)：</strong>{{ rel.active_agenda || '—' }}</div>
                  <div><strong>未解鉤子 (pending_hook)：</strong>{{ rel.pending_hook || '—' }}</div>
                  <div v-if="rel.pending_debt !== 0"><strong>待結欠款：</strong>{{ rel.pending_debt }} ({{ rel.pending_debt_currency_id || 'base' }})</div>
                  <div class="eff-line">
                    有效性格：利他 {{ rel.effective_personality.altruism }} · 守信 {{ rel.effective_personality.integrity }} · 疑心 {{ rel.effective_personality.suspicion }}
                  </div>
                  <div v-if="rel.recent_thoughts.length" class="thought-box">
                    <strong>私密內心獨白 (internal_thought)：</strong>
                    <ul>
                      <li v-for="(th, i) in rel.recent_thoughts" :key="i">{{ th }}</li>
                    </ul>
                  </div>
                </div>
              </div>
            </article>

            <!-- Panel 3: Independent Knowledge -->
            <article class="inspector-panel">
              <header class="panel-header">
                <h3>3. 獨立認知庫（npc_character_knowledge）</h3>
                <span class="panel-tag">{{ detail.snapshot.knowledge.items.length }} 筆</span>
              </header>

              <div v-if="detail.snapshot.knowledge.grouped_by_character.length === 0" class="empty-inline">
                尚無獨立認知紀錄
              </div>

              <div v-for="grp in detail.snapshot.knowledge.grouped_by_character" :key="grp.character_id" class="knowledge-group">
                <h5>對象：{{ grp.character_name }} <span class="mono-dim">({{ grp.character_id }})</span></h5>
                <div
                  v-for="k in grp.entries"
                  :key="k.id"
                  class="knowledge-item"
                  :class="{ future: k.is_future }"
                >
                  <div class="k-meta">
                    <span class="mini-badge" :class="k.is_future ? 'future' : 'present'">
                      {{ k.is_future ? 'FUTURE (> T) · 已因果隔離' : 'ACTIVE <= T' }}
                    </span>
                    <span class="mini-badge neutral">{{ k.visibility }}</span>
                    <span class="mini-badge neutral">{{ k.fact_category }}</span>
                    <span v-if="k.is_suspected" class="mini-badge warn">suspected</span>
                    <span>{{ k.learned_star_label }} · {{ formatRelativeTimeZh(k.created_at) }}</span>
                  </div>
                  <p class="k-content">{{ k.fact_content }}</p>
                  <small class="mono-dim">來源：{{ k.source_type }} ({{ k.source_actor_name }})</small>
                </div>
              </div>
            </article>

            <!-- Panel 4: Cross-Character Dialogues & Memory Summaries -->
            <article class="inspector-panel">
              <header class="panel-header">
                <h3>4. 跨角色對話與濃縮記憶回放</h3>
                <select
                  class="admin-select compact"
                  :value="dialogueCharacterId"
                  @change="handleDialogueCharacterChange"
                >
                  <option value="">全部互動角色</option>
                  <option
                    v-for="ch in detail.snapshot.dialogues_and_memories.characters_interacted"
                    :key="ch.character_id"
                    :value="ch.character_id"
                  >
                    {{ ch.character_name }}
                  </option>
                </select>
              </header>

              <div v-if="detail.snapshot.dialogues_and_memories.memory_summaries.length" class="sub-section">
                <h5>濃縮記憶摘要（npc_memory_summaries）</h5>
                <div
                  v-for="mem in detail.snapshot.dialogues_and_memories.memory_summaries"
                  :key="mem.id"
                  class="memory-card"
                  :class="{ future: mem.is_future }"
                >
                  <div class="k-meta">
                    <strong>對 {{ mem.character_name }}</strong>
                    <span class="mono-dim">壓縮至 {{ mem.summarized_up_to_star_label || '初始' }}</span>
                  </div>
                  <p>{{ mem.summary || '（尚無長篇壓縮摘要）' }}</p>
                  <ul v-if="mem.recent_events.length" class="recent-events">
                    <li v-for="(ev, idx) in mem.recent_events" :key="idx">
                      {{ typeof ev === 'string' ? ev : JSON.stringify(ev) }}
                    </li>
                  </ul>
                </div>
              </div>

              <div class="dialogue-list">
                <div v-if="detail.snapshot.dialogues_and_memories.dialogues.length === 0" class="empty-inline">
                  尚無對話紀錄
                </div>
                <div
                  v-for="msg in detail.snapshot.dialogues_and_memories.dialogues"
                  :key="msg.id"
                  class="dialogue-row"
                  :class="{ future: msg.is_future }"
                >
                  <div class="k-meta">
                    <strong>{{ msg.sender_name || msg.sender_type }}</strong>
                    <span v-if="msg.character_name" class="mini-badge neutral">角色：{{ msg.character_name }}</span>
                    <span class="mini-badge" :class="msg.is_future ? 'future' : 'present'">
                      {{ msg.is_future ? 'FUTURE > T' : 'ACTIVE <= T' }}
                    </span>
                    <span>{{ msg.star_label }} · {{ formatRelativeTimeZh(msg.created_at) }}</span>
                  </div>
                  <p v-if="msg.original_content" class="msg-orig">原文 ({{ msg.source_locale }})：{{ msg.original_content }}</p>
                  <p class="msg-canon">英文基準：{{ msg.content }}</p>
                  <p v-if="msg.internal_thought" class="thought-inline">💭 隱藏獨白：{{ msg.internal_thought }}</p>
                </div>
              </div>
            </article>

            <!-- Panel 5: Wallets, Current Inventories, Historical Item Provenance & Spatial Trajectory -->
            <article class="inspector-panel">
              <header class="panel-header">
                <h3>5. 錢包、現有裝備、「歷史曾持有過的所有道具」與時空軌跡</h3>
              </header>

              <div class="sub-section">
                <h5>💰 錢包精確餘額（wallets）</h5>
                <div v-if="detail.snapshot.assets_and_trajectory.wallets.length === 0" class="empty-inline">尚無錢包餘額紀錄</div>
                <div v-else class="wallet-chips">
                  <div v-for="w in detail.snapshot.assets_and_trajectory.wallets" :key="w.id" class="wallet-chip">
                    <strong>{{ w.currency_name }} ({{ w.currency_code }})</strong>：
                    <span class="mono-id">{{ w.balance }} 最小單位</span>
                  </div>
                </div>
              </div>

              <div class="sub-section">
                <h5>🎒 當前持有 / 穿戴裝備（inventories）</h5>
                <div v-if="detail.snapshot.assets_and_trajectory.current_inventories.length === 0" class="empty-inline">目前身上無持有道具</div>
                <ul v-else class="item-list">
                  <li
                    v-for="item in detail.snapshot.assets_and_trajectory.current_inventories"
                    :key="item.id"
                    class="item-row"
                    :class="{ future: item.is_future }"
                  >
                    <div>
                      <strong>{{ item.original_name || item.canonical_name }}</strong>
                      <span class="mono-dim">×{{ item.quantity }} · {{ item.item_status }} · 耐用度 {{ item.condition_score ?? '—' }}</span>
                    </div>
                    <button type="button" class="btn-mini" @click="void fetchItemProvenance(item.id)">
                      檢視完整履歷
                    </button>
                  </li>
                </ul>
              </div>

              <div class="sub-section" data-testid="historical-items-panel">
                <h5>📜 歷史曾持有過的所有道具流向（Item Provenance）</h5>
                <div v-if="detail.snapshot.assets_and_trajectory.historical_items.length === 0" class="empty-inline">
                  尚無道具持有或轉移履歷
                </div>
                <div
                  v-for="group in detail.snapshot.assets_and_trajectory.historical_items"
                  :key="group.inventory_id"
                  class="provenance-group"
                  :class="{ future: group.only_future_events }"
                >
                  <div class="prov-head">
                    <div>
                      <strong>{{ group.item_name }}</strong>
                      <span class="mini-badge neutral">{{ itemGroupLabel(group) }}</span>
                      <span class="mono-dim">現主：{{ group.current_owner?.label || '未知' }} ({{ group.current_status }})</span>
                    </div>
                    <button type="button" class="btn-mini" @click="void fetchItemProvenance(group.inventory_id)">
                      展開單品流向
                    </button>
                  </div>
                  <ul class="prov-hops">
                    <li v-for="hop in group.events" :key="hop.state_id" :class="{ future: hop.is_future }">
                      <span class="mini-badge" :class="hop.is_future ? 'future' : 'present'">
                        {{ hop.is_future ? 'FUTURE > T' : 'ACTIVE <= T' }}
                      </span>
                      <span>{{ hop.effective_star_label }}</span>
                      <span>[{{ hop.status }}]</span>
                      <span>{{ hop.summary }}</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div class="sub-section">
                <h5>🧭 時空移動與分頭行程軌跡</h5>
                <div v-if="detail.snapshot.assets_and_trajectory.spatial_trajectory.length === 0" class="empty-inline">
                  尚無跨場景移動紀錄
                </div>
                <ul v-else class="prov-hops">
                  <li
                    v-for="tr in detail.snapshot.assets_and_trajectory.spatial_trajectory"
                    :key="tr.id"
                    :class="{ future: tr.is_future }"
                  >
                    <span class="mini-badge" :class="tr.is_future ? 'future' : 'present'">
                      {{ tr.is_future ? 'FUTURE > T' : 'ACTIVE <= T' }}
                    </span>
                    <span>{{ tr.effective_star_label }}</span>
                    <strong>{{ tr.location_name || '—' }}</strong>
                    <span>({{ tr.status }})</span>
                    <span v-if="tr.companion_character_name">· 同行：{{ tr.companion_character_name }}</span>
                    <span>— {{ tr.summary }}</span>
                  </li>
                </ul>
              </div>
            </article>
          </div>

          <!-- RIGHT COLUMN: Unified Dual-Color Causal Timeline Ledger -->
          <aside class="ledger-column" aria-label="全星歷因果事件流">
            <h2 class="column-heading">📜 全星歷因果事件流 Append-Only Ledger</h2>
            <p class="column-hint">
              實心綠標為錨點 <code>&lt;= T</code> 已生效事實；琥珀虛線為較晚時間線已寫入但對當前 <code>T</code> 因果隔離事件。
            </p>

            <div class="ledger-list" data-testid="dual-timeline-ledger">
              <div
                v-for="ev in detail.timeline_events"
                :key="ev.id"
                class="ledger-card"
                :class="{ future: ev.is_future, active: !ev.is_future }"
              >
                <div class="ledger-head">
                  <span class="causal-pill" :class="ev.is_future ? 'future' : 'active'">
                    {{ ev.is_future ? '⏳ FUTURE (> T) · 已因果隔離' : '✅ ACTIVE (<= T)' }}
                  </span>
                  <span class="ledger-cat">{{ ev.category }}</span>
                </div>
                <div class="ledger-times">
                  <strong>{{ ev.star_label }}</strong>
                  <span class="mono-dim">ts={{ ev.star_timestamp }}</span>
                  <span v-if="ev.created_at" class="real-time">寫入於 {{ formatRelativeTimeZh(ev.created_at) }}</span>
                </div>
                <div class="ledger-title">
                  {{ ev.title }}
                  <span v-if="ev.causal_character_name" class="char-badge">觸發角色：{{ ev.causal_character_name }}</span>
                </div>
                <p class="ledger-summary">{{ ev.summary }}</p>
              </div>
            </div>
          </aside>
        </div>
        </template>
      </main>
    </div>

    <!-- Single-Item Provenance Modal -->
    <div v-if="itemModal || loadingItem" class="modal-backdrop" @click.self="closeItemModal">
      <div class="item-modal" role="dialog" aria-label="單一道具完整流向檢視">
        <header class="modal-head">
          <h3>📦 單品完整星歷履歷（Admin Unfiltered View）</h3>
          <button type="button" class="btn-mini" @click="closeItemModal">關閉</button>
        </header>
        <div v-if="loadingItem" class="empty-inline">讀取中…</div>
        <template v-else-if="itemModal">
          <div class="kv-grid">
            <div><span>道具名稱</span><strong>{{ itemModal.item.original_name || itemModal.item.canonical_name }}</strong></div>
            <div><span>ID / 分類</span><strong class="mono-id">{{ itemModal.item.id }} · {{ itemModal.item.category }}</strong></div>
            <div><span>當前持有者</span><strong>{{ itemModal.item.owner?.label || '—' }} ({{ itemModal.item.owner?.owner_type }})</strong></div>
            <div><span>狀態 / 耐用度</span><strong>{{ itemModal.item.item_status }} · {{ itemModal.item.condition_score ?? '—' }}</strong></div>
          </div>
          <div class="ledger-list modal-ledger">
            <div
              v-for="ev in itemModal.provenance"
              :key="ev.id"
              class="ledger-card"
              :class="{ future: ev.is_future, active: !ev.is_future }"
            >
              <div class="ledger-head">
                <span class="causal-pill" :class="ev.is_future ? 'future' : 'active'">
                  {{ ev.is_future ? '⏳ FUTURE (> T) · 已因果隔離' : '✅ ACTIVE (<= T)' }}
                </span>
                <strong>{{ ev.effective_star_label }}</strong>
              </div>
              <div class="ledger-title">[{{ ev.status }}] {{ ev.summary_original || ev.summary_en }}</div>
              <div class="mono-dim">
                <span v-if="ev.from_owner">From: {{ ev.from_owner.label }} ({{ ev.from_owner.owner_type }}:{{ ev.from_owner.owner_id }}) ➔ </span>
                <span v-if="ev.to_owner">To: {{ ev.to_owner.label }} ({{ ev.to_owner.owner_type }}:{{ ev.to_owner.owner_id }})</span>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.admin-shell {
  min-height: 100dvh;
  background: radial-gradient(circle at top, #181322 0%, #0b090e 70%);
  color: var(--text-parchment);
  display: flex;
  flex-direction: column;
}

.admin-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--border-gold);
  background: rgba(15, 12, 20, 0.96);
}

.topbar-brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-badge {
  background: rgba(224, 178, 92, 0.16);
  border: 1px solid var(--border-gold-strong);
  color: var(--accent-gold);
  padding: 4px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.brand-title {
  margin: 0;
  font-size: 16px;
  font-family: var(--font-display);
}

.brand-sub {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
}

.entity-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.entity-tab {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
}

.entity-tab.active {
  border-color: var(--accent-gold);
  background: rgba(224, 178, 92, 0.16);
  color: var(--accent-gold);
  font-weight: 600;
}

.entity-tab.reserved {
  opacity: 0.72;
}

.slot-pill {
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.08);
  margin-left: 4px;
}

.topbar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.btn-action {
  border: 1px solid var(--border-gold);
  background: rgba(24, 19, 31, 0.9);
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 13px;
  cursor: pointer;
}

.btn-action.primary {
  background: rgba(224, 178, 92, 0.18);
  border-color: var(--border-gold-strong);
  color: var(--accent-gold);
}

.btn-action:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn-mini {
  border: 1px solid var(--border-gold);
  background: rgba(255, 255, 255, 0.05);
  border-radius: 6px;
  padding: 3px 8px;
  font-size: 12px;
  cursor: pointer;
}

.toast-banner,
.reserved-banner {
  margin: 8px 20px 0;
  padding: 8px 14px;
  border-radius: 8px;
  background: rgba(82, 209, 149, 0.14);
  border: 1px solid rgba(82, 209, 149, 0.45);
  font-size: 13px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.reserved-banner {
  background: rgba(224, 178, 92, 0.12);
  border-color: var(--border-gold);
}

.forbidden-card {
  max-width: 680px;
  margin: 48px auto;
  padding: 28px;
  border-radius: 14px;
  border: 1px solid rgba(224, 122, 61, 0.55);
  background: var(--bg-surface-strong);
}

.debug-unlock-row {
  display: flex;
  gap: 8px;
  margin-top: 16px;
}

.admin-layout {
  display: grid;
  grid-template-columns: 310px 1fr;
  flex: 1;
  min-height: 0;
}

.directory-sidebar {
  border-right: 1px solid var(--border-gold);
  background: rgba(14, 11, 19, 0.9);
  display: flex;
  flex-direction: column;
  padding: 12px;
  gap: 10px;
  max-height: calc(100dvh - 64px);
  overflow-y: auto;
}

.sidebar-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.world-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ctrl-label {
  font-size: 12px;
  color: var(--text-muted);
}

.admin-input,
.admin-select {
  width: 100%;
  background: rgba(10, 8, 14, 0.88);
  border: 1px solid rgba(214, 168, 86, 0.35);
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 13px;
}

.admin-select.compact {
  width: auto;
  max-width: 340px;
  padding: 4px 8px;
}

.status-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.pill-btn {
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.04);
  border-radius: 999px;
  padding: 3px 9px;
  font-size: 11px;
  cursor: pointer;
}

.pill-btn.active {
  border-color: var(--accent-gold);
  background: rgba(224, 178, 92, 0.18);
  color: var(--accent-gold);
}

.npc-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.npc-list-item {
  display: flex;
  gap: 10px;
  padding: 9px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: rgba(24, 19, 31, 0.6);
  cursor: pointer;
}

.npc-list-item.selected {
  border-color: var(--accent-gold);
  background: rgba(224, 178, 92, 0.12);
}

.npc-thumb {
  width: 46px;
  height: 58px;
  border-radius: 8px;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.npc-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 14%;
}

.npc-list-meta {
  min-width: 0;
  flex: 1;
}

.npc-list-title {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.npc-list-name {
  min-width: 0;
  flex: 1 1 auto;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.npc-list-id {
  display: block;
  margin-top: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  opacity: 0.78;
}

.goals-section {
  border: 1px solid rgba(224, 178, 92, 0.28);
  background: rgba(224, 178, 92, 0.05);
  border-radius: 10px;
  padding: 10px 12px;
}

.agenda-summary-box {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed rgba(255, 255, 255, 0.12);
}

.agenda-summary-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--accent-gold);
  margin-bottom: 6px;
}

.agenda-summary-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.agenda-summary-item {
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(15, 11, 20, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.08);
  font-size: 12px;
}

.agenda-target-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin-bottom: 3px;
}

.agenda-detail-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--text-muted);
}

.npc-list-sub {
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.npc-list-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.inspector-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 14px 18px 28px;
  gap: 14px;
}

.time-anchor-bar {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(17, 13, 24, 0.96);
  backdrop-filter: blur(8px);
  border: 1px solid var(--border-gold);
  border-radius: 12px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.anchor-modes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.mode-radio {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  cursor: pointer;
}

.mode-radio.active {
  color: var(--accent-gold);
  font-weight: 600;
}

.sort-toggle {
  margin-left: auto;
  display: flex;
  border: 1px solid var(--border-gold);
  border-radius: 8px;
  overflow: hidden;
}

.sort-btn {
  border: 0;
  background: transparent;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
}

.sort-btn.active {
  background: rgba(224, 178, 92, 0.22);
  color: var(--accent-gold);
}

.scrubber-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.anchor-readout {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}

.anchor-badge.sliced {
  color: var(--accent-emerald);
  font-weight: 600;
}

.anchor-badge.omniscient {
  color: var(--accent-arcane);
  font-weight: 600;
}

.keyframe-strip {
  display: flex;
  align-items: center;
  gap: 8px;
}

.keyframe-nodes {
  flex: 1;
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding: 4px 0;
}

.kf-node {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid rgba(82, 209, 149, 0.45);
  background: rgba(82, 209, 149, 0.12);
  border-radius: 999px;
  padding: 2px 9px;
  font-size: 11px;
  white-space: nowrap;
  cursor: pointer;
}

.kf-node.future {
  border-style: dashed;
  border-color: rgba(224, 122, 61, 0.7);
  background: rgba(224, 122, 61, 0.12);
  color: #f4b282;
}

.kf-node.current {
  border-color: var(--accent-gold);
  box-shadow: 0 0 0 1px var(--accent-gold);
}

.manual-ts-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

.ts-num {
  width: 66px;
  background: #0b090e;
  border: 1px solid var(--border-gold);
  border-radius: 6px;
  padding: 2px 6px;
}

.ts-num.sm {
  width: 48px;
}

.ts-raw {
  width: 130px;
  background: #0b090e;
  border: 1px solid var(--border-gold);
  border-radius: 6px;
  padding: 2px 6px;
}

.errand-ruler {
  border: 1px solid rgba(76, 201, 240, 0.4);
  background: rgba(76, 201, 240, 0.08);
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 12px;
}

.errand-head,
.errand-legs {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
}

.errand-track {
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  margin: 6px 0;
  overflow: hidden;
}

.errand-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--accent-arcane), var(--accent-emerald));
}

.dual-stage {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(320px, 1fr);
  gap: 16px;
  align-items: start;
}

.column-heading {
  margin: 0 0 8px;
  font-size: 15px;
  color: var(--accent-gold);
}

.column-hint {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--text-muted);
}

.snapshot-column,
.ledger-column {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.inspector-panel {
  border: 1px solid var(--border-gold);
  border-radius: 12px;
  background: var(--bg-surface);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  padding-bottom: 8px;
}

.panel-header h3 {
  margin: 0;
  font-size: 15px;
}

.panel-tag {
  font-size: 12px;
  color: var(--accent-gold);
}

.identity-banner {
  display: flex;
  gap: 14px;
  align-items: flex-start;
}

.detail-portrait {
  width: 96px;
  height: 144px;
  object-fit: cover;
  object-position: center 14%;
  border-radius: 10px;
  border: 1px solid var(--border-gold);
}

.identity-fields {
  flex: 1;
  min-width: 0;
}

.id-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.id-title-row h4 {
  margin: 0;
  font-size: 17px;
}

.isolation-warn {
  margin: 4px 0 8px;
  padding: 6px 10px;
  border-radius: 8px;
  background: rgba(224, 178, 92, 0.14);
  border: 1px solid var(--border-gold);
  font-size: 12px;
}

.kv-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 8px 12px;
  font-size: 12px;
}

.kv-grid > div {
  display: flex;
  flex-direction: column;
}

.kv-grid span {
  color: var(--text-muted);
  font-size: 11px;
}

.sub-section {
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  padding-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sub-section h5 {
  margin: 0;
  font-size: 13px;
  color: var(--accent-gold);
}

.sub-title-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.lifespan-bar-wrap {
  height: 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}

.lifespan-bar-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--accent-emerald), var(--accent-gold), var(--accent-ember));
}

.attr-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.attr-cell {
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  background: rgba(0, 0, 0, 0.25);
}

.attr-name {
  font-size: 11px;
  color: var(--text-muted);
}

.attr-val {
  font-size: 18px;
  color: var(--accent-arcane);
}

.attr-formula {
  font-size: 11px;
  color: var(--text-muted);
}

.trait-bars {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.trait-row {
  display: grid;
  grid-template-columns: 155px 1fr 78px;
  align-items: center;
  gap: 10px;
  font-size: 12px;
}

.trait-track {
  position: relative;
  height: 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
}

.trait-fill.base {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #5279d1, #4cc9f0);
}

.trait-marker {
  position: absolute;
  top: -2px;
  width: 4px;
  height: 14px;
  border-radius: 2px;
  background: var(--accent-gold);
}

.text-stack {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12px;
}

.prompt-code,
.prompt-mini {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--text-muted);
  word-break: break-word;
}

.avatar-gallery {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: 10px;
}

.avatar-card {
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 8px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.avatar-card.active {
  border-color: var(--accent-emerald);
}

.avatar-card.future {
  border-style: dashed;
  border-color: rgba(224, 122, 61, 0.65);
}

.avatar-card img {
  width: 100%;
  aspect-ratio: 9 / 12;
  object-fit: cover;
  object-position: center 14%;
  border-radius: 6px;
}

.avatar-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
}

.rel-card,
.knowledge-item,
.dialogue-row,
.memory-card,
.provenance-group,
.ledger-card {
  border: 1px solid rgba(82, 209, 149, 0.35);
  border-radius: 10px;
  padding: 10px;
  background: rgba(16, 22, 20, 0.55);
  font-size: 12px;
}

.rel-card.future,
.knowledge-item.future,
.dialogue-row.future,
.memory-card.future,
.provenance-group.future,
.ledger-card.future,
.prov-hops li.future,
.item-row.future {
  border-style: dashed;
  border-color: rgba(224, 122, 61, 0.7);
  background: rgba(34, 22, 16, 0.62);
}

.rel-head,
.k-meta,
.prov-head,
.ledger-head,
.ledger-times {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}

.rel-scores {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.thought-box,
.thought-inline {
  margin-top: 6px;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(120, 76, 178, 0.16);
  border: 1px solid rgba(173, 127, 232, 0.35);
}

.thought-box ul {
  margin: 4px 0 0 16px;
  padding: 0;
}

.wallet-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.wallet-chip {
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-gold);
  background: rgba(224, 178, 92, 0.08);
  font-size: 12px;
}

.item-list,
.prov-hops {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.item-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
}

.prov-hops li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 6px;
}

.ledger-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.causal-pill {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
}

.causal-pill.active {
  background: rgba(82, 209, 149, 0.18);
  color: var(--accent-emerald);
}

.causal-pill.future {
  background: rgba(224, 122, 61, 0.22);
  color: #f6b687;
}

.ledger-title {
  font-weight: 600;
  margin-top: 4px;
}

.ledger-summary {
  margin: 4px 0 0;
  color: var(--text-muted);
}

.char-badge {
  margin-left: 6px;
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(76, 201, 240, 0.16);
  color: var(--accent-arcane);
}

.mini-badge {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.18);
}

.mini-badge.present {
  border-color: rgba(82, 209, 149, 0.55);
  color: var(--accent-emerald);
}

.mini-badge.errand {
  border-color: rgba(76, 201, 240, 0.55);
  color: var(--accent-arcane);
}

.mini-badge.departed,
.mini-badge.warn {
  border-color: rgba(224, 178, 92, 0.55);
  color: var(--accent-gold);
}

.mini-badge.dead,
.mini-badge.future {
  border-color: rgba(224, 122, 61, 0.65);
  color: #f6b687;
}

.mono-id,
.mono-dim,
.real-time {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--text-muted);
}

.empty-stage,
.empty-inline,
.sidebar-empty {
  padding: 16px;
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
}

.error-banner {
  padding: 10px 14px;
  border-radius: 8px;
  border: 1px solid rgba(224, 122, 61, 0.6);
  background: rgba(224, 122, 61, 0.15);
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(5, 4, 8, 0.78);
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.item-modal {
  width: min(820px, 100%);
  max-height: 85dvh;
  overflow-y: auto;
  border-radius: 14px;
  border: 1px solid var(--border-gold-strong);
  background: var(--bg-obsidian);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-head h3 {
  margin: 0;
}

@media (max-width: 1120px) {
  .admin-layout {
    grid-template-columns: 1fr;
  }
  .dual-stage {
    grid-template-columns: 1fr;
  }
  .attr-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
