<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/composables/useAuth'
import { useLocale } from '@/composables/useLocale'
import { useStorybook } from '@/composables/useStorybook'
import { translateAppearanceNotes, translateLocationDisplay, translateNpcInfo, translateRaceInfo } from '@/i18n/gameTerms'
import type { SupportedLocale } from '@/i18n/locales'
import type { StorybookChapter, StorybookEntityType, StorybookEntry, StorybookProfile } from '@/types/rpg'
import { formatStarTimeShort } from '@/utils/starCalendar'

const route = useRoute()
const router = useRouter()
const { isAuthenticated } = useAuth()
const { locale, localeOptions, storybookMessages, storyMessages, setLocale, syncDetectedLocale } = useLocale()
const sb = storybookMessages

syncDetectedLocale()

const {
  directory,
  profile,
  chapters,
  entries,
  milestones,
  nextCursor,
  hasMore,
  loadingDirectory,
  loadingDetail,
  loadingMore,
  savingChapter,
  error,
  fetchDirectory,
  fetchStorybook,
  renameChapter,
} = useStorybook()

const entityType = computed<StorybookEntityType | null>(() => {
  const raw = route.params.entityType
  if (raw === 'character' || raw === 'npc') return raw
  return null
})
const entityId = computed<string>(() => (typeof route.params.entityId === 'string' ? route.params.entityId : ''))
const isReaderMode = computed(() => entityType.value !== null && entityId.value !== '')

// Library controls
const filterType = ref<'all' | StorybookEntityType>('all')
const searchQuery = ref('')

// Reader controls
const selectedChapterId = ref<string | null>(null)
const readingMode = ref<'scroll' | 'book'>('scroll')
const currentPageIndex = ref(0)
const showOriginalById = ref<Record<string, boolean>>({})
const showAllOriginal = ref(false)
const editingChapterId = ref<string | null>(null)
const editingTitleDraft = ref('')
const renameErrorMsg = ref<string | null>(null)

const ENTRIES_PER_BOOK_PAGE = 5

function localizedBookName(item: StorybookProfile): string {
  if (item.entity_type !== 'npc') {
    return item.name
  }
  return translateNpcInfo(
    item.entity_id,
    {
      name: item.name,
      canonicalName: item.canonical_name ?? undefined,
      translations: item.translations ?? undefined,
      race: item.race,
      bio: '',
    },
    locale.value,
  ).name
}

const filteredDirectory = computed<StorybookProfile[]>(() => {
  const needle = searchQuery.value.trim().toLowerCase()
  return directory.value.filter((item) => {
    if (filterType.value !== 'all' && item.entity_type !== filterType.value) return false
    if (!needle) return true
    if (item.name.toLowerCase().includes(needle)) return true
    if (localizedBookName(item).toLowerCase().includes(needle)) return true
    if (item.canonical_name && item.canonical_name.toLowerCase().includes(needle)) return true
    if (Array.isArray(item.aliases) && item.aliases.some((a) => a.toLowerCase().includes(needle))) return true
    return Object.values(item.translations ?? {}).some((val) => val.toLowerCase().includes(needle))
  })
})

const chapterTitleMap = computed<Record<string, StorybookChapter>>(() => {
  const map: Record<string, StorybookChapter> = {}
  for (const ch of chapters.value) {
    map[ch.id] = ch
  }
  return map
})

const bookPages = computed<StorybookEntry[][]>(() => {
  if (entries.value.length === 0) return []
  const pages: StorybookEntry[][] = []
  let bucket: StorybookEntry[] = []
  let prevChapter: string | null | undefined = undefined

  for (const entry of entries.value) {
    const chKey = entry.chapter_id ?? 'past_notes'
    if (bucket.length > 0 && ((prevChapter !== undefined && chKey !== prevChapter) || bucket.length >= ENTRIES_PER_BOOK_PAGE)) {
      pages.push(bucket)
      bucket = []
    }
    bucket.push(entry)
    prevChapter = chKey
  }
  if (bucket.length > 0) {
    pages.push(bucket)
  }
  return pages
})

const activeBookSpread = computed<{ left: StorybookEntry[]; right: StorybookEntry[] }>(() => {
  const idx = Math.max(0, Math.min(currentPageIndex.value, Math.max(0, bookPages.value.length - 1)))
  const leftIdx = idx % 2 === 0 ? idx : idx - 1
  return {
    left: bookPages.value[leftIdx] ?? [],
    right: bookPages.value[leftIdx + 1] ?? [],
  }
})

const totalSpreads = computed(() => Math.max(1, Math.ceil(bookPages.value.length / 2)))
const currentSpreadNumber = computed(() => Math.floor(currentPageIndex.value / 2) + 1)

function formatProfileAppearance(item: StorybookProfile): string {
  if (item.entity_type === 'character') {
    return translateAppearanceNotes(item.appearance_summary || '一般長相', locale.value)
  }
  const tr = item.appearance_translations?.[locale.value]?.trim()
  return tr || item.appearance_summary || ''
}

function formatEntryContent(entry: StorybookEntry): string {
  const useOrig = Boolean(showOriginalById.value[entry.id]) || showAllOriginal.value
  const orig = entry.original_content || (entry.is_translated ? entry.canonical_content : undefined)
  let raw = useOrig && orig ? orig : entry.content
  if (entry.entry_type === 'action') {
    raw = raw.replace(/^\*+|\*+$/g, '').trim()
  }
  return raw
}

