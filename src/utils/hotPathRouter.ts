import type { ChatMessageItem } from '@/types/rpg'

export type HotPathEngine = 'go' | 'laravel-swoole'

export interface HotPathFetchStats {
  engine: string
  cacheHit: boolean
  ms: number
  count: number
  failoverUsed: boolean
  primaryEngine: HotPathEngine
}

export interface HotPathMessagesResult {
  data: ChatMessageItem[]
  nextCursor: string | null
  hasMore: boolean
  stats: HotPathFetchStats
}

export interface FetchRoomMessagesOptions {
  roomId: string
  characterId?: string
  locale: string
  viewerStarTimestamp?: number
  beforeId?: string | null
  limit?: number
  wsBaseUrl: string
  apiBaseUrl: string
  goWeight?: number
  timeoutMs?: number
  randomFn?: () => number
}

export function parseHotPathGoWeight(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.min(1, Math.max(0, raw))
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw)
    if (Number.isFinite(parsed)) {
      return Math.min(1, Math.max(0, parsed))
    }
  }
  return 0.8
}

export function selectHotPathEngine(goWeight: number, randomFn: () => number = Math.random): HotPathEngine {
  const w = parseHotPathGoWeight(goWeight)
  if (w >= 1) return 'go'
  if (w <= 0) return 'laravel-swoole'
  return randomFn() < w ? 'go' : 'laravel-swoole'
}

export function wsToHttpBase(wsBaseUrl: string): string {
  return wsBaseUrl.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:').replace(/\/$/, '')
}

function isValidChatMessage(item: unknown): item is ChatMessageItem {
  if (!item || typeof item !== 'object') return false
  const rec = item as Record<string, unknown>
  return (
    typeof rec.id === 'string' &&
    rec.id.trim() !== '' &&
    typeof rec.content === 'string' &&
    typeof rec.sender_type === 'string' &&
    (rec.sender_type === 'user' || rec.sender_type === 'npc' || rec.sender_type === 'narrator')
  )
}

async function fetchFromEngine(
  engine: HotPathEngine,
  opts: FetchRoomMessagesOptions,
): Promise<{
  data: ChatMessageItem[]
  nextCursor: string | null
  hasMore: boolean
  reportedEngine: string
  cacheHit: boolean
}> {
  const base = engine === 'go' ? wsToHttpBase(opts.wsBaseUrl) : opts.apiBaseUrl.replace(/\/$/, '')
  const limit = opts.limit ?? 50
  const params = new URLSearchParams({
    limit: String(limit),
    locale: opts.locale,
  })
  if (opts.viewerStarTimestamp && opts.viewerStarTimestamp > 0) {
    params.set('viewer_star_timestamp', String(opts.viewerStarTimestamp))
  }
  if (opts.characterId && !opts.characterId.startsWith('local-') && opts.characterId !== '_default') {
    params.set('character_id', opts.characterId)
  }
  if (opts.beforeId) {
    params.set('before_id', opts.beforeId)
  }

  const url = `${base}/v1/rooms/${encodeURIComponent(opts.roomId)}/messages?${params.toString()}`
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), opts.timeoutMs ?? 5000)
      : null

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      ...(controller ? { signal: controller.signal } : {}),
    })
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`)
    }
    const json = (await res.json()) as {
      data?: unknown[]
      meta?: {
        engine?: string
        cache_hit?: boolean
        next_cursor?: string | null
        has_more?: boolean
      }
    }
    const rawList = Array.isArray(json.data) ? json.data : []
    const valid = rawList.filter(isValidChatMessage).map((item) => {
      const snapBeat =
        item.scene_snapshot && typeof item.scene_snapshot.beat_type === 'string' && item.scene_snapshot.beat_type.trim() !== ''
          ? item.scene_snapshot.beat_type.trim()
          : undefined
      const resolvedBeat = (item.beat_type || snapBeat) as ChatMessageItem['beat_type']
      const resolvedEntry =
        item.entry_type && !(item.entry_type === 'dialogue' && resolvedBeat === 'action_only')
          ? item.entry_type
          : item.sender_type === 'narrator'
            ? 'narration'
            : resolvedBeat === 'action_only'
              ? 'action'
              : item.entry_type
      return {
        ...item,
        entry_type: resolvedEntry,
        beat_type: resolvedBeat,
        sender_name: item.sender_name || item.sender_id,
      }
    })
    return {
      data: valid,
      nextCursor: json.meta?.next_cursor ?? null,
      hasMore: Boolean(json.meta?.has_more),
      reportedEngine: json.meta?.engine ?? engine,
      cacheHit: Boolean(json.meta?.cache_hit),
    }
  } finally {
    if (timer !== null) {
      window.clearTimeout(timer)
    }
  }
}

export async function fetchRoomMessagesWithFailover(
  opts: FetchRoomMessagesOptions,
): Promise<HotPathMessagesResult> {
  const goWeight = opts.goWeight ?? parseHotPathGoWeight(import.meta.env.VITE_HOTPATH_GO_WEIGHT)
  const primaryEngine = selectHotPathEngine(goWeight, opts.randomFn)
  const secondaryEngine: HotPathEngine = primaryEngine === 'go' ? 'laravel-swoole' : 'go'
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now()

  try {
    const primaryRes = await fetchFromEngine(primaryEngine, opts)
    const elapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started)
    return {
      data: primaryRes.data,
      nextCursor: primaryRes.nextCursor,
      hasMore: primaryRes.hasMore,
      stats: {
        engine: primaryRes.reportedEngine,
        cacheHit: primaryRes.cacheHit,
        ms: elapsed,
        count: primaryRes.data.length,
        failoverUsed: false,
        primaryEngine,
      },
    }
  } catch {
    const fallbackRes = await fetchFromEngine(secondaryEngine, opts)
    const elapsed = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started)
    return {
      data: fallbackRes.data,
      nextCursor: fallbackRes.nextCursor,
      hasMore: fallbackRes.hasMore,
      stats: {
        engine: fallbackRes.reportedEngine,
        cacheHit: fallbackRes.cacheHit,
        ms: elapsed,
        count: fallbackRes.data.length,
        failoverUsed: true,
        primaryEngine,
      },
    }
  }
}
