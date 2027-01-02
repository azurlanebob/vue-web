import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { reactive } from 'vue'
import StorybookView from '@/views/StorybookView.vue'

const pushMock = vi.fn()
const mockRoute = reactive<{ params: Record<string, string> }>({ params: {} })
let activeWrapper: VueWrapper | null = null

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => ({ push: pushMock }),
}))

function createFakeJwt(sub: string, name: string): string {
  const encode = (obj: object) => {
    const json = JSON.stringify(obj)
    const bytes = new TextEncoder().encode(json)
    let bin = ''
    for (const b of bytes) bin += String.fromCharCode(b)
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
  }
  return `${encode({ alg: 'RS256' })}.${encode({ sub, name, email: `${sub}@example.com`, exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`
}

describe('StorybookView memoirs library, novel formatting, dual reading modes & owner-only rename', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    localStorage.setItem('taleweaving_locale', 'zh-TW')
    mockRoute.params = {}
    pushMock.mockReset()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    activeWrapper?.unmount()
    activeWrapper = null
    vi.restoreAllMocks()
  })

  it('allows unauthenticated guests to browse directory and read novel entries with zero chat bubbles or secrets', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/v1/storybooks?')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                entity_type: 'character',
                entity_id: 'char-1',
                world_id: 'world_medieval',
                name: '亞瑟・晨星',
                race: '人類',
                appearance_summary: '風塵僕僕的旅裝，神色平靜',
                chapter_count: 2,
                entry_count: 8,
                current_star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 30 },
              },
              {
                entity_type: 'npc',
                entity_id: 'npc-innkeeper',
                world_id: 'world_medieval',
                name: '老闆娘・艾琳',
                race: '人類',
                appearance_summary: '繫著亞麻圍裙、神色溫暖幹練的酒館女主人',
                avatar_url: 'https://cdn.azurlane.uk/npcs/npc-innkeeper/0_initial.jpg',
                chapter_count: 1,
                entry_count: 6,
              },
            ],
            meta: { world_id: 'world_medieval', locale: 'zh-TW', total: 2 },
          }),
          { status: 200 },
        )
      }
      if (url.includes('/v1/storybooks/npc/npc-innkeeper')) {
        return new Response(
          JSON.stringify({
            data: {
              profile: {
                entity_type: 'npc',
                entity_id: 'npc-innkeeper',
                world_id: 'world_medieval',
                name: '老闆娘・艾琳',
                race: '人類',
                appearance_summary: '繫著亞麻圍裙、神色溫暖幹練的酒館女主人',
                avatar_url: 'https://cdn.azurlane.uk/npcs/npc-innkeeper/0_initial.jpg',
                is_owner: false,
              },
              chapters: [
                {
                  id: 'past_notes',
                  world_id: 'world_medieval',
                  title: '往昔手記',
                  is_custom_title: false,
                  is_virtual_past_notes: true,
                  can_rename: false,
                  start_star_timestamp: 544369560,
                  end_star_timestamp: 544369560,
                  start_star_time: { year: 1050, month: 2, day: 5, hour: 10, minute: 0 },
                  entry_count: 1,
                },
                {
                  id: 'chap-1',
                  world_id: 'world_medieval',
                  title: '港邊酒館的雨夜',
                  is_custom_title: false,
                  is_virtual_past_notes: false,
                  can_rename: false,
                  start_star_timestamp: 570241110,
                  end_star_timestamp: 570241140,
                  start_star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 30 },
                  entry_count: 6,
                },
              ],
              entries: [
                {
                  id: 'm1',
                  chapter_id: 'chap-1',
                  entry_type: 'world_event',
                  participant_role: 'present',
                  sender_type: 'narrator',
                  sender_id: 'narrator',
                  sender_name: '場景旁白',
                  content: '港邊鐘塔敲響晚鐘，一場驟雨傾瀉在石板街道上。',
                  source_locale: 'en',
                  original_content: 'The harbor bell tolled as sudden rain swept the cobblestones.',
                  locale: 'zh-TW',
                  is_translated: true,
                  translation_pending: false,
                  star_timestamp: 570241110,
                  star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 30 },
                  created_at: '2026-12-22T10:00:00Z',
                },
                {
                  id: 'm2',
                  chapter_id: 'chap-1',
                  entry_type: 'narration',
                  participant_role: 'present',
                  sender_type: 'narrator',
                  sender_id: 'narrator',
                  sender_name: '場景旁白',
                  content: '酒館壁爐裡松木劈啪作響，暖光照亮了門扉。',
                  source_locale: 'en',
                  locale: 'zh-TW',
                  is_translated: false,
                  translation_pending: false,
                  star_timestamp: 570241112,
                  star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 32 },
                  created_at: '2026-12-22T10:01:00Z',
                },
                {
                  id: 'm3',
                  chapter_id: 'chap-1',
                  entry_type: 'action',
                  participant_role: 'speaker',
                  sender_type: 'npc',
                  sender_id: 'npc-innkeeper',
                  sender_name: '老闆娘・艾琳',
                  content: '*將熱湯端上橡木桌，輕輕擦拭雙手*',
                  source_locale: 'en',
                  locale: 'zh-TW',
                  is_translated: false,
                  translation_pending: false,
                  star_timestamp: 570241115,
                  star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 35 },
                  created_at: '2026-12-22T10:02:00Z',
                },
                {
                  id: 'm4',
                  chapter_id: 'chap-1',
                  entry_type: 'dialogue',
                  participant_role: 'speaker',
                  sender_type: 'npc',
                  sender_id: 'npc-innkeeper',
                  sender_name: '老闆娘・艾琳',
                  content: '外頭風雨大，先喝碗熱湯暖暖身子吧。',
                  source_locale: 'en',
                  original_content: 'Rough weather outside—have a bowl of hot soup first.',
                  locale: 'zh-TW',
                  is_translated: true,
                  translation_pending: false,
                  star_timestamp: 570241118,
                  star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 38 },
                  created_at: '2026-12-22T10:03:00Z',
                },
                {
                  id: 'm5',
                  chapter_id: 'chap-1',
                  entry_type: 'dialogue',
                  participant_role: 'present',
                  sender_type: 'user',
                  sender_id: 'char-1',
                  sender_name: '亞瑟・晨星',
                  content: '多謝老闆娘。',
                  source_locale: 'zh-TW',
                  locale: 'zh-TW',
                  is_translated: false,
                  translation_pending: false,
                  star_timestamp: 570241120,
                  star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 40 },
                  created_at: '2026-12-22T10:04:00Z',
                },
                {
                  id: 'm6',
                  chapter_id: 'chap-1',
                  entry_type: 'dialogue',
                  participant_role: 'speaker',
                  sender_type: 'npc',
                  sender_id: 'npc-innkeeper',
                  sender_name: '老闆娘・艾琳',
                  content: '慢慢享用，夜還長著呢。',
                  source_locale: 'en',
                  locale: 'zh-TW',
                  is_translated: false,
                  translation_pending: false,
                  star_timestamp: 570241125,
                  star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 45 },
                  created_at: '2026-12-22T10:05:00Z',
                },
              ],
              milestones: [
                {
                  id: 'ms-1',
                  kind: 'knowledge',
                  summary: '亞瑟・晨星自我介紹為來自北境的旅人',
                  target_character_name: '亞瑟・晨星',
                  star_timestamp: 570241120,
                  star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 40 },
                },
              ],
            },
            meta: {
              world_id: 'world_medieval',
              entity_type: 'npc',
              entity_id: 'npc-innkeeper',
              locale: 'zh-TW',
              has_more: false,
              next_cursor: null,
            },
          }),
          { status: 200 },
        )
      }
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    // 1. Mount Library Directory as Guest
    const wrapper = mount(StorybookView)
    activeWrapper = wrapper
    await flushPromises()

    expect(wrapper.find('.sb-main-title').text()).toBe('冒險回憶錄')
    expect(wrapper.find('.sb-observer-badge').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('觀察者')
    expect(wrapper.text()).toContain('亞瑟・晨星')
    expect(wrapper.text()).toContain('老闆娘・艾琳')
    expect(wrapper.text()).toContain('登入並扮演角色寫故事')

    // 2. Navigate to NPC reader & verify date-only formatting (no HH:MM)
    mockRoute.params = { entityType: 'npc', entityId: 'npc-innkeeper' }
    await flushPromises()

    expect(wrapper.find('.msg-bubble').exists()).toBe(false)
    expect(wrapper.find('.sb-parchment-scroll').exists()).toBe(true)
    expect(wrapper.text()).toContain('往昔手記')
    expect(wrapper.text()).toContain('港邊酒館的雨夜')
    expect(wrapper.text()).toContain('星歷 1100 年 1 月 1 日')
    expect(wrapper.text()).not.toContain('18:30')
    expect(wrapper.text()).not.toContain('18:40')
    expect(wrapper.text()).toContain('「外頭風雨大，先喝碗熱湯暖暖身子吧。」')
    expect(wrapper.text()).toContain('亞瑟・晨星')
    expect(wrapper.text()).not.toContain('internal_thought')
    expect(wrapper.text()).not.toContain('offset')
    expect(wrapper.find('.sb-rename-trigger').exists()).toBe(false)

    // 3. Toggle inline original text
    const origBtn = wrapper.find('.sb-inline-orig-btn')
    expect(origBtn.exists()).toBe(true)
    await origBtn.trigger('click')
    expect(wrapper.text()).toContain('The harbor bell tolled as sudden rain swept the cobblestones.')

    // 4. Switch to Realistic Bound Book page-turn mode (Page 1 = Front-Matter TOC, Page 2+ = Chapters, NO total page count)
    const bookBtn = wrapper.findAll('.sb-mode-btn')[1]
    await bookBtn!.trigger('click')
    expect(wrapper.find('.sb-book-spread').exists()).toBe(true)
    expect(wrapper.find('.sb-folio-toc-page').exists()).toBe(true)
    expect(wrapper.find('.sb-corner-page-left').text()).toBe('第 1 頁')
    expect(wrapper.find('.sb-corner-page-right').text()).toBe('第 2 頁')
    expect(wrapper.find('.sb-page-indicator').text()).toBe('第 1–2 頁')
    expect(wrapper.find('.sb-page-indicator').text()).not.toContain('共')

    // Click right page-turn curl to advance to page 3
    const rightCurl = wrapper.find('.sb-page-curl-right')
    expect(rightCurl.exists()).toBe(true)
    await rightCurl.trigger('click')
    expect(wrapper.find('.sb-corner-page-left').text()).toBe('第 3 頁')

    // Click left page-turn curl to return to page 1
    const leftCurl = wrapper.find('.sb-page-curl-left')
    expect(leftCurl.exists()).toBe(true)
    await leftCurl.trigger('click')
    expect(wrapper.find('.sb-corner-page-left').text()).toBe('第 1 頁')
  })

  it('shows chapter rename controls ONLY to authenticated character owner and persists via PATCH', async () => {
    const jwt = createFakeJwt('owner-sub-1', 'Arthur')
    sessionStorage.setItem(
      'azurlane_rpg_adventurer_session_v1',
      JSON.stringify({ sub: 'owner-sub-1', name: 'Arthur', email: 'a@example.com', picture: '', idToken: jwt }),
    )
    mockRoute.params = { entityType: 'character', entityId: 'char-owned' }

    const patchCalls: Array<{ url: string; body: string }> = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (init?.method === 'PATCH') {
        patchCalls.push({ url, body: String(init.body ?? '') })
        return new Response(
          JSON.stringify({
            data: {
              id: 'chap-owned-1',
              world_id: 'world_medieval',
              room_id: 'tavern-1',
              character_id: 'char-owned',
              title: '星光照耀的黎明',
              is_custom_title: true,
              is_virtual_past_notes: false,
              can_rename: true,
              start_star_timestamp: 570241110,
              end_star_timestamp: 570241125,
              entry_count: 3,
            },
          }),
          { status: 200 },
        )
      }
      return new Response(
        JSON.stringify({
          data: {
            profile: {
              entity_type: 'character',
              entity_id: 'char-owned',
              world_id: 'world_medieval',
              name: '亞瑟',
              race: '人類',
              appearance_summary: '一般長相',
              is_owner: true,
            },
            chapters: [
              {
                id: 'chap-owned-1',
                world_id: 'world_medieval',
                room_id: 'tavern-1',
                character_id: 'char-owned',
                title: '港邊酒館清晨',
                is_custom_title: false,
                is_virtual_past_notes: false,
                can_rename: true,
                start_star_timestamp: 570241110,
                end_star_timestamp: 570241125,
                entry_count: 3,
              },
            ],
            entries: [
              {
                id: 'e1',
                chapter_id: 'chap-owned-1',
                entry_type: 'narration',
                participant_role: 'present',
                sender_type: 'narrator',
                sender_id: 'narrator',
                content: '晨霧散去。',
                source_locale: 'en',
                locale: 'zh-TW',
                is_translated: false,
                translation_pending: false,
                star_timestamp: 570241110,
                created_at: '2026-12-22T10:00:00Z',
              },
            ],
            milestones: [],
          },
          meta: {
            world_id: 'world_medieval',
            entity_type: 'character',
            entity_id: 'char-owned',
            locale: 'zh-TW',
            has_more: false,
            next_cursor: null,
          },
        }),
        { status: 200 },
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    // Need fresh module state because useAuth loads sessionStorage at module import
    vi.resetModules()
    const { useAuth } = await import('@/composables/useAuth')
    useAuth().loginWithGoogleCredential(jwt)
    const { default: FreshStorybookView } = await import('@/views/StorybookView.vue')

    const wrapper = mount(FreshStorybookView)
    activeWrapper = wrapper
    await flushPromises()

    const renameTrigger = wrapper.find('.sb-rename-trigger')
    expect(renameTrigger.exists()).toBe(true)
    await renameTrigger.trigger('click')

    const input = wrapper.find('.sb-rename-input')
    await input.setValue('星光照耀的黎明')
    await wrapper.find('.sb-btn-save').trigger('click')
    await flushPromises()

    expect(patchCalls).toHaveLength(1)
    expect(patchCalls[0]!.url).toContain('/v1/storybooks/chapters/chap-owned-1')
    expect(wrapper.text()).toContain('星光照耀的黎明')

    const storyBtn = wrapper.find('.sb-story-btn')
    expect(storyBtn.exists()).toBe(true)
    expect(storyBtn.text()).toBe('繼續寫故事')
    await storyBtn.trigger('click')
    expect(pushMock).toHaveBeenCalledWith({ name: 'story' })
  })

  it('supports guest favorites, manual bookmarks, 4-tier sorting, direct TOC jump with auto-load, and post-login LWW sync', async () => {
    const syncPayloads: Array<Record<string, unknown>> = []
    let fetchCount = 0

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/v1/storybooks/sync') && init?.method === 'POST') {
        syncPayloads.push(JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>)
        return new Response(
          JSON.stringify({
            data: {
              reading_states: [],
              bookmarks: [],
            },
          }),
          { status: 200 },
        )
      }
      if (url.includes('/v1/storybooks?')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                entity_type: 'character',
                entity_id: 'char-plain',
                world_id: 'world_medieval',
                name: '普通旅人',
                race: '人類',
                appearance_summary: '一般長相',
                chapter_count: 1,
                entry_count: 2,
              },
              {
                entity_type: 'npc',
                entity_id: 'npc-bm',
                world_id: 'world_medieval',
                name: '酒館艾琳',
                race: '人類',
                appearance_summary: '老闆娘',
                chapter_count: 1,
                entry_count: 3,
              },
              {
                entity_type: 'npc',
                entity_id: 'npc-fav',
                world_id: 'world_medieval',
                name: '劍士雷恩',
                race: '半精靈',
                appearance_summary: '藍色旅袍',
                chapter_count: 2,
                entry_count: 6,
              },
            ],
            meta: { world_id: 'world_medieval', locale: 'zh-TW', total: 3 },
          }),
          { status: 200 },
        )
      }
      if (url.includes('/v1/storybooks/npc/npc-fav')) {
        fetchCount += 1
        if (url.includes('after_star_ts=')) {
          return new Response(
            JSON.stringify({
              data: {
                profile: { entity_type: 'npc', entity_id: 'npc-fav', world_id: 'world_medieval', name: '劍士雷恩', race: '半精靈', appearance_summary: '藍色旅袍' },
                chapters: [
                  { id: 'ch-1', world_id: 'world_medieval', title: '第一章', is_custom_title: false, is_virtual_past_notes: false, can_rename: false, start_star_timestamp: 570241110, end_star_timestamp: 570241110, entry_count: 1 },
                  { id: 'ch-2', world_id: 'world_medieval', title: '第二章', is_custom_title: false, is_virtual_past_notes: false, can_rename: false, start_star_timestamp: 570241200, end_star_timestamp: 570241200, entry_count: 1 },
                ],
                entries: [
                  {
                    id: 'm-ch2',
                    chapter_id: 'ch-2',
                    entry_type: 'narration',
                    participant_role: 'present',
                    sender_type: 'narrator',
                    sender_id: 'narrator',
                    content: '森林深處傳來號角聲。',
                    source_locale: 'zh-TW',
                    locale: 'zh-TW',
                    is_translated: false,
                    translation_pending: false,
                    star_timestamp: 570241200,
                    created_at: '2027-01-02T00:00:00Z',
                  },
                ],
                milestones: [],
              },
              meta: { world_id: 'world_medieval', entity_type: 'npc', entity_id: 'npc-fav', locale: 'zh-TW', has_more: false, next_cursor: null },
            }),
            { status: 200 },
          )
        }
        return new Response(
          JSON.stringify({
            data: {
              profile: { entity_type: 'npc', entity_id: 'npc-fav', world_id: 'world_medieval', name: '劍士雷恩', race: '半精靈', appearance_summary: '藍色旅袍' },
              chapters: [
                { id: 'ch-1', world_id: 'world_medieval', title: '第一章', is_custom_title: false, is_virtual_past_notes: false, can_rename: false, start_star_timestamp: 570241110, end_star_timestamp: 570241110, entry_count: 1 },
                { id: 'ch-2', world_id: 'world_medieval', title: '第二章', is_custom_title: false, is_virtual_past_notes: false, can_rename: false, start_star_timestamp: 570241200, end_star_timestamp: 570241200, entry_count: 1 },
              ],
              entries: [
                {
                  id: 'm-ch1',
                  chapter_id: 'ch-1',
                  entry_type: 'narration',
                  participant_role: 'present',
                  sender_type: 'narrator',
                  sender_id: 'narrator',
                  content: '港邊夜雨漸歇。',
                  source_locale: 'zh-TW',
                  locale: 'zh-TW',
                  is_translated: false,
                  translation_pending: false,
                  star_timestamp: 570241110,
                  created_at: '2027-01-02T00:00:00Z',
                },
              ],
              milestones: [],
            },
            meta: {
              world_id: 'world_medieval',
              entity_type: 'npc',
              entity_id: 'npc-fav',
              locale: 'zh-TW',
              has_more: true,
              next_cursor: { after_star_ts: 570241110, after_id: 'm-ch1' },
            },
          }),
          { status: 200 },
        )
      }
      return new Response('{}', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    // Pre-populate guest localStorage shelf with reading progress on char-plain & manual bookmark on npc-bm
    localStorage.setItem(
      'taleweaving_storybook_shelf_v1',
      JSON.stringify({
        states: {
          'world_medieval:character:char-plain': {
            entity_type: 'character',
            entity_id: 'char-plain',
            world_id: 'world_medieval',
            last_read_message_id: 'm-prog-1',
            progress_updated_at: 1000,
          },
        },
        bookmarks: {
          'world_medieval:npc:npc-bm:m-bm-1': {
            id: 'local:npc:npc-bm:m-bm-1',
            entity_type: 'npc',
            entity_id: 'npc-bm',
            world_id: 'world_medieval',
            message_id: 'm-bm-1',
            star_timestamp: 570241110,
            note: '重要線索',
            is_deleted: false,
            updated_at: 2000,
          },
        },
      }),
    )

    vi.resetModules()
    const { default: FreshStorybookView } = await import('@/views/StorybookView.vue')
    const wrapper = mount(FreshStorybookView)
    activeWrapper = wrapper
    await flushPromises()

    // Toggle favorite on 劍士雷恩 (npc-fav) -> should jump to Tier 1!
    const cardsBefore = wrapper.findAll('.sb-book-card')
    expect(cardsBefore[0]!.text()).toContain('酒館艾琳') // Tier 2 (manual bookmark)
    expect(cardsBefore[1]!.text()).toContain('普通旅人') // Tier 3 (auto progress)
    expect(cardsBefore[2]!.text()).toContain('劍士雷恩') // Tier 4 (other)

    const reynCardFavBtn = cardsBefore[2]!.find('.sb-card-fav-btn')
    await reynCardFavBtn.trigger('click')
    await flushPromises()

    const cardsAfter = wrapper.findAll('.sb-book-card')
    expect(cardsAfter[0]!.text()).toContain('劍士雷恩') // Tier 1 (favorite)
    expect(cardsAfter[1]!.text()).toContain('酒館艾琳') // Tier 2 (manual bookmark)
    expect(cardsAfter[2]!.text()).toContain('普通旅人') // Tier 3 (auto progress)

    // Filter to ★ 珍藏書冊 tab -> shows only 劍士雷恩
    const favTab = wrapper.findAll('.sb-tab')[1]!
    await favTab.trigger('click')
    expect(wrapper.findAll('.sb-book-card')).toHaveLength(1)
    expect(wrapper.find('.sb-book-card').text()).toContain('劍士雷恩')

    // Open npc-fav, switch to book mode, and click Chapter 2 in front-matter TOC -> auto-loads cursor batch & jumps!
    mockRoute.params = { entityType: 'npc', entityId: 'npc-fav' }
    await flushPromises()
    await wrapper.findAll('.sb-mode-btn')[1]!.trigger('click')
    await flushPromises()

    const tocBtns = wrapper.findAll('.sb-folio-toc-btn')
    expect(tocBtns.length).toBeGreaterThanOrEqual(2)
    await tocBtns[1]!.trigger('click')
    await flushPromises()

    expect(fetchCount).toBeGreaterThanOrEqual(2)
    expect(wrapper.text()).toContain('森林深處傳來號角聲。')

    // Add manual bookmark on the active page
    await wrapper.find('.sb-bm-action-btn').trigger('click')
    await wrapper.find('.sb-bm-note-input').setValue('號角響起')
    await wrapper.find('.sb-bm-popover .sb-btn-save').trigger('click')
    await flushPromises()

    expect(wrapper.find('.sb-bm-drawer-btn').text()).toContain('(1)')

    // When authenticated, syncGuestShelfIfNeeded pushes guest shelf to /v1/storybooks/sync and clears localStorage
    const jwt = createFakeJwt('sync-user-1', 'Reader')
    const { useAuth } = await import('@/composables/useAuth')
    useAuth().loginWithGoogleCredential(jwt)
    mockRoute.params = {}
    await flushPromises()

    expect(syncPayloads).toHaveLength(1)
    expect(localStorage.getItem('taleweaving_storybook_shelf_v1')).toBeNull()
  })
})