function canToggleOriginal(entry: StorybookEntry): boolean {
  if (entry.translation_pending) return false
  if (entry.is_translated) {
    const orig = entry.original_content || entry.canonical_content
    return Boolean(orig && orig.trim() !== '' && orig !== entry.content)
  }
  return Boolean(entry.original_content && entry.original_content.trim() !== '' && entry.original_content !== entry.content)
}

function toggleEntryOriginal(id: string): void {
  showOriginalById.value = {
    ...showOriginalById.value,
    [id]: !showOriginalById.value[id],
  }
}

function formatDialogueLine(entry: StorybookEntry): { speaker: string; text: string } {
  const speaker = entry.sender_name || (entry.sender_type === 'user' ? '無名旅人' : '')
  const text = formatEntryContent(entry)
  return { speaker, text }
}

function isCjkLocale(loc: SupportedLocale): boolean {
  return loc === 'zh-TW' || loc === 'zh-CN' || loc === 'ja'
}

function wrapDialogueQuote(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  if (/^[「『"“]/.test(trimmed)) return trimmed
  return isCjkLocale(locale.value) ? `「${trimmed}」` : `“${trimmed}”`
}

function shouldShowChapterHeading(list: StorybookEntry[], index: number): boolean {
  const cur = list[index]
  if (!cur) return false
  if (index === 0) return true
  const prev = list[index - 1]
  return (cur.chapter_id ?? 'past_notes') !== (prev?.chapter_id ?? 'past_notes')
}

function resolveEntryChapterTitle(entry: StorybookEntry): string {
  const key = entry.chapter_id ?? 'past_notes'
  const ch = chapterTitleMap.value[key]
  if (ch) return ch.title
  if (entry.location_name) return translateLocationDisplay(entry.location_name, locale.value)
  return sb.value.allChaptersOption
}

function formatEntryDate(entry: StorybookEntry): string {
  if (!entry.star_time && !entry.star_timestamp) return ''
  return formatStarTimeShort(entry.star_time ?? null, locale.value)
}

function formatChapterRange(ch: StorybookChapter): string {
  if (!ch.start_star_time && !ch.start_star_timestamp) return ''
  return formatStarTimeShort(ch.start_star_time ?? null, locale.value)
}

function pageIndicatorText(): string {
  return sb.value.pageIndicator
    .replace('{current}', String(currentSpreadNumber.value))
    .replace('{total}', String(totalSpreads.value))
}

function openBook(item: StorybookProfile): void {
  selectedChapterId.value = null
  currentPageIndex.value = 0
  void router.push({
    name: 'storybook-reader',
    params: { entityType: item.entity_type, entityId: item.entity_id },
  })
}

function backToLibrary(): void {
  selectedChapterId.value = null
  editingChapterId.value = null
  void router.push({ name: 'storybook-library' })
}

function goWriteStory(): void {
  if (isAuthenticated.value) {
    void router.push({ name: 'story' })
  } else {
    void router.push({ name: 'login' })
  }
}

async function selectChapter(chapterId: string | null): Promise<void> {
  selectedChapterId.value = chapterId
  currentPageIndex.value = 0
  if (entityType.value && entityId.value) {
    await fetchStorybook(entityType.value, entityId.value, {
      locale: locale.value,
      chapterId,
    })
  }
}

async function loadMoreEntries(): Promise<void> {
  if (!entityType.value || !entityId.value || !nextCursor.value) return
  await fetchStorybook(entityType.value, entityId.value, {
    locale: locale.value,
    chapterId: selectedChapterId.value,
    cursor: nextCursor.value,
    append: true,
  })
}

function startRenameChapter(ch: StorybookChapter): void {
  if (!isAuthenticated.value || !ch.can_rename) return
  editingChapterId.value = ch.id
  editingTitleDraft.value = ch.title
  renameErrorMsg.value = null
}

function cancelRename(): void {
  editingChapterId.value = null
  editingTitleDraft.value = ''
  renameErrorMsg.value = null
}

async function submitRename(ch: StorybookChapter, resetToDefault = false): Promise<void> {
  if (!isAuthenticated.value || !ch.can_rename) return
  renameErrorMsg.value = null
  const updated = await renameChapter(ch.id, resetToDefault ? null : editingTitleDraft.value.trim(), resetToDefault, locale.value)
  if (!updated) {
    renameErrorMsg.value = sb.value.renameError
    return
  }
  editingChapterId.value = null
  editingTitleDraft.value = ''
}

function prevSpread(): void {
  if (currentPageIndex.value >= 2) {
    currentPageIndex.value -= 2
  } else {
    currentPageIndex.value = 0
  }
}

function nextSpread(): void {
  const maxStart = Math.max(0, (totalSpreads.value - 1) * 2)
  if (currentPageIndex.value + 2 <= maxStart) {
    currentPageIndex.value += 2
  }
}

function handleLocaleChange(event: Event): void {
  const select = event.target as HTMLSelectElement
  setLocale(select.value as SupportedLocale)
}

function handleKeydown(event: KeyboardEvent): void {
  if (readingMode.value !== 'book' || !isReaderMode.value) return
  const tag = (event.target as HTMLElement | null)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if (event.key === 'ArrowLeft') {
    prevSpread()
  } else if (event.key === 'ArrowRight') {
    nextSpread()
  }
}

async function loadActiveRoute(): Promise<void> {
  if (isReaderMode.value && entityType.value && entityId.value) {
    await fetchStorybook(entityType.value, entityId.value, {
      locale: locale.value,
      chapterId: selectedChapterId.value,
    })
  } else {
    await fetchDirectory('world_medieval', 'all', locale.value, '')
  }
}

watch([entityType, entityId], () => {
  selectedChapterId.value = null
  currentPageIndex.value = 0
  editingChapterId.value = null
  void loadActiveRoute()
})

watch(locale, () => {
  void loadActiveRoute()
})

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  void loadActiveRoute()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="storybook-shell">
    <div class="storybook-backdrop" aria-hidden="true"></div>

    <header class="sb-header">
      <div class="sb-brand-group">
        <button v-if="isReaderMode" type="button" class="sb-nav-btn" @click="backToLibrary">
          ← {{ sb.backToLibrary }}
        </button>
        <div class="sb-title-wrap">
          <h1 class="sb-main-title">{{ isReaderMode && profile ? localizedBookName(profile) : sb.libraryTitle }}</h1>
        </div>
      </div>

      <div class="sb-header-actions">
        <label for="sb-locale-select" class="visually-hidden">{{ storyMessages.localeSelectorLabel }}</label>
        <select
          id="sb-locale-select"
          class="sb-locale-select"
          :value="locale"
          :aria-label="storyMessages.localeSelectorLabel"
          @change="handleLocaleChange"
        >
          <option v-for="opt in localeOptions" :key="opt.code" :value="opt.code">
            🌐 {{ opt.label }}
          </option>
        </select>

        <button type="button" class="sb-story-btn" @click="goWriteStory">
          {{ isAuthenticated ? sb.backToStory : sb.signInToWrite }}
        </button>
      </div>
    </header>

    <!-- LIBRARY DIRECTORY VIEW -->
    <main v-if="!isReaderMode" class="sb-library-main">
      <section class="sb-library-intro">
        <p class="sb-library-subtitle">{{ sb.librarySubtitle }}</p>
        <p class="sb-chronicle-seal">{{ sb.chronicleNote }}</p>

        <div class="sb-toolbar">
          <div class="sb-filter-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              class="sb-tab"
              :class="{ active: filterType === 'all' }"
              :aria-selected="filterType === 'all'"
              @click="filterType = 'all'"
            >
              {{ sb.filterAll }}
            </button>
            <button
              type="button"
              role="tab"
              class="sb-tab"
              :class="{ active: filterType === 'character' }"
              :aria-selected="filterType === 'character'"
              @click="filterType = 'character'"
            >
              {{ sb.filterCharacters }}
            </button>
            <button
              type="button"
              role="tab"
              class="sb-tab"
              :class="{ active: filterType === 'npc' }"
              :aria-selected="filterType === 'npc'"
              @click="filterType = 'npc'"
            >
              {{ sb.filterNpcs }}
            </button>
          </div>

          <input
            v-model="searchQuery"
            type="search"
            class="sb-search-input"
            :placeholder="sb.searchPlaceholder"
            :aria-label="sb.searchPlaceholder"
          />
        </div>
      </section>

      <div v-if="loadingDirectory" class="sb-state-banner">{{ sb.loadingLabel }}</div>
      <div v-else-if="error" class="sb-state-banner sb-error">{{ sb.loadError }}</div>
      <div v-else-if="filteredDirectory.length === 0" class="sb-state-banner">{{ sb.emptyDirectory }}</div>

      <section v-else class="sb-book-grid">
        <article
          v-for="item in filteredDirectory"
          :key="`${item.entity_type}-${item.entity_id}`"
          class="sb-book-card"
          tabindex="0"
          role="button"
          @click="openBook(item)"
          @keydown.enter="openBook(item)"
        >
          <div class="sb-book-spine" aria-hidden="true"></div>
          <div class="sb-book-cover-head">
            <img
              v-if="item.avatar_url"
              :src="item.avatar_url"
              :alt="localizedBookName(item)"
              class="sb-book-portrait"
            />
            <div v-else class="sb-book-monogram" aria-hidden="true">
              {{ localizedBookName(item).slice(0, 1) }}
            </div>
            <div class="sb-book-meta">
              <span class="sb-entity-pill">{{ item.entity_type === 'character' ? sb.filterCharacters : sb.filterNpcs }}</span>
              <h2 class="sb-book-name">{{ localizedBookName(item) }}</h2>
              <p class="sb-book-race">{{ translateRaceInfo(item.race, locale).name }}</p>
            </div>
          </div>

          <p class="sb-book-appearance">{{ formatProfileAppearance(item) }}</p>

          <footer class="sb-book-footer">
            <span>{{ item.chapter_count ?? 0 }} {{ sb.chaptersUnit }} · {{ item.entry_count ?? 0 }} {{ sb.entriesUnit }}</span>
            <span v-if="item.current_star_time" class="sb-book-star-date">
              {{ formatStarTimeShort(item.current_star_time, locale) }}
            </span>
          </footer>
        </article>
      </section>
    </main>

    <!-- NOVEL READER VIEW -->
    <main v-else class="sb-reader-layout">
      <aside class="sb-toc-sidebar">
        <div v-if="profile" class="sb-reader-profile">
          <img v-if="profile.avatar_url" :src="profile.avatar_url" :alt="localizedBookName(profile)" class="sb-reader-portrait" />
          <div v-else class="sb-reader-monogram">{{ localizedBookName(profile).slice(0, 1) }}</div>
          <h2 class="sb-reader-name">{{ localizedBookName(profile) }}</h2>
          <p class="sb-reader-race">{{ translateRaceInfo(profile.race, locale).name }}</p>
          <p class="sb-reader-desc">{{ formatProfileAppearance(profile) }}</p>
        </div>

        <section class="sb-toc-section">
          <h3 class="sb-toc-heading">{{ sb.chaptersHeading }}</h3>
          <button
            type="button"
            class="sb-toc-item"
            :class="{ active: selectedChapterId === null }"
            @click="selectChapter(null)"
          >
            <span class="sb-toc-title">{{ sb.allChaptersOption }}</span>
          </button>

          <div v-for="ch in chapters" :key="ch.id" class="sb-toc-row">
            <button
              type="button"
              class="sb-toc-item"
              :class="{ active: selectedChapterId === ch.id }"
              @click="selectChapter(ch.id)"
            >
              <span class="sb-toc-title">{{ ch.title }}</span>
              <span class="sb-toc-meta">
                {{ formatChapterRange(ch) }} · {{ ch.entry_count }} {{ sb.entriesUnit }}
              </span>
            </button>

            <button
              v-if="isAuthenticated && ch.can_rename && editingChapterId !== ch.id"
              type="button"
              class="sb-rename-trigger"
              :title="sb.renameChapterBtn"
              @click="startRenameChapter(ch)"
            >
              ✎ {{ sb.renameChapterBtn }}
            </button>

            <div v-if="isAuthenticated && ch.can_rename && editingChapterId === ch.id" class="sb-rename-form">
              <input
                v-model="editingTitleDraft"
                type="text"
                maxlength="120"
                class="sb-rename-input"
                :placeholder="sb.renamePlaceholder"
              />
              <div class="sb-rename-actions">
                <button type="button" class="sb-btn-save" :disabled="savingChapter" @click="submitRename(ch, false)">
                  {{ sb.saveTitleBtn }}
                </button>
                <button type="button" class="sb-btn-reset" :disabled="savingChapter" @click="submitRename(ch, true)">
                  {{ sb.resetTitleBtn }}
                </button>
                <button type="button" class="sb-btn-cancel" @click="cancelRename">
                  {{ sb.cancelEditBtn }}
                </button>
              </div>
              <p v-if="renameErrorMsg" class="sb-rename-error">{{ renameErrorMsg }}</p>
            </div>
          </div>
        </section>

        <section v-if="milestones.length > 0" class="sb-milestones-section">
          <h3 class="sb-toc-heading">{{ sb.milestonesHeading }}</h3>
          <ul class="sb-milestone-list">
            <li v-for="ms in milestones" :key="ms.id" class="sb-milestone-item">
              <span v-if="ms.star_time" class="sb-milestone-date">{{ formatStarTimeShort(ms.star_time, locale) }}</span>
              <p class="sb-milestone-text">
                <strong v-if="ms.target_character_name">{{ ms.target_character_name }} · </strong>
                {{ ms.summary }}
              </p>
            </li>
          </ul>
        </section>
      </aside>

      <section class="sb-novel-stage">
        <div class="sb-reader-controls">
          <div class="sb-mode-switch" role="group">
            <button
              type="button"
              class="sb-mode-btn"
              :class="{ active: readingMode === 'scroll' }"
              @click="readingMode = 'scroll'"
            >
              📜 {{ sb.modeScroll }}
            </button>
            <button
              type="button"
              class="sb-mode-btn"
              :class="{ active: readingMode === 'book' }"
              @click="readingMode = 'book'"
            >
              📖 {{ sb.modeBook }}
            </button>
          </div>

          <button
            type="button"
            class="sb-orig-toggle-btn"
            @click="showAllOriginal = !showAllOriginal"
          >
            {{ showAllOriginal ? sb.showTranslated : sb.showOriginal }}
          </button>
        </div>

        <p class="sb-chronicle-seal-inline">{{ sb.chronicleNote }}</p>

        <div v-if="loadingDetail" class="sb-state-banner">{{ sb.loadingLabel }}</div>
        <div v-else-if="error" class="sb-state-banner sb-error">{{ sb.loadError }}</div>
        <div v-else-if="entries.length === 0" class="sb-state-banner">{{ sb.emptyStory }}</div>

        <!-- MODE 1: CONTINUOUS SCROLL NOVEL -->
        <article v-else-if="readingMode === 'scroll'" class="sb-parchment-scroll">
          <template v-for="(entry, idx) in entries" :key="entry.id">
            <div v-if="shouldShowChapterHeading(entries, idx)" class="sb-chapter-banner">
              <span class="sb-chapter-ornament" aria-hidden="true">✦</span>
              <h2 class="sb-chapter-heading">{{ resolveEntryChapterTitle(entry) }}</h2>
              <span v-if="formatEntryDate(entry)" class="sb-chapter-date">{{ formatEntryDate(entry) }}</span>
            </div>

            <div v-if="entry.entry_type === 'world_event'" class="sb-prose-world-event">
              <span class="sb-world-event-kicker">{{ sb.worldEventLabel }}</span>
              <p class="sb-world-event-body">{{ formatEntryContent(entry) }}</p>
              <div class="sb-entry-foot">
                <span v-if="formatEntryDate(entry)">{{ formatEntryDate(entry) }}</span>
                <button
                  v-if="canToggleOriginal(entry)"
                  type="button"
                  class="sb-inline-orig-btn"
                  @click="toggleEntryOriginal(entry.id)"
                >
                  {{ showOriginalById[entry.id] || showAllOriginal ? sb.showTranslated : sb.showOriginal }}
                </button>
              </div>
            </div>

            <p v-else-if="entry.entry_type === 'narration'" class="sb-prose-narration">
              {{ formatEntryContent(entry) }}
              <button
                v-if="canToggleOriginal(entry)"
                type="button"
                class="sb-inline-orig-btn"
                @click="toggleEntryOriginal(entry.id)"
              >
                {{ showOriginalById[entry.id] || showAllOriginal ? sb.showTranslated : sb.showOriginal }}
              </button>
            </p>

            <p v-else-if="entry.entry_type === 'action'" class="sb-prose-action">
              <span v-if="entry.sender_name" class="sb-prose-actor">{{ entry.sender_name }}</span>
              <em>{{ formatEntryContent(entry) }}</em>
              <button
                v-if="canToggleOriginal(entry)"
                type="button"
                class="sb-inline-orig-btn"
                @click="toggleEntryOriginal(entry.id)"
              >
                {{ showOriginalById[entry.id] || showAllOriginal ? sb.showTranslated : sb.showOriginal }}
              </button>
            </p>

            <div v-else class="sb-prose-dialogue">
              <span class="sb-dialogue-speaker">{{ formatDialogueLine(entry).speaker }}</span>
              <span class="sb-dialogue-quote">{{ wrapDialogueQuote(formatDialogueLine(entry).text) }}</span>
              <button
                v-if="canToggleOriginal(entry)"
                type="button"
                class="sb-inline-orig-btn"
                @click="toggleEntryOriginal(entry.id)"
              >
                {{ showOriginalById[entry.id] || showAllOriginal ? sb.showTranslated : sb.showOriginal }}
              </button>
            </div>
          </template>

          <div v-if="hasMore" class="sb-load-more-wrap">
            <button type="button" class="sb-load-more-btn" :disabled="loadingMore" @click="loadMoreEntries">
              {{ loadingMore ? sb.loadingLabel : sb.loadMoreBtn }}
            </button>
          </div>
        </article>

        <!-- MODE 2: REALISTIC BOUND BOOK PAGE-TURN -->
        <section v-else class="sb-book-folio-wrap">
          <div class="sb-book-spread" :key="currentSpreadNumber">
            <div class="sb-folio-page sb-folio-left">
              <template v-for="(entry, idx) in activeBookSpread.left" :key="entry.id">
                <div v-if="shouldShowChapterHeading(activeBookSpread.left, idx)" class="sb-folio-chapter">
                  <h3>{{ resolveEntryChapterTitle(entry) }}</h3>
                  <span v-if="formatEntryDate(entry)">{{ formatEntryDate(entry) }}</span>
                </div>
                <p v-if="entry.entry_type === 'narration' || entry.entry_type === 'world_event'" class="sb-prose-narration">
                  {{ formatEntryContent(entry) }}
                </p>
                <p v-else-if="entry.entry_type === 'action'" class="sb-prose-action">
                  <span v-if="entry.sender_name" class="sb-prose-actor">{{ entry.sender_name }}</span>
                  <em>{{ formatEntryContent(entry) }}</em>
                </p>
                <div v-else class="sb-prose-dialogue">
                  <span class="sb-dialogue-speaker">{{ formatDialogueLine(entry).speaker }}</span>
                  <span class="sb-dialogue-quote">{{ wrapDialogueQuote(formatDialogueLine(entry).text) }}</span>
                </div>
              </template>
            </div>

            <div class="sb-folio-spine" aria-hidden="true"></div>

            <div class="sb-folio-page sb-folio-right">
              <template v-for="(entry, idx) in activeBookSpread.right" :key="entry.id">
                <div v-if="shouldShowChapterHeading(activeBookSpread.right, idx)" class="sb-folio-chapter">
                  <h3>{{ resolveEntryChapterTitle(entry) }}</h3>
                  <span v-if="formatEntryDate(entry)">{{ formatEntryDate(entry) }}</span>
                </div>
                <p v-if="entry.entry_type === 'narration' || entry.entry_type === 'world_event'" class="sb-prose-narration">
                  {{ formatEntryContent(entry) }}
                </p>
                <p v-else-if="entry.entry_type === 'action'" class="sb-prose-action">
                  <span v-if="entry.sender_name" class="sb-prose-actor">{{ entry.sender_name }}</span>
                  <em>{{ formatEntryContent(entry) }}</em>
                </p>
                <div v-else class="sb-prose-dialogue">
                  <span class="sb-dialogue-speaker">{{ formatDialogueLine(entry).speaker }}</span>
                  <span class="sb-dialogue-quote">{{ wrapDialogueQuote(formatDialogueLine(entry).text) }}</span>
                </div>
              </template>
            </div>
          </div>

          <div class="sb-book-pagination">
            <button
              type="button"
              class="sb-page-btn"
              :disabled="currentSpreadNumber <= 1"
              @click="prevSpread"
            >
              ← {{ sb.prevPage }}
            </button>
            <span class="sb-page-indicator">{{ pageIndicatorText() }}</span>
            <button
              type="button"
              class="sb-page-btn"
              :disabled="currentSpreadNumber >= totalSpreads"
              @click="nextSpread"
            >
              {{ sb.nextPage }} →
            </button>
            <button
              v-if="hasMore && currentSpreadNumber >= totalSpreads"
              type="button"
              class="sb-load-more-btn"
              :disabled="loadingMore"
              @click="loadMoreEntries"
            >
              {{ loadingMore ? sb.loadingLabel : sb.loadMoreBtn }}
            </button>
          </div>
        </section>
      </section>
    </main>
  </div>
</template>

<style scoped>
.storybook-shell {
  min-height: 100dvh;
  position: relative;
  color: var(--text-parchment);
  background: radial-gradient(circle at top, #1b1524 0%, #0d0a12 72%);
}

.storybook-backdrop {
  position: fixed;
  inset: 0;
  background: radial-gradient(circle at 20% 20%, rgba(224, 178, 92, 0.08), transparent 45%),
    radial-gradient(circle at 80% 70%, rgba(76, 201, 240, 0.06), transparent 50%);
  pointer-events: none;
  z-index: 0;
}

.sb-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.85rem clamp(1rem, 3vw, 2.2rem);
  background: rgba(15, 12, 20, 0.9);
  border-bottom: 1px solid var(--border-gold);
  backdrop-filter: blur(12px);
}

.sb-brand-group {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}

.sb-title-wrap {
  display: flex;
  flex-direction: column;
}

.sb-main-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: clamp(1.15rem, 2.2vw, 1.55rem);
  color: var(--text-parchment);
}

.sb-header-actions {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.sb-locale-select,
.sb-nav-btn,
.sb-story-btn {
  padding: 0.42rem 0.85rem;
  border-radius: 999px;
  border: 1px solid var(--border-gold);
  background: rgba(24, 19, 32, 0.9);
  color: var(--text-parchment);
  font-size: 0.85rem;
  cursor: pointer;
}

.sb-story-btn {
  border-color: var(--border-gold-strong);
  background: rgba(224, 178, 92, 0.14);
}

.sb-library-main {
  position: relative;
  z-index: 1;
  max-width: 74rem;
  margin: 0 auto;
  padding: 1.5rem clamp(1rem, 3vw, 2rem) 3rem;
}

.sb-library-intro {
  margin-bottom: 1.5rem;
}

.sb-library-subtitle {
  margin: 0 0 0.4rem;
  font-family: var(--font-serif);
  font-size: 1.04rem;
  color: var(--text-parchment);
}

.sb-chronicle-seal,
.sb-chronicle-seal-inline {
  margin: 0 0 1rem;
  font-size: 0.84rem;
  color: var(--text-muted);
}

.sb-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
  justify-content: space-between;
}

.sb-filter-tabs {
  display: flex;
  gap: 0.45rem;
}

.sb-tab {
  padding: 0.42rem 0.9rem;
  border-radius: 999px;
  border: 1px solid var(--border-gold);
  background: rgba(255, 255, 255, 0.03);
  cursor: pointer;
  font-size: 0.86rem;
}

.sb-tab.active {
  background: rgba(224, 178, 92, 0.2);
  border-color: var(--border-gold-strong);
  color: #ffe9b8;
}

.sb-search-input {
  min-width: min(100%, 17rem);
  padding: 0.46rem 0.85rem;
  border-radius: 999px;
  border: 1px solid var(--border-gold);
  background: rgba(18, 14, 24, 0.9);
}

.sb-book-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
  gap: 1.15rem;
}

