import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import TavernLobbyView from '@/views/TavernLobbyView.vue'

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
})
