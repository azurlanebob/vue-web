<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '@/composables/useAuth'
import { useLocale } from '@/composables/useLocale'
import { useStorybook } from '@/composables/useStorybook'
import { translateAppearanceNotes, translateLocationDisplay, translateNpcInfo, translateRaceInfo } from '@/i18n/gameTerms'
import type { SupportedLocale } from '@/i18n/locales'
import type {
  StorybookBookmark,
  StorybookChapter,
  StorybookEntityType,
  StorybookEntry,
  StorybookProfile,
} from '@/types/rpg'
import { formatStarDateShort, fromStarTimestamp } from '@/utils/starCalendar'

type BookPage =
  | { kind: 'toc'; pageNumber: number }
  | { kind: 'entries'; pageNumber: number; entries: StorybookEntry[] }

const route = useRoute()
const router = useRouter()
const { isAuthenticated, exchangeGoogleCredential } = useAuth()
const { locale, localeOptions, storybookMessages, storyMessages, loginMessages, googleLocale, setLocale, syncDetectedLocale } =
  useLocale()
const sb = storybookMessages

syncDetectedLocale()

const {
  directory,
  profile,
  chapters,
  entries,
  milestones,
  readingState,
  bookmarks,
  nextCursor,
  hasMore,
  loadingDirectory,
  loadingDetail,
  loadingMore,
  savingChapter,
  syncingShelf,
  error,
  fetchDirectory,
  fetchStorybook,
  renameChapter,
  toggleFavorite,
  saveReadingProgress,
  addBookmark,
  removeBookmark,
  syncGuestShelfIfNeeded,
} = useStorybook()

const entityType = computed<StorybookEntityType | null>(() => {
  const raw = route.params.entityType
  if (raw === 'character' || raw === 'npc') return raw
  return null
})
const entityId = computed<string>(() => (typeof route.params.entityId === 'string' ? route.params.entityId : ''))
const isReaderMode = computed(() => entityType.value !== null && entityId.value !== '')

// Library controls
const filterType = ref<'all' | 'favorites' | StorybookEntityType>('all')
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
const jumpingChapter = ref(false)

// Bookmarks & Sign-in UI controls
const showBookmarksDrawer = ref(false)
const showBookmarkNoteForm = ref(false)
const bookmarkNoteDraft = ref('')
const showSignInModal = ref(false)
const signInError = ref<string | null>(null)
const signInBtnContainer = ref<HTMLElement | null>(null)

// Responsive & dynamic pagination refs
const isMobileViewport = ref(false)
const pageBodyRef = ref<HTMLElement | null>(null)
const measureHostRef = ref<HTMLElement | null>(null)
const bookSpreadRef = ref<HTMLElement | null>(null)
const paginatedEntryGroups = ref<StorybookEntry[][]>([])

const ENTRIES_PER_BOOK_PAGE_FALLBACK = 5
const MAX_CHAPTER_JUMP_BATCHES = 25

let mediaQueryList: MediaQueryList | null = null
let resizeObserver: ResizeObserver | null = null
let progressDebounceTimer: number | null = null
let measureFrameId: number | null = null

function updateMobileViewport(): void {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    isMobileViewport.value = window.matchMedia('(max-width: 720px)').matches
  } else {
    isMobileViewport.value = false
  }
}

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
    if (filterType.value === 'favorites') {
      if (!item.is_favorited) return false
    } else if (filterType.value !== 'all' && item.entity_type !== filterType.value) {
      return false
    }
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

