import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import TavernLobbyView from '@/views/TavernLobbyView.vue'
import { useLocale } from '@/composables/useLocale'

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('@/composables/useAuth', async () => {
  const { ref } = await import('vue')
  return {
    useAuth: () => ({
      user: ref({
        sub: 'sub-test-1',
        name: '測試旅人',
        email: 'test@example.com',
        picture: '',
        idToken: 'header.payload.sig',
      }),
      logout: vi.fn(),
    }),
  }
})

class MockWebSocket {
  static instances: MockWebSocket[] = []
  static OPEN = 1
  readyState = 1
  url: string
  onopen: (() => void) | null = null
  onmessage: ((ev: MessageEvent) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  sent: string[] = []

  constructor(url: string) {
    this.url = url
    MockWebSocket.instances.push(this)
    setTimeout(() => this.onopen?.(), 0)
  }

  send(data: string): void {
    this.sent.push(data)
  }

  close(): void {
    this.readyState = 3
  }

  emitServerEvent(payload: Record<string, unknown>): void {
    this.onmessage?.({ data: JSON.stringify(payload) } as MessageEvent)
  }
}

describe('TavernLobbyView single-book dynamic scene & NPC roster', () => {
  beforeEach(() => {
    localStorage.clear()
    useLocale().setLocale('zh-TW', false)
    MockWebSocket.instances = []
    vi.stubGlobal('WebSocket', MockWebSocket)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [], calendars: [] }),
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders immersive chapter footprints without room-switching buttons and syncs scene.updated dynamically', async () => {
    const wrapper = mount(TavernLobbyView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    // Multi-room switcher buttons must be removed in single-book mode
    expect(wrapper.text()).not.toContain('切換冒險據點')
    expect(wrapper.findAll('.room-btn')).toHaveLength(0)
    expect(wrapper.text()).toContain('當前章節與冒險足跡')
    expect(wrapper.text()).toContain('港邊酒館')

    const ws = MockWebSocket.instances[0]
    expect(ws).toBeTruthy()

    // Simulate backend narrative scene transition to 迷霧森林 with companion knight only
    ws.emitServerEvent({
      type: 'scene.updated',
      room_id: 'tavern-1',
      scene: {
        location: '迷霧森林',
        weather: '細雨綿綿',
        time_of_day: '黃昏',
        atmosphere: '踏入迷霧森林・細雨綿綿',
      },
      location_history: ['港邊酒館', '迷霧森林'],
      npcs: [
        {
          id: 'npc-knight',
          name: '流浪劍士・雷恩',
          race: '半精靈',
          rpg_class: '符文劍士',
          mobility: 'companion',
          home_location: '港邊酒館',
          is_active: true,
          is_engaged: true,
        },
      ],
    })

    // Simulate narrator transition message streaming
    ws.emitServerEvent({
      type: 'message.stream.start',
      room_id: 'tavern-1',
      message_id: 'msg-narrator-1',
      sender_type: 'narrator',
      sender_id: 'narrator',
      sender_name: '場景旁白',
      scene: {
        location: '迷霧森林',
        weather: '細雨綿綿',
        time_of_day: '黃昏',
        atmosphere: '踏入迷霧森林・細雨綿綿',
      },
    })
    ws.emitServerEvent({
      type: 'message.stream.end',
      room_id: 'tavern-1',
      message_id: 'msg-narrator-1',
      sender_type: 'narrator',
      sender_id: 'narrator',
      sender_name: '場景旁白',
      content: '眾人推開酒館木門，冒著細雨走進霧氣繚繞的迷霧森林。',
      scene: {
        location: '迷霧森林',
        weather: '細雨綿綿',
        time_of_day: '黃昏',
        atmosphere: '踏入迷霧森林・細雨綿綿',
      },
    })

    await nextTick()

    // Top banner & chapter footprint updated
    expect(wrapper.find('.scene-banner').text()).toContain('迷霧森林')
    expect(wrapper.find('.scene-banner').text()).toContain('細雨綿綿')
    expect(wrapper.find('.footprint-list').text()).toContain('港邊酒館')
    expect(wrapper.find('.footprint-list').text()).toContain('迷霧森林')
    expect(wrapper.find('.chapter-transition-pill').text()).toContain('踏入新章節：迷霧森林')

    // Anchored innkeeper removed from active NPC list; companion knight remains
    expect(wrapper.find('.npc-list').text()).not.toContain('老闆娘・艾琳')
    expect(wrapper.find('.npc-list').text()).toContain('流浪劍士・雷恩')
    expect(wrapper.text()).toContain('在場 NPC（1）')

    // Narrator banner displays both location and weather
    expect(wrapper.find('.narrator-label').text()).toContain('✦ 場景旁白 · 迷霧森林 · 細雨綿綿 ✦')

    // Zero out-of-world engineering jargon in player-facing chapter/NPC UI
    expect(wrapper.find('.left-panel').text()).not.toContain('scene.updated')
    expect(wrapper.find('.left-panel').text()).not.toContain('room_id')
  })

  it('supports 11-locale UI switching, original/translated toggle, custom location hints, and async translation backfill', async () => {
    useLocale().setLocale('en', false)
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/messages')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            data: [
              {
                id: 'msg-hist-1',
                room_id: 'tavern-1',
                sender_type: 'npc',
                sender_id: 'npc-innkeeper',
                sender_name: '老闆娘・艾琳',
                content: 'Welcome, traveler.',
                canonical_content: 'Welcome, traveler.',
                source_locale: 'en',
                translation_pending: true,
                created_at: '2026-12-17T03:00:00Z',
              },
            ],
            meta: { engine: 'go', cache_hit: false },
          }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ data: [], calendars: [] }),
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mount(TavernLobbyView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Traveler Ledger')
    expect(wrapper.text()).toContain('Harbor Tavern')
    expect(wrapper.text()).toContain('Clear Breeze')
    expect(wrapper.text()).toContain('Innkeeper · Irene')

    const ws = MockWebSocket.instances[0]
    expect(ws.url).toContain('locale=en')

    // Custom scene location displays parenthetical translation in active locale
    ws.emitServerEvent({
      type: 'scene.updated',
      room_id: 'tavern-1',
      scene: {
        location: '古老地下城',
        location_translations: { en: 'Ancient Dungeon', ja: '古代ダンジョン' },
        weather: '晴朗微風',
        time_of_day: '黃昏',
        atmosphere: '溫暖熱鬧',
      },
    })
    await nextTick()
    expect(wrapper.find('.scene-banner').text()).toContain('古老地下城 (Ancient Dungeon)')

    // Cross-locale player message supports Original / Translated toggle
    ws.emitServerEvent({
      type: 'message.created',
      room_id: 'tavern-1',
      message_id: 'msg-cross-1',
      sender_type: 'user',
      sender_id: 'player-ja',
      sender_name: '無名旅人',
      source_locale: 'ja',
      content: 'Good evening, everyone!',
      original_content: '皆さん、こんばんは！',
      canonical_content: 'Good evening, everyone!',
      is_translated: true,
    })
    await nextTick()

    expect(wrapper.text()).toContain('Good evening, everyone!')
    const toggleBtn = wrapper.find('.btn-toggle-original')
    expect(toggleBtn.text()).toBe('Original')
    await toggleBtn.trigger('click')
    expect(wrapper.text()).toContain('皆さん、こんばんは！')
    expect(wrapper.find('.btn-toggle-original').text()).toBe('Translated')

    // Switch locale manually to ja -> persists, notifies WS, reloads history, and backfills pending translations
    await wrapper.find('#tavern-locale-select').setValue('ja')
    await flushPromises()

    expect(localStorage.getItem('storing_locale')).toBe('ja')
    expect(wrapper.text()).toContain('旅人の履歴書')
    expect(ws.sent.some((raw) => raw.includes('"type":"session.locale"') && raw.includes('"locale":"ja"'))).toBe(true)
    expect(ws.sent.some((raw) => raw.includes('"type":"messages.translate"') && raw.includes('msg-hist-1'))).toBe(true)

    // Receiving message.translation.ready updates the pending message in place
    ws.emitServerEvent({
      type: 'message.translation.ready',
      room_id: 'tavern-1',
      message_id: 'msg-hist-1',
      locale: 'ja',
      content: 'ようこそ、旅人さん。',
      canonical_content: 'Welcome, traveler.',
      is_translated: true,
    })
    await nextTick()
    expect(wrapper.text()).toContain('ようこそ、旅人さん。')
  })

  it('displays frontend and backend service versions from build metadata and /healthz', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes(':8083') || url.includes('ws-uat') || url.includes('/healthz')) {
          if (url.includes('api-uat') || url.includes(':8080')) {
            return { ok: true, json: async () => ({ status: 'ok', version: 'v0.4.2' }) }
          }
          return {
            ok: true,
            json: async () => ({
              status: 'ok',
              version: 'v0.4.1',
              llm: { active_provider: 'groq', active_model: 'qwen/qwen3.8-27b', fallback_active: false, chain: [] },
            }),
          }
        }
        return { ok: true, json: async () => ({ data: [], calendars: [] }) }
      }),
    )

    const wrapper = mount(TavernLobbyView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.find('.brand-version').text().length).toBeGreaterThan(0)
    expect(wrapper.find('.service-version-bar').text()).toContain('go-chat v0.4.1')
    expect(wrapper.find('.service-version-bar').text()).toContain('api v0.4.2')
  })
})
