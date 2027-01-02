import { ref } from 'vue'
import { useAuth } from '@/composables/useAuth'
import type {
  StorybookBookmark,
  StorybookChapter,
  StorybookCursor,
  StorybookDetailResponse,
  StorybookDirectoryResponse,
  StorybookEntityType,
  StorybookEntry,
  StorybookMilestone,
  StorybookProfile,
  StorybookReadingState,
  StorybookShelfSyncResponse,
} from '@/types/rpg'

const apiBaseUrl = ((import.meta.env.VITE_API_BASE_URL as string) || 'https://api-uat.azurlane.uk').replace(/\/$/, '')

export const GUEST_SHELF_STORAGE_KEY = 'taleweaving_storybook_shelf_v1'

let syncInFlightPromise: Promise<boolean> | null = null

interface GuestReadingStateRecord {
  entity_type: StorybookEntityType
  entity_id: string
  world_id: string
  is_favorited?: boolean
  favorited_updated_at?: number
  last_read_message_id?: string | null
  last_read_star_timestamp?: number | null
  last_read_chapter_id?: string | null
  progress_updated_at?: number
}

interface GuestBookmarkRecord {
  id: string
  entity_type: StorybookEntityType
  entity_id: string
  world_id: string
  message_id: string
  chapter_id?: string | null
  star_timestamp: number
  note?: string | null
  excerpt?: string | null
  is_deleted?: boolean
  updated_at: number
}

interface GuestShelfStore {
  states: Record<string, GuestReadingStateRecord>
  bookmarks: Record<string, GuestBookmarkRecord>
}

function stateKey(worldId: string, entityType: StorybookEntityType, entityId: string): string {
  return `${worldId}:${entityType}:${entityId}`
}

function bookmarkKey(worldId: string, entityType: StorybookEntityType, entityId: string, messageId: string): string {
  return `${worldId}:${entityType}:${entityId}:${messageId}`
}

function loadGuestShelf(): GuestShelfStore {
  try {
    const raw = localStorage.getItem(GUEST_SHELF_STORAGE_KEY)
    if (!raw) return { states: {}, bookmarks: {} }
    const parsed = JSON.parse(raw) as Partial<GuestShelfStore>
    return {
      states: parsed?.states && typeof parsed.states === 'object' ? parsed.states : {},
      bookmarks: parsed?.bookmarks && typeof parsed.bookmarks === 'object' ? parsed.bookmarks : {},
    }
  } catch {
    return { states: {}, bookmarks: {} }
  }
}

function saveGuestShelf(store: GuestShelfStore): void {
  try {
    localStorage.setItem(GUEST_SHELF_STORAGE_KEY, JSON.stringify(store))
  } catch {
    // ignore storage quota errors
  }
}

function clearGuestShelf(): void {
  try {
    localStorage.removeItem(GUEST_SHELF_STORAGE_KEY)
  } catch {
    // ignore
  }
}

export function sortStorybookDirectory(items: StorybookProfile[]): StorybookProfile[] {
  const indexed = items.map((item, idx) => {
    const isFav = Boolean(item.is_favorited)
    const manualCount = item.manual_bookmark_count ?? 0
    const hasProgress = Boolean(item.last_read_message_id)
    let tier = 4
    let tierTs = 0
    if (isFav) {
      tier = 1
      tierTs = item.favorited_updated_at ?? 0
    } else if (manualCount > 0) {
      tier = 2
      tierTs = item.latest_bookmark_updated_at ?? 0
    } else if (hasProgress) {
      tier = 3
      tierTs = item.progress_updated_at ?? 0
    }
    return { tier, tierTs, idx, item }
  })

  indexed.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier
    if (a.tier < 4 && a.tierTs !== b.tierTs) return b.tierTs - a.tierTs
    return a.idx - b.idx
  })

  return indexed.map((entry) => entry.item)
}