function computeFallbackPages(list: StorybookEntry[]): StorybookEntry[][] {
  if (list.length === 0) return []
  const pages: StorybookEntry[][] = []
  let bucket: StorybookEntry[] = []
  let prevChapter: string | null | undefined = undefined

  for (const entry of list) {
    const chKey = entry.chapter_id ?? 'past_notes'
    if (
      bucket.length > 0 &&
      ((prevChapter !== undefined && chKey !== prevChapter) || bucket.length >= ENTRIES_PER_BOOK_PAGE_FALLBACK)
    ) {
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
}

function measureEntryHeight(
  host: HTMLElement,
  entry: StorybookEntry,
  includeChapterHeading: boolean,
): number {
  const frag = document.createElement('div')
  frag.style.padding = '0'
  frag.style.margin = '0'

  if (includeChapterHeading) {
    const headingWrap = document.createElement('div')
    headingWrap.className = 'sb-folio-chapter'
    const h3 = document.createElement('h3')
    h3.textContent = resolveEntryChapterTitle(entry)
    headingWrap.appendChild(h3)
    const dateText = formatEntryDate(entry)
    if (dateText) {
      const span = document.createElement('span')
      span.textContent = dateText
      headingWrap.appendChild(span)
    }
    frag.appendChild(headingWrap)
  }

  if (entry.entry_type === 'world_event') {
    const box = document.createElement('div')
    box.className = 'sb-prose-world-event'
    const kicker = document.createElement('span')
    kicker.className = 'sb-world-event-kicker'
    kicker.textContent = sb.value.worldEventLabel
    const body = document.createElement('p')
    body.className = 'sb-world-event-body'
    body.textContent = formatEntryContent(entry)
    box.appendChild(kicker)
    box.appendChild(body)
    frag.appendChild(box)
  } else if (entry.entry_type === 'narration') {
    const p = document.createElement('p')
    p.className = 'sb-prose-narration'
    p.textContent = formatEntryContent(entry)
    frag.appendChild(p)
  } else if (entry.entry_type === 'action') {
    const p = document.createElement('p')
    p.className = 'sb-prose-action'
    if (entry.sender_name) {
      const actor = document.createElement('span')
      actor.className = 'sb-prose-actor'
      actor.textContent = entry.sender_name
      p.appendChild(actor)
    }
    const em = document.createElement('em')
    em.textContent = formatEntryContent(entry)
    p.appendChild(em)
    frag.appendChild(p)
  } else {
    const div = document.createElement('div')
    div.className = 'sb-prose-dialogue'
    const line = formatDialogueLine(entry)
    const sp = document.createElement('span')
    sp.className = 'sb-dialogue-speaker'
    sp.textContent = line.speaker
    const qt = document.createElement('span')
    qt.className = 'sb-dialogue-quote'
    qt.textContent = wrapDialogueQuote(line.text)
    div.appendChild(sp)
    div.appendChild(qt)
    frag.appendChild(div)
  }

  host.appendChild(frag)
  const h = frag.getBoundingClientRect().height
  return h
}

function recalculateBookPages(): void {
  const list = entries.value
  if (list.length === 0) {
    paginatedEntryGroups.value = []
    return
  }

  const bodyEl = pageBodyRef.value
  const hostEl = measureHostRef.value
  if (!bodyEl || !hostEl || readingMode.value !== 'book') {
    paginatedEntryGroups.value = computeFallbackPages(list)
    return
  }

  const availWidth = bodyEl.clientWidth
  const availHeight = bodyEl.clientHeight
  if (availWidth <= 40 || availHeight <= 60) {
    paginatedEntryGroups.value = computeFallbackPages(list)
    return
  }

  // Remember current anchor message_id so window resize keeps user on the same passage
  const activeAnchorId = currentAnchorEntry.value?.id ?? null

  hostEl.style.width = `${availWidth}px`
  hostEl.innerHTML = ''

  const maxHeight = Math.max(120, availHeight - 8)
  const pages: StorybookEntry[][] = []
  let bucket: StorybookEntry[] = []
  let bucketHeight = 0
  let prevChapter: string | null | undefined = undefined

  for (const entry of list) {
    const chKey = entry.chapter_id ?? 'past_notes'
    const isChapterSwitch = prevChapter !== undefined && chKey !== prevChapter
    if (bucket.length > 0 && isChapterSwitch) {
      pages.push(bucket)
      bucket = []
      bucketHeight = 0
      hostEl.innerHTML = ''
    }

    const showHeading = bucket.length === 0 || isChapterSwitch
    const itemHeight = measureEntryHeight(hostEl, entry, showHeading)
    const nextHeight = hostEl.scrollHeight

    if (bucket.length > 0 && nextHeight > maxHeight && bucketHeight > 0) {
      pages.push(bucket)
      bucket = [entry]
      hostEl.innerHTML = ''
      measureEntryHeight(hostEl, entry, true)
      bucketHeight = hostEl.scrollHeight
    } else {
      bucket.push(entry)
      bucketHeight = Math.max(bucketHeight + itemHeight, nextHeight)
    }

    prevChapter = chKey
  }

  if (bucket.length > 0) {
    pages.push(bucket)
  }

  hostEl.innerHTML = ''
  paginatedEntryGroups.value = pages

  if (activeAnchorId) {
    const targetIdx = findBookPageIndexByMessageId(activeAnchorId)
    if (targetIdx >= 0) {
      currentPageIndex.value = alignPageIndex(targetIdx)
    }
  }
}

function scheduleRecalculateBookPages(): void {
  if (typeof window === 'undefined') {
    recalculateBookPages()
    return
  }
  if (measureFrameId !== null) {
    window.cancelAnimationFrame(measureFrameId)
  }
  measureFrameId = window.requestAnimationFrame(() => {
    measureFrameId = null
    recalculateBookPages()
  })
}

const bookPages = computed<BookPage[]>(() => {
  if (entries.value.length === 0) return []
  const pages: BookPage[] = [{ kind: 'toc', pageNumber: 1 }]
  const groups = paginatedEntryGroups.value.length > 0 ? paginatedEntryGroups.value : computeFallbackPages(entries.value)
  groups.forEach((group, idx) => {
    pages.push({
      kind: 'entries',
      pageNumber: idx + 2,
      entries: group,
    })
  })
  return pages
})

const chapterStartPageMap = computed<Record<string, number>>(() => {
  const map: Record<string, number> = {}
  for (const page of bookPages.value) {
    if (page.kind !== 'entries') continue
    for (const entry of page.entries) {
      const chKey = entry.chapter_id ?? 'past_notes'
      if (map[chKey] === undefined) {
        map[chKey] = page.pageNumber
      }
    }
  }
  return map
})

function alignPageIndex(idx: number): number {
  const clamped = Math.max(0, Math.min(idx, Math.max(0, bookPages.value.length - 1)))
  if (isMobileViewport.value) return clamped
  return clamped % 2 === 0 ? clamped : clamped - 1
}

const activeSpread = computed<{ left: BookPage | null; right: BookPage | null }>(() => {
  if (bookPages.value.length === 0) return { left: null, right: null }
  const idx = alignPageIndex(currentPageIndex.value)
  if (isMobileViewport.value) {
    return {
      left: bookPages.value[idx] ?? null,
      right: null,
    }
  }
  return {
    left: bookPages.value[idx] ?? null,
    right: bookPages.value[idx + 1] ?? null,
  }
})

const canPrevPage = computed(() => alignPageIndex(currentPageIndex.value) > 0)
const canNextPage = computed(() => {
  const idx = alignPageIndex(currentPageIndex.value)
  const step = isMobileViewport.value ? 1 : 2
  return idx + step < bookPages.value.length
})

const currentAnchorEntry = computed<StorybookEntry | null>(() => {
  if (readingMode.value === 'book') {
    const left = activeSpread.value.left
    if (left && left.kind === 'entries' && left.entries.length > 0) {
      return left.entries[0] ?? null
    }
    const right = activeSpread.value.right
    if (right && right.kind === 'entries' && right.entries.length > 0) {
      return right.entries[0] ?? null
    }
    return null
  }
  return entries.value[0] ?? null
})

const isCurrentPageBookmarked = computed(() => {
  const anchor = currentAnchorEntry.value
  if (!anchor) return false
  return bookmarks.value.some((bm) => bm.message_id === anchor.id)
})

const showAutoRibbonOnBook = computed(() => {
  const lastId = readingState.value?.last_read_message_id
  if (!lastId || readingMode.value !== 'book') return false
  const leftIds = activeSpread.value.left?.kind === 'entries' ? activeSpread.value.left.entries.map((e) => e.id) : []
  const rightIds = activeSpread.value.right?.kind === 'entries' ? activeSpread.value.right.entries.map((e) => e.id) : []
  return !leftIds.includes(lastId) && !rightIds.includes(lastId)
})

function formatCornerPageNumber(pageNum: number): string {
  return sb.value.singlePageLabel.replace('{page}', String(pageNum))
}

function pageIndicatorText(): string {
  const left = activeSpread.value.left
  const right = activeSpread.value.right
  if (!left) return sb.value.singlePageLabel.replace('{page}', '1')
  if (right) {
    return sb.value.spreadPageLabel
      .replace('{left}', String(left.pageNumber))
      .replace('{right}', String(right.pageNumber))
  }
  return sb.value.singlePageLabel.replace('{page}', String(left.pageNumber))
}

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
  return formatStarDateShort(entry.star_time ?? null, locale.value)
}

function formatChapterRange(ch: StorybookChapter): string {
  if (!ch.start_star_time && !ch.start_star_timestamp) return ''
  return formatStarDateShort(ch.start_star_time ?? null, locale.value)
}

function formatBookmarkDate(bm: StorybookBookmark): string {
  if (!bm.star_timestamp) return ''
  return formatStarDateShort(fromStarTimestamp(bm.star_timestamp), locale.value)
}

function openBook(item: StorybookProfile): void {
  selectedChapterId.value = null
  currentPageIndex.value = 0
  showBookmarksDrawer.value = false
  showBookmarkNoteForm.value = false
  void router.push({
    name: 'storybook-reader',
    params: { entityType: item.entity_type, entityId: item.entity_id },
  })
}

function backToLibrary(): void {
  selectedChapterId.value = null
  editingChapterId.value = null
  showBookmarksDrawer.value = false
  showBookmarkNoteForm.value = false
  void router.push({ name: 'storybook-library' })
}

function goWriteStory(): void {
  if (isAuthenticated.value) {
    void router.push({ name: 'story' })
  } else {
    void router.push({ name: 'login' })
  }
}

async function handleToggleFavorite(item: StorybookProfile): Promise<void> {
  await toggleFavorite(item.entity_type, item.entity_id, !item.is_favorited, item.world_id || 'world_medieval')
}

async function handleToggleCurrentFavorite(): Promise<void> {
  if (!profile.value) return
  const nextVal = !(readingState.value?.is_favorited ?? false)
  await toggleFavorite(profile.value.entity_type, profile.value.entity_id, nextVal, profile.value.world_id)
}

function findBookPageIndexByMessageId(messageId: string): number {
  return bookPages.value.findIndex(
    (page) => page.kind === 'entries' && page.entries.some((e) => e.id === messageId),
  )
}

function findBookPageIndexByChapterId(chapterId: string): number {
  return bookPages.value.findIndex(
    (page) => page.kind === 'entries' && page.entries.some((e) => (e.chapter_id ?? 'past_notes') === chapterId),
  )
}

async function ensureMessageLoaded(predicate: () => boolean): Promise<boolean> {
  if (predicate()) return true
  let batches = 0
  while (hasMore.value && nextCursor.value && batches < MAX_CHAPTER_JUMP_BATCHES) {
    batches += 1
    await loadMoreEntries()
    if (predicate()) return true
  }
  return predicate()
}

async function selectChapter(chapterId: string | null): Promise<void> {
  selectedChapterId.value = chapterId
  if (chapterId === null) {
    currentPageIndex.value = 0
    if (readingMode.value === 'scroll' && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    return
  }

  jumpingChapter.value = true
  try {
    await ensureMessageLoaded(() => entries.value.some((e) => (e.chapter_id ?? 'past_notes') === chapterId))
    await nextTick()
    recalculateBookPages()

    if (readingMode.value === 'book') {
      const targetIdx = findBookPageIndexByChapterId(chapterId)
      if (targetIdx >= 0) {
        currentPageIndex.value = alignPageIndex(targetIdx)
      }
    } else if (typeof document !== 'undefined') {
      const el = document.querySelector(`[data-chapter-anchor="${chapterId}"]`)
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }
  } finally {
    jumpingChapter.value = false
  }
}

async function jumpToMessage(messageId: string): Promise<void> {
  if (!messageId) return
  jumpingChapter.value = true
  try {
    await ensureMessageLoaded(() => entries.value.some((e) => e.id === messageId))
    await nextTick()
    recalculateBookPages()

    if (readingMode.value === 'book') {
      const targetIdx = findBookPageIndexByMessageId(messageId)
      if (targetIdx >= 0) {
        currentPageIndex.value = alignPageIndex(targetIdx)
      }
    } else if (typeof document !== 'undefined') {
      const el = document.querySelector(`[data-entry-id="${messageId}"]`)
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }
    showBookmarksDrawer.value = false
  } finally {
    jumpingChapter.value = false
  }
}

async function resumeLastRead(): Promise<void> {
  const lastId = readingState.value?.last_read_message_id
  if (!lastId) return
  await jumpToMessage(lastId)
}

function openAddBookmarkForm(): void {
  const anchor = currentAnchorEntry.value
  if (!anchor) return
  const existing = bookmarks.value.find((bm) => bm.message_id === anchor.id)
  bookmarkNoteDraft.value = existing?.note ?? ''
  showBookmarkNoteForm.value = !showBookmarkNoteForm.value
}

async function submitManualBookmark(): Promise<void> {
  if (!entityType.value || !entityId.value) return
  const anchor = currentAnchorEntry.value
  if (!anchor) return
  await addBookmark(
    entityType.value,
    entityId.value,
    {
      messageId: anchor.id,
      chapterId: anchor.chapter_id ?? null,
      starTimestamp: anchor.star_timestamp,
      note: bookmarkNoteDraft.value,
      excerpt: formatEntryContent(anchor),
    },
    profile.value?.world_id || 'world_medieval',
  )
  showBookmarkNoteForm.value = false
  bookmarkNoteDraft.value = ''
}

async function handleRemoveBookmark(bm: StorybookBookmark): Promise<void> {
  await removeBookmark(bm, profile.value?.world_id || 'world_medieval')
}

async function loadMoreEntries(): Promise<void> {
  if (!entityType.value || !entityId.value || !nextCursor.value || loadingMore.value) return
  await fetchStorybook(entityType.value, entityId.value, {
    locale: locale.value,
    cursor: nextCursor.value,
    append: true,
  })
}

function scheduleSaveReadingProgress(): void {
  if (!isReaderMode.value || !entityType.value || !entityId.value) return
  const anchor = currentAnchorEntry.value
  if (!anchor) return
  const eType = entityType.value
  const eId = entityId.value
  const wId = profile.value?.world_id || 'world_medieval'

  if (progressDebounceTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(progressDebounceTimer)
  }
  if (typeof window !== 'undefined') {
    progressDebounceTimer = window.setTimeout(() => {
      void saveReadingProgress(eType, eId, anchor.id, anchor.star_timestamp, anchor.chapter_id ?? null, wId)
    }, 600)
  }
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
  const idx = alignPageIndex(currentPageIndex.value)
  const step = isMobileViewport.value ? 1 : 2
  currentPageIndex.value = Math.max(0, idx - step)
}

function nextSpread(): void {
  const idx = alignPageIndex(currentPageIndex.value)
  const step = isMobileViewport.value ? 1 : 2
  if (idx + step < bookPages.value.length) {
    currentPageIndex.value = idx + step
  }
}

function switchReadingMode(mode: 'scroll' | 'book'): void {
  readingMode.value = mode
  if (mode === 'book') {
    void nextTick(() => {
      scheduleRecalculateBookPages()
    })
  }
}

function handleLocaleChange(event: Event): void {
  const select = event.target as HTMLSelectElement
  setLocale(select.value as SupportedLocale)
}

function openInlineSignIn(): void {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined
  const gsi = window.google?.accounts?.id
  if (!googleClientId || googleClientId.startsWith('your-google-client-id') || !gsi) {
    void router.push({ name: 'login' })
    return
  }
  signInError.value = null
  showSignInModal.value = true
  void nextTick(() => {
    if (!signInBtnContainer.value) return
    gsi.initialize({
      client_id: googleClientId,
      callback: async (response) => {
        try {
          signInError.value = null
          await exchangeGoogleCredential(response.credential)
          showSignInModal.value = false
          await syncGuestShelfIfNeeded(profile.value?.world_id || 'world_medieval')
          await loadActiveRoute()
        } catch (err) {
          signInError.value = err instanceof Error && err.message ? err.message : loginMessages.value.authFailedError
        }
      },
      auto_select: false,
      cancel_on_tap_outside: true,
    })
    signInBtnContainer.value.innerHTML = ''
    gsi.renderButton(signInBtnContainer.value, {
      type: 'standard',
      theme: 'filled_black',
      size: 'large',
      text: 'signin_with',
      shape: 'pill',
      logo_alignment: 'left',
      width: 280,
      locale: googleLocale.value,
    })
  })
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
    })
    await nextTick()
    scheduleRecalculateBookPages()
  } else {
    await fetchDirectory('world_medieval', 'all', locale.value, '')
  }
}