.sb-book-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.15rem 1.25rem 1.15rem 1.55rem;
  border-radius: 0.85rem;
  border: 1px solid var(--border-gold);
  background: linear-gradient(160deg, rgba(31, 24, 41, 0.92), rgba(17, 13, 23, 0.96));
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease;
}

.sb-book-card:hover {
  transform: translateY(-2px);
  border-color: var(--border-gold-strong);
}

.sb-book-spine {
  position: absolute;
  left: 0;
  top: 0.65rem;
  bottom: 0.65rem;
  width: 6px;
  border-radius: 0 4px 4px 0;
  background: linear-gradient(180deg, var(--accent-gold), var(--accent-ember));
}

.sb-book-cover-head {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}

.sb-book-portrait,
.sb-book-monogram {
  width: 3.4rem;
  height: 3.4rem;
  border-radius: 0.65rem;
  object-fit: cover;
  border: 1px solid var(--border-gold);
  flex-shrink: 0;
}

.sb-book-monogram,
.sb-reader-monogram {
  display: grid;
  place-items: center;
  font-family: var(--font-serif);
  font-size: 1.35rem;
  font-weight: 700;
  background: radial-gradient(circle, rgba(224, 178, 92, 0.25), rgba(24, 19, 32, 0.95));
  color: var(--accent-gold);
}

