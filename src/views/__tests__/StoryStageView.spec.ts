import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import StoryStageView from '@/views/StoryStageView.vue'
import { useCharacters } from '@/composables/useCharacters'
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
  private openTimer: ReturnType<typeof setTimeout> | null = null

  constructor(url: string) {
    this.url = url
    MockWebSocket.instances.push(this)
    this.openTimer = setTimeout(() => {
      this.openTimer = null
      if (this.readyState === 1) {
        this.onopen?.()
      }
    }, 0)
  }

  send(data: string): void {
    this.sent.push(data)
  }

  close(): void {
    this.readyState = 3
    if (this.openTimer !== null) {
      clearTimeout(this.openTimer)
      this.openTimer = null
    }
  }

  emitServerEvent(payload: Record<string, unknown>): void {
    this.onmessage?.({ data: JSON.stringify(payload) } as MessageEvent)
  }
}

function makeTestCharacter(id = 'char-default-1', name = '無名旅人', startingLocation = '港邊酒館') {
  return {
    id,
    user_sub: 'sub-test-1',
    name,
    is_active: true,
    age: 20,
    starting_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
    current_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
    current_star_timestamp: 570240480,
    starting_location: startingLocation,
    visibility_profile: {
      race: '人類',
      gender: '未指定',
      body_type: '一般體型',
      appearance_template: 'ordinary',
      appearance_notes: '一般長相',
      visible_equipment: [],
    },
    identity_card: {
      names: [],
      origins: [{ value: '旅人', status: 'confirmed' }],
      titles: [],
      skills: [],
      passives: [],
      items: [],
      backstory: '',
    },
  }
}