watch([entityType, entityId], () => {
  selectedChapterId.value = null
  currentPageIndex.value = 0
  editingChapterId.value = null
  showBookmarksDrawer.value = false
  showBookmarkNoteForm.value = false
  void loadActiveRoute()
})

watch(locale, () => {
  void loadActiveRoute()
})

watch([entries, showAllOriginal, showOriginalById, isMobileViewport], () => {
  if (readingMode.value === 'book') {
    void nextTick(() => {
      scheduleRecalculateBookPages()
    })
  }
})

watch(currentPageIndex, () => {
  if (readingMode.value === 'book') {
    scheduleSaveReadingProgress()
    if (hasMore.value && !loadingMore.value && currentPageIndex.value >= Math.max(0, bookPages.value.length - 3)) {
      void loadMoreEntries()
    }
  }
})

onMounted(() => {
  updateMobileViewport()
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mediaQueryList = window.matchMedia('(max-width: 720px)')
    mediaQueryList.addEventListener?.('change', updateMobileViewport)
  }
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (readingMode.value === 'book') {
        scheduleRecalculateBookPages()
      }
    })
    if (bookSpreadRef.value) {
      resizeObserver.observe(bookSpreadRef.value)
    }
  }
  window.addEventListener('keydown', handleKeydown)
  void loadActiveRoute()
})