.sb-entity-pill {
  display: inline-block;
  font-size: 0.72rem;
  color: var(--accent-gold);
}

.sb-book-name {
  margin: 0.1rem 0;
  font-family: var(--font-serif);
  font-size: 1.08rem;
}

.sb-book-race {
  margin: 0;
  font-size: 0.82rem;
  color: var(--text-muted);
}

.sb-book-appearance {
  margin: 0;
  font-size: 0.88rem;
  color: #ddd2be;
  line-height: 1.55;
}

.sb-book-footer {
  margin-top: auto;
  padding-top: 0.6rem;
  border-top: 1px solid rgba(214, 168, 86, 0.18);
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.77rem;
  color: var(--text-muted);
}

.sb-reader-layout {
  position: relative;
  z-index: 1;
  max-width: 82rem;
  margin: 0 auto;
  padding: 1.25rem clamp(1rem, 2.5vw, 2rem) 3rem;
  display: grid;
  grid-template-columns: minmax(16rem, 20rem) 1fr;
  gap: 1.5rem;
  align-items: start;
}

@media (max-width: 900px) {
  .sb-reader-layout {
    grid-template-columns: 1fr;
  }
}

.sb-toc-sidebar {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
  padding: 1.15rem;
  border-radius: 0.9rem;
  border: 1px solid var(--border-gold);
  background: rgba(20, 16, 27, 0.9);
}