export function useStorybook() {
  const { user, isAuthenticated } = useAuth()

  const directory = ref<StorybookProfile[]>([])
  const profile = ref<StorybookProfile | null>(null)
  const chapters = ref<StorybookChapter[]>([])
  const entries = ref<StorybookEntry[]>([])
  const milestones = ref<StorybookMilestone[]>([])
  const readingState = ref<StorybookReadingState | null>(null)
  const bookmarks = ref<StorybookBookmark[]>([])
  const nextCursor = ref<StorybookCursor | null>(null)
  const hasMore = ref(false)
  const loadingDirectory = ref(false)
  const loadingDetail = ref(false)
  const loadingMore = ref(false)
  const savingChapter = ref(false)
  const syncingShelf = ref(false)
  const error = ref<string | null>(null)

  function buildHeaders(includeJson = false): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    }
    if (includeJson) {
      headers['Content-Type'] = 'application/json'
    }
    if (user.value?.idToken) {
      headers.Authorization = `Bearer ${user.value.idToken}`
    }
    return headers
  }

  function applyGuestOverlayToDirectory(items: StorybookProfile[], worldId = 'world_medieval'): StorybookProfile[] {
    const store = loadGuestShelf()
    const hasGuestStates = Object.keys(store.states).length > 0
    const hasGuestBookmarks = Object.keys(store.bookmarks).length > 0
    if (!hasGuestStates && !hasGuestBookmarks) {
      return sortStorybookDirectory(items)
    }

    const enriched = items.map((item) => {
      const wId = item.world_id || worldId
      const sKey = stateKey(wId, item.entity_type, item.entity_id)
      const localState = store.states[sKey]
      const next = { ...item }

      if (localState) {
        if (
          typeof localState.is_favorited === 'boolean' &&
          (localState.favorited_updated_at ?? 0) >= (next.favorited_updated_at ?? 0)
        ) {
          next.is_favorited = localState.is_favorited
          next.favorited_updated_at = localState.favorited_updated_at ?? 0
        }
        if (
          localState.last_read_message_id &&
          (localState.progress_updated_at ?? 0) >= (next.progress_updated_at ?? 0)
        ) {
          next.last_read_message_id = localState.last_read_message_id
          next.last_read_star_timestamp = localState.last_read_star_timestamp ?? null
          next.last_read_chapter_id = localState.last_read_chapter_id ?? null
          next.progress_updated_at = localState.progress_updated_at ?? 0
        }
      }

      const prefix = `${wId}:${item.entity_type}:${item.entity_id}:`
      const localActiveBms = Object.entries(store.bookmarks)
        .filter(([k, bm]) => k.startsWith(prefix) && !bm.is_deleted)
        .map(([, bm]) => bm)
      if (localActiveBms.length > 0) {
        next.manual_bookmark_count = (next.manual_bookmark_count ?? 0) + localActiveBms.length
        const maxLocalTs = Math.max(...localActiveBms.map((bm) => bm.updated_at))
        next.latest_bookmark_updated_at = Math.max(next.latest_bookmark_updated_at ?? 0, maxLocalTs)
      }

      return next
    })

    return sortStorybookDirectory(enriched)
  }

  function applyGuestOverlayToReader(entityType: StorybookEntityType, entityId: string, worldId = 'world_medieval'): void {
    const store = loadGuestShelf()
    const sKey = stateKey(worldId, entityType, entityId)
    const localState = store.states[sKey]
    if (localState) {
      const current = readingState.value ?? {
        entity_type: entityType,
        entity_id: entityId,
        world_id: worldId,
        is_favorited: false,
        favorited_updated_at: 0,
        last_read_message_id: null,
        last_read_star_timestamp: null,
        last_read_chapter_id: null,
        progress_updated_at: 0,
      }
      if (
        typeof localState.is_favorited === 'boolean' &&
        (localState.favorited_updated_at ?? 0) >= current.favorited_updated_at
      ) {
        current.is_favorited = localState.is_favorited
        current.favorited_updated_at = localState.favorited_updated_at ?? 0
      }
      if (
        localState.last_read_message_id &&
        (localState.progress_updated_at ?? 0) >= current.progress_updated_at
      ) {
        current.last_read_message_id = localState.last_read_message_id
        current.last_read_star_timestamp = localState.last_read_star_timestamp ?? null
        current.last_read_chapter_id = localState.last_read_chapter_id ?? null
        current.progress_updated_at = localState.progress_updated_at ?? 0
      }
      readingState.value = { ...current }
    }

    const prefix = `${worldId}:${entityType}:${entityId}:`
    const mapByMsg = new Map<string, StorybookBookmark>()
    for (const bm of bookmarks.value) {
      mapByMsg.set(bm.message_id, bm)
    }
    for (const [k, localBm] of Object.entries(store.bookmarks)) {
      if (!k.startsWith(prefix)) continue
      const existing = mapByMsg.get(localBm.message_id)
      if (existing && existing.updated_at > localBm.updated_at) {
        continue
      }
      if (localBm.is_deleted) {
        mapByMsg.delete(localBm.message_id)
      } else {
        mapByMsg.set(localBm.message_id, {
          id: localBm.id,
          entity_type: localBm.entity_type,
          entity_id: localBm.entity_id,
          world_id: localBm.world_id,
          message_id: localBm.message_id,
          chapter_id: localBm.chapter_id ?? null,
          star_timestamp: localBm.star_timestamp,
          note: localBm.note ?? null,
          excerpt: localBm.excerpt ?? null,
          updated_at: localBm.updated_at,
        })
      }
    }
    bookmarks.value = Array.from(mapByMsg.values()).sort(
      (a, b) => a.star_timestamp - b.star_timestamp || a.message_id.localeCompare(b.message_id),
    )
  }

  async function syncGuestShelfIfNeeded(worldId = 'world_medieval'): Promise<boolean> {
    if (!isAuthenticated.value) return false
    if (syncInFlightPromise) {
      return syncInFlightPromise
    }
    const store = loadGuestShelf()
    const states = Object.values(store.states)
    const bms = Object.values(store.bookmarks)
    if (states.length === 0 && bms.length === 0) {
      return false
    }

    syncingShelf.value = true
    syncInFlightPromise = (async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/v1/storybooks/sync`, {
          method: 'POST',
          headers: buildHeaders(true),
          credentials: 'include',
          body: JSON.stringify({
            world_id: worldId,
            states,
            bookmarks: bms,
          }),
        })
        if (!res.ok) {
          return false
        }
        const payload = (await res.json()) as StorybookShelfSyncResponse
        clearGuestShelf()

        if (profile.value) {
          const curType = profile.value.entity_type
          const curId = profile.value.entity_id
          const matchedState = payload.data.reading_states.find(
            (st) => st.entity_type === curType && st.entity_id === curId,
          )
          if (matchedState) {
            readingState.value = matchedState
          }
          bookmarks.value = payload.data.bookmarks.filter(
            (bm) => bm.entity_type === curType && bm.entity_id === curId,
          )
        }
        return true
      } catch {
        return false
      } finally {
        syncingShelf.value = false
        syncInFlightPromise = null
      }
    })()

    return syncInFlightPromise
  }

  async function fetchDirectory(
    worldId = 'world_medieval',
    entityType: 'all' | StorybookEntityType = 'all',
    locale = 'en',
    search = '',
  ): Promise<void> {
    loadingDirectory.value = true
    error.value = null
    try {
      await syncGuestShelfIfNeeded(worldId)

      const qs = new URLSearchParams({
        world_id: worldId,
        entity_type: entityType,
        locale,
      })
      if (search.trim()) {
        qs.set('search', search.trim())
      }
      const res = await fetch(`${apiBaseUrl}/v1/storybooks?${qs.toString()}`, {
        headers: buildHeaders(false),
        credentials: 'include',
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const payload = (await res.json()) as StorybookDirectoryResponse
      const rawItems = Array.isArray(payload.data) ? payload.data : []
      directory.value = applyGuestOverlayToDirectory(rawItems, worldId)
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'load_failed'
      directory.value = []
    } finally {
      loadingDirectory.value = false
    }
  }

  async function fetchStorybook(
    entityType: StorybookEntityType,
    entityId: string,
    options: {
      worldId?: string
      locale?: string
      chapterId?: string | null
      cursor?: StorybookCursor | null
      limit?: number
      append?: boolean
    } = {},
  ): Promise<void> {
    const append = Boolean(options.append)
    const worldId = options.worldId || 'world_medieval'
    if (append) {
      loadingMore.value = true
    } else {
      loadingDetail.value = true
    }
    error.value = null

    try {
      if (!append) {
        await syncGuestShelfIfNeeded(worldId)
      }

      const qs = new URLSearchParams({
        world_id: worldId,
        locale: options.locale || 'en',
        limit: String(options.limit || 40),
      })
      if (options.chapterId) {
        qs.set('chapter_id', options.chapterId)
      }
      if (options.cursor) {
        qs.set('after_star_ts', String(options.cursor.after_star_ts))
        qs.set('after_id', options.cursor.after_id)
      }

      const res = await fetch(
        `${apiBaseUrl}/v1/storybooks/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}?${qs.toString()}`,
        { headers: buildHeaders(false), credentials: 'include' },
      )
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const payload = (await res.json()) as StorybookDetailResponse
      profile.value = payload.data.profile
      chapters.value = Array.isArray(payload.data.chapters) ? payload.data.chapters : []
      milestones.value = Array.isArray(payload.data.milestones) ? payload.data.milestones : []
      if (!append) {
        readingState.value = payload.data.reading_state ?? null
        bookmarks.value = Array.isArray(payload.data.bookmarks) ? payload.data.bookmarks : []
        applyGuestOverlayToReader(entityType, entityId, worldId)
      }
      const incomingEntries = Array.isArray(payload.data.entries) ? payload.data.entries : []
      if (append) {
        const seen = new Set(entries.value.map((e) => e.id))
        entries.value = [...entries.value, ...incomingEntries.filter((e) => !seen.has(e.id))]
      } else {
        entries.value = incomingEntries
      }
      hasMore.value = Boolean(payload.meta?.has_more)
      nextCursor.value = payload.meta?.next_cursor ?? null
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'load_failed'
      if (!append) {
        profile.value = null
        chapters.value = []
        entries.value = []
        milestones.value = []
        readingState.value = null
        bookmarks.value = []
        hasMore.value = false
        nextCursor.value = null
      }
    } finally {
      loadingDetail.value = false
      loadingMore.value = false
    }
  }

  async function toggleFavorite(
    entityType: StorybookEntityType,
    entityId: string,
    nextFavorited: boolean,
    worldId = 'world_medieval',
  ): Promise<void> {
    const nowMs = Date.now()
    directory.value = sortStorybookDirectory(
      directory.value.map((item) =>
        item.entity_type === entityType && item.entity_id === entityId
          ? { ...item, is_favorited: nextFavorited, favorited_updated_at: nowMs }
          : item,
      ),
    )

    if (profile.value && profile.value.entity_type === entityType && profile.value.entity_id === entityId) {
      readingState.value = {
        entity_type: entityType,
        entity_id: entityId,
        world_id: worldId,
        is_favorited: nextFavorited,
        favorited_updated_at: nowMs,
        last_read_message_id: readingState.value?.last_read_message_id ?? null,
        last_read_star_timestamp: readingState.value?.last_read_star_timestamp ?? null,
        last_read_chapter_id: readingState.value?.last_read_chapter_id ?? null,
        progress_updated_at: readingState.value?.progress_updated_at ?? 0,
      }
    }

    if (isAuthenticated.value) {
      try {
        const res = await fetch(
          `${apiBaseUrl}/v1/storybooks/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}/favorite`,
          {
            method: 'PUT',
            headers: buildHeaders(true),
            credentials: 'include',
            body: JSON.stringify({
              world_id: worldId,
              is_favorited: nextFavorited,
              updated_at_ms: nowMs,
            }),
          },
        )
        if (res.ok) {
          const payload = (await res.json()) as { data: StorybookReadingState }
          if (profile.value?.entity_type === entityType && profile.value?.entity_id === entityId) {
            readingState.value = payload.data
          }
          return
        }
      } catch {
        // fallback to guest draft below
      }
    }

    const store = loadGuestShelf()
    const key = stateKey(worldId, entityType, entityId)
    store.states[key] = {
      ...(store.states[key] ?? { entity_type: entityType, entity_id: entityId, world_id: worldId }),
      is_favorited: nextFavorited,
      favorited_updated_at: nowMs,
    }
    saveGuestShelf(store)
  }

  async function saveReadingProgress(
    entityType: StorybookEntityType,
    entityId: string,
    messageId: string,
    starTimestamp: number | null,
    chapterId: string | null,
    worldId = 'world_medieval',
  ): Promise<void> {
    if (!messageId) return
    const nowMs = Date.now()
    if (profile.value?.entity_type === entityType && profile.value?.entity_id === entityId) {
      readingState.value = {
        entity_type: entityType,
        entity_id: entityId,
        world_id: worldId,
        is_favorited: readingState.value?.is_favorited ?? false,
        favorited_updated_at: readingState.value?.favorited_updated_at ?? 0,
        last_read_message_id: messageId,
        last_read_star_timestamp: starTimestamp,
        last_read_chapter_id: chapterId,
        progress_updated_at: nowMs,
      }
    }

    if (isAuthenticated.value) {
      try {
        await fetch(
          `${apiBaseUrl}/v1/storybooks/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}/progress`,
          {
            method: 'PUT',
            headers: buildHeaders(true),
            credentials: 'include',
            body: JSON.stringify({
              world_id: worldId,
              message_id: messageId,
              star_timestamp: starTimestamp ?? undefined,
              chapter_id: chapterId ?? undefined,
              updated_at_ms: nowMs,
            }),
          },
        )
        return
      } catch {
        // fallback to guest store
      }
    }

    const store = loadGuestShelf()
    const key = stateKey(worldId, entityType, entityId)
    store.states[key] = {
      ...(store.states[key] ?? { entity_type: entityType, entity_id: entityId, world_id: worldId }),
      last_read_message_id: messageId,
      last_read_star_timestamp: starTimestamp,
      last_read_chapter_id: chapterId,
      progress_updated_at: nowMs,
    }
    saveGuestShelf(store)
  }

  async function addBookmark(
    entityType: StorybookEntityType,
    entityId: string,
    payload: {
      messageId: string
      chapterId?: string | null
      starTimestamp: number
      note?: string | null
      excerpt?: string | null
    },
    worldId = 'world_medieval',
  ): Promise<StorybookBookmark | null> {
    const nowMs = Date.now()
    const cleanNote = payload.note?.trim() ? payload.note.trim().slice(0, 160) : null
    const cleanExcerpt = payload.excerpt?.trim() ? payload.excerpt.trim().slice(0, 240) : null

    if (isAuthenticated.value) {
      try {
        const res = await fetch(
          `${apiBaseUrl}/v1/storybooks/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}/bookmarks`,
          {
            method: 'POST',
            headers: buildHeaders(true),
            credentials: 'include',
            body: JSON.stringify({
              world_id: worldId,
              message_id: payload.messageId,
              chapter_id: payload.chapterId ?? null,
              star_timestamp: payload.starTimestamp,
              note: cleanNote,
              excerpt: cleanExcerpt,
              updated_at_ms: nowMs,
            }),
          },
        )
        if (res.ok) {
          const json = (await res.json()) as { data: StorybookBookmark }
          const saved = json.data
          bookmarks.value = [
            ...bookmarks.value.filter((bm) => bm.message_id !== saved.message_id),
            saved,
          ].sort((a, b) => a.star_timestamp - b.star_timestamp || a.message_id.localeCompare(b.message_id))
          return saved
        }
      } catch {
        // fallback to guest store
      }
    }

    const localId = `local:${entityType}:${entityId}:${payload.messageId}`
    const localBm: GuestBookmarkRecord = {
      id: localId,
      entity_type: entityType,
      entity_id: entityId,
      world_id: worldId,
      message_id: payload.messageId,
      chapter_id: payload.chapterId ?? null,
      star_timestamp: payload.starTimestamp,
      note: cleanNote,
      excerpt: cleanExcerpt,
      is_deleted: false,
      updated_at: nowMs,
    }
    const store = loadGuestShelf()
    store.bookmarks[bookmarkKey(worldId, entityType, entityId, payload.messageId)] = localBm
    saveGuestShelf(store)

    const viewBm: StorybookBookmark = {
      id: localBm.id,
      entity_type: localBm.entity_type,
      entity_id: localBm.entity_id,
      world_id: localBm.world_id,
      message_id: localBm.message_id,
      chapter_id: localBm.chapter_id ?? null,
      star_timestamp: localBm.star_timestamp,
      note: localBm.note ?? null,
      excerpt: localBm.excerpt ?? null,
      updated_at: localBm.updated_at,
    }
    bookmarks.value = [
      ...bookmarks.value.filter((bm) => bm.message_id !== viewBm.message_id),
      viewBm,
    ].sort((a, b) => a.star_timestamp - b.star_timestamp || a.message_id.localeCompare(b.message_id))
    return viewBm
  }

  async function removeBookmark(
    bookmark: StorybookBookmark,
    worldId = 'world_medieval',
  ): Promise<void> {
    const nowMs = Date.now()
    bookmarks.value = bookmarks.value.filter((bm) => bm.id !== bookmark.id && bm.message_id !== bookmark.message_id)

    if (isAuthenticated.value && !bookmark.id.startsWith('local:')) {
      try {
        await fetch(`${apiBaseUrl}/v1/storybooks/bookmarks/${encodeURIComponent(bookmark.id)}`, {
          method: 'DELETE',
          headers: buildHeaders(true),
          credentials: 'include',
          body: JSON.stringify({ updated_at_ms: nowMs }),
        })
        return
      } catch {
        // fallback to tombstone
      }
    }

    const store = loadGuestShelf()
    const key = bookmarkKey(worldId, bookmark.entity_type, bookmark.entity_id, bookmark.message_id)
    store.bookmarks[key] = {
      id: bookmark.id,
      entity_type: bookmark.entity_type,
      entity_id: bookmark.entity_id,
      world_id: worldId,
      message_id: bookmark.message_id,
      chapter_id: bookmark.chapter_id ?? null,
      star_timestamp: bookmark.star_timestamp,
      note: bookmark.note ?? null,
      excerpt: bookmark.excerpt ?? null,
      is_deleted: true,
      updated_at: nowMs,
    }
    saveGuestShelf(store)
  }

  async function renameChapter(
    chapterId: string,
    title: string | null,
    resetToDefault = false,
    locale = 'en',
  ): Promise<StorybookChapter | null> {
    savingChapter.value = true
    error.value = null
    try {
      const res = await fetch(`${apiBaseUrl}/v1/storybooks/chapters/${encodeURIComponent(chapterId)}`, {
        method: 'PATCH',
        headers: buildHeaders(true),
        credentials: 'include',
        body: JSON.stringify({
          title,
          reset_to_default: resetToDefault,
          locale,
        }),
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const payload = (await res.json()) as { data: StorybookChapter }
      const updated = payload.data
      chapters.value = chapters.value.map((ch) =>
        ch.id === updated.id ? { ...ch, ...updated, entry_count: ch.entry_count } : ch,
      )
      return updated
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'rename_failed'
      return null
    } finally {
      savingChapter.value = false
    }
  }

  return {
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
  }
}