watch(bookSpreadRef, (el) => {
  if (resizeObserver && el) {
    resizeObserver.disconnect()
    resizeObserver.observe(el)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  mediaQueryList?.removeEventListener?.('change', updateMobileViewport)
  resizeObserver?.disconnect()
  if (progressDebounceTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(progressDebounceTimer)
  }
  if (measureFrameId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(measureFrameId)
  }
})
</script>

<template>
  <div class="storybook-shell" :data-sb-locale="locale">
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

        <div v-if="!isAuthenticated" class="sb-guest-sync-bar">
          <span class="sb-guest-sync-text">{{ sb.syncHintGuest }}</span>
          <button type="button" class="sb-sync-btn" @click="openInlineSignIn">
            {{ sb.syncNowBtn }}
          </button>
        </div>
        <div v-else-if="syncingShelf" class="sb-guest-sync-bar">
          <span class="sb-guest-sync-text">{{ sb.syncingLabel }}</span>
        </div>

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
              :class="{ active: filterType === 'favorites' }"
              :aria-selected="filterType === 'favorites'"
              @click="filterType = 'favorites'"
            >
              {{ sb.filterFavorites }}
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
      <div v-else-if="filteredDirectory.length === 0" class="sb-state-banner">
        {{ filterType === 'favorites' ? sb.emptyFavorites : sb.emptyDirectory }}
      </div>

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
          <button
            type="button"
            class="sb-card-fav-btn"
            :class="{ active: item.is_favorited }"
            :aria-label="item.is_favorited ? sb.favoriteRemove : sb.favoriteAdd"
            :aria-pressed="Boolean(item.is_favorited)"
            :title="item.is_favorited ? sb.favoriteRemove : sb.favoriteAdd"
            @click.stop="handleToggleFavorite(item)"
          >
            {{ item.is_favorited ? '★' : '☆' }}
          </button>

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
              <div class="sb-book-badges">
                <span class="sb-entity-pill">{{ item.entity_type === 'character' ? sb.filterCharacters : sb.filterNpcs }}</span>
                <span v-if="(item.manual_bookmark_count ?? 0) > 0" class="sb-card-bm-badge">
                  🔖 {{ item.manual_bookmark_count }}
                </span>
                <span v-else-if="item.last_read_message_id" class="sb-card-ribbon-badge">
                  🎗️ {{ sb.badgeReadingProgress }}
                </span>
              </div>
              <h2 class="sb-book-name">{{ localizedBookName(item) }}</h2>
              <p class="sb-book-race">{{ translateRaceInfo(item.race, locale).name }}</p>
            </div>
          </div>

          <p class="sb-book-appearance">{{ formatProfileAppearance(item) }}</p>

          <footer class="sb-book-footer">
            <span>{{ item.chapter_count ?? 0 }} {{ sb.chaptersUnit }} · {{ item.entry_count ?? 0 }} {{ sb.entriesUnit }}</span>
            <span v-if="item.current_star_time" class="sb-book-star-date">
              {{ formatStarDateShort(item.current_star_time, locale) }}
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
          <button
            type="button"
            class="sb-profile-fav-btn"
            :class="{ active: readingState?.is_favorited }"
            @click="handleToggleCurrentFavorite"
          >
            {{ readingState?.is_favorited ? `★ ${sb.favoriteRemove}` : `☆ ${sb.favoriteAdd}` }}
          </button>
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
              <span v-if="ms.star_time" class="sb-milestone-date">{{ formatStarDateShort(ms.star_time, locale) }}</span>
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
              @click="switchReadingMode('scroll')"
            >
              📜 {{ sb.modeScroll }}
            </button>
            <button
              type="button"
              class="sb-mode-btn"
              :class="{ active: readingMode === 'book' }"
              @click="switchReadingMode('book')"
            >
              📖 {{ sb.modeBook }}
            </button>
          </div>

          <div class="sb-reader-tool-cluster">
            <button
              v-if="readingState?.last_read_message_id"
              type="button"
              class="sb-resume-btn"
              @click="resumeLastRead"
            >
              🎗️ {{ sb.resumeReadingBtn }}
            </button>

            <button
              type="button"
              class="sb-bm-action-btn"
              :class="{ active: isCurrentPageBookmarked }"
              :disabled="!currentAnchorEntry"
              @click="openAddBookmarkForm"
            >
              🔖 {{ isCurrentPageBookmarked ? sb.bookmarkedLabel : sb.addBookmarkBtn }}
            </button>

            <button
              type="button"
              class="sb-bm-drawer-btn"
              :class="{ active: showBookmarksDrawer }"
              @click="showBookmarksDrawer = !showBookmarksDrawer"
            >
              {{ sb.bookmarksBtn }} ({{ bookmarks.length }})
            </button>

            <button
              type="button"
              class="sb-orig-toggle-btn"
              @click="showAllOriginal = !showAllOriginal"
            >
              {{ showAllOriginal ? sb.showTranslated : sb.showOriginal }}
            </button>
          </div>
        </div>

        <div v-if="!isAuthenticated" class="sb-guest-sync-bar sb-guest-sync-compact">
          <span class="sb-guest-sync-text">{{ sb.syncHintGuest }}</span>
          <button type="button" class="sb-sync-btn" @click="openInlineSignIn">
            {{ sb.syncNowBtn }}
          </button>
        </div>

        <!-- Add Bookmark Note Popover -->
        <div v-if="showBookmarkNoteForm && currentAnchorEntry" class="sb-bm-popover">
          <input
            v-model="bookmarkNoteDraft"
            type="text"
            maxlength="160"
            class="sb-bm-note-input"
            :placeholder="sb.bookmarkNotePlaceholder"
            @keydown.enter="submitManualBookmark"
          />
          <button type="button" class="sb-btn-save" @click="submitManualBookmark">
            {{ sb.saveBookmarkBtn }}
          </button>
          <button type="button" class="sb-btn-cancel" @click="showBookmarkNoteForm = false">
            {{ sb.cancelEditBtn }}
          </button>
        </div>

        <!-- Manual Bookmarks Drawer -->
        <aside v-if="showBookmarksDrawer" class="sb-bm-drawer">
          <h3 class="sb-toc-heading">{{ sb.bookmarksBtn }}</h3>
          <p v-if="bookmarks.length === 0" class="sb-bm-empty">{{ sb.emptyBookmarks }}</p>
          <ul v-else class="sb-bm-list">
            <li v-for="bm in bookmarks" :key="bm.id" class="sb-bm-item">
              <button type="button" class="sb-bm-jump-btn" @click="jumpToMessage(bm.message_id)">
                <span v-if="bm.note" class="sb-bm-note">{{ bm.note }}</span>
                <span v-if="bm.excerpt" class="sb-bm-excerpt">{{ bm.excerpt }}</span>
                <span v-if="bm.star_timestamp" class="sb-bm-date">{{ formatBookmarkDate(bm) }}</span>
              </button>
              <button
                type="button"
                class="sb-bm-remove-btn"
                :aria-label="sb.removeBookmarkBtn"
                @click="handleRemoveBookmark(bm)"
              >
                ×
              </button>
            </li>
          </ul>
        </aside>

        <p class="sb-chronicle-seal-inline">
          {{ sb.chronicleNote }}
          <span v-if="jumpingChapter" class="sb-jumping-hint"> · {{ sb.jumpingChapterLabel }}</span>
        </p>

        <div v-if="loadingDetail" class="sb-state-banner">{{ sb.loadingLabel }}</div>
        <div v-else-if="error" class="sb-state-banner sb-error">{{ sb.loadError }}</div>
        <div v-else-if="entries.length === 0" class="sb-state-banner">{{ sb.emptyStory }}</div>

        <!-- MODE 1: CONTINUOUS SCROLL NOVEL -->
        <article v-else-if="readingMode === 'scroll'" class="sb-parchment-scroll">
          <template v-for="(entry, idx) in entries" :key="entry.id">
            <div
              v-if="shouldShowChapterHeading(entries, idx)"
              :data-chapter-anchor="entry.chapter_id ?? 'past_notes'"
              class="sb-chapter-banner"
            >
              <span class="sb-chapter-ornament" aria-hidden="true">✦</span>
              <h2 class="sb-chapter-heading">{{ resolveEntryChapterTitle(entry) }}</h2>
              <span v-if="formatEntryDate(entry)" class="sb-chapter-date">{{ formatEntryDate(entry) }}</span>
            </div>

            <div
              v-if="entry.entry_type === 'world_event'"
              :data-entry-id="entry.id"
              class="sb-prose-world-event"
            >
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

            <p v-else-if="entry.entry_type === 'narration'" :data-entry-id="entry.id" class="sb-prose-narration">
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

            <p v-else-if="entry.entry_type === 'action'" :data-entry-id="entry.id" class="sb-prose-action">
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

            <div v-else :data-entry-id="entry.id" class="sb-prose-dialogue">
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

        <!-- MODE 2: REALISTIC FIXED-SIZE BOUND BOOK PAGE-TURN -->
        <section v-else class="sb-book-folio-wrap">
          <div ref="bookSpreadRef" class="sb-book-spread" :class="{ 'sb-book-single': isMobileViewport }" :key="alignPageIndex(currentPageIndex)">
            <!-- Auto "Last Read" Burgundy Silk Ribbon -->
            <button
              v-if="showAutoRibbonOnBook"
              type="button"
              class="sb-auto-ribbon-bookmark"
              :title="sb.resumeReadingBtn"
              @click="resumeLastRead"
            >
              {{ sb.autoRibbonLabel }}
            </button>

            <!-- Top-right quick bookmark corner clasp -->
            <button
              v-if="currentAnchorEntry"
              type="button"
              class="sb-book-top-bookmark"
              :class="{ active: isCurrentPageBookmarked }"
              :title="isCurrentPageBookmarked ? sb.bookmarkedLabel : sb.addBookmarkBtn"
              :aria-label="sb.addBookmarkBtn"
              @click="openAddBookmarkForm"
            >
              🔖
            </button>

            <!-- LEFT / SINGLE PAGE -->
            <div class="sb-folio-page sb-folio-left">
              <div ref="pageBodyRef" class="sb-folio-page-body">
                <template v-if="activeSpread.left?.kind === 'toc'">
                  <div class="sb-folio-toc-page">
                    <span class="sb-chapter-ornament" aria-hidden="true">✦</span>
                    <h2 class="sb-toc-book-heading">{{ sb.frontMatterTocTitle }}</h2>
                    <p class="sb-toc-book-sub">{{ sb.frontMatterTocSubtitle }}</p>
                    <ul class="sb-folio-toc-list">
                      <li v-for="ch in chapters" :key="ch.id">
                        <button type="button" class="sb-folio-toc-btn" @click="selectChapter(ch.id)">
                          <span class="sb-folio-toc-title">{{ ch.title }}</span>
                          <span class="sb-folio-toc-dots" aria-hidden="true"></span>
                          <span class="sb-folio-toc-meta">
                            {{ chapterStartPageMap[ch.id] ? formatCornerPageNumber(chapterStartPageMap[ch.id]!) : formatChapterRange(ch) }}
                          </span>
                        </button>
                      </li>
                    </ul>
                  </div>
                </template>
                <template v-else-if="activeSpread.left?.kind === 'entries'">
                  <template v-for="(entry, idx) in activeSpread.left.entries" :key="entry.id">
                    <div v-if="shouldShowChapterHeading(activeSpread.left.entries, idx)" class="sb-folio-chapter">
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
                </template>
              </div>

              <span v-if="activeSpread.left" class="sb-corner-page-num sb-corner-page-left">
                {{ formatCornerPageNumber(activeSpread.left.pageNumber) }}
              </span>

              <button
                v-if="canPrevPage"
                type="button"
                class="sb-page-curl sb-page-curl-left"
                :aria-label="sb.prevPage"
                :title="sb.prevPage"
                @click="prevSpread"
              ></button>
            </div>

            <div v-if="!isMobileViewport" class="sb-folio-spine" aria-hidden="true"></div>

            <!-- RIGHT PAGE (Desktop Spread Only) -->
            <div v-if="!isMobileViewport" class="sb-folio-page sb-folio-right">
              <div class="sb-folio-page-body">
                <template v-if="activeSpread.right?.kind === 'toc'">
                  <div class="sb-folio-toc-page">
                    <span class="sb-chapter-ornament" aria-hidden="true">✦</span>
                    <h2 class="sb-toc-book-heading">{{ sb.frontMatterTocTitle }}</h2>
                  </div>
                </template>
                <template v-else-if="activeSpread.right?.kind === 'entries'">
                  <template v-for="(entry, idx) in activeSpread.right.entries" :key="entry.id">
                    <div v-if="shouldShowChapterHeading(activeSpread.right.entries, idx)" class="sb-folio-chapter">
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
                </template>
              </div>

              <span v-if="activeSpread.right" class="sb-corner-page-num sb-corner-page-right">
                {{ formatCornerPageNumber(activeSpread.right.pageNumber) }}
              </span>

              <button
                v-if="canNextPage"
                type="button"
                class="sb-page-curl sb-page-curl-right"
                :aria-label="sb.nextPage"
                :title="sb.nextPage"
                @click="nextSpread"
              ></button>
            </div>

            <!-- Mobile single-page next curl on right corner of single page -->
            <button
              v-if="isMobileViewport && canNextPage"
              type="button"
              class="sb-page-curl sb-page-curl-right"
              :aria-label="sb.nextPage"
              :title="sb.nextPage"
              @click="nextSpread"
            ></button>
          </div>

          <!-- Hidden offscreen measurement container matching folio body typography -->
          <div ref="measureHostRef" class="sb-folio-measure" aria-hidden="true"></div>

          <div class="sb-book-pagination">
            <button
              type="button"
              class="sb-page-btn"
              :disabled="!canPrevPage"
              @click="prevSpread"
            >
              ← {{ sb.prevPage }}
            </button>
            <span class="sb-page-indicator">{{ pageIndicatorText() }}</span>
            <button
              type="button"
              class="sb-page-btn"
              :disabled="!canNextPage"
              @click="nextSpread"
            >
              {{ sb.nextPage }} →
            </button>
            <button
              v-if="hasMore && !canNextPage"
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

    <!-- Inline Google Sign-In Modal for Sync -->
    <div v-if="showSignInModal" class="sb-signin-backdrop" @click.self="showSignInModal = false">
      <div class="sb-signin-dialog" role="dialog" aria-modal="true" :aria-label="sb.syncNowBtn">
        <h3 class="sb-signin-title">{{ sb.syncNowBtn }}</h3>
        <p class="sb-signin-desc">{{ sb.syncHintGuest }}</p>
        <div ref="signInBtnContainer" class="sb-signin-gsi"></div>
        <p v-if="signInError" class="sb-rename-error">{{ signInError }}</p>
        <button type="button" class="sb-btn-cancel" @click="showSignInModal = false">
          {{ sb.cancelEditBtn }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.storybook-shell {
  min-height: 100dvh;
  position: relative;
  color: var(--text-parchment);
  background: radial-gradient(circle at top, #1b1524 0%, #0d0a12 72%);
  --sb-body-font: 'Literata', 'Noto Serif TC', Georgia, serif;
  --sb-heading-font: 'Cinzel', 'Noto Serif TC', Georgia, serif;
}

.storybook-shell[data-sb-locale='zh-TW'],
.storybook-shell[data-sb-locale='zh-CN'],
.storybook-shell[data-sb-locale='ja'] {
  --sb-body-font: 'LXGW WenKai TC', 'Literata', 'Noto Serif TC', serif;
}

.storybook-shell[data-sb-locale='ko'] {
  --sb-body-font: 'Gowun Batang', 'Literata', 'Noto Serif TC', serif;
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
  font-family: var(--sb-heading-font);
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
.sb-story-btn,
.sb-sync-btn {
  padding: 0.42rem 0.85rem;
  border-radius: 999px;
  border: 1px solid var(--border-gold);
  background: rgba(24, 19, 32, 0.9);
  color: var(--text-parchment);
  font-size: 0.85rem;
  cursor: pointer;
}

.sb-story-btn,
.sb-sync-btn {
  border-color: var(--border-gold-strong);
  background: rgba(224, 178, 92, 0.14);
}

.sb-guest-sync-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
  margin-bottom: 0.85rem;
  padding: 0.5rem 0.85rem;
  border-radius: 0.65rem;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: rgba(24, 19, 33, 0.72);
  font-size: 0.82rem;
  color: var(--text-muted);
}

.sb-guest-sync-compact {
  margin-bottom: 0.55rem;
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

.sb-jumping-hint {
  color: var(--accent-gold);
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
  flex-wrap: wrap;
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

.sb-card-fav-btn {
  position: absolute;
  top: 0.7rem;
  right: 0.75rem;
  width: 1.9rem;
  height: 1.9rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.3);
  background: rgba(18, 14, 24, 0.75);
  color: var(--text-muted);
  font-size: 1rem;
  line-height: 1;
  display: grid;
  place-items: center;
  cursor: pointer;
}

.sb-card-fav-btn.active {
  color: #f6c963;
  border-color: var(--border-gold-strong);
  background: rgba(224, 178, 92, 0.22);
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
  padding-right: 1.8rem;
}

.sb-book-portrait,
.sb-book-monogram {
  width: 3.4rem;
  height: 3.4rem;
  border-radius: 0.65rem;
  object-fit: cover;
  object-position: center 14%;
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

.sb-book-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
}

.sb-entity-pill {
  display: inline-block;
  font-size: 0.72rem;
  color: var(--accent-gold);
}

.sb-card-bm-badge,
.sb-card-ribbon-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0.05rem 0.42rem;
  border-radius: 999px;
  font-size: 0.7rem;
  border: 1px solid rgba(214, 168, 86, 0.35);
  background: rgba(224, 178, 92, 0.12);
  color: #f3d796;
}

.sb-card-ribbon-badge {
  border-color: rgba(180, 62, 74, 0.45);
  background: rgba(145, 38, 52, 0.24);
  color: #f6bec4;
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
  object-position: center 14%;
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
  margin: 0 0 0.65rem;
  font-size: 0.85rem;
  color: var(--text-muted);
}

.sb-profile-fav-btn {
  padding: 0.28rem 0.72rem;
  border-radius: 999px;
  border: 1px solid var(--border-gold);
  background: rgba(255, 255, 255, 0.04);
  font-size: 0.78rem;
  color: var(--text-parchment);
  cursor: pointer;
}

.sb-profile-fav-btn.active {
  border-color: var(--border-gold-strong);
  background: rgba(224, 178, 92, 0.2);
  color: #ffe39f;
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

.sb-mode-switch,
.sb-reader-tool-cluster {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.sb-mode-btn,
.sb-orig-toggle-btn,
.sb-page-btn,
.sb-load-more-btn,
.sb-bm-action-btn,
.sb-bm-drawer-btn,
.sb-resume-btn {
  padding: 0.4rem 0.85rem;
  border-radius: 999px;
  border: 1px solid var(--border-gold);
  background: rgba(24, 19, 32, 0.88);
  font-size: 0.84rem;
  cursor: pointer;
}

.sb-mode-btn.active,
.sb-bm-action-btn.active,
.sb-bm-drawer-btn.active {
  background: rgba(224, 178, 92, 0.22);
  border-color: var(--border-gold-strong);
  color: #ffe9b8;
}

.sb-resume-btn {
  border-color: rgba(186, 68, 82, 0.6);
  background: rgba(130, 32, 46, 0.32);
  color: #ffd7dc;
}

.sb-bm-popover {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
  padding: 0.65rem 0.85rem;
  border-radius: 0.75rem;
  border: 1px solid var(--border-gold);
  background: rgba(20, 16, 27, 0.94);
}

.sb-bm-note-input {
  flex: 1 1 14rem;
  padding: 0.38rem 0.65rem;
  border-radius: 0.45rem;
  border: 1px solid var(--border-gold);
  background: rgba(12, 10, 18, 0.9);
  font-size: 0.84rem;
}

.sb-bm-drawer {
  margin-bottom: 0.85rem;
  padding: 0.85rem 1rem;
  border-radius: 0.75rem;
  border: 1px solid var(--border-gold);
  background: rgba(20, 16, 27, 0.94);
}

.sb-bm-empty {
  margin: 0;
  font-size: 0.83rem;
  color: var(--text-muted);
}

.sb-bm-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.sb-bm-item {
  display: flex;
  align-items: stretch;
  gap: 0.45rem;
}

.sb-bm-jump-btn {
  flex: 1 1 auto;
  text-align: left;
  padding: 0.48rem 0.7rem;
  border-radius: 0.5rem;
  border: 1px solid rgba(214, 168, 86, 0.25);
  background: rgba(255, 255, 255, 0.03);
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  cursor: pointer;
}

.sb-bm-jump-btn:hover {
  border-color: var(--border-gold-strong);
  background: rgba(224, 178, 92, 0.1);
}

.sb-bm-note {
  font-weight: 700;
  font-size: 0.85rem;
  color: #ffe3a8;
}

.sb-bm-excerpt {
  font-size: 0.79rem;
  color: #d6cab4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.sb-bm-date {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.sb-bm-remove-btn {
  padding: 0 0.65rem;
  border-radius: 0.5rem;
  border: 1px solid rgba(214, 168, 86, 0.25);
  background: rgba(255, 255, 255, 0.03);
  color: var(--text-muted);
  cursor: pointer;
}

/* Parchment Literary Novel Surface (Scheme A Typography) */
.sb-parchment-scroll {
  padding: clamp(1.5rem, 4vw, 3rem);
  border-radius: 0.9rem;
  background: linear-gradient(180deg, #f6eedc 0%, #efe3ca 100%);
  color: #33261a;
  border: 1px solid #c9ae7a;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
  font-family: var(--sb-body-font);
  font-weight: 400;
  letter-spacing: 0.02em;
  line-height: 1.9;
}

.sb-chapter-banner,
.sb-folio-chapter {
  text-align: center;
  margin: 1.4rem 0 1.1rem;
  padding-bottom: 0.65rem;
  border-bottom: 1px solid rgba(112, 82, 42, 0.28);
}

.sb-chapter-banner:first-child,
.sb-folio-chapter:first-child {
  margin-top: 0;
}

.sb-chapter-ornament {
  color: #8c632b;
  font-size: 0.95rem;
}

.sb-chapter-heading,
.sb-folio-chapter h3,
.sb-toc-book-heading {
  margin: 0.2rem 0;
  font-family: var(--sb-heading-font);
  font-size: clamp(1.15rem, 2.3vw, 1.45rem);
  color: #3a2614;
}

.sb-chapter-date,
.sb-folio-chapter span {
  font-size: 0.8rem;
  color: #745b42;
}

.sb-prose-narration {
  margin: 0 0 1rem;
  text-indent: 2em;
  font-size: 1.02rem;
}

.sb-prose-action {
  margin: 0 0 0.9rem;
  padding-left: 1.05rem;
  border-left: 2px solid rgba(140, 99, 43, 0.35);
  color: #4f3b28;
  font-size: 0.96rem;
}

.sb-prose-actor {
  font-weight: 700;
  margin-right: 0.4rem;
}

.sb-prose-dialogue {
  margin: 0 0 0.95rem;
  font-size: 1.01rem;
}

.sb-dialogue-speaker {
  font-weight: 700;
  color: #5c3718;
  margin-right: 0.35rem;
}

.sb-dialogue-quote {
  color: #2c1e12;
}

.sb-prose-world-event {
  margin: 1.15rem 0;
  padding: 0.9rem 1.15rem;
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
  font-size: 0.98rem;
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

/* Realistic Fixed-Size Two-Page Folio Book Spread */
.sb-book-folio-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.sb-book-spread {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 12px minmax(0, 1fr);
  height: clamp(36rem, 72dvh, 44rem);
  border-radius: 0.85rem;
  overflow: hidden;
  border: 1px solid #b8985e;
  background: linear-gradient(90deg, #f5ecd8 0%, #ede0c5 48%, #d7c39c 50%, #ede0c5 52%, #f6eedc 100%);
  color: #33261a;
  box-shadow: 0 26px 64px rgba(0, 0, 0, 0.6);
  font-family: var(--sb-body-font);
  font-weight: 400;
  letter-spacing: 0.02em;
  line-height: 1.85;
  animation: pageTurnFade 0.25s ease-out;
}

.sb-book-spread.sb-book-single {
  grid-template-columns: minmax(0, 1fr);
  height: clamp(30rem, 70dvh, 40rem);
  background: linear-gradient(180deg, #f6eedc 0%, #efe3ca 100%);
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

.sb-auto-ribbon-bookmark {
  position: absolute;
  top: 0;
  left: 1.8rem;
  z-index: 6;
  padding: 0.3rem 0.55rem 0.55rem;
  border: none;
  border-radius: 0 0 0.25rem 0.25rem;
  background: linear-gradient(180deg, #7c1f2c 0%, #9b2938 100%);
  color: #fde9ec;
  font-size: 0.72rem;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.35);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%);
  cursor: pointer;
}

.sb-book-top-bookmark {
  position: absolute;
  top: 0.45rem;
  right: 0.85rem;
  z-index: 6;
  padding: 0.18rem 0.45rem;
  border-radius: 0.4rem;
  border: 1px solid rgba(112, 82, 42, 0.3);
  background: rgba(246, 238, 220, 0.85);
  font-size: 0.85rem;
  opacity: 0.72;
  cursor: pointer;
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.sb-book-top-bookmark.active,
.sb-book-top-bookmark:hover {
  opacity: 1;
  transform: translateY(1px);
  border-color: #8c5a1f;
}

.sb-folio-page {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: clamp(1.2rem, 2.6vw, 2rem) clamp(1.2rem, 2.8vw, 2.15rem) 2.6rem;
}

.sb-folio-page-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: none;
}

.sb-folio-page-body::-webkit-scrollbar {
  display: none;
}

.sb-folio-measure {
  position: absolute;
  top: -9999px;
  left: -9999px;
  visibility: hidden;
  pointer-events: none;
  font-family: var(--sb-body-font);
  font-weight: 400;
  letter-spacing: 0.02em;
  line-height: 1.85;
  color: #33261a;
}

.sb-folio-toc-page {
  text-align: center;
  padding-top: 0.4rem;
}

.sb-toc-book-sub {
  margin: 0.25rem 0 1rem;
  font-size: 0.84rem;
  color: #745b42;
}

.sb-folio-toc-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  text-align: left;
}

.sb-folio-toc-btn {
  width: 100%;
  display: flex;
  align-items: baseline;
  gap: 0.45rem;
  padding: 0.32rem 0.4rem;
  border: none;
  border-radius: 0.35rem;
  background: transparent;
  color: #3a2614;
  font-size: 0.92rem;
  cursor: pointer;
}

.sb-folio-toc-btn:hover {
  background: rgba(140, 99, 43, 0.12);
}

.sb-folio-toc-title {
  font-weight: 600;
}

.sb-folio-toc-dots {
  flex: 1 1 auto;
  border-bottom: 1px dotted rgba(112, 82, 42, 0.45);
}

.sb-folio-toc-meta {
  font-size: 0.78rem;
  color: #745b42;
  white-space: nowrap;
}

.sb-corner-page-num {
  position: absolute;
  bottom: 0.75rem;
  font-size: 0.78rem;
  color: #765c41;
  letter-spacing: 0.04em;
  pointer-events: none;
}

.sb-corner-page-left {
  left: 1.55rem;
}

.sb-corner-page-right {
  right: 1.55rem;
}

/* Pure CSS Clickable Page-Turn Dog-Ear Curls */
.sb-page-curl {
  position: absolute;
  bottom: 0;
  width: 2.2rem;
  height: 2.2rem;
  border: none;
  padding: 0;
  background: transparent;
  cursor: pointer;
  z-index: 5;
  transition: transform 0.2s ease, filter 0.2s ease;
}

.sb-page-curl-left {
  left: 0;
  background: linear-gradient(
    45deg,
    rgba(24, 18, 12, 0.24) 0%,
    rgba(24, 18, 12, 0.06) 46%,
    #e4d2ad 49%,
    #f6eedc 53%,
    rgba(255, 255, 255, 0) 54%
  );
  border-top-right-radius: 0.45rem;
}

.sb-page-curl-right {
  right: 0;
  background: linear-gradient(
    315deg,
    rgba(24, 18, 12, 0.24) 0%,
    rgba(24, 18, 12, 0.06) 46%,
    #e4d2ad 49%,
    #f6eedc 53%,
    rgba(255, 255, 255, 0) 54%
  );
  border-top-left-radius: 0.45rem;
}

.sb-page-curl:hover {
  transform: scale(1.22);
  filter: drop-shadow(0 -2px 4px rgba(58, 38, 20, 0.25));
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

.sb-signin-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgba(8, 6, 12, 0.75);
  display: grid;
  place-items: center;
  padding: 1rem;
}

.sb-signin-dialog {
  width: min(100%, 24rem);
  padding: 1.35rem;
  border-radius: 0.9rem;
  border: 1px solid var(--border-gold-strong);
  background: #17121f;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.85rem;
  text-align: center;
}

.sb-signin-title {
  margin: 0;
  font-family: var(--sb-heading-font);
  font-size: 1.15rem;
  color: var(--text-parchment);
}

.sb-signin-desc {
  margin: 0;
  font-size: 0.85rem;
  color: var(--text-muted);
}

.sb-signin-gsi {
  min-height: 44px;
  display: flex;
  justify-content: center;
}
</style>