.sb-reader-profile {
  text-align: center;
  padding-bottom: 1rem;
  border-bottom: 1px solid rgba(214, 168, 86, 0.2);
}

.sb-reader-portrait,
.sb-reader-monogram {
  width: 5.5rem;
  height: 5.5rem;
  margin: 0 auto 0.65rem;
  border-radius: 0.85rem;
  object-fit: cover;
  border: 1px solid var(--border-gold-strong);
}

.sb-reader-name {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 1.2rem;
}

.sb-reader-race {
  margin: 0.2rem 0 0.45rem;
  font-size: 0.84rem;
  color: var(--accent-gold);
}

.sb-reader-desc {
  margin: 0;
  font-size: 0.85rem;
  color: var(--text-muted);
}

.sb-toc-heading {
  margin: 0 0 0.6rem;
  font-family: var(--font-serif);
  font-size: 0.95rem;
  color: var(--accent-gold);
}

.sb-toc-item {
  width: 100%;
  text-align: left;
  padding: 0.5rem 0.65rem;
  border-radius: 0.55rem;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.sb-toc-item.active {
  background: rgba(224, 178, 92, 0.14);
  border-color: var(--border-gold);
}

.sb-toc-title {
  font-family: var(--font-serif);
  font-size: 0.9rem;
}

.sb-toc-meta {
  font-size: 0.74rem;
  color: var(--text-muted);
}

.sb-rename-trigger {
  margin: 0.2rem 0 0.4rem 0.65rem;
  padding: 0.2rem 0.5rem;
  border-radius: 0.4rem;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: transparent;
  font-size: 0.74rem;
  color: var(--accent-gold);
  cursor: pointer;
}

.sb-rename-form {
  margin: 0.35rem 0 0.6rem;
  padding: 0.6rem;
  border-radius: 0.55rem;
  border: 1px solid var(--border-gold);
  background: rgba(14, 11, 20, 0.85);
}

.sb-rename-input {
  width: 100%;
  padding: 0.38rem 0.55rem;
  border-radius: 0.4rem;
  border: 1px solid var(--border-gold);
  background: rgba(25, 20, 34, 0.95);
  margin-bottom: 0.45rem;
  font-size: 0.84rem;
}

.sb-rename-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.sb-btn-save,
.sb-btn-reset,
.sb-btn-cancel {
  padding: 0.24rem 0.55rem;
  border-radius: 0.38rem;
  border: 1px solid var(--border-gold);
  background: rgba(255, 255, 255, 0.05);
  font-size: 0.75rem;
  cursor: pointer;
}

.sb-btn-save {
  background: rgba(224, 178, 92, 0.22);
}

.sb-rename-error {
  margin: 0.35rem 0 0;
  font-size: 0.76rem;
  color: #ffb8b8;
}

.sb-milestone-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.sb-milestone-item {
  padding-left: 0.65rem;
  border-left: 2px solid var(--border-gold);
}

.sb-milestone-date {
  display: block;
  font-size: 0.72rem;
  color: var(--accent-gold);
}

.sb-milestone-text {
  margin: 0.1rem 0 0;
  font-size: 0.81rem;
  color: #d6cab4;
}

.sb-novel-stage {
  min-width: 0;
}

.sb-reader-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  margin-bottom: 0.65rem;
}