describe('StoryStageView single-book dynamic scene & NPC roster', () => {
  beforeEach(() => {
    localStorage.clear()
    useLocale().setLocale('zh-TW', false)
    const charState = useCharacters()
    charState.characters.value = []
    charState.activeCharacterId.value = ''
    MockWebSocket.instances = []
    vi.stubGlobal('WebSocket', MockWebSocket)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
          return {
            ok: true,
            json: async () => ({ data: [makeTestCharacter()], active_character_id: 'char-default-1' }),
          }
        }
        return {
          ok: true,
          json: async () => ({ data: [], calendars: [] }),
        }
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders immersive chapter footprints without room-switching buttons and syncs scene.updated dynamically', async () => {
    const wrapper = mount(StoryStageView, {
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
    // Before backend scene.snapshot arrives, must NOT flash hardcoded tavern or NPCs
    expect(wrapper.text()).toContain('定位旅途所在中')
    expect(wrapper.text()).toContain('探查周遭動靜中')
    expect(wrapper.text()).not.toContain('港邊酒館')
    expect(wrapper.text()).not.toContain('老闆娘・艾琳')
    expect(wrapper.text()).not.toContain('流浪劍士・雷恩')

    const ws = MockWebSocket.instances[0]
    expect(ws).toBeTruthy()
    expect(ws.url).toContain('character_id=char-default-1')

    // Initial scene.snapshot places character at 港邊酒館
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-default-1',
      scene: {
        location: '港邊酒館',
        weather: '晴朗微風',
        time_of_day: '黃昏',
        atmosphere: '溫暖熱鬧',
      },
      npcs: [
        {
          id: 'npc-innkeeper',
          name: '老闆娘・艾琳',
          race: '人類',
          mobility: 'anchored',
          home_location: '港邊酒館',
          is_active: true,
          is_engaged: true,
        },
        {
          id: 'npc-knight',
          name: '流浪劍士・雷恩',
          race: '半精靈',
          mobility: 'anchored',
          home_location: '港邊酒館',
          is_active: true,
          is_engaged: true,
        },
      ],
    })
    await nextTick()
    expect(wrapper.text()).toContain('港邊酒館')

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

  it('caps rendered chapter footprints to the latest 5 locations with a leading ellipsis when truncated', async () => {
    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[0]
    expect(ws).toBeTruthy()

    // Up to 5 locations: all shown, no ellipsis
    ws.emitServerEvent({
      type: 'scene.updated',
      room_id: 'tavern-1',
      scene: {
        location: '草原旁的小路',
        weather: '晴朗微風',
        time_of_day: '正午',
        atmosphere: '微風輕拂',
      },
      location_history: ['港邊酒館', '港邊街道', '市場', '城鎮外的草原', '草原旁的小路'],
    })
    await nextTick()

    expect(wrapper.find('.footprint-ellipsis').exists()).toBe(false)
    expect(wrapper.findAll('.footprint-step').map((el) => el.text())).toEqual([
      '港邊酒館',
      '港邊街道',
      '市場',
      '城鎮外的草原',
      '草原旁的小路',
    ])
    expect(wrapper.find('.footprint-step.current').text()).toBe('草原旁的小路')

    // More than 5 locations (7): only latest 5 rendered with leading ellipsis and current highlight on the 5th
    ws.emitServerEvent({
      type: 'scene.updated',
      room_id: 'tavern-1',
      scene: {
        location: '森林深處',
        weather: '薄霧瀰漫',
        time_of_day: '黃昏',
        atmosphere: '林間幽靜',
      },
      location_history: [
        '港邊酒館',
        '港邊街道',
        '市場',
        '城鎮外的草原',
        '草原旁的小路',
        '森林',
        '森林深處',
      ],
    })
    await nextTick()

    expect(wrapper.find('.footprint-ellipsis').exists()).toBe(true)
    expect(wrapper.find('.footprint-ellipsis').text()).toBe('…')
    expect(wrapper.find('.footprint-list').text()).not.toContain('港邊酒館')
    expect(wrapper.find('.footprint-list').text()).not.toContain('港邊街道')
    expect(
      wrapper.findAll('.footprint-step:not(.footprint-ellipsis)').map((el) => el.text()),
    ).toEqual(['市場', '城鎮外的草原', '草原旁的小路', '森林', '森林深處'])
    expect(wrapper.find('.footprint-step.current').text()).toBe('森林深處')
  })

  it('supports 11-locale UI switching, original/translated toggle, custom location hints, and async translation backfill', async () => {
    useLocale().setLocale('en', false)
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ data: [makeTestCharacter()], active_character_id: 'char-default-1' }),
        })
      }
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

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Traveler Ledger')
    expect(wrapper.text()).toContain('Locating your journey')

    const ws = MockWebSocket.instances[0]
    expect(ws.url).toContain('locale=en')

    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-default-1',
      scene: {
        location: '港邊酒館',
        weather: '晴朗微風',
        time_of_day: '黃昏',
        atmosphere: '溫暖熱鬧',
      },
      npcs: [
        {
          id: 'npc-innkeeper',
          name: '老闆娘・艾琳',
          race: '人類',
          mobility: 'anchored',
          is_active: true,
          is_engaged: true,
        },
      ],
    })
    await nextTick()
    expect(wrapper.text()).toContain('Harbor Tavern')
    expect(wrapper.text()).toContain('Clear Breeze')
    expect(wrapper.text()).toContain('Innkeeper · Irene')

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
    await wrapper.find('#story-locale-select').setValue('ja')
    await flushPromises()

    expect(localStorage.getItem('taleweaving_locale')).toBe('ja')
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

    const wrapper = mount(StoryStageView, {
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

  it('hides non-visible NPC metadata in sidebar, updates placeholder on npc.avatar.updated, and enforces Star Calendar causality on bubbles', async () => {
    const t1 = 570241110 // Star Year 1100-01-01 18:30
    const t2 = 570242550 // Next day
    const tFuture = 570299999

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[0]
    expect(ws).toBeTruthy()

    // Emit scene.snapshot at T2 with:
    // - npc-knight having T1 sword avatar & T2 shield avatar
    // - dynamic NPC (silver-haired elf) initially with no avatar yet (monogram)
    // - hidden fields injected in raw payload to verify frontend strips them
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      scene: {
        location: '港邊酒館',
        weather: '晴朗微風',
        time_of_day: '黃昏',
        atmosphere: '溫暖熱鬧',
        star_time: { year: 1100, month: 1, day: 2, hour: 18, minute: 30 },
        star_timestamp: t2,
      },
      npcs: [
        {
          id: 'npc-knight',
          name: '流浪劍士・雷恩',
          race: '半精靈',
          rpg_class: '隱藏符文劍士',
          persona_prompt: '不能曝光的內心獨白',
          personality_profile: { suspicion_level: 85, traits: ['高度戒備'] },
          appearance_summary: '身披深藍旅袍的半精靈',
          mobility: 'companion',
          is_active: true,
          is_engaged: true,
          avatar_url: 'https://cdn.azurlane.uk/npcs/npc-knight/t2_shield.png',
          avatars: [
            {
              id: '01AVT1',
              npc_id: 'npc-knight',
              effective_star_timestamp: t1,
              image_url: 'https://cdn.azurlane.uk/npcs/npc-knight/t1_sword.png',
              trigger_reason: 'equipment_changed',
            },
            {
              id: '01AVT2',
              npc_id: 'npc-knight',
              effective_star_timestamp: t2,
              image_url: 'https://cdn.azurlane.uk/npcs/npc-knight/t2_shield.png',
              trigger_reason: 'equipment_changed',
            },
          ],
        },
        {
          id: 'npc-dyn-elf',
          name: '角落的銀髮女精靈',
          race: '精靈',
          rpg_class: '秘密刺客',
          persona_prompt: '王室暗殺者',
          appearance_summary: '獨自品茶的銀髮女精靈',
          mobility: 'anchored',
          is_active: true,
          is_engaged: false,
          avatar_url: '',
          avatars: [],
        },
      ],
    })

    // Historical message at T1 and newer message at T2
    ws.emitServerEvent({
      type: 'message.created',
      room_id: 'tavern-1',
      message_id: 'msg-knight-t1',
      sender_type: 'npc',
      sender_id: 'npc-knight',
      sender_name: '流浪劍士・雷恩',
      content: '今天我拿著長劍。',
      star_timestamp: t1,
    })
    ws.emitServerEvent({
      type: 'message.created',
      room_id: 'tavern-1',
      message_id: 'msg-knight-t2',
      sender_type: 'npc',
      sender_id: 'npc-knight',
      sender_name: '流浪劍士・雷恩',
      content: '隔天我換成鐵盾了。',
      star_timestamp: t2,
    })
    await nextTick()

    // Sidebar must NOT leak hidden attributes
    const sidebarText = wrapper.find('.npc-list').text()
    expect(sidebarText).not.toContain('隱藏符文劍士')
    expect(sidebarText).not.toContain('秘密刺客')
    expect(sidebarText).not.toContain('戒備度 85')
    expect(sidebarText).not.toContain('王室暗殺者')
    expect(sidebarText).not.toContain('不能曝光的內心獨白')
    expect(sidebarText).toContain('獨自品茶的銀髮女精靈')

    // Dynamic elf initially shows monogram placeholder before Workers AI finishes
    const npcCards = wrapper.findAll('.npc-card')
    expect(npcCards).toHaveLength(2)
    expect(npcCards[1]!.find('.npc-avatar-monogram').exists()).toBe(true)

    // Chat bubbles: T1 bubble keeps sword portrait, T2 bubble shows shield portrait
    const msgAvatars = wrapper.findAll('.msg-row.is-npc img.msg-avatar')
    expect(msgAvatars).toHaveLength(2)
    expect(msgAvatars[0]!.attributes('src')).toBe('https://cdn.azurlane.uk/npcs/npc-knight/t1_sword.png')
    expect(msgAvatars[1]!.attributes('src')).toBe('https://cdn.azurlane.uk/npcs/npc-knight/t2_shield.png')

    // Receive npc.avatar.updated for dynamic elf -> monogram seamlessly upgrades to R2 image
    ws.emitServerEvent({
      type: 'npc.avatar.updated',
      room_id: 'tavern-1',
      npc_id: 'npc-dyn-elf',
      effective_star_timestamp: t2,
      avatar_url: 'https://cdn.azurlane.uk/npcs/npc-dyn-elf/initial.png',
      avatar: {
        id: '01AVELF1',
        npc_id: 'npc-dyn-elf',
        effective_star_timestamp: t2,
        image_url: 'https://cdn.azurlane.uk/npcs/npc-dyn-elf/initial.png',
        trigger_reason: 'initial_spawn',
      },
    })
    await nextTick()
    expect(wrapper.findAll('.npc-card')[1]!.find('img.npc-avatar').attributes('src')).toBe(
      'https://cdn.azurlane.uk/npcs/npc-dyn-elf/initial.png',
    )

    // Future npc.avatar.updated (> activeStarTimestamp) must be ignored (no future spoiler)
    ws.emitServerEvent({
      type: 'npc.avatar.updated',
      room_id: 'tavern-1',
      npc_id: 'npc-knight',
      effective_star_timestamp: tFuture,
      avatar_url: 'https://cdn.azurlane.uk/npcs/npc-knight/future_spoiler.png',
      avatar: {
        id: '01AVFUT',
        npc_id: 'npc-knight',
        effective_star_timestamp: tFuture,
        image_url: 'https://cdn.azurlane.uk/npcs/npc-knight/future_spoiler.png',
        trigger_reason: 'appearance_changed',
      },
    })
    await nextTick()
    expect(wrapper.findAll('.npc-card')[0]!.find('img.npc-avatar').attributes('src')).toBe(
      'https://cdn.azurlane.uk/npcs/npc-knight/t2_shield.png',
    )

    // Clicking historical T1 NPC chat bubble opens single-portrait Lightbox showing <= T2 latest (t2_shield.png), no selector strip (BOB-46)
    await wrapper.findAll('.msg-row.is-npc .msg-avatar-btn')[0]!.trigger('click')
    await nextTick()
    expect(wrapper.find('.portrait-lightbox-backdrop').exists()).toBe(true)
    expect(wrapper.find('.portrait-lightbox-img').attributes('src')).toBe(
      'https://cdn.azurlane.uk/npcs/npc-knight/t2_shield.png',
    )
    expect(wrapper.find('.portrait-lightbox-timeline').exists()).toBe(false)
    expect(wrapper.findAll('.portrait-timeline-thumb')).toHaveLength(0)
    await wrapper.find('.portrait-lightbox-close').trigger('click')
    await nextTick()
  })

  it('renders 0-NPC narrator_only, no_reply, action_only, and interrupt beats without jargon or stuck speaker state', async () => {
    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[0]!
    expect(ws).toBeTruthy()

    // 1. Pure self-talk no_reply: only user message arrives; composer stays active and no NPC speaking indicator sticks
    ws.emitServerEvent({
      type: 'message.created',
      room_id: 'tavern-1',
      message_id: 'msg-user-1',
      sender_type: 'user',
      sender_id: 'sub-test-1',
      sender_name: '無名旅人',
      content: '（內心暗自想著接下來該往哪走）',
    })
    await nextTick()
    expect(wrapper.findAll('.speaking-tag')).toHaveLength(0)

    // 2. 0-NPC narrator_only stream
    ws.emitServerEvent({
      type: 'message.stream.start',
      room_id: 'tavern-1',
      message_id: 'msg-narr-only-1',
      sender_type: 'narrator',
      beat_type: 'narrator',
      sender_id: 'narrator',
      sender_name: '場景旁白',
    })
    ws.emitServerEvent({
      type: 'message.stream.end',
      room_id: 'tavern-1',
      message_id: 'msg-narr-only-1',
      sender_type: 'narrator',
      beat_type: 'narrator',
      sender_id: 'narrator',
      sender_name: '場景旁白',
      content: 'Hearth embers crackle softly while the knight glances toward the rain-streaked door.',
    })
    await nextTick()
    expect(wrapper.findAll('.msg-narrator')).toHaveLength(1)
    expect(wrapper.findAll('.speaking-tag')).toHaveLength(0)

    // 3. Multi-beat action_only & interrupt NPC cards
    ws.emitServerEvent({
      type: 'message.stream.start',
      room_id: 'tavern-1',
      message_id: 'msg-act-1',
      sender_type: 'npc',
      beat_type: 'action_only',
      sender_id: 'npc-innkeeper',
      sender_name: '老闆娘・艾琳',
    })
    ws.emitServerEvent({
      type: 'message.stream.end',
      room_id: 'tavern-1',
      message_id: 'msg-act-1',
      sender_type: 'npc',
      beat_type: 'action_only',
      sender_id: 'npc-innkeeper',
      sender_name: '老闆娘・艾琳',
      content: '*sets down the wooden mug and steps behind the oak counter*',
    })
    ws.emitServerEvent({
      type: 'message.stream.start',
      room_id: 'tavern-1',
      message_id: 'msg-int-1',
      sender_type: 'npc',
      beat_type: 'interrupt',
      sender_id: 'npc-knight',
      sender_name: '流浪劍士・雷恩',
    })
    ws.emitServerEvent({
      type: 'message.stream.end',
      room_id: 'tavern-1',
      message_id: 'msg-int-1',
      sender_type: 'npc',
      beat_type: 'interrupt',
      sender_id: 'npc-knight',
      sender_name: '流浪劍士・雷恩',
      content: 'Watch the doorway—trouble just followed us in!',
    })
    await nextTick()

    const actionBar = wrapper.find('.msg-action-bar.is-npc')
    const interruptCard = wrapper.find('.npc-bubble.is-interrupt')
    expect(actionBar.exists()).toBe(true)
    expect(actionBar.find('.action-actor-name').text()).toBe('老闆娘・艾琳')
    expect(actionBar.find('.action-bar-text').text()).toBe('sets down the wooden mug and steps behind the oak counter')
    expect(actionBar.find('.beat-tag.is-action').exists()).toBe(false)
    expect(wrapper.find('.npc-bubble.is-action-only').exists()).toBe(false)
    expect(interruptCard.exists()).toBe(true)
    expect(interruptCard.find('.beat-tag.is-interrupt').text()).toBe('插話')
    expect(wrapper.find('.chat-feed').text()).not.toMatch(/action_only|beat_type|narrator_only|no_reply/i)

    // 4. Sequential split action + dialogue beats & legacy asterisk stripping for NPC messages (BOB-60 Phase 1)
    ws.emitServerEvent({
      type: 'message.stream.start',
      room_id: 'tavern-1',
      message_id: 'msg-split-act-1',
      sender_type: 'npc',
      entry_type: 'action',
      beat_type: 'action_only',
      sender_id: 'npc-knight',
      sender_name: '流浪劍士・雷恩',
    })
    ws.emitServerEvent({
      type: 'message.stream.end',
      room_id: 'tavern-1',
      message_id: 'msg-split-act-1',
      sender_type: 'npc',
      entry_type: 'action',
      beat_type: 'action_only',
      sender_id: 'npc-knight',
      sender_name: '流浪劍士・雷恩',
      content: '反手扣住你的手腕，眼神驟冷',
    })
    ws.emitServerEvent({
      type: 'message.stream.start',
      room_id: 'tavern-1',
      message_id: 'msg-split-dlg-1',
      sender_type: 'npc',
      entry_type: 'dialogue',
      beat_type: 'dialogue',
      sender_id: 'npc-knight',
      sender_name: '流浪劍士・雷恩',
    })
    ws.emitServerEvent({
      type: 'message.stream.end',
      room_id: 'tavern-1',
      message_id: 'msg-split-dlg-1',
      sender_type: 'npc',
      entry_type: 'dialogue',
      beat_type: 'dialogue',
      sender_id: 'npc-knight',
      sender_name: '流浪劍士・雷恩',
      content: '*收起長劍* 下次動手前先想清楚。',
    })
    await nextTick()

    const actionBars = wrapper.findAll('.msg-action-bar.is-npc')
    expect(actionBars).toHaveLength(2)
    expect(actionBars[1]!.find('.action-actor-name').text()).toBe('流浪劍士・雷恩')
    expect(actionBars[1]!.find('.action-bar-text').text()).toBe('反手扣住你的手腕，眼神驟冷')
    const npcDialogueBubbles = wrapper.findAll('.msg-row.is-npc .npc-bubble .bubble-body')
    expect(npcDialogueBubbles[npcDialogueBubbles.length - 1]!.text()).toBe('收起長劍 下次動手前先想清楚。')
  })

  it('updates sidebar purse & satchel live on private assets_updated event without exposing NPC wallets', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: [
            {
              id: 'char-econ-ws-1',
              user_sub: 'sub-test-1',
              name: '無名旅人',
              is_active: true,
              age: 20,
              visibility_profile: {
                race: '人類',
                gender: '未指定',
                body_type: '一般體型',
                appearance_template: 'ordinary',
                appearance_notes: '一般長相',
                visible_equipment: [],
              },
              identity_card: {
                names: [],
                origins: [{ value: '旅人', status: 'confirmed' }],
                titles: [],
                skills: [],
                passives: [],
                items: [],
                backstory: '',
              },
              wallets: [
                {
                  id: 'w-init',
                  world_id: 'world_medieval',
                  currency_id: 'orion_standard',
                  currency_code: 'orion_standard',
                  currency_name: '奧瑞恩標準幣制',
                  balance: 50,
                  updated_star_timestamp: 570240000,
                },
              ],
              inventories: [],
            },
          ],
          active_character_id: 'char-econ-ws-1',
          calendars: [],
        }),
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    expect(wrapper.find('.left-panel').text()).toContain('50 銅幣')

    const ws = MockWebSocket.instances[0]
    ws.emitServerEvent({
      type: 'assets_updated',
      character_id: 'char-econ-ws-1',
      assets: {
        character_id: 'char-econ-ws-1',
        world_id: 'world_medieval',
        wallets: [
          {
            id: 'w-init',
            world_id: 'world_medieval',
            currency_id: 'orion_standard',
            currency_code: 'orion_standard',
            currency_name: '奧瑞恩標準幣制',
            balance: 40,
            updated_star_timestamp: 570240010,
          },
        ],
        inventories: [
          {
            id: 'inv-1',
            world_id: 'world_medieval',
            template_code: 'gold_bar',
            canonical_name: 'Gold Bar',
            translations: { en: 'Gold Bar', 'zh-TW': '金塊' },
            category: 'currency_item',
            quantity: 1,
            item_status: 'intact',
            acquired_star_timestamp: 570240010,
          },
        ],
      },
    })
    await nextTick()

    expect(wrapper.find('.left-panel').text()).toContain('40 銅幣')
    expect(wrapper.find('.left-panel').text()).toContain('金塊')
    expect(wrapper.find('.npc-list').text()).not.toContain('5000')
    expect(wrapper.find('.npc-list').text()).not.toContain('銅幣')
  })

  it('masks self-chosen personal name over WebSocket until disclosed to in-room NPCs while showing it to the player', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: [
            {
              id: 'char-hidden-name',
              user_sub: 'sub-test-1',
              name: '亞瑟',
              is_active: true,
              age: 25,
              visibility_profile: {
                race: '人類',
                body_type: '修長',
                appearance_template: 'custom',
                appearance_notes: '身穿洗得發白的深灰披風',
                visible_equipment: [],
              },
              identity_card: {
                names: [{ value: '亞瑟', status: 'confirmed' }],
                origins: [{ value: '沒落貴族', status: 'confirmed' }],
                titles: [],
                skills: [{ value: '宮廷劍術', status: 'confirmed' }],
                passives: [],
                items: [],
                backstory: '',
              },
            },
          ],
          active_character_id: 'char-hidden-name',
          calendars: [],
        }),
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    // Sidebar displays self-chosen name & custom appearance to the player themselves
    expect(wrapper.find('.left-panel').text()).toContain('亞瑟')
    expect(wrapper.find('.left-panel').text()).toContain('身穿洗得發白的深灰披風')
    expect(wrapper.find('.left-panel').text()).not.toContain('custom')

    const ws = MockWebSocket.instances[0]!
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-hidden-name',
      scene: {
        location: '港邊酒館',
        weather: '晴朗微風',
        time_of_day: '黃昏',
        atmosphere: '溫暖熱鬧',
      },
      npcs: [
        {
          id: 'npc-innkeeper',
          name: '老闆娘・艾琳',
          race: '人類',
          mobility: 'anchored',
          is_active: true,
          is_engaged: true,
        },
      ],
    })
    await nextTick()
    const input = wrapper.find('#rpg-chat-input')
    await input.setValue('老闆娘，來碗熱湯')
    await wrapper.find('.composer').trigger('submit')

    const userMsgSent = ws.sent
      .map((s) => JSON.parse(s) as Record<string, unknown>)
      .find((evt) => evt.type === 'user.message')
    expect(userMsgSent).toBeTruthy()
    expect(userMsgSent!.sender_name).toBe('無名旅人')

    // Even when server broadcasts sender_name as 無名旅人, the player's own bubble shows 亞瑟 to themselves
    ws.emitServerEvent({
      type: 'message.created',
      room_id: 'tavern-1',
      message_id: 'msg-self-1',
      sender_type: 'user',
      sender_id: 'sub-test-1',
      sender_name: '無名旅人',
      content: '老闆娘，來碗熱湯',
    })
    await nextTick()
    expect(wrapper.find('.user-bubble .bubble-header').text()).toContain('亞瑟')
  })

  it('renders immersive location status tag, 16:10 visual, summary, visible objects and enforces Star Calendar causality on location.visual.updated', async () => {
    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[0]
    expect(ws).toBeTruthy()

    // 1. Default intact state stays clean without extra parentheses
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      scene: {
        location_id: 'loc-harbor-tavern',
        location: '港邊酒館',
        location_status: 'intact',
        location_visual_url: 'https://cdn.azurlane.uk/locations/loc-harbor-tavern/0_intact.jpg',
        weather: '晴朗微風',
        time_of_day: '黃昏',
        atmosphere: '溫暖熱鬧',
        star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
        star_timestamp: 570240480,
      },
    })
    await nextTick()

    expect(wrapper.find('.scene-banner').text()).toContain('📍 港邊酒館')
    expect(wrapper.find('.scene-banner').text()).not.toContain('港邊酒館（')
    expect(wrapper.find('.scene-banner').text()).not.toContain('焦黑廢墟')
    expect(wrapper.find('.chapter-visual-img').attributes('src')).toBe(
      'https://cdn.azurlane.uk/locations/loc-harbor-tavern/0_intact.jpg',
    )

    // 2. Future location.visual.updated (> activeStarTimestamp) MUST be ignored by causality guard
    ws.emitServerEvent({
      type: 'location.visual.updated',
      room_id: 'tavern-1',
      location_id: 'loc-harbor-tavern',
      effective_star_timestamp: 570999999,
      location_visual: {
        id: 'vis-future',
        location_id: 'loc-harbor-tavern',
        status: 'ruins',
        image_url: 'https://cdn.azurlane.uk/locations/loc-harbor-tavern/future_ruins.jpg',
        effective_star_timestamp: 570999999,
      },
    })
    await nextTick()
    expect(wrapper.find('.chapter-visual-img').attributes('src')).toBe(
      'https://cdn.azurlane.uk/locations/loc-harbor-tavern/0_intact.jpg',
    )

    // 3. Ruins state with public summary and visible objects (hidden object excluded, zero code jargon)
    ws.emitServerEvent({
      type: 'scene.updated',
      room_id: 'tavern-1',
      scene: {
        location_id: 'loc-harbor-tavern',
        location: '港邊酒館',
        location_status: 'ruins',
        location_summary: '一場大火焚毀了這座木造酒館，焦黑的樑柱在海風中散發刺鼻炭味。',
        location_visual_url: 'https://cdn.azurlane.uk/locations/loc-harbor-tavern/570240500_ruins.jpg',
        visible_objects: [
          {
            id: 'obj-1',
            entity_type: 'item',
            name: 'Steel Longsword',
            translations: { en: 'Steel Longsword', 'zh-TW': '精鋼長劍' },
            status: 'intact',
            placement_state: 'on_ground',
          },
          {
            id: 'obj-hidden',
            entity_type: 'item',
            name: 'Secret Dagger',
            translations: { en: 'Secret Dagger', 'zh-TW': '暗藏匕首' },
            status: 'intact',
            placement_state: 'hidden',
          },
        ],
        weather: '細雨綿綿',
        time_of_day: '黃昏',
        atmosphere: '焦煙瀰漫',
        star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 20 },
        star_timestamp: 570240500,
      },
    })
    await nextTick()

    expect(wrapper.find('.scene-banner').text()).toContain('港邊酒館（焦黑廢墟）')
    expect(wrapper.find('.chapter-card').text()).toContain('現場見聞')
    expect(wrapper.find('.chapter-summary').text()).toContain('一場大火焚毀了這座木造酒館')
    expect(wrapper.find('.chapter-objects').text()).toContain('精鋼長劍')
    expect(wrapper.find('.chapter-objects').text()).not.toContain('暗藏匕首')
    expect(wrapper.find('.chapter-card').text()).not.toContain('world_entity_states')
    expect(wrapper.find('.chapter-card').text()).not.toContain('ruins')
    expect(wrapper.find('.chapter-visual-img').attributes('src')).toBe(
      'https://cdn.azurlane.uk/locations/loc-harbor-tavern/570240500_ruins.jpg',
    )
  })

  it('shows immersive waiting card, locks conflicting controls during turn, handles waiting_gpu, and unlocks on idle or 200s failsafe', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters')) {
          return {
            ok: true,
            json: async () => ({
              data: [
                {
                  id: 'char-wait-1',
                  user_sub: 'sub-test-1',
                  name: '無名旅人',
                  is_active: true,
                  age: 20,
                  visibility_profile: {
                    race: '人類',
                    body_type: '勻稱',
                    appearance_notes: '一般長相',
                    visible_equipment: [],
                  },
                  identity_card: {
                    names: [],
                    origins: [],
                    titles: [],
                    skills: [],
                    passives: [],
                    items: [],
                    backstory: '',
                  },
                },
              ],
            }),
          }
        }
        return {
          ok: true,
          json: async () => ({ data: [], calendars: [] }),
        }
      }),
    )

    vi.useFakeTimers()
    try {
      const wrapper = mount(StoryStageView, {
        global: {
          stubs: {
            CharacterCardModal: true,
          },
        },
      })
      await flushPromises()
      vi.advanceTimersByTime(10)
      await flushPromises()

      const ws = MockWebSocket.instances[0]
      expect(ws).toBeTruthy()

      ws.emitServerEvent({
        type: 'scene.snapshot',
        room_id: 'tavern-1',
        character_id: 'char-wait-1',
        scene: {
          location: '港邊酒館',
          weather: '晴朗微風',
          time_of_day: '黃昏',
          atmosphere: '溫暖熱鬧',
        },
        npcs: [
          {
            id: 'npc-innkeeper',
            name: '老闆娘・艾琳',
            race: '人類',
            mobility: 'anchored',
            is_active: true,
            is_engaged: true,
          },
        ],
      })
      await nextTick()

      // Send a message
      const textarea = wrapper.find('#rpg-chat-input')
      await textarea.setValue('你好，老闆娘')
      await wrapper.find('form.composer').trigger('submit.prevent')
      await nextTick()

      // Waiting card is shown with zero technical jargon
      const waitingCard = wrapper.find('.turn-waiting-card')
      expect(waitingCard.exists()).toBe(true)
      expect(waitingCard.text()).toContain('星界書記執筆中')
      expect(waitingCard.text()).not.toMatch(/Ollama|VRAM|Redis/i)

      // Conflicting actions are disabled while turn is busy, while character switching remains unlocked (0ms multi-char)
      expect((wrapper.find('.btn-send').element as HTMLButtonElement).disabled).toBe(true)
      expect((wrapper.find('#character-select').element as HTMLSelectElement).disabled).toBe(false)
      expect(wrapper.find('.right-panel').exists()).toBe(false)
      await wrapper.find('.btn-scene-drawer').trigger('click')
      await nextTick()
      const directorBtns = wrapper.findAll('.scene-drawer .director-btn')
      expect(directorBtns.length).toBeGreaterThan(0)
      for (const btn of directorBtns) {
        expect((btn.element as HTMLButtonElement).disabled).toBe(true)
      }

      // NPC knowledge drawer is hidden from the player sidebar (BOB-30), while harmless browsing (character selector) stays unlocked
      expect(wrapper.find('.npc-knowledge-bar').exists()).toBe(false)
      expect(wrapper.find('.btn-knowledge-toggle').exists()).toBe(false)
      expect(wrapper.find('.npc-knowledge-drawer').exists()).toBe(false)

      // Backend reports waiting_gpu -> updates to calming archive copy
      ws.emitServerEvent({
        type: 'turn.status',
        room_id: 'tavern-1',
        turn_state: 'waiting_gpu',
      })
      await nextTick()
      expect(wrapper.find('.turn-waiting-card').text()).toContain('遠方書記正翻閱典籍')

      // message.stream.start hides the placeholder card while keeping turn locked until turn.status: idle
      ws.emitServerEvent({
        type: 'message.stream.start',
        room_id: 'tavern-1',
        message_id: 'msg-wait-1',
        sender_type: 'npc',
        sender_id: 'npc-innkeeper',
        sender_name: '港邊酒館老闆娘・艾琳',
      })
      await nextTick()
      expect(wrapper.find('.turn-waiting-card').exists()).toBe(false)
      expect((wrapper.find('.btn-send').element as HTMLButtonElement).disabled).toBe(true)

      ws.emitServerEvent({
        type: 'message.stream.end',
        room_id: 'tavern-1',
        message_id: 'msg-wait-1',
        sender_type: 'npc',
        sender_id: 'npc-innkeeper',
        sender_name: '港邊酒館老闆娘・艾琳',
        content: '歡迎光臨，先坐下歇會兒吧。',
      })
      ws.emitServerEvent({
        type: 'turn.status',
        room_id: 'tavern-1',
        turn_state: 'idle',
      })
      await nextTick()

      // Unlocked after idle
      expect((wrapper.findAll('.scene-drawer .director-btn')[0].element as HTMLButtonElement).disabled).toBe(false)

      // Verify 200s failsafe unlock when backend never emits idle
      await textarea.setValue('再來一杯麥酒')
      await wrapper.find('form.composer').trigger('submit.prevent')
      await nextTick()
      expect(wrapper.find('.turn-waiting-card').exists()).toBe(true)
      await wrapper.find('.btn-scene-drawer').trigger('click')
      await nextTick()
      expect((wrapper.findAll('.scene-drawer .director-btn')[0].element as HTMLButtonElement).disabled).toBe(true)

      vi.advanceTimersByTime(200_000)
      await nextTick()
      expect(wrapper.find('.turn-waiting-card').exists()).toBe(false)
      expect((wrapper.findAll('.scene-drawer .director-btn')[0].element as HTMLButtonElement).disabled).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('auto-loads 50 messages without engine jargon toolbar, supports cursor pagination, and switches multi-character tabs with zero reload, preserved draft, and background streaming unread badges', async () => {
    const makeChar = (id: string, name: string, year: number) => ({
      id,
      user_sub: 'sub-test-1',
      name,
      is_active: id === 'char-A',
      age: 22,
      starting_star_time: { year, month: 1, day: 1, hour: 8, minute: 0 },
      current_star_time: { year, month: 1, day: 1, hour: 8, minute: 0 },
      current_star_timestamp: 570240480,
      visibility_profile: {
        race: '人類',
        body_type: '勻稱',
        appearance_notes: '一般長相',
        visible_equipment: [],
      },
      identity_card: {
        names: [],
        origins: [{ value: '旅人', status: 'confirmed' }],
        titles: [],
        skills: [],
        passives: [],
        items: [],
        backstory: '',
      },
    })

    const chars = [
      makeChar('char-A', '亞瑟', 1100),
      makeChar('char-B', '艾莉絲', 1105),
      makeChar('char-C', '卡爾', 1110),
      makeChar('char-D', '露娜', 1115),
      makeChar('char-E', '雷恩', 1120),
      makeChar('char-F', '梅林', 1125),
      makeChar('char-G', '伊芙', 1130),
    ]

    const messageCalls: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/activate') && !url.includes('/npc-knowledge')) {
          return {
            ok: true,
            json: async () => ({
              data: chars,
              active_character_id: 'char-A',
            }),
          }
        }
        if (url.includes('/messages')) {
          messageCalls.push(url)
          if (url.includes('before_id=cursor-50')) {
            return {
              ok: true,
              json: async () => ({
                data: [
                  {
                    id: 'msg-old-1',
                    room_id: 'tavern-1',
                    sender_type: 'narrator',
                    sender_id: 'narrator',
                    sender_name: '場景旁白',
                    content: '更早以前的冒險序章。',
                    created_at: '2026-12-20T00:00:00Z',
                  },
                ],
                meta: { engine: 'go', cache_hit: false, next_cursor: null, has_more: false },
              }),
            }
          }
          if (url.includes('character_id=char-A')) {
            return {
              ok: true,
              json: async () => ({
                data: [
                  {
                    id: 'msg-a-1',
                    room_id: 'tavern-1',
                    sender_type: 'npc',
                    sender_id: 'npc-innkeeper',
                    sender_name: '老闆娘・艾琳',
                    content: '亞瑟線的最新紀事。',
                    created_at: '2026-12-22T01:00:00Z',
                  },
                ],
                meta: { engine: 'go', cache_hit: true, next_cursor: 'cursor-50', has_more: true },
              }),
            }
          }
          return {
            ok: true,
            json: async () => ({
              data: [],
              meta: { engine: 'laravel-swoole', cache_hit: false, next_cursor: null, has_more: false },
            }),
          }
        }
        return {
          ok: true,
          json: async () => ({ data: [], calendars: [] }),
        }
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()
    await new Promise((r) => setTimeout(r, 10))
    await flushPromises()

    const ws = MockWebSocket.instances[0]!
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-A',
      scene: {
        location: '港邊酒館',
        weather: '晴朗微風',
        time_of_day: '黃昏',
        atmosphere: '溫暖熱鬧',
      },
      npcs: [
        {
          id: 'npc-innkeeper',
          name: '老闆娘・艾琳',
          race: '人類',
          mobility: 'anchored',
          is_active: true,
          is_engaged: true,
        },
      ],
    })
    await nextTick()

    // 1. No engineering jargon toolbar in main UI; auto-loaded limit=50 for char-A
    expect(wrapper.find('.history-toolbar').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('熱點歷史引擎')
    expect(wrapper.text()).not.toContain('cache_hit')
    expect(wrapper.text()).not.toContain('Laravel Swoole')
    expect(messageCalls.some((u) => u.includes('limit=50') && u.includes('character_id=char-A'))).toBe(true)
    expect(wrapper.text()).toContain('亞瑟線的最新紀事。')

    // 2. Cursor pagination button loads older chronicle without clearing existing messages
    const olderBtn = wrapper.find('.btn-load-older')
    expect(olderBtn.exists()).toBe(true)
    await olderBtn.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('更早以前的冒險序章。')
    expect(wrapper.text()).toContain('亞瑟線的最新紀事。')

    // 3. Initial horizontal tab bar only shows opened character (char-A)
    expect(wrapper.findAll('.character-tab')).toHaveLength(1)

    // Write unsent draft for char-A, send a message so char-A starts busy turn, then switch to char-B via drawer
    const input = wrapper.find('#rpg-chat-input')
    await input.setValue('先和老闆娘點一杯熱麥酒')
    await wrapper.find('form.composer').trigger('submit.prevent')
    await input.setValue('這是尚未送出的草稿')
    await nextTick()

    await wrapper.find('.btn-character-drawer').trigger('click')
    await nextTick()
    const drawerItems = wrapper.findAll('.drawer-character-item')
    expect(drawerItems).toHaveLength(7)
    await drawerItems[1]!.trigger('click') // Switch to char-B
    await flushPromises()

    // char-B is now active with empty composer & unlocked send, while char-A tab shows streaming & draft indicator
    expect(wrapper.findAll('.character-tab')).toHaveLength(2)
    expect((wrapper.find('#rpg-chat-input').element as HTMLTextAreaElement).value).toBe('')
    expect(wrapper.findAll('.character-tab')[0]!.text()).toContain('述說中')
    expect(wrapper.findAll('.character-tab')[0]!.find('.tab-draft-badge').exists()).toBe(true)

    const msgCallsAfterB = messageCalls.filter((u) => u.includes('character_id=char-A')).length

    ws.emitServerEvent({
      type: 'message.stream.start',
      room_id: 'tavern-1',
      character_id: 'char-A',
      message_id: 'msg-a-bg-1',
      sender_type: 'npc',
      sender_id: 'npc-innkeeper',
      sender_name: '老闆娘・艾琳',
    })
    ws.emitServerEvent({
      type: 'message.stream.delta',
      room_id: 'tavern-1',
      character_id: 'char-A',
      message_id: 'msg-a-bg-1',
      chunk: '熱麥酒馬上送來！',
    })
    ws.emitServerEvent({
      type: 'message.stream.end',
      room_id: 'tavern-1',
      character_id: 'char-A',
      message_id: 'msg-a-bg-1',
      sender_type: 'npc',
      sender_id: 'npc-innkeeper',
      sender_name: '老闆娘・艾琳',
      content: '熱麥酒馬上送來！',
    })
    ws.emitServerEvent({
      type: 'turn.status',
      room_id: 'tavern-1',
      character_id: 'char-A',
      turn_state: 'idle',
    })
    await nextTick()

    // Unread badge appears on char-A tab
    expect(wrapper.findAll('.character-tab')[0]!.find('.tab-unread-badge').text()).toContain('1')

    // Switch back to char-A: 0ms switch, NO new history API call, draft restored, background message present, unread cleared
    await wrapper.findAll('.character-tab')[0]!.trigger('click')
    await flushPromises()
    expect(messageCalls.filter((u) => u.includes('character_id=char-A')).length).toBe(msgCallsAfterB)
    expect((wrapper.find('#rpg-chat-input').element as HTMLTextAreaElement).value).toBe('這是尚未送出的草稿')
    expect(wrapper.text()).toContain('熱麥酒馬上送來！')
    expect(wrapper.findAll('.character-tab')[0]!.find('.tab-unread-badge').exists()).toBe(false)

    // 4. Open remaining 5 characters -> mounted chat panes stay capped at 6 (LRU eviction) while tabs & drafts remain
    for (let idx = 2; idx < 7; idx++) {
      await wrapper.find('.btn-character-drawer').trigger('click')
      await nextTick()
      await wrapper.findAll('.drawer-character-item')[idx]!.trigger('click')
      await flushPromises()
    }
    expect(wrapper.findAll('.character-tab')).toHaveLength(7)
    expect(wrapper.findAll('.chat-feed')).toHaveLength(6)
  })

  it('hides NPC known-facts UI completely even when knowledge records exist, while keeping silent name disclosure logic', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/npc-knowledge')) {
          return {
            ok: true,
            json: async () => ({
              data: [
                {
                  id: 'k-secret-1',
                  npc_id: 'npc-innkeeper',
                  target_character_id: 'char-hidden',
                  fact_category: 'identity',
                  fact_content: '自稱名為「亞瑟」',
                  source_type: 'self_disclosed',
                  source_actor_name: '亞瑟',
                  learned_at: '2026-12-24T00:00:00Z',
                },
              ],
            }),
          }
        }
        if (url.includes('/v1/characters') && !url.includes('/activate')) {
          return {
            ok: true,
            json: async () => ({
              data: [
                {
                  id: 'char-hidden',
                  user_sub: 'sub-test-1',
                  name: '亞瑟',
                  age: 22,
                  is_active: true,
                  starting_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
                  current_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
                  current_star_timestamp: 570240480,
                  visibility_profile: {
                    race: '人類',
                    body_type: '中等',
                    gender: '男',
                    appearance_notes: '一般長相',
                    visible_equipment: [],
                  },
                  identity_card: {
                    names: [{ value: '亞瑟', status: 'confirmed' }],
                    origins: [{ value: '旅人', status: 'confirmed' }],
                    titles: [],
                    skills: [],
                    passives: [],
                    items: [],
                    backstory: '',
                  },
                },
              ],
              active_character_id: 'char-hidden',
            }),
          }
        }
        if (url.includes('/messages')) {
          return {
            ok: true,
            json: async () => ({
              data: [],
              meta: { engine: 'go', cache_hit: false, next_cursor: null, has_more: false },
            }),
          }
        }
        return { ok: true, json: async () => ({ data: [] }) }
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[0]
    expect(ws).toBeTruthy()
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-hidden',
      scene: {
        location: '港邊酒館',
        weather: '晴朗微風',
        time_of_day: '黃昏',
        atmosphere: '溫暖熱鬧',
      },
      npcs: [
        {
          id: 'npc-innkeeper',
          name: '老闆娘・艾琳',
          race: '人類',
          mobility: 'anchored',
          is_active: true,
          is_engaged: true,
        },
      ],
    })
    await nextTick()

    expect(wrapper.find('.npc-list').exists()).toBe(true)
    expect(wrapper.findAll('.npc-card').length).toBeGreaterThan(0)
    expect(wrapper.find('.npc-knowledge-bar').exists()).toBe(false)
    expect(wrapper.find('.npc-knowledge-drawer').exists()).toBe(false)
    expect(wrapper.find('.btn-knowledge-toggle').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('已知情報')
    expect(wrapper.text()).not.toContain('Known About You')

    // Silent background name disclosure still works on WS wire without any visible UI
    await wrapper.find('#rpg-chat-input').setValue('艾琳老闆娘，早安')
    await wrapper.find('form.composer').trigger('submit.prevent')
    await nextTick()
    const sentPayload = JSON.parse(ws.sent[ws.sent.length - 1]) as { sender_name?: string }
    expect(sentPayload.sender_name).toBe('亞瑟')
  })

  it('filters historical tags from left sidebar, shows latest 10 identity entries newest-first with +N hint, and preserves backstory (BOB-32)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/activate')) {
          return {
            ok: true,
            json: async () => ({
              data: [
                {
                  id: 'char-bob32',
                  user_sub: 'sub-test-1',
                  name: '維亞',
                  age: 17,
                  is_active: true,
                  starting_star_time: { year: 1101, month: 1, day: 1, hour: 8, minute: 0 },
                  current_star_time: { year: 1101, month: 1, day: 29, hour: 14, minute: 34 },
                  current_star_timestamp: 570804874,
                  visibility_profile: {
                    race: '人類',
                    body_type: '勻稱',
                    gender: '女性',
                    appearance_notes: '小麥色皮膚，背上背著一張弓與一把灣刀',
                    visible_equipment: [
                      { value: '弓', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 1, hour: 8, minute: 0 } },
                      { value: '弓、灣刀、小腰包', status: 'historical', recorded_star_time: { year: 1101, month: 1, day: 2, hour: 9, minute: 0 } },
                      { value: '坦露的胸膛', status: 'suspected', recorded_star_time: { year: 1101, month: 1, day: 5, hour: 10, minute: 0 } },
                    ],
                  },
                  identity_card: {
                    names: [
                      { value: '舊名一', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 1, hour: 8, minute: 0 } },
                      { value: '艾亞', status: 'historical', recorded_star_time: { year: 1101, month: 1, day: 25, hour: 10, minute: 0 } },
                    ],
                    origins: [
                      { value: '森林部族', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 2, hour: 8, minute: 0 } },
                      { value: '森林部族族長之女', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 3, hour: 8, minute: 0 } },
                    ],
                    titles: [
                      { value: '稱號甲', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 4, hour: 8, minute: 0 } },
                      { value: '過往稱號', status: 'historical', recorded_star_time: { year: 1101, month: 1, day: 28, hour: 8, minute: 0 } },
                      { value: '最新稱號', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 29, hour: 14, minute: 0 } },
                    ],
                    skills: [
                      { value: '技能一', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 5, hour: 8, minute: 0 } },
                      { value: '技能二', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 6, hour: 8, minute: 0 } },
                      { value: '最新森林遊擊', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 29, hour: 12, minute: 0 } },
                    ],
                    passives: [
                      { value: '特質一', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 7, hour: 8, minute: 0 } },
                      { value: '最新部族戰士', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 29, hour: 10, minute: 0 } },
                    ],
                    items: [
                      { value: '物件一', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 8, hour: 8, minute: 0 } },
                      { value: '物件二', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 9, hour: 8, minute: 0 } },
                      { value: '最新獸牙項鍊', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 29, hour: 9, minute: 0 } },
                    ],
                    backstory: '母親是森林部族的族長，曾經歷成年禮。',
                  },
                },
              ],
              active_character_id: 'char-bob32',
            }),
          }
        }
        if (url.includes('/messages')) {
          return {
            ok: true,
            json: async () => ({
              data: [],
              meta: { engine: 'go', cache_hit: false, next_cursor: null, has_more: false },
            }),
          }
        }
        return { ok: true, json: async () => ({ data: [] }) }
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    const cardEl = wrapper.find('.identity-preview-card')
    const zones = cardEl.findAll('.preview-zone')
    const publicZone = zones[0]!
    const identityZone = zones[2]!

    // 1. Public appearance hides historical items (`弓、灣刀、小腰包`), keeps confirmed & suspected
    expect(publicZone.text()).toContain('弓')
    expect(publicZone.text()).toContain('坦露的胸膛')
    expect(publicZone.text()).not.toContain('弓、灣刀、小腰包')
    expect(publicZone.findAll('.mini-tag.is-historical')).toHaveLength(0)

    // 2. Identity & history filters out historical entries, sorts newest-first, caps at 10, preserves +N & backstory
    const identityTags = identityZone.findAll('.mini-tag')
    expect(identityTags).toHaveLength(10)
    expect(identityZone.text()).not.toContain('艾亞')
    expect(identityZone.text()).not.toContain('過往稱號')
    expect(identityTags[0]!.text()).toContain('最新稱號')
    expect(identityTags[1]!.text()).toContain('最新森林遊擊')
    expect(identityTags[2]!.text()).toContain('最新部族戰士')
    expect(identityTags[3]!.text()).toContain('最新獸牙項鍊')
    // 13 active entries total -> 10 shown + "+3 項"
    expect(identityZone.find('.mini-more').text()).toContain('+3 項')
    // Oldest entries ("舊名一", "森林部族") were pushed out by the 10 newest entries
    expect(identityZone.text()).not.toContain('舊名一')
    // Backstory remains intact at the bottom
    expect(identityZone.find('.zone-backstory').text()).toContain('母親是森林部族的族長，曾經歷成年禮。')
  })

  it('never flashes tavern or tavern NPCs on initial load or tab switch for non-tavern characters (BOB-33)', async () => {
    const forestChar = makeTestCharacter('char-forest', '維亞', '森林部落帳篷')
    const mountainChar = makeTestCharacter('char-mountain', '卡爾', '北境雪原營地')

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
          return {
            ok: true,
            json: async () => ({
              data: [forestChar, mountainChar],
              active_character_id: 'char-forest',
            }),
          }
        }
        return {
          ok: true,
          json: async () => ({ data: [], calendars: [] }),
        }
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    // 1. Before scene.snapshot arrives: loading skeleton shown, zero tavern/NPC flash
    expect(wrapper.find('.scene-banner').text()).toContain('定位旅途所在中')
    expect(wrapper.find('.left-panel').text()).toContain('探查當前章節與旅途所在中')
    expect(wrapper.find('.left-panel').text()).toContain('探查周遭動靜中')
    expect(wrapper.text()).not.toContain('港邊酒館')
    expect(wrapper.text()).not.toContain('老闆娘・艾琳')
    expect(wrapper.text()).not.toContain('流浪劍士・雷恩')

    // 2. WebSocket URL includes active character_id
    const ws = MockWebSocket.instances[0]!
    expect(ws).toBeTruthy()
    expect(ws.url).toContain('character_id=char-forest')

    // 3. Backend sends scene.snapshot for 森林部落帳篷 with npcs omitted (0 NPCs)
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-forest',
      scene: {
        location: '森林部落帳篷',
        weather: '薄霧瀰漫',
        time_of_day: '清晨',
        atmosphere: '松木與營火微煙交織',
      },
    })
    await nextTick()

    expect(wrapper.find('.scene-banner').text()).toContain('森林部落帳篷')
    expect(wrapper.find('.left-panel').text()).toContain('在場 NPC（0）')
    expect(wrapper.find('.left-panel').text()).toContain('周遭暫無其他旅人或駐足者')
    expect(wrapper.text()).not.toContain('港邊酒館')
    expect(wrapper.text()).not.toContain('老闆娘・艾琳')
    expect(wrapper.text()).not.toContain('流浪劍士・雷恩')

    // 4. Switch to second character via drawer -> shows loading skeleton before scene.updated arrives
    await wrapper.find('.btn-character-drawer').trigger('click')
    await nextTick()
    await wrapper.findAll('.drawer-character-item')[1]!.trigger('click')
    await nextTick()

    expect(wrapper.find('.scene-banner').text()).toContain('定位旅途所在中')
    expect(wrapper.text()).not.toContain('港邊酒館')
    expect(wrapper.text()).not.toContain('老闆娘・艾琳')

    ws.emitServerEvent({
      type: 'scene.updated',
      room_id: 'tavern-1',
      character_id: 'char-mountain',
      scene: {
        location: '北境雪原營地',
        weather: '初雪飄落',
        time_of_day: '深夜',
        atmosphere: '寒風呼嘯',
      },
      npcs: [
        {
          id: 'npc-scout',
          name: '雪原斥候',
          race: '人類',
          mobility: 'anchored',
          is_active: true,
          is_engaged: true,
        },
      ],
    })
    await nextTick()

    expect(wrapper.find('.scene-banner').text()).toContain('北境雪原營地')
    expect(wrapper.find('.left-panel').text()).toContain('雪原斥候')
    expect(wrapper.text()).not.toContain('老闆娘・艾琳')
  })

  it('shows empty traveler stage and opens creation modal without connecting WS when account has 0 characters (BOB-33)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [], calendars: [] }),
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: {
            props: ['open', 'mode'],
            template: '<div data-test="card-modal-stub" :data-open="String(open)" :data-mode="mode"></div>',
          },
        },
      },
    })
    await flushPromises()

    expect(MockWebSocket.instances).toHaveLength(0)
    expect(wrapper.find('.empty-traveler-stage').exists()).toBe(true)
    expect(wrapper.find('.empty-traveler-stage').text()).toContain('尚未建立旅人身份卡')
    expect(wrapper.find('.btn-create-first-traveler').text()).toContain('建立旅人身份卡')
    expect(wrapper.find('[data-test="card-modal-stub"]').attributes('data-open')).toBe('true')
    expect(wrapper.find('[data-test="card-modal-stub"]').attributes('data-mode')).toBe('create')
    expect(wrapper.text()).not.toContain('港邊酒館')
    expect(wrapper.text()).not.toContain('老闆娘・艾琳')
    expect(wrapper.text()).not.toContain('流浪劍士・雷恩')
  })

  it('renders character parchment shimmer placeholder, upgrades on character.avatar.updated, enforces <= T causality, and opens unified 9:16 Lightbox (BOB-35)', async () => {
    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[0]!
    expect(wrapper.find('.identity-portrait-placeholder').exists()).toBe(true)

    const t1 = 570240480
    const tFuture = 570242000

    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-default-1',
      scene: {
        location: '港邊酒館',
        weather: '細雨綿綿',
        time_of_day: '清晨',
        atmosphere: '安靜',
        star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
        star_timestamp: t1,
      },
      npcs: [],
    })
    await nextTick()

    // Receive own character.avatar.updated at T1 -> shimmer upgrades to portrait
    ws.emitServerEvent({
      type: 'character.avatar.updated',
      room_id: 'tavern-1',
      actor_type: 'character',
      actor_id: 'char-default-1',
      character_id: 'char-default-1',
      effective_star_timestamp: t1,
      avatar_url: 'https://cdn.azurlane.uk/characters/char-default-1/cloak.png',
      avatar: {
        id: '01CHAV1',
        actor_type: 'character',
        actor_id: 'char-default-1',
        effective_star_timestamp: t1,
        image_url: 'https://cdn.azurlane.uk/characters/char-default-1/cloak.png',
        trigger_reason: 'initial_spawn',
      },
    })
    await nextTick()

    expect(wrapper.find('.identity-portrait-placeholder').exists()).toBe(false)
    expect(wrapper.find('img.identity-portrait-img').attributes('src')).toBe(
      'https://cdn.azurlane.uk/characters/char-default-1/cloak.png',
    )

    // Future character avatar (> T1) must be ignored
    ws.emitServerEvent({
      type: 'character.avatar.updated',
      room_id: 'tavern-1',
      actor_type: 'character',
      actor_id: 'char-default-1',
      character_id: 'char-default-1',
      effective_star_timestamp: tFuture,
      avatar_url: 'https://cdn.azurlane.uk/characters/char-default-1/future.png',
      avatar: {
        id: '01CHAVFUT',
        actor_type: 'character',
        actor_id: 'char-default-1',
        effective_star_timestamp: tFuture,
        image_url: 'https://cdn.azurlane.uk/characters/char-default-1/future.png',
        trigger_reason: 'equipment_changed',
      },
    })
    await nextTick()
    expect(wrapper.find('img.identity-portrait-img').attributes('src')).toBe(
      'https://cdn.azurlane.uk/characters/char-default-1/cloak.png',
    )

    // Own user message carries avatar and opens unified Lightbox on click
    ws.emitServerEvent({
      type: 'message.created',
      room_id: 'tavern-1',
      character_id: 'char-default-1',
      message_id: '01USERMSG1',
      sender_type: 'user',
      sender_id: 'sub-test-1',
      sender_name: '無名旅人',
      star_timestamp: t1,
      content: '推開酒館木門，拍落肩上雨水。',
      created_at: '2026-12-25T10:00:00Z',
    })
    await nextTick()

    const ownBubbleAvatar = wrapper.find('.msg-row.is-user img.msg-avatar')
    expect(ownBubbleAvatar.exists()).toBe(true)
    expect(ownBubbleAvatar.attributes('src')).toBe('https://cdn.azurlane.uk/characters/char-default-1/cloak.png')

    await wrapper.find('.identity-portrait-btn').trigger('click')
    await nextTick()
    expect(wrapper.find('.portrait-lightbox-backdrop').exists()).toBe(true)
    expect(wrapper.find('.portrait-lightbox-img').attributes('src')).toBe(
      'https://cdn.azurlane.uk/characters/char-default-1/cloak.png',
    )
    await wrapper.find('.portrait-lightbox-close').trigger('click')
    await nextTick()
    expect(wrapper.find('.portrait-lightbox-backdrop').exists()).toBe(false)
  })

  it('renders co-located travelers states, separates Lightbox click from knock gesture, and isolates peer circle bubbles (BOB-35)', async () => {
    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[0]!
    const t0 = 570240100
    const t1 = 570240480
    const tSync = 570240570

    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-default-1',
      scene: {
        location: '港邊酒館',
        weather: '細雨綿綿',
        time_of_day: '清晨',
        atmosphere: '安靜',
        star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
        star_timestamp: t1,
      },
      npcs: [],
    })
    await nextTick()

    ws.emitServerEvent({
      type: 'presence.updated',
      character_id: 'char-default-1',
      travelers: [
        {
          character_id: 'char-peer-solo',
          display_label: '銀紋斗篷的精靈',
          race: '精靈',
          appearance_summary: '銀紋斗篷、腰佩細劍',
          avatar_url: 'https://cdn.azurlane.uk/characters/char-peer-solo/cloak.png',
          avatars: [
            {
              id: '01P0',
              actor_type: 'character',
              actor_id: 'char-peer-solo',
              effective_star_timestamp: t0,
              image_url: 'https://cdn.azurlane.uk/characters/char-peer-solo/tunic.png',
              trigger_reason: 'initial_spawn',
            },
            {
              id: '01P1',
              actor_type: 'character',
              actor_id: 'char-peer-solo',
              effective_star_timestamp: t1,
              image_url: 'https://cdn.azurlane.uk/characters/char-peer-solo/cloak.png',
              trigger_reason: 'equipment_changed',
            },
            {
              id: '01PFUT',
              actor_type: 'character',
              actor_id: 'char-peer-solo',
              effective_star_timestamp: t1 + 5000,
              image_url: 'https://cdn.azurlane.uk/characters/char-peer-solo/future.png',
              trigger_reason: 'equipment_changed',
            },
          ],
          star_timestamp: t1,
          location: '港邊酒館',
          status: 'solo',
        },
        {
          character_id: 'char-peer-knock',
          display_label: '披著毛皮大衣的傭兵',
          race: '人類',
          appearance_summary: '毛皮大衣',
          avatar_url: 'https://cdn.azurlane.uk/characters/char-peer-knock/fur.png',
          star_timestamp: t1,
          location: '港邊酒館',
          status: 'knocking_you',
          invite_id: 'inv-knock-1',
        },
      ],
      pending_invites: [
        {
          id: 'inv-knock-1',
          room_id: 'tavern-1',
          world_id: 'world-orion',
          location: '港邊酒館',
          initiator_id: 'char-peer-knock',
          initiator_label: '披著毛皮大衣的傭兵',
          target_id: 'char-default-1',
          approver_ids: ['char-default-1'],
          approved_by: {},
          initiator_star_timestamp: t1,
          created_at: '2026-12-25T10:00:00Z',
        },
      ],
    })
    await nextTick()

    const cards = wrapper.findAll('.traveler-card')
    expect(cards).toHaveLength(2)
    expect(cards[0]!.text()).toContain('銀紋斗篷的精靈')
    expect(cards[1]!.find('.btn-traveler-action.is-accept').exists()).toBe(true)

    // Clicking zoom portrait opens Lightbox without firing circle.invite
    const sentBeforeZoom = ws.sent.length
    await cards[0]!.find('.traveler-avatar-btn').trigger('click')
    await nextTick()
    expect(ws.sent.length).toBe(sentBeforeZoom)
    expect(wrapper.find('.portrait-lightbox-backdrop').exists()).toBe(true)
    expect(wrapper.find('.portrait-lightbox-img').attributes('src')).toBe(
      'https://cdn.azurlane.uk/characters/char-peer-solo/cloak.png',
    )
    // Lightbox always renders a single <= T portrait with NO timeline selector strip (BOB-46)
    expect(wrapper.find('.portrait-lightbox-timeline').exists()).toBe(false)
    expect(wrapper.findAll('.portrait-timeline-thumb')).toHaveLength(0)
    await wrapper.find('.portrait-lightbox-close').trigger('click')

    // Clicking Knock button sends circle.invite
    await cards[0]!.find('.btn-traveler-action.is-knock').trigger('click')
    expect(ws.sent.some((msg) => msg.includes('"type":"circle.invite"') && msg.includes('char-peer-solo'))).toBe(true)

    // Clicking Accept sends circle.invite.accept
    await cards[1]!.find('.btn-traveler-action.is-accept').trigger('click')
    expect(ws.sent.some((msg) => msg.includes('"type":"circle.invite.accept"') && msg.includes('inv-knock-1'))).toBe(
      true,
    )

    // Active circle synced & peer message rendered left-aligned (NOT own user bubble even on same account!)
    ws.emitServerEvent({
      type: 'presence.updated',
      character_id: 'char-default-1',
      travelers: [
        {
          character_id: 'char-peer-solo',
          display_label: '銀紋斗篷的精靈',
          race: '精靈',
          appearance_summary: '銀紋斗篷',
          avatar_url: 'https://cdn.azurlane.uk/characters/char-peer-solo/cloak.png',
          star_timestamp: tSync,
          location: '港邊酒館',
          circle_id: 'circle-1',
          status: 'in_your_circle',
        },
      ],
      circle: {
        id: 'circle-1',
        room_id: 'tavern-1',
        world_id: 'world-orion',
        location: '港邊酒館',
        member_ids: ['char-default-1', 'char-peer-solo'],
        sync_star_timestamp: tSync,
        sync_star_time: { year: 1100, month: 1, day: 1, hour: 9, minute: 30 },
      },
      circle_members: [
        { character_id: 'char-default-1', display_label: '你' },
        {
          character_id: 'char-peer-solo',
          display_label: '銀紋斗篷的精靈',
          avatar_url: 'https://cdn.azurlane.uk/characters/char-peer-solo/cloak.png',
        },
      ],
    })
    await nextTick()

    expect(wrapper.find('.circle-status-banner.is-active').exists()).toBe(true)
    expect(wrapper.find('.circle-status-banner.is-active').text()).toContain('銀紋斗篷的精靈')

    ws.emitServerEvent({
      type: 'message.created',
      room_id: 'tavern-1',
      character_id: 'char-default-1',
      message_id: '01PEERMSG0',
      sender_type: 'user',
      sender_id: 'char:char-peer-solo',
      sender_name: '銀紋斗篷的精靈',
      sender_avatar_url: 'https://cdn.azurlane.uk/characters/char-peer-solo/tunic.png',
      star_timestamp: t0,
      content: '方才在鎮口見過一次。',
      created_at: '2026-12-25T09:50:00Z',
    })
    ws.emitServerEvent({
      type: 'message.created',
      room_id: 'tavern-1',
      character_id: 'char-default-1',
      message_id: '01PEERMSG1',
      sender_type: 'user',
      sender_id: 'char:char-peer-solo',
      sender_name: '銀紋斗篷的精靈',
      sender_avatar_url: 'https://cdn.azurlane.uk/characters/char-peer-solo/cloak.png',
      star_timestamp: tSync,
      content: '這張桌子還有人坐嗎？',
      created_at: '2026-12-25T10:01:00Z',
    })
    await nextTick()

    const peerRows = wrapper.findAll('.msg-row.is-peer-traveler')
    expect(peerRows).toHaveLength(2)
    expect(peerRows[0]!.find('img.msg-avatar').attributes('src')).toBe(
      'https://cdn.azurlane.uk/characters/char-peer-solo/tunic.png',
    )
    expect(peerRows[1]!.find('.peer-bubble').text()).toContain('這張桌子還有人坐嗎？')
    expect(peerRows[1]!.find('img.msg-avatar').attributes('src')).toBe(
      'https://cdn.azurlane.uk/characters/char-peer-solo/cloak.png',
    )

    // Clicking historical t0 peer bubble opens Lightbox showing <= T latest (cloak.png), no timeline selector (BOB-46)
    await peerRows[0]!.find('.msg-avatar-btn').trigger('click')
    await nextTick()
    expect(wrapper.find('.portrait-lightbox-backdrop').exists()).toBe(true)
    expect(wrapper.find('.portrait-lightbox-img').attributes('src')).toBe(
      'https://cdn.azurlane.uk/characters/char-peer-solo/cloak.png',
    )
    expect(wrapper.find('.portrait-lightbox-timeline').exists()).toBe(false)
    await wrapper.find('.portrait-lightbox-close').trigger('click')
    await nextTick()

    // Leave circle without consent gate
    await wrapper.find('.circle-status-banner .btn-traveler-action.is-leave').trigger('click')
    expect(ws.sent.some((msg) => msg.includes('"type":"circle.leave"') && msg.includes('char-default-1'))).toBe(true)
  })

  it('provides 2-column composite composer with @ mention <= T filtering, Writing Guide, /gm isolation, and seamless co-op NPC bubbles', async () => {
    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()
    const ws = MockWebSocket.instances[0]!
    await nextTick()

    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-default-1',
      scene: {
        world_id: 'world-orion',
        location: '港邊酒館',
        weather: '晴朗微風',
        time_of_day: '黃昏',
        atmosphere: '溫暖熱鬧',
        star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 30 },
        star_timestamp: 570240000,
      },
      npcs: [
        {
          id: 'npc-innkeeper',
          name: '老闆娘・艾琳',
          race: '人類',
          mobility: 'anchored',
          is_active: true,
        },
        {
          id: 'npc-knight',
          name: '流浪劍士・雷恩',
          race: '半精靈',
          mobility: 'anchored',
          is_active: false, // away at viewer StarTime
        },
      ],
      travelers: [
        {
          character_id: 'char-other-human',
          display_label: '灰袍精靈旅人',
          race: '精靈',
          star_timestamp: 570240000,
          location: '港邊酒館',
          status: 'solo',
        },
      ],
    })
    await nextTick()

    // 1. Two-column stage removes .right-panel; Scene Drawer holds all 13 weather controls
    expect(wrapper.find('.right-panel').exists()).toBe(false)
    await wrapper.find('.btn-scene-drawer').trigger('click')
    await nextTick()
    expect(wrapper.findAll('.scene-drawer .director-btn').length).toBeGreaterThanOrEqual(22)

    // 2. @ autocomplete shows only active <= T NPCs and excludes inactive NPCs & co-located human travelers
    const textarea = wrapper.find('#rpg-chat-input')
    await textarea.setValue('@')
    await nextTick()
    const autocompleteText = wrapper.find('.composer-autocomplete').text()
    expect(autocompleteText).toContain('老闆娘・艾琳')
    expect(autocompleteText).not.toContain('流浪劍士・雷恩')
    expect(autocompleteText).not.toContain('灰袍精靈旅人')

    // 3. Writing Guide (?) opens and fills multi-line example cleanly
    await wrapper.find('.btn-writing-guide').trigger('click')
    await nextTick()
    expect(wrapper.find('.writing-guide-panel').exists()).toBe(true)
    await wrapper.find('.btn-fill-example').trigger('click')
    await nextTick()
    expect((textarea.element as HTMLTextAreaElement).value).toContain('/narrator')

    // 4. Composite turn submission sends structured segments, hides /gm from feed, shows quiet receipt, and renders co-op NPC cleanly
    await textarea.setValue([
      '/narrator 炭火輕聲噼啪作響。',
      '@老闆娘・艾琳：夜裡風涼，我替你多添了塊炭。',
      '*我微笑致意*',
      '/gm 讓艾琳顯得有些疲憊',
    ].join('\n'))
    await nextTick()
    expect(wrapper.findAll('.composer-preview-strip .preview-badge')).toHaveLength(4)

    await wrapper.find('form.composer').trigger('submit.prevent')
    await nextTick()

    const sentUserMsg = ws.sent.find((raw) => raw.includes('"type":"user.message"') && raw.includes('"segments"'))
    expect(sentUserMsg).toBeTruthy()
    expect(sentUserMsg).toContain('"kind":"npc"')
    expect(sentUserMsg).toContain('"kind":"gm"')
    expect(wrapper.find('.gm-receipt-banner').exists()).toBe(true)
    expect(wrapper.find('.chat-feed').text()).not.toContain('讓艾琳顯得有些疲憊')
    // Co-op NPC appears as normal left NPC bubble without model/AI tags
    const npcRows = wrapper.findAll('.msg-row.is-npc')
    expect(npcRows.length).toBeGreaterThanOrEqual(1)
    expect(npcRows[0].text()).toContain('夜裡風涼，我替你多添了塊炭。')
    expect(npcRows[0].find('.msg-model-tag').exists()).toBe(false)
  })

  it('displays logged-in Google account in the top-right bar without binding an active character', async () => {
    const dragonChar = makeTestCharacter('char-dragon-1', '無名旅人', '港邊酒館')
    dragonChar.age = 70
    dragonChar.visibility_profile.race = '龍裔'

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
          return {
            ok: true,
            json: async () => ({ data: [dragonChar], active_character_id: 'char-dragon-1' }),
          }
        }
        return {
          ok: true,
          json: async () => ({ data: [], calendars: [] }),
        }
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    const headerAccount = wrapper.find('.adventurer-bar .user-meta')
    expect(headerAccount.exists()).toBe(true)
    expect(headerAccount.text()).toContain('測試旅人')
    expect(headerAccount.text()).toContain('test@example.com')
    expect(headerAccount.text()).not.toContain('無名旅人')
    expect(headerAccount.text()).not.toContain('龍裔')
    expect(headerAccount.text()).not.toContain('70 歲')
  })

  it('supports Alt+[/], Alt+Shift+1..9, and Alt+K keyboard character switching and protects busy tabs from close', async () => {
    const chars = [
      {
        id: 'char-1',
        user_sub: 'sub-test-1',
        name: '旅人一號',
        age: 21,
        is_active: true,
        starting_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
        current_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
        current_star_timestamp: 570240480,
        visibility_profile: { race: '人類', body_type: '中等', gender: '女', appearance_template: '一般長相', appearance_notes: '', visible_equipment: [] },
        identity_card: { names: [], origins: [], titles: [], skills: [], passives: [], items: [], backstory: '' },
      },
      {
        id: 'char-2',
        user_sub: 'sub-test-1',
        name: '旅人二號',
        age: 24,
        is_active: false,
        starting_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
        current_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
        current_star_timestamp: 570240480,
        visibility_profile: { race: '精靈', body_type: '纖細', gender: '男', appearance_template: '一般長相', appearance_notes: '', visible_equipment: [] },
        identity_card: { names: [], origins: [], titles: [], skills: [], passives: [], items: [], backstory: '' },
      },
      {
        id: 'char-3',
        user_sub: 'sub-test-1',
        name: '旅人三號',
        age: 30,
        is_active: false,
        starting_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
        current_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
        current_star_timestamp: 570240480,
        visibility_profile: { race: '矮人', body_type: '壯碩', gender: '男', appearance_template: '一般長相', appearance_notes: '', visible_equipment: [] },
        identity_card: { names: [], origins: [], titles: [], skills: [], passives: [], items: [], backstory: '' },
      },
    ]

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/activate')) {
          return { ok: true, json: async () => ({ data: chars }) }
        }
        if (url.includes('/activate')) {
          return { ok: true, json: async () => ({ ok: true }) }
        }
        if (url.includes('/messages')) {
          return { ok: true, json: async () => ({ data: [], has_more: false, next_cursor: null }) }
        }
        return { ok: true, json: async () => ({ data: [] }) }
      }),
    )

    const wrapper = mount(StoryStageView)
    await flushPromises()

    // Open char-2 via Alt+K quick search panel + ArrowDown + Enter
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', altKey: true }))
    await nextTick()
    expect(wrapper.find('.character-drawer-popover').exists()).toBe(true)

    const searchInput = wrapper.find('.drawer-search-input')
    await searchInput.setValue('旅人二號')
    await nextTick()
    await searchInput.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(wrapper.find('.character-drawer-popover').exists()).toBe(false)
    expect(wrapper.findAll('.character-tab')).toHaveLength(2)
    expect(wrapper.find('.character-tab.active').text()).toContain('旅人二號')

    // Open char-3 via Alt+K + ArrowDown
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', code: 'KeyK', altKey: true }))
    await nextTick()
    const searchInput2 = wrapper.find('.drawer-search-input')
    await searchInput2.trigger('keydown', { key: 'ArrowDown' })
    await searchInput2.trigger('keydown', { key: 'ArrowDown' })
    await searchInput2.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(wrapper.findAll('.character-tab')).toHaveLength(3)
    expect(wrapper.find('.character-tab.active').text()).toContain('旅人三號')

    // Number badges 1, 2, 3 are shown on open tabs
    const badges = wrapper.findAll('.tab-index-badge').map((b) => b.text())
    expect(badges).toEqual(['1', '2', '3'])

    // Alt+[ (with macOS Option key output '“') cycles backward to char-2
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '“', code: 'BracketLeft', altKey: true }))
    await flushPromises()
    expect(wrapper.find('.character-tab.active').text()).toContain('旅人二號')

    // Alt+] (with macOS Option key output '‘') cycles forward to char-3
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '‘', code: 'BracketRight', altKey: true }))
    await flushPromises()
    expect(wrapper.find('.character-tab.active').text()).toContain('旅人三號')

    // Alt+Shift+1 jumps directly to tab 1 (char-1) without altering perspective
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '!', code: 'Digit1', altKey: true, shiftKey: true }))
    await flushPromises()
    expect(wrapper.find('.character-tab.active').text()).toContain('旅人一號')

    // Emit scene.snapshot so char-1 composer is enabled
    const ws = MockWebSocket.instances[0]!
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-1',
      scene: { location: '港邊酒館', weather: '晴朗微風', time_of_day: '清晨', atmosphere: '平靜', star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 }, season: '冬' },
      npcs: [],
    })
    await nextTick()

    // Alt+2 (without Shift) inside textarea still switches composer perspective (Narrator), not tabs
    const textarea = wrapper.find('#rpg-chat-input')
    await textarea.trigger('keydown', { key: '2', code: 'Digit2', altKey: true })
    await nextTick()
    expect(wrapper.find('.perspective-pill.active').text()).toContain('故事旁白')
    expect(wrapper.find('.character-tab.active').text()).toContain('旅人一號')

    // Busy tab hides .tab-close-btn and ignores middle-click close
    await textarea.setValue('打招呼')
    await wrapper.find('form.composer').trigger('submit.prevent')
    await nextTick()
    expect(wrapper.findAll('.character-tab')[0]!.find('.tab-close-btn').exists()).toBe(false)
    await wrapper.findAll('.character-tab')[0]!.trigger('auxclick', { button: 1 })
    await nextTick()
    expect(wrapper.findAll('.character-tab')).toHaveLength(3)

    // Non-busy active tab (char-3) can be closed via middle-click or .tab-close-btn
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '3', code: 'Digit3', altKey: true, shiftKey: true }))
    await flushPromises()
    expect(wrapper.find('.character-tab.active').text()).toContain('旅人三號')
    expect(wrapper.findAll('.character-tab')[2]!.find('.tab-close-btn').exists()).toBe(true)
    await wrapper.findAll('.character-tab')[2]!.find('.tab-close-btn').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.character-tab')).toHaveLength(2)

    wrapper.unmount()
  })

  it('highlights the writing guide (?) button for newcomers and persists dismissing the reminder', async () => {
    const char = makeTestCharacter('char-guide-1', '無名旅人', '港邊酒館')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
          return { ok: true, json: async () => ({ data: [char], active_character_id: 'char-guide-1' }) }
        }
        return { ok: true, json: async () => ({ data: [], calendars: [] }) }
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: { stubs: { CharacterCardModal: true } },
    })
    await flushPromises()

    const guideBtn = wrapper.find('.btn-writing-guide')
    expect(guideBtn.exists()).toBe(true)
    expect(guideBtn.classes()).toContain('is-highlighted')

    // Opening the guide pauses the glow while reading, and closing without checking keeps the reminder
    await guideBtn.trigger('click')
    await nextTick()
    expect(wrapper.find('.writing-guide-panel').exists()).toBe(true)
    expect(guideBtn.classes()).not.toContain('is-highlighted')

    await guideBtn.trigger('click')
    await nextTick()
    expect(wrapper.find('.writing-guide-panel').exists()).toBe(false)
    expect(guideBtn.classes()).toContain('is-highlighted')

    // Re-open and check "Don't remind me again" -> persists and turns off highlight permanently
    await guideBtn.trigger('click')
    await nextTick()
    const checkbox = wrapper.find('#writing-guide-dismiss-checkbox')
    expect(checkbox.exists()).toBe(true)
    await checkbox.setValue(true)
    await nextTick()
    expect(localStorage.getItem('taleweaving_writing_guide_dismissed')).toBe('1')

    await guideBtn.trigger('click')
    await nextTick()
    expect(guideBtn.classes()).not.toContain('is-highlighted')
    wrapper.unmount()

    // Remounting preserves dismissed state from localStorage
    const wrapper2 = mount(StoryStageView, {
      global: { stubs: { CharacterCardModal: true } },
    })
    await flushPromises()
    expect(wrapper2.find('.btn-writing-guide').classes()).not.toContain('is-highlighted')

    // Unchecking restores the highlight
    await wrapper2.find('.btn-writing-guide').trigger('click')
    await nextTick()
    await wrapper2.find('#writing-guide-dismiss-checkbox').setValue(false)
    await nextTick()
    expect(localStorage.getItem('taleweaving_writing_guide_dismissed')).toBeNull()
    await wrapper2.find('.btn-writing-guide').trigger('click')
    await nextTick()
    expect(wrapper2.find('.btn-writing-guide').classes()).toContain('is-highlighted')
    wrapper2.unmount()
  })

  it('supports sidebar suspected tag quick popover to keep or delete misjudged entries (BOB-38)', async () => {
    const initialChar = {
      id: 'char-bob38-sidebar',
      user_sub: 'user-bob38',
      name: '維亞',
      age: 17,
      is_active: true,
      starting_star_time: { year: 1101, month: 1, day: 1, hour: 8, minute: 0 },
      current_star_time: { year: 1101, month: 1, day: 29, hour: 14, minute: 34 },
      current_star_timestamp: 570804874,
      visibility_profile: {
        race: '人類',
        body_type: '勻稱',
        gender: '女性',
        appearance_notes: '小麥色皮膚',
        visible_equipment: [
          { value: '弓', status: 'confirmed' },
        ],
      },
      identity_card: {
        names: [
          { value: '支亞', status: 'suspected', recorded_star_time: { year: 1101, month: 1, day: 29, hour: 14, minute: 30 } },
        ],
        origins: [
          { value: '森林部族', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 1, hour: 8, minute: 0 } },
        ],
        titles: [
          { value: '被強暴而沒有穿衣服', status: 'suspected', recorded_star_time: { year: 1101, month: 1, day: 29, hour: 14, minute: 34 } },
        ],
        skills: [],
        passives: [],
        items: [],
        backstory: '',
      },
      suspected_fields: {
        name: ['支亞'],
        titles: ['被強暴而沒有穿衣服'],
      },
    }

    let currentChar = structuredClone(initialChar)
    const resolveCalls: Array<{ section: string; value: string; action: string }> = []

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url.includes('/suspected-entries/resolve') && init?.method === 'POST') {
          const payload = JSON.parse(String(init.body)) as {
            section: string
            value: string
            action: 'keep' | 'delete'
          }
          resolveCalls.push(payload)
          if (payload.section === 'names' && payload.action === 'keep') {
            currentChar = {
              ...currentChar,
              identity_card: {
                ...currentChar.identity_card,
                names: [{ value: '支亞', status: 'confirmed', recorded_star_time: { year: 1101, month: 1, day: 29, hour: 14, minute: 30 } }],
              },
            }
          }
          if (payload.section === 'titles' && payload.action === 'delete') {
            currentChar = {
              ...currentChar,
              identity_card: {
                ...currentChar.identity_card,
                titles: currentChar.identity_card.titles.filter((t) => t.value !== payload.value),
              },
            }
          }
          if (payload.section === 'names' && payload.action === 'delete') {
            currentChar = {
              ...currentChar,
              identity_card: {
                ...currentChar.identity_card,
                names: currentChar.identity_card.names.filter((n) => n.value !== payload.value),
              },
            }
          }
          return { ok: true, json: async () => ({ data: currentChar }) }
        }
        if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
          return { ok: true, json: async () => ({ data: [currentChar], active_character_id: currentChar.id }) }
        }
        return { ok: true, json: async () => ({ data: [], calendars: [] }) }
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: { stubs: { CharacterCardModal: true } },
    })
    await flushPromises()

    expect(wrapper.find('.pending-suspected-badge').text()).toContain('待確認 2')
    const suspectedBtns = wrapper.findAll('.mini-tag.is-suspected.is-interactive')
    expect(suspectedBtns).toHaveLength(2)

    // Confirmed public visible_equipment ("弓") stays non-interactive
    const publicZone = wrapper.findAll('.identity-preview-card .preview-zone')[0]!
    expect(publicZone.findAll('.mini-tag.is-interactive')).toHaveLength(0)

    // 1. Click suspected name "支亞" -> opens quick popover -> keep
    const zhiyaBtn = suspectedBtns.find((b) => b.text().includes('支亞'))
    expect(zhiyaBtn).toBeTruthy()
    await zhiyaBtn!.trigger('click')
    expect(wrapper.find('.suspected-quick-popover').text()).toContain('支亞')
    await wrapper.find('.btn-quick-keep').trigger('click')
    await flushPromises()

    expect(resolveCalls[0]).toEqual({ section: 'names', value: '支亞', action: 'keep' })
    expect(wrapper.find('.pending-suspected-badge').text()).toContain('待確認 1')

    // 2. Click suspected misread title -> delete -> confirm inline
    const misreadBtn = wrapper.findAll('.mini-tag.is-suspected.is-interactive').find((b) => b.text().includes('被強暴而沒有穿衣服'))
    expect(misreadBtn).toBeTruthy()
    await misreadBtn!.trigger('click')
    await wrapper.find('.btn-quick-delete').trigger('click')
    await wrapper.find('.btn-quick-confirm-delete').trigger('click')
    await flushPromises()

    expect(resolveCalls[1]).toEqual({ section: 'titles', value: '被強暴而沒有穿衣服', action: 'delete' })
    expect(wrapper.find('.pending-suspected-badge').exists()).toBe(false)
    const privateTagsZone = wrapper.findAll('.identity-preview-card .preview-zone')[2]!.find('.mini-tags')
    expect(privateTagsZone.text()).not.toContain('被強暴而沒有穿衣服')
    expect(wrapper.find('.card-toast').text()).toContain('已永久移除誤判「被強暴而沒有穿衣服」')

    // 3. Click confirmed private note "支亞" -> opens quick popover without keep button -> delete -> confirm inline
    const confirmedZhiyaBtn = wrapper.findAll('.mini-tag.is-removable.is-interactive').find((b) => b.text().includes('支亞'))
    expect(confirmedZhiyaBtn).toBeTruthy()
    await confirmedZhiyaBtn!.trigger('click')
    expect(wrapper.find('.btn-quick-keep').exists()).toBe(false)
    expect(wrapper.find('.suspected-quick-hint').text()).toContain('私人身份筆記可刪除誤判')
    await wrapper.find('.btn-quick-delete').trigger('click')
    await wrapper.find('.btn-quick-confirm-delete').trigger('click')
    await flushPromises()

    expect(resolveCalls[2]).toEqual({ section: 'names', value: '支亞', action: 'delete' })
    expect(privateTagsZone.text()).not.toContain('支亞')
    wrapper.unmount()
  })

  it('prevents duplicate suspected API calls and displays loading indicator while request is in flight (BOB-38)', async () => {
    const initialChar = {
      id: 'char-bob38-inflight',
      user_sub: 'user-bob38',
      name: '維亞',
      age: 17,
      is_active: true,
      starting_star_time: { year: 1101, month: 1, day: 1, hour: 8, minute: 0 },
      current_star_time: { year: 1101, month: 1, day: 29, hour: 14, minute: 34 },
      current_star_timestamp: 570804874,
      visibility_profile: {
        race: '人類',
        body_type: '勻稱',
        gender: '女性',
        appearance_notes: '小麥色皮膚',
        visible_equipment: [],
      },
      identity_card: {
        names: [{ value: '支亞', status: 'suspected' }],
        origins: [],
        titles: [{ value: '誤判稱號', status: 'suspected' }],
        skills: [],
        passives: [],
        items: [],
        backstory: '',
      },
      suspected_fields: { name: ['支亞'], titles: ['誤判稱號'] },
    }

    let resolveApi!: (val: unknown) => void
    let resolveFetchCalls = 0
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url.includes('/suspected-entries/resolve') && init?.method === 'POST') {
          resolveFetchCalls += 1
          return new Promise((resolve) => {
            resolveApi = resolve
          })
        }
        if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: [initialChar], active_character_id: initialChar.id }),
          })
        }
        return Promise.resolve({ ok: true, json: async () => ({ data: [], calendars: [] }) })
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: { stubs: { CharacterCardModal: true } },
    })
    await flushPromises()

    const zhiyaBtn = wrapper.findAll('.mini-tag.is-suspected.is-interactive').find((b) => b.text().includes('支亞'))
    await zhiyaBtn!.trigger('click')
    await wrapper.find('.btn-quick-delete').trigger('click')

    // First click triggers in-flight request
    await wrapper.find('.btn-quick-confirm-delete').trigger('click')
    await nextTick()

    expect(resolveFetchCalls).toBe(1)
    const confirmBtn = wrapper.find('.btn-quick-confirm-delete')
    expect(confirmBtn.text()).toContain('刪除中')
    expect(confirmBtn.find('.suspected-quick-spinner').exists()).toBe(true)
    expect((confirmBtn.element as HTMLButtonElement).disabled).toBe(true)
    expect((wrapper.find('.btn-quick-cancel').element as HTMLButtonElement).disabled).toBe(true)

    // Second click while in-flight must NOT trigger another API call
    await confirmBtn.trigger('click')
    expect(resolveFetchCalls).toBe(1)

    resolveApi({
      ok: true,
      json: async () => ({
        data: {
          ...initialChar,
          identity_card: { ...initialChar.identity_card, names: [] },
        },
      }),
    })
    await flushPromises()
    expect(wrapper.find('.suspected-quick-popover').exists()).toBe(false)
    wrapper.unmount()
  })

  it('defaults Enter to newline and smartly inserts, replaces, or locks prefixes when switching perspective pills', async () => {
    const char = makeTestCharacter('char-smart-prefix', '維亞', '港邊酒館')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
          return { ok: true, json: async () => ({ data: [char], active_character_id: char.id }) }
        }
        return { ok: true, json: async () => ({ data: [], calendars: [] }) }
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: { stubs: { CharacterCardModal: true } },
    })
    await flushPromises()
    const ws = MockWebSocket.instances[0]!
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: char.id,
      scene: {
        location: '港邊酒館',
        weather: '晴朗微風',
        time_of_day: '黃昏',
        atmosphere: '溫暖',
        star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 30 },
        season: '冬',
      },
      npcs: [
        {
          id: 'npc-dog',
          name: '小白狗',
          race: '狗',
          mobility: 'transient',
          is_active: true,
          can_speak: true,
        },
      ],
    })
    await nextTick()

    // 1. Default mode is Enter: New Line (Cmd/Ctrl+Enter Send)
    expect(wrapper.find('.btn-enter-toggle').text()).toContain('Enter 換行')
    const textarea = wrapper.find('#rpg-chat-input')
    await textarea.setValue('先打第一句')
    await textarea.trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(ws.sent.filter((raw) => raw.includes('"type":"user.message"'))).toHaveLength(0)

    // 2. Switching perspective when dialogue exists locks the line and adds a newline + new prefix
    const pills = wrapper.findAll('.perspective-pill')
    const mePill = pills.find((p) => p.text().includes('主角'))!
    const narratorPill = pills.find((p) => p.text().includes('故事旁白'))!
    const dogPill = pills.find((p) => p.text().includes('小白狗'))!

    await dogPill.trigger('click')
    await nextTick()
    expect((textarea.element as HTMLTextAreaElement).value).toBe('/me 先打第一句\n@小白狗：')

    // 3. Typing dialogue for NPC then switching to Narrator locks NPC line and starts /narrator line
    await textarea.setValue('/me 先打第一句\n@小白狗：汪汪')
    await narratorPill.trigger('click')
    await nextTick()
    expect((textarea.element as HTMLTextAreaElement).value).toBe('/me 先打第一句\n@小白狗：汪汪\n/narrator ')

    // 4. Switching again when current line is prefix-only replaces only the prefix
    await dogPill.trigger('click')
    await nextTick()
    expect((textarea.element as HTMLTextAreaElement).value).toBe('/me 先打第一句\n@小白狗：汪汪\n@小白狗：')

    // 5. Prefix-only draft disables Send button
    await textarea.setValue('@小白狗：')
    await nextTick()
    expect((wrapper.find('.btn-send').element as HTMLButtonElement).disabled).toBe(true)

    // 6. Empty draft + clicking pill inserts prefix; full multi-line submits on Ctrl+Enter
    await textarea.setValue('')
    await mePill.trigger('click')
    await nextTick()
    expect((textarea.element as HTMLTextAreaElement).value).toBe('/me ')

    await textarea.setValue('/me 別叫\n@小白狗：汪汪')
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await nextTick()
    const sentMsgs = ws.sent.filter((raw) => raw.includes('"type":"user.message"'))
    expect(sentMsgs).toHaveLength(1)
    expect(sentMsgs[0]).toContain('"kind":"me"')
    expect(sentMsgs[0]).toContain('"kind":"npc"')

    wrapper.unmount()
  })

  it('shows non-speaking creature perspective pill with *action* placeholder guidance and wraps co-written action (BOB-42)', async () => {
    const char = makeTestCharacter('char-creature-pill', '旅人', '港邊酒館')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
          return { ok: true, json: async () => ({ data: [char], active_character_id: char.id }) }
        }
        return { ok: true, json: async () => ({ data: [], calendars: [] }) }
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: { stubs: { CharacterCardModal: true } },
    })
    await flushPromises()
    const ws = MockWebSocket.instances[0]!
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: char.id,
      scene: {
        location: '港邊酒館',
        weather: '晴朗微風',
        time_of_day: '黃昏',
        atmosphere: '溫暖',
        star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 30 },
        season: '冬',
      },
      npcs: [
        {
          id: 'npc-dog',
          name: '小白狗',
          canonical_name: 'White Puppy',
          translations: { en: 'White Puppy', 'zh-TW': '小白狗' },
          race: '狗',
          entity_kind: 'creature',
          can_speak: false,
          mobility: 'transient',
          is_active: true,
        },
      ],
    })
    await nextTick()

    const dogPill = wrapper.findAll('.perspective-pill').find((p) => p.text().includes('小白狗'))
    expect(dogPill).toBeDefined()
    expect(dogPill!.classes()).toContain('is-creature')
    expect(dogPill!.text()).toContain('*動作*')

    await dogPill!.trigger('click')
    await nextTick()
    const textarea = wrapper.find('#rpg-chat-input')
    expect(textarea.attributes('placeholder')).toContain('以 *動作* 描寫「小白狗」的外在舉動與聲音')

    await textarea.setValue('@小白狗：發出低沉而戒備的吠聲，尾巴向下縮')
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await nextTick()

    const sentMsgs = ws.sent.filter((raw) => raw.includes('"type":"user.message"'))
    expect(sentMsgs).toHaveLength(1)
    expect(sentMsgs[0]).toContain('*發出低沉而戒備的吠聲，尾巴向下縮*')

    wrapper.unmount()
  })

  it('scopes card update toast per character and auto-dismisses after 6s without pausing on switch (BOB-45)', async () => {
    vi.useFakeTimers()
    try {
      const viaChar = {
        ...makeTestCharacter('char-via', '維亞', '港邊酒館'),
        is_active: true,
        identity_card: {
          names: [],
          origins: [],
          titles: [{ value: '支亞', status: 'confirmed' as const }],
          skills: [],
          passives: [],
          items: [],
          backstory: '',
        },
      }
      const megChar = {
        ...makeTestCharacter('char-meg', 'meg', '港邊酒館'),
        is_active: false,
      }

      let currentVia = structuredClone(viaChar)
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input)
          if (url.includes('/suspected-entries/resolve') && init?.method === 'POST') {
            currentVia = {
              ...currentVia,
              identity_card: {
                ...currentVia.identity_card,
                titles: [],
              },
            }
            return { ok: true, json: async () => ({ data: currentVia }) }
          }
          if (url.includes('/v1/characters/char-meg/activate') && init?.method === 'POST') {
            return { ok: true, json: async () => ({ data: { ...megChar, is_active: true } }) }
          }
          if (url.includes('/v1/characters/char-via/activate') && init?.method === 'POST') {
            return { ok: true, json: async () => ({ data: { ...currentVia, is_active: true } }) }
          }
          if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
            return { ok: true, json: async () => ({ data: [currentVia, megChar], active_character_id: currentVia.id }) }
          }
          return { ok: true, json: async () => ({ data: [], calendars: [] }) }
        }),
      )

      const wrapper = mount(StoryStageView, {
        global: { stubs: { CharacterCardModal: true } },
      })
      await flushPromises()

      // Delete title "支亞" on 維亞
      const zhiyaBtn = wrapper.findAll('.mini-tag.is-removable.is-interactive').find((b) => b.text().includes('支亞'))
      expect(zhiyaBtn).toBeTruthy()
      await zhiyaBtn!.trigger('click')
      await wrapper.find('.btn-quick-delete').trigger('click')
      await wrapper.find('.btn-quick-confirm-delete').trigger('click')
      await flushPromises()

      expect(wrapper.find('.card-toast').exists()).toBe(true)
      expect(wrapper.find('.card-toast').text()).toContain('已永久移除誤判「支亞」')

      // Switch to meg -> toast must disappear immediately
      const charSelect = wrapper.find('#character-select')
      await charSelect.setValue('char-meg')
      await flushPromises()
      expect(wrapper.find('.card-toast').exists()).toBe(false)

      // Advance 3s while on meg -> timer keeps running in background; switching back to 維亞 still shows it
      vi.advanceTimersByTime(3000)
      await charSelect.setValue('char-via')
      await flushPromises()
      expect(wrapper.find('.card-toast').exists()).toBe(true)

      // Advance remaining 3s -> auto-dismisses at 6s total
      vi.advanceTimersByTime(3000)
      await nextTick()
      expect(wrapper.find('.card-toast').exists()).toBe(false)

      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not leak in-flight suspected resolve toast or error onto newly switched character (BOB-45)', async () => {
    vi.useFakeTimers()
    try {
      const viaChar = {
        ...makeTestCharacter('char-via-race', '維亞', '港邊酒館'),
        is_active: true,
        identity_card: {
          names: [],
          origins: [],
          titles: [{ value: '支亞', status: 'confirmed' as const }],
          skills: [],
          passives: [],
          items: [],
          backstory: '',
        },
      }
      const megChar = {
        ...makeTestCharacter('char-meg-race', 'meg', '港邊酒館'),
        is_active: false,
      }

      let resolvePost!: (val: unknown) => void
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input)
          if (url.includes('/suspected-entries/resolve') && init?.method === 'POST') {
            return new Promise((resolve) => {
              resolvePost = resolve
            })
          }
          if (url.includes('/v1/characters/char-meg-race/activate') && init?.method === 'POST') {
            return Promise.resolve({ ok: true, json: async () => ({ data: { ...megChar, is_active: true } }) })
          }
          if (url.includes('/v1/characters/char-via-race/activate') && init?.method === 'POST') {
            return Promise.resolve({ ok: true, json: async () => ({ data: { ...viaChar, is_active: true } }) })
          }
          if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
            return Promise.resolve({
              ok: true,
              json: async () => ({ data: [viaChar, megChar], active_character_id: viaChar.id }),
            })
          }
          return Promise.resolve({ ok: true, json: async () => ({ data: [], calendars: [] }) })
        }),
      )

      const wrapper = mount(StoryStageView, {
        global: { stubs: { CharacterCardModal: true } },
      })
      await flushPromises()

      const zhiyaBtn = wrapper.findAll('.mini-tag.is-removable.is-interactive').find((b) => b.text().includes('支亞'))
      await zhiyaBtn!.trigger('click')
      await wrapper.find('.btn-quick-delete').trigger('click')
      await wrapper.find('.btn-quick-confirm-delete').trigger('click')
      await nextTick()

      // Switch to meg while resolve request is still in-flight
      const charSelect = wrapper.find('#character-select')
      await charSelect.setValue('char-meg-race')
      await flushPromises()

      resolvePost({
        ok: true,
        json: async () => ({
          data: {
            ...viaChar,
            identity_card: { ...viaChar.identity_card, titles: [] },
          },
        }),
      })
      await flushPromises()

      // Toast must NOT appear on meg
      expect(wrapper.find('.card-toast').exists()).toBe(false)

      // Switching back to 維亞 within 6s reveals 維亞's own toast, then auto-clears after 6s
      await charSelect.setValue('char-via-race')
      await flushPromises()
      expect(wrapper.find('.card-toast').exists()).toBe(true)
      expect(wrapper.find('.card-toast').text()).toContain('已永久移除誤判「支亞」')

      vi.advanceTimersByTime(6000)
      await nextTick()
      expect(wrapper.find('.card-toast').exists()).toBe(false)

      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('renders 3-tier NPC sidebar with collapsed nearby search, engage pull-to-focus, and dimmed departed portrait inspection (BOB-47)', async () => {
    const viaChar = {
      ...makeTestCharacter('char-via-47', '維亞', '黑暗森林'),
      is_active: true,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: [viaChar], active_character_id: viaChar.id }),
          })
        }
        return Promise.resolve({ ok: true, json: async () => ({ data: [], calendars: [] }) })
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: { stubs: { CharacterCardModal: true } },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[MockWebSocket.instances.length - 1]!
    ws.emitServerEvent({
      type: 'scene.snapshot',
      character_id: viaChar.id,
      scene: {
        location: '黑暗森林',
        weather: '陰雲密佈',
        time_of_day: '下午',
        atmosphere: '靜謐',
        star_time: { year: 1101, month: 1, day: 30, hour: 15, minute: 0 },
        star_timestamp: 570241000,
      },
      npcs: [
        {
          id: 'npc-raha',
          name: '拉哈',
          canonical_name: 'Raha',
          race: '人類',
          mobility: 'companion',
          appearance_summary: '披著深色斗篷的護衛',
          is_active: true,
          is_engaged: true,
          scene_tier: 'focus',
        },
        {
          id: 'npc-nearby-woodsman',
          name: '沉默樵夫',
          canonical_name: 'Quiet Woodsman',
          race: '人類',
          mobility: 'transient',
          appearance_summary: '背著斧頭在林緣歇腳的樵夫',
          is_active: true,
          is_engaged: false,
          scene_tier: 'nearby',
        },
        {
          id: 'npc-departed-girl',
          name: '呼救女子',
          canonical_name: 'Girl Crying for Help',
          race: '人類',
          mobility: 'transient',
          appearance_summary: '衣衫微破的小女孩',
          avatar_url: 'https://cdn.azurlane.uk/npcs/npc-dyn-girl/initial.jpg',
          is_active: false,
          is_engaged: false,
          scene_tier: 'departed',
          departed_star_timestamp: 570241000,
        },
      ],
    })
    await flushPromises()

    // Present heading shows Focus + Nearby count (2, excluding departed)
    expect(wrapper.text()).toContain('🧙 在場 NPC（2）')
    // Nearby section is collapsed by default
    expect(wrapper.find('.nearby-search-input').exists()).toBe(false)
    const toggleBtn = wrapper.find('.nearby-toggle-btn')
    expect(toggleBtn.exists()).toBe(true)
    expect(toggleBtn.text()).toContain('同場其他人物（1）')

    // Dimmed departed card renders with 已離去 badge and Lightbox button, NOT in perspective pills
    const departedCard = wrapper.find('.npc-card.is-departed')
    expect(departedCard.exists()).toBe(true)
    expect(departedCard.text()).toContain('已離去')
    expect(wrapper.findAll('.perspective-pill').some((p) => p.text().includes('呼救女子'))).toBe(false)

    // Clicking departed avatar opens full-body Lightbox
    await departedCard.find('.npc-avatar-btn').trigger('click')
    await flushPromises()
    expect(wrapper.find('.portrait-lightbox-backdrop').exists()).toBe(true)
    await wrapper.find('.portrait-lightbox-close').trigger('click')
    await flushPromises()

    // Expanding nearby section and filtering by search finds Quiet Woodsman; clicking pulls to Focus and sends npc.engage
    await toggleBtn.trigger('click')
    await flushPromises()
    const searchInput = wrapper.find('.nearby-search-input')
    expect(searchInput.exists()).toBe(true)
    await searchInput.setValue('樵夫')
    await flushPromises()
    const nearbyCard = wrapper.find('.npc-card.is-nearby')
    expect(nearbyCard.exists()).toBe(true)
    await nearbyCard.trigger('click')
    await flushPromises()

    const sentEngage = ws.sent.some((raw) => {
      const parsed = JSON.parse(raw) as { type?: string; npc_id?: string }
      return parsed.type === 'npc.engage' && parsed.npc_id === 'npc-nearby-woodsman'
    })
    expect(sentEngage).toBe(true)
    expect(wrapper.find('.nearby-toggle-btn').exists()).toBe(false)
    expect(wrapper.findAll('.perspective-pill').some((p) => p.text().includes('沉默樵夫'))).toBe(true)

    wrapper.unmount()
  })

  it('stages destination on composer without auto-sending upon confirming on world atlas, then sends when user submits (BOB-37)', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/v1/worlds/world_medieval/map')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            data: {
              locations: [
                {
                  id: 'loc-harbor-tavern',
                  region_id: 'region-port',
                  name: '港邊酒館',
                  display_name: '港邊酒館',
                  map_icon: '🍺',
                  lifecycle_status: 'built',
                  center_x: 0,
                  center_y: 0,
                  center_z: 0,
                  min_x: -10,
                  max_x: 10,
                  min_y: -10,
                  max_y: 10,
                  min_z: 0,
                  max_z: 4,
                },
                {
                  id: 'loc-royal-magic-tower',
                  region_id: 'region-capital',
                  name: '王都魔法塔',
                  display_name: '王都魔法塔',
                  map_icon: '🗼',
                  lifecycle_status: 'built',
                  center_x: 45000,
                  center_y: 18000,
                  center_z: 0,
                  min_x: 44900,
                  max_x: 45100,
                  min_y: 17900,
                  max_y: 18100,
                  min_z: 0,
                  max_z: 80,
                },
              ],
            },
          }),
        })
      }
      if (url.includes('/travel-estimate')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            data: {
              target_location_id: 'loc-royal-magic-tower',
              target_location_name: '王都魔法塔',
              distance_meters: 48466,
              travel_mode: 'walk',
              estimated_minutes: 1200,
              estimated_duration_label: '約 20 小時',
              overnight_camps: 1,
              requires_confirmation: true,
            },
          }),
        })
      }
      if (url.includes('/v1/characters')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            data: [
              {
                id: 'char-map-traveler',
                user_sub: 'user-1',
                world_id: 'world_medieval',
                name: '旅人',
                is_active: true,
                visibility_profile: { race: '人類', body_type: '中等', gender: '女性', appearance_style: '一般長相' },
                identity_card: { names: [], origins: [], titles: [], skills: [], passives: [], items: [], visible_equipment: [], backstory: '' },
              },
            ],
            active_character_id: 'char-map-traveler',
          }),
        })
      }
      return Promise.resolve({ ok: true, json: async () => ({ data: [] }) })
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
          Teleport: true,
        },
      },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[MockWebSocket.instances.length - 1]!
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-map-traveler',
      scene: {
        location_id: 'loc-harbor-tavern',
        location: '港邊酒館',
        pos_x: 0,
        pos_y: 0,
        pos_z: 0,
        weather: '晴朗微風',
        time_of_day: '早上',
        atmosphere: '安靜',
        star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
      },
      npcs: [],
    })
    await flushPromises()

    await wrapper.find('.btn-mini-compass').trigger('click')
    await flushPromises()
    await wrapper.find('[data-zoom-action="fit"]').trigger('click')
    await wrapper.find('[data-cluster-key="45000:18000"]').trigger('click')
    await flushPromises()

    const sentBeforeConfirm = ws.sent.length
    await wrapper.find('.parchment-reckoning-card .parchment-btn-confirm').trigger('click')
    await flushPromises()

    // Must close map and stage location in composer WITHOUT auto-sending
    expect(wrapper.find('.parchment-map-backdrop').exists()).toBe(false)
    expect(ws.sent.length).toBe(sentBeforeConfirm)
    const stagedBar = wrapper.find('.composer-staged-bar')
    expect(stagedBar.exists()).toBe(true)
    expect(stagedBar.text()).toContain('王都魔法塔')
    expect(stagedBar.text()).toContain('約 20 小時')

    // User can attach narrative text and submit together (or submit empty to trigger scene.update)
    await wrapper.find('#rpg-chat-input').setValue('我動身前往王都魔法塔。')
    await wrapper.find('form.composer').trigger('submit')
    await flushPromises()

    const sentMsgs = ws.sent.map((raw) => JSON.parse(raw) as { type: string; content?: string; scene?: Record<string, unknown> })
    const userMsgs = sentMsgs.filter((msg) => msg.type === 'user.message')
    expect(userMsgs.length).toBe(1)
    expect(userMsgs[0]?.content).toBe('我動身前往王都魔法塔。')
    expect(userMsgs[0]?.scene?.location).toBe('王都魔法塔')
    expect(userMsgs[0]?.scene?.location_id).toBe('loc-royal-magic-tower')
    expect(userMsgs[0]?.scene?.star_time).toBeUndefined()
    expect(wrapper.find('.composer-staged-bar').exists()).toBe(false)
    wrapper.unmount()
  })

  it('updates sidebar NPC name and appearance summary on npc.identity.updated / npc.appearance.updated while keeping old messages unchanged (BOB-48)', async () => {
    const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/v1/characters')) {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                id: 'char-bob48-view',
                user_sub: 'user-1',
                world_id: 'world_medieval',
                name: '無名旅人',
                is_active: true,
                visibility_profile: { race: '人類', body_type: '勻稱', gender: '男性', appearance_notes: '一般長相', visible_equipment: [] },
                identity_card: { names: [], origins: [], titles: [], skills: [], passives: [], items: [], backstory: '' },
              },
            ],
            active_character_id: 'char-bob48-view',
          }),
        }
      }
      return { ok: true, json: async () => ({ data: [], calendars: [] }) }
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
          Teleport: true,
        },
      },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[MockWebSocket.instances.length - 1]!
    ws.emitServerEvent({
      type: 'scene.snapshot',
      room_id: 'tavern-1',
      character_id: 'char-bob48-view',
      scene: {
        location: '迷霧森林',
        weather: '薄霧瀰漫',
        time_of_day: '清晨',
        atmosphere: '靜謐',
        star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 20 },
        star_timestamp: 57024000820,
      },
      npcs: [
        {
          id: 'npc-dyn-anna-live',
          canonical_name: 'Woman Crying for Help',
          name: '呼救女子',
          translations: { en: 'Woman Crying for Help', 'zh-TW': '呼救女子' },
          race: '人類',
          appearance_summary: '年輕女性，膚色蒼白，全身赤裸，蜷縮在樹根旁。',
          is_active: true,
          is_engaged: true,
        },
      ],
    })
    await flushPromises()

    ws.emitServerEvent({
      type: 'message.created',
      room_id: 'tavern-1',
      character_id: 'char-bob48-view',
      message_id: '01JMSGOLDLIVE000000000001',
      sender_type: 'npc',
      sender_id: 'npc-dyn-anna-live',
      sender_name: '呼救女子',
      star_timestamp: 57024000800,
      content: '救命……',
      created_at: '2026-12-26T00:00:00Z',
    })
    await flushPromises()

    expect(wrapper.find('.npc-list').text()).toContain('呼救女子')
    expect(wrapper.find('.npc-list').text()).toContain('全身赤裸')

    ws.emitServerEvent({
      type: 'npc.identity.updated',
      room_id: 'tavern-1',
      npc_id: 'npc-dyn-anna-live',
      sender_id: 'npc-dyn-anna-live',
      sender_name: '安娜',
      canonical_name: 'Anna',
      translations: { en: 'Anna', 'zh-TW': '安娜' },
      aliases: ['呼救女子', 'Woman Crying for Help'],
      witness_character_ids: ['char-bob48-view'],
      effective_star_timestamp: 57024000810,
      name_timeline: [
        {
          effective_star_timestamp: 0,
          name: '呼救女子',
          canonical_name: 'Woman Crying for Help',
          translations: { en: 'Woman Crying for Help', 'zh-TW': '呼救女子' },
        },
        {
          effective_star_timestamp: 57024000810,
          name: '安娜',
          canonical_name: 'Anna',
          translations: { en: 'Anna', 'zh-TW': '安娜' },
        },
      ],
    })
    ws.emitServerEvent({
      type: 'npc.appearance.updated',
      room_id: 'tavern-1',
      npc_id: 'npc-dyn-anna-live',
      sender_id: 'npc-dyn-anna-live',
      appearance_summary: '年輕女性，膚色蒼白，已穿上借來的皮甲與斗篷。',
      appearance_translations: {
        en: 'Young pale-skinned woman wearing borrowed leather armor and a cloak.',
        'zh-TW': '年輕女性，膚色蒼白，已穿上借來的皮甲與斗篷。',
      },
      effective_star_timestamp: 57024000815,
    })
    await flushPromises()

    // Sidebar immediately updates to "安娜" and new appearance summary
    expect(wrapper.find('.npc-list').text()).toContain('安娜')
    expect(wrapper.find('.npc-list').text()).toContain('已穿上借來的皮甲與斗篷')
    expect(wrapper.find('.npc-list').text()).not.toContain('全身赤裸')
    // Historical message from T=800 keeps "呼救女子"
    expect(wrapper.find('.msg-row').text()).toContain('呼救女子')
    wrapper.unmount()
  })

  it('hides original toggle for native same-locale messages even after canonical English backfill (BOB-50)', async () => {
    localStorage.setItem('taleweaving_locale', 'zh-TW')
    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[0]
    expect(ws.url).toContain('locale=zh-TW')

    // Native zh-TW message with backfilled canonical_content must NOT show "檢視原文" toggle
    ws.emitServerEvent({
      type: 'message.created',
      room_id: 'tavern-1',
      message_id: 'msg-bob50-native-tw',
      sender_type: 'npc',
      sender_id: 'npc-innkeeper',
      sender_name: '老闆娘・艾琳',
      source_locale: 'zh-TW',
      locale: 'zh-TW',
      content: '海風帶着鹽味吹進門縫。',
      original_content: '海風帶着鹽味吹進門縫。',
      canonical_content: 'The sea breeze carried a tang of salt through the doorway.',
      is_translated: false,
      translation_pending: false,
    })
    await nextTick()

    expect(wrapper.text()).toContain('海風帶着鹽味吹進門縫。')
    expect(wrapper.findAll('.btn-toggle-original')).toHaveLength(0)

    // Cross-locale stream.end in ja while viewer is zh-TW sets translation_pending until translation.ready arrives
    ws.emitServerEvent({
      type: 'message.stream.end',
      room_id: 'tavern-1',
      message_id: 'msg-bob50-cross-ja',
      sender_type: 'user',
      sender_id: 'player-ja',
      sender_name: '無名旅人',
      source_locale: 'ja',
      locale: 'ja',
      content: '今夜の酒はよく冷えているな。',
      original_content: '今夜の酒はよく冷えているな。',
      canonical_content: '',
      is_translated: false,
      translation_pending: true,
    })
    await nextTick()
    expect(wrapper.findAll('.btn-toggle-original')).toHaveLength(0)

    ws.emitServerEvent({
      type: 'message.translation.ready',
      room_id: 'tavern-1',
      message_id: 'msg-bob50-cross-ja',
      locale: 'zh-TW',
      source_locale: 'ja',
      content: '今晚的酒冰得剛剛好呢。',
      original_content: '今夜の酒はよく冷えているな。',
      canonical_content: 'The ale is nicely chilled tonight.',
      is_translated: true,
    })
    await nextTick()

    expect(wrapper.text()).toContain('今晚的酒冰得剛剛好呢。')
    expect(wrapper.findAll('.btn-toggle-original')).toHaveLength(1)
    wrapper.unmount()
  })

  it('renders Option B errand companion card excluded from focus count and perspective pills with Lightbox support (BOB-54)', async () => {
    const ownerChar = {
      ...makeTestCharacter('char-owner-54', '艾爾', '港邊酒館'),
      is_active: true,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/npc-knowledge') && !url.includes('/activate')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ data: [ownerChar], active_character_id: ownerChar.id }),
          })
        }
        return Promise.resolve({ ok: true, json: async () => ({ data: [], calendars: [] }) })
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: { stubs: { CharacterCardModal: true } },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[MockWebSocket.instances.length - 1]!
    ws.emitServerEvent({
      type: 'scene.snapshot',
      character_id: ownerChar.id,
      scene: {
        location: '港邊酒館',
        weather: '晴朗微風',
        time_of_day: '正午',
        atmosphere: '安靜',
        star_time: { year: 1085, month: 1, day: 1, hour: 12, minute: 0 },
        star_timestamp: 570240000,
      },
      npcs: [
        {
          id: 'npc-innkeeper',
          name: '酒館掌櫃・瑪莎',
          canonical_name: 'Martha',
          race: '人類',
          mobility: 'anchored',
          appearance_summary: '擦拭吧台的女掌櫃',
          is_active: true,
          is_engaged: true,
          scene_tier: 'focus',
        },
        {
          id: 'npc-knight',
          name: '流浪劍士・雷恩',
          canonical_name: 'Raine',
          race: '半精靈',
          mobility: 'companion',
          appearance_summary: '正在替旅人跑腿修劍的劍士',
          avatar_url: 'https://cdn.azurlane.uk/npcs/npc-knight/0_initial.jpg',
          is_active: false,
          is_engaged: false,
          scene_tier: 'errand',
          errand: {
            status: 'traveling_to_errand',
            errand_location: '鐵匠鋪',
            errand_location_translations: { 'zh-TW': '鐵匠鋪', en: 'Iron Forge' },
            reunion_location: '港邊酒館',
            reunion_location_translations: { 'zh-TW': '港邊酒館', en: 'Harbor Tavern' },
          },
        },
      ],
    })
    await flushPromises()

    // Focus/Present heading counts only 1 present NPC (errand NPC excluded)
    expect(wrapper.text()).toContain('🧙 在場 NPC（1）')

    const errandCard = wrapper.find('.npc-card.is-errand')
    expect(errandCard.exists()).toBe(true)
    expect(errandCard.text()).toContain('辦事中')
    expect(errandCard.text()).toContain('正趕往鐵匠鋪')
    expect(wrapper.findAll('.perspective-pill').some((p) => p.text().includes('雷恩'))).toBe(false)

    // Clicking errand companion avatar opens full-body Lightbox
    await errandCard.find('.npc-avatar-btn').trigger('click')
    await flushPromises()
    expect(wrapper.find('.portrait-lightbox-backdrop').exists()).toBe(true)
    wrapper.unmount()
  })

  it('BOB-59 renders creation toolbar buttons with ? help and handles sequential NPC -> Scene prompt resolution', async () => {
    const ownerChar = {
      id: 'char-b59-ui',
      user_sub: 'user-b59',
      world_id: 'world_medieval',
      name: '亞瑟',
      is_active: true,
      race: '人類',
      appearance_template: 'ordinary',
      appearance_notes: '旅裝',
      birth_star_year: 1085,
      birth_star_timestamp: 570240000,
      starting_star_time: { year: 1085, month: 1, day: 1, hour: 12, minute: 0 },
      current_star_time: { year: 1085, month: 1, day: 1, hour: 12, minute: 0 },
      current_star_timestamp: 570240000,
      starting_location: '港邊酒館',
      visible_equipment: ['旅人斗篷'],
      identity_card: {
        names: [],
        origins: [],
        titles: [],
        skills: [],
        passives: [],
        items: [],
        backstory: '',
      },
    }

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: string) => {
        if (input.includes('/v1/characters') && !input.includes('knowledge') && !input.includes('activate')) {
          return { ok: true, json: async () => ({ data: [ownerChar], active_character_id: ownerChar.id }) }
        }
        if (input.includes('/v1/worlds/world_medieval') && !input.includes('locations') && !input.includes('map')) {
          return {
            ok: true,
            json: async () => ({
              data: { id: 'world_medieval', races: [{ key: 'human', label: '人類' }, { key: 'elf', label: '精靈' }] },
            }),
          }
        }
        return { ok: true, json: async () => ({ data: [], calendars: [] }) }
      }),
    )

    if (typeof HTMLDialogElement !== 'undefined') {
      HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute('open', '')
      })
      HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
        this.removeAttribute('open')
      })
    }
    const wrapper = mount(StoryStageView, {
      global: { stubs: { CharacterCardModal: true, NpcDetailModal: true, SceneDetailModal: true } },
    })
    await flushPromises()

    const ws = MockWebSocket.instances[MockWebSocket.instances.length - 1]!
    ws.emitServerEvent({
      type: 'scene.snapshot',
      character_id: ownerChar.id,
      scene: {
        world_id: 'world_medieval',
        location_id: 'loc-tavern',
        location: '港邊酒館',
        weather: '晴朗微風',
        time_of_day: '正午',
        atmosphere: '安靜',
        star_time: { year: 1085, month: 1, day: 1, hour: 12, minute: 0 },
        star_timestamp: 570240000,
      },
      npcs: [],
    })
    await flushPromises()

    // Both toolbar creation buttons & ? help buttons exist
    expect(wrapper.find('.btn-create-npc').exists()).toBe(true)
    expect(wrapper.find('.btn-create-scene').exists()).toBe(true)
    const helpButtons = wrapper.findAll('.btn-create-help')
    expect(helpButtons).toHaveLength(2)

    await helpButtons[0]!.trigger('click')
    expect(wrapper.find('.composer-help-popover').exists()).toBe(true)

    // Simulate backend creation.prompt_required (Step 1: NPC -> Step 2: Scene)
    ws.emitServerEvent({
      type: 'creation.prompt_required',
      character_id: ownerChar.id,
      creation_confirmation: {
        pending_id: 'cre-test-1',
        character_id: ownerChar.id,
        total_steps: 2,
        steps: ['npc', 'scene'],
        npc_drafts: [
          {
            draft_id: 'draft-npc-1',
            appearance_callout: '銀髮精靈',
            entity_kind: 'sentient',
            race: '精靈',
            gender: '女',
            known_by_player: false,
            join_focus: true,
            description: '披著斗篷的精靈少女',
          },
        ],
        scene_draft: {
          draft_id: 'draft-scene-1',
          location_name: '幽霧森林',
          scale_tier: 'macro_domain',
          macro_terrain: 'forest',
          move_immediately: true,
          from_explicit_move: false,
        },
      },
    })
    await flushPromises()

    // Step 1 shows NpcCreationModal open
    const dialogsBefore = wrapper.findAll('dialog.creation-dialog')
    expect(dialogsBefore[0]!.find('#npc-creation-title').exists()).toBe(true)
    expect(dialogsBefore[0]!.text()).toContain('第 1 / 2 步')

    // Confirm Step 1 NPC
    await dialogsBefore[0]!.find('form').trigger('submit.prevent')
    await flushPromises()

    // Step 2 switches to SceneCreationModal
    const dialogsStep2 = wrapper.findAll('dialog.creation-dialog')
    expect(dialogsStep2[1]!.find('#scene-creation-title').exists()).toBe(true)
    expect(dialogsStep2[1]!.text()).toContain('第 2 / 2 步')

    // Confirm Step 2 Scene -> sends WS creation.prompt.resolve
    await dialogsStep2[1]!.find('form').trigger('submit.prevent')
    await flushPromises()

    const sentPayloads = ws.sent.map((raw) => JSON.parse(raw) as { type: string; creation_resolution?: Record<string, unknown> })
    const resolvedMsg = sentPayloads.find((p) => p.type === 'creation.prompt.resolve')
    expect(resolvedMsg).toBeTruthy()
    expect(resolvedMsg!.creation_resolution).toMatchObject({
      pending_id: 'cre-test-1',
      npc_actions: [{ draft_id: 'draft-npc-1', action: 'create' }],
      scene_action: { draft_id: 'draft-scene-1', action: 'create' },
    })

    wrapper.unmount()
  })

  it('keeps NPC action beats rendered as compact action bars after history reload even if hotpath response only carries scene_snapshot.beat_type', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/v1/characters') && !url.includes('/activate') && !url.includes('/npc-knowledge')) {
          return {
            ok: true,
            json: async () => ({
              data: [
                {
                  id: 'char-reload-1',
                  user_sub: 'sub-test-1',
                  name: '無名旅人',
                  is_active: true,
                  age: 20,
                  starting_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
                  current_star_time: { year: 1100, month: 1, day: 3, hour: 6, minute: 35 },
                  current_star_timestamp: 570241000,
                  visibility_profile: {
                    race: '人類',
                    gender: '未指定',
                    body_type: '一般體型',
                    appearance_template: 'ordinary',
                    appearance_notes: '一般長相',
                    visible_equipment: [],
                  },
                  identity_card: {
                    names: [{ value: '無名旅人', status: 'confirmed' }],
                    origins: [],
                    titles: [],
                    skills: [],
                    passives: [],
                    items: [],
                    backstory: '',
                  },
                  card_history: [],
                },
              ],
              active_character_id: 'char-reload-1',
            }),
          }
        }
        if (url.includes('/messages')) {
          return {
            ok: true,
            json: async () => ({
              data: [
                {
                  id: '01RELOAD-DLG-1',
                  room_id: 'tavern-1',
                  sender_type: 'npc',
                  entry_type: 'dialogue',
                  beat_type: 'dialogue',
                  sender_id: 'npc-fishmonger',
                  sender_name: '港邊市集的女子',
                  character_id: 'char-reload-1',
                  content: '這條魚還算新鮮，你想要幾條？',
                  created_at: '2027-01-02T07:01:00Z',
                },
                {
                  id: '01RELOAD-ACT-1',
                  room_id: 'tavern-1',
                  sender_type: 'npc',
                  // Simulate legacy/cached response missing top-level entry_type/beat_type
                  sender_id: 'npc-fishmonger',
                  sender_name: '港邊市集的女子',
                  character_id: 'char-reload-1',
                  content: '將一尾銀鱈魚輕輕放在木板上，指尖劃過魚身。',
                  scene_snapshot: {
                    location: '港邊市集',
                    weather: '晴朗微風',
                    time_of_day: '早上',
                    atmosphere: '',
                    beat_type: 'action_only',
                  },
                  created_at: '2027-01-02T07:00:59Z',
                },
              ],
              meta: { engine: 'laravel-swoole', cache_hit: false, next_cursor: null, has_more: false },
            }),
          }
        }
        return {
          ok: true,
          json: async () => ({ data: [], calendars: [] }),
        }
      }),
    )

    const wrapper = mount(StoryStageView, {
      global: {
        stubs: {
          CharacterCardModal: true,
        },
      },
    })
    await flushPromises()
    await new Promise((r) => setTimeout(r, 10))
    await flushPromises()

    const actionBars = wrapper.findAll('.msg-action-bar.is-npc')
    expect(actionBars).toHaveLength(1)
    expect(actionBars[0]!.find('.action-actor-name').text()).toBe('港邊市集的女子')
    expect(actionBars[0]!.find('.action-bar-text').text()).toContain('將一尾銀鱈魚輕輕放在木板上')
    const npcDialogueBubbles = wrapper.findAll('.msg-row.is-npc .npc-bubble')
    expect(npcDialogueBubbles).toHaveLength(1)
    expect(npcDialogueBubbles[0]!.find('.bubble-body').text()).toContain('這條魚還算新鮮')

    wrapper.unmount()
  })
})
