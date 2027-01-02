import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fetchRoomMessagesWithFailover,
  parseHotPathGoWeight,
  selectHotPathEngine,
} from '@/utils/hotPathRouter'

describe('hotPathRouter weighted routing and silent failover', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('parses VITE_HOTPATH_GO_WEIGHT safely and routes by weight', () => {
    expect(parseHotPathGoWeight(undefined)).toBe(0.8)
    expect(parseHotPathGoWeight('0.65')).toBe(0.65)
    expect(parseHotPathGoWeight('2.5')).toBe(1)
    expect(parseHotPathGoWeight('-1')).toBe(0)

    expect(selectHotPathEngine(0.8, () => 0.5)).toBe('go')
    expect(selectHotPathEngine(0.8, () => 0.9)).toBe('laravel-swoole')
    expect(selectHotPathEngine(1, () => 0.99)).toBe('go')
    expect(selectHotPathEngine(0, () => 0.01)).toBe('laravel-swoole')
  })

  it('requests limit=50 with character_id and fails over silently when primary engine errors', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({ message: 'unavailable' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            {
              id: '01MSG1',
              room_id: 'tavern-1',
              sender_type: 'npc',
              sender_id: 'npc-innkeeper',
              sender_name: '老闆娘・艾琳',
              content: 'Welcome!',
              created_at: '2026-12-22T00:00:00Z',
            },
          ],
          meta: {
            engine: 'laravel-swoole',
            cache_hit: true,
            next_cursor: '01MSG0',
            has_more: true,
          },
        }),
      })
    vi.stubGlobal('fetch', fetchMock)

    const result = await fetchRoomMessagesWithFailover({
      roomId: 'tavern-1',
      characterId: 'char-A',
      locale: 'zh-TW',
      viewerStarTimestamp: 570240480,
      wsBaseUrl: 'wss://ws-uat.azurlane.uk',
      apiBaseUrl: 'https://api-uat.azurlane.uk',
      goWeight: 1,
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('https://ws-uat.azurlane.uk/v1/rooms/tavern-1/messages')
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('limit=50')
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('character_id=char-A')
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('https://api-uat.azurlane.uk/v1/rooms/tavern-1/messages')
    expect(result.data).toHaveLength(1)
    expect(result.hasMore).toBe(true)
    expect(result.nextCursor).toBe('01MSG0')
    expect(result.stats.failoverUsed).toBe(true)
    expect(result.stats.engine).toBe('laravel-swoole')
  })

  it('hydrates entry_type and beat_type from scene_snapshot on refresh even when top-level fields are omitted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: [
            {
              id: '01MSG-ACTION',
              room_id: 'tavern-1',
              sender_type: 'npc',
              sender_id: 'npc-fishmonger',
              sender_name: '港邊市集的女子',
              content: '將一尾銀鱈魚輕輕放在木板上。',
              scene_snapshot: {
                location: '港邊市集',
                weather: '晴朗微風',
                time_of_day: '早上',
                atmosphere: '',
                beat_type: 'action_only',
              },
              created_at: '2027-01-02T07:00:00Z',
            },
          ],
          meta: {
            engine: 'laravel-swoole',
            cache_hit: false,
            next_cursor: null,
            has_more: false,
          },
        }),
      }),
    )

    const result = await fetchRoomMessagesWithFailover({
      roomId: 'tavern-1',
      characterId: 'char-A',
      locale: 'zh-TW',
      wsBaseUrl: 'wss://ws-uat.azurlane.uk',
      apiBaseUrl: 'https://api-uat.azurlane.uk',
      goWeight: 0,
    })

    expect(result.data[0]?.beat_type).toBe('action_only')
    expect(result.data[0]?.entry_type).toBe('action')
  })
})