.sb-mode-switch {
  display: inline-flex;
  gap: 0.4rem;
}

.sb-mode-btn,
.sb-orig-toggle-btn,
.sb-page-btn,
.sb-load-more-btn {
  padding: 0.4rem 0.85rem;
  border-radius: 999px;
  border: 1px solid var(--border-gold);
  background: rgba(24, 19, 32, 0.88);
  font-size: 0.84rem;
  cursor: pointer;
}

.sb-mode-btn.active {
  background: rgba(224, 178, 92, 0.22);
  border-color: var(--border-gold-strong);
  color: #ffe9b8;
}

/* Parchment Literary Novel Surface (Zero chat bubbles) */
.sb-parchment-scroll {
  padding: clamp(1.5rem, 4vw, 3rem);
  border-radius: 0.9rem;
  background: linear-gradient(180deg, #f6eedc 0%, #efe3ca 100%);
  color: #2c2117;
  border: 1px solid #c9ae7a;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
  font-family: var(--font-serif);
  line-height: 1.9;
}

.sb-chapter-banner,
.sb-folio-chapter {
  text-align: center;
  margin: 1.6rem 0 1.25rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid rgba(112, 82, 42, 0.28);
}

.sb-chapter-banner:first-child {
  margin-top: 0;
}

.sb-chapter-ornament {
  color: #8c632b;
  font-size: 0.95rem;
}

.sb-chapter-heading,
.sb-folio-chapter h3 {
  margin: 0.2rem 0;
  font-family: var(--font-serif);
  font-size: clamp(1.2rem, 2.5vw, 1.55rem);
  color: #3a2614;
}

.sb-chapter-date,
.sb-folio-chapter span {
  font-size: 0.8rem;
  color: #745b42;
}

.sb-prose-narration {
  margin: 0 0 1.05rem;
  text-indent: 2em;
  font-size: 1.03rem;
}

.sb-prose-action {
  margin: 0 0 0.95rem;
  padding-left: 1.1rem;
  border-left: 2px solid rgba(140, 99, 43, 0.35);
  color: #4f3b28;
  font-size: 0.97rem;
}

.sb-prose-actor {
  font-weight: 700;
  margin-right: 0.4rem;
}

.sb-prose-dialogue {
  margin: 0 0 1rem;
  font-size: 1.02rem;
}

.sb-dialogue-speaker {
  font-weight: 700;
  color: #5c3718;
  margin-right: 0.35rem;
}

.sb-dialogue-quote {
  color: #241910;
}

.sb-prose-world-event {
  margin: 1.25rem 0;
  padding: 1rem 1.25rem;
  border: 1px solid rgba(140, 99, 43, 0.45);
  background: rgba(186, 146, 78, 0.14);
  border-radius: 0.45rem;
  text-align: center;
}

.sb-world-event-kicker {
  display: inline-block;
  font-size: 0.74rem;
  letter-spacing: 0.16em;
  color: #7c4d19;
  text-transform: uppercase;
  margin-bottom: 0.3rem;
}

.sb-world-event-body {
  margin: 0;
  font-size: 1rem;
  color: #342212;
}

.sb-entry-foot {
  margin-top: 0.45rem;
  display: flex;
  justify-content: center;
  gap: 0.75rem;
  font-size: 0.76rem;
  color: #735a42;
}

.sb-inline-orig-btn {
  margin-left: 0.5rem;
  padding: 0.1rem 0.45rem;
  border-radius: 999px;
  border: 1px solid rgba(112, 82, 42, 0.35);
  background: rgba(255, 255, 255, 0.45);
  color: #5a422b;
  font-size: 0.72rem;
  cursor: pointer;
}

/* Realistic Two-Page Folio Book Spread */
.sb-book-folio-wrap {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.sb-book-spread {
  display: grid;
  grid-template-columns: 1fr 12px 1fr;
  min-height: 30rem;
  border-radius: 0.85rem;
  overflow: hidden;
  border: 1px solid #b8985e;
  background: linear-gradient(90deg, #f5ecd8 0%, #ede0c5 48%, #d7c39c 50%, #ede0c5 52%, #f6eedc 100%);
  color: #2c2117;
  box-shadow: 0 26px 64px rgba(0, 0, 0, 0.6);
  font-family: var(--font-serif);
  line-height: 1.85;
  animation: pageTurnFade 0.25s ease-out;
}

@keyframes pageTurnFade {
  from {
    opacity: 0.65;
    transform: translateX(4px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

@media (max-width: 720px) {
  .sb-book-spread {
    grid-template-columns: 1fr;
    background: linear-gradient(180deg, #f6eedc 0%, #efe3ca 100%);
  }
  .sb-folio-spine {
    display: none;
  }
}

.sb-folio-page {
  padding: clamp(1.25rem, 3vw, 2.25rem);
}

.sb-folio-spine {
  background: linear-gradient(90deg, rgba(102, 74, 42, 0.14), rgba(74, 52, 28, 0.35), rgba(102, 74, 42, 0.14));
}

.sb-book-pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.85rem;
}

.sb-page-indicator {
  font-size: 0.86rem;
  color: var(--text-muted);
}

.sb-load-more-wrap {
  margin-top: 1.5rem;
  text-align: center;
}

.sb-load-more-wrap .sb-load-more-btn {
  color: #3a2614;
  border-color: #9e7b47;
  background: rgba(186, 146, 78, 0.18);
}

.sb-state-banner {
  padding: 1.5rem;
  border-radius: 0.75rem;
  border: 1px solid var(--border-gold);
  background: rgba(20, 16, 27, 0.86);
  text-align: center;
}

.sb-state-banner.sb-error {
  border-color: rgba(240, 100, 100, 0.45);
  color: #ffd5d5;
}
</style>
