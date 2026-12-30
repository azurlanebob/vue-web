import { ref } from 'vue'
import { useAuth } from '@/composables/useAuth'
import type {
  StorybookChapter,
  StorybookCursor,
  StorybookDetailResponse,
  StorybookDirectoryResponse,
  StorybookEntityType,
  StorybookEntry,
  StorybookMilestone,
  StorybookProfile,
} from '@/types/rpg'

const apiBaseUrl = ((import.meta.env.VITE_API_BASE_URL as string) || 'https://api-uat.azurlane.uk').replace(/\/$/, '')

export function useStorybook() {
  const { user } = useAuth()

  const directory = ref<StorybookProfile[]>([])
  const profile = ref<StorybookProfile | null>(null)
  const chapters = ref<StorybookChapter[]>([])
  const entries = ref<StorybookEntry[]>([])
  const milestones = ref<StorybookMilestone[]>([])
  const nextCursor = ref<StorybookCursor | null>(null)
  const hasMore = ref(false)
  const loadingDirectory = ref(false)
  const loadingDetail = ref(false)
  const loadingMore = ref(false)
  const savingChapter = ref(false)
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

  async function fetchDirectory(
    worldId = 'world_medieval',
    entityType: 'all' | StorybookEntityType = 'all',
    locale = 'en',
    search = '',
  ): Promise<void> {
    loadingDirectory.value = true
    error.value = null
    try {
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
      directory.value = Array.isArray(payload.data) ? payload.data : []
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
    if (append) {
      loadingMore.value = true
    } else {
      loadingDetail.value = true
    }
    error.value = null

    try {
      const qs = new URLSearchParams({
        world_id: options.worldId || 'world_medieval',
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
        hasMore.value = false
        nextCursor.value = null
      }
    } finally {
      loadingDetail.value = false
      loadingMore.value = false
    }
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
  }
}
