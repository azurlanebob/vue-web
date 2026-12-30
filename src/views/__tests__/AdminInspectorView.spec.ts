import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import AdminInspectorView from '@/views/AdminInspectorView.vue'

const pushMock = vi.fn()
const replaceMock = vi.fn()
const mockRoute = reactive<{
  name: string
  params: Record<string, string>
  query: Record<string, string>
}>({
  name: 'admin-npcs',
  params: {},
  query: {},
})

vi.mock('vue-router', () => ({
  useRoute: () => mockRoute,
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
}))

const mockNpcDetail = {
  meta: {
    world_id: 'world_medieval',
    anchor: {
      mode: 'character',
      is_omniscient: false,
      world_id: 'world_medieval',
      as_of_character_id: 'char-meg',
      as_of_character: {
        id: 'char-meg',
        name: 'Meg',
        user_sub: 'sub-meg',
        starting_location: '港邊酒館',
        current_star_timestamp: 570243246,
        current_star_time: { year: 1100, month: 1, day: 3, hour: 6, minute: 6 },
        current_star_label: '星歷 1100 年 1 月 3 日 06:06',
        pos_x: 0,
        pos_y: 0,
        pos_z: 0,
      },
      as_of_star_timestamp: 570243246,
      as_of_star_time: { year: 1100, month: 1, day: 3, hour: 6, minute: 6 },
      as_of_star_label: '星歷 1100 年 1 月 3 日 06:06',
      sort_by: 'star_time',
    },
    eval_star_timestamp: 570243246,
    eval_star_label: '星歷 1100 年 1 月 3 日 06:06',
    available_characters: [
      {
        id: 'char-meg',
        name: 'Meg',
        user_sub: 'sub-meg',
        starting_location: '港邊酒館',
        current_star_timestamp: 570243246,
        current_star_time: { year: 1100, month: 1, day: 3, hour: 6, minute: 6 },
        current_star_label: '星歷 1100 年 1 月 3 日 06:06',
        pos_x: 0,
        pos_y: 0,
        pos_z: 0,
      },
    ],
    keyframes: [
      {
        id: 'kf-1',
        category: 'identity',
        event_type: 'named',
        label: '自報真名「馬拉」',
        summary: '目擊者 Meg',
        star_timestamp: 570243245,
        star_label: '星歷 1100 年 1 月 3 日 06:05',
        is_future: false,
      },
      {
        id: 'kf-2',
        category: 'training',
        event_type: 'actor_training',
        label: '未來鍛鍊',
        summary: 'Arthur 帶隊鍛鍊',
        star_timestamp: 570243610,
        star_label: '星歷 1100 年 1 月 3 日 12:10',
        is_future: true,
      },
    ],
  },
  snapshot: {
    identity: {
      id: 'npc-mara',
      world_id: 'world_medieval',
      entity_kind: 'sentient',
      can_speak: true,
      canonical_name: 'Woman at the Gate',
      base_name: '門邊女子',
      effective_name: '馬拉',
      effective_canonical_name: 'Mara',
      identity_isolated_reason: null,
      translations: { en: 'Mara', 'zh-TW': '馬拉' },
      aliases: ['門邊女子', '馬拉'],
      race: '人類',
      gender: '女性',
      body_type: '纖細',
      size_tier: 'medium',
      rpg_class: '旅人',
      mobility: 'companion',
      companion_tier: 'quest_companion',
      companion_purpose: 'escort',
      is_dynamic: true,
      spawned_room_id: 'tavern-1',
      home_location: '港邊酒館',
      avatar_url: null,
      visual_seed: 12345,
    },
    presence: {
      status: 'errand',
      location_id: 'loc-road',
      location_name: '港邊酒館門口',
      companion_character_id: 'char-meg',
      errand_progress: {
        phase: 'traveling_to_errand',
        progress_pct: 25,
        owner_character_id: 'char-meg',
        errand_type: 'repair',
        errand_location_id: 'loc-smithy',
        errand_location_name: '鐵匠鋪',
        reunion_location_id: 'loc-tavern',
        reunion_location_name: '港邊酒館',
        item_id: 'item-1',
        item_name: '紋章圓盾',
        entrusted_amount: 30,
        repair_cost: 20,
        currency_id: 'curr-copper',
        t_split: 570243240,
        t_split_label: '星歷 1100 年 1 月 3 日 06:00',
        t_arrive_errand: 570243250,
        t_arrive_label: '星歷 1100 年 1 月 3 日 06:10',
        t_leave_errand: 570243270,
        t_leave_label: '星歷 1100 年 1 月 3 日 06:30',
        t_reunion: 570243285,
        t_reunion_label: '星歷 1100 年 1 月 3 日 06:45',
        t_timeout: 570243465,
        t_timeout_label: '星歷 1100 年 1 月 3 日 09:45',
      },
    },
    lifespan: {
      age_at_spawn: 18,
      age_at_anchor: 18.0,
      age_at_anchor_years: 18,
      adult_age: 20,
      is_adult: false,
      growth_stage: 'growing',
      growth_progress_pct: 90,
      birth_star_timestamp: 560912046,
      birth_star_time: null,
      birth_star_label: '星歷 1082 年 1 月 3 日 06:06',
      natural_lifespan_years: 100,
      expected_death_star_timestamp: 612752046,
      expected_death_star_time: null,
      expected_death_star_label: '星歷 1182 年 1 月 3 日 06:06',
      death_star_timestamp: null,
      death_star_time: null,
      death_star_label: null,
      remaining_years: 82,
      lifespan_progress_pct: 18,
      mortality_status: 'alive',
      death_summary: null,
    },
    physical: {
      adult_height_cm: 165,
      adult_weight_kg: 54,
      effective_height_cm: 160,
      effective_weight_kg: 50,
      appearance_profile: {},
      mutable_appearance_at_anchor: null,
      mutable_appearance_history: [],
    },
    attributes: {
      has_explicit_base: true,
      stats: {
        strength: { base: 50, training_delta: 10, training_cap: 10, natural: 60, external_bonus: 0, effective: 60 },
        constitution: { base: 50, training_delta: 0, training_cap: 10, natural: 50, external_bonus: 0, effective: 50 },
        agility: { base: 60, training_delta: 0, training_cap: 12, natural: 60, external_bonus: 0, effective: 60 },
        magic: { base: 80, training_delta: 0, training_cap: 16, natural: 80, external_bonus: 0, effective: 80 },
      },
      active_external_labels: [],
      external_bonuses: [],
      training_records: [],
    },
    charm_profile: { base_allure: 68, base_presence: 45, base_threat: 30 },
    mobility_profile: {
      is_mountable: false,
      can_fly: false,
      base_speed_m_per_min: 80,
      sprint_multiplier: null,
      sprint_max_duration_minutes: null,
      sprint_cooldown_minutes: null,
      speed_variance_pct: null,
      active_cooldown_until_star_timestamp: null,
      active_cooldown_until_label: null,
      is_on_cooldown_at_anchor: false,
      cooldown_records: [],
    },
    personality: {
      courage: 55,
      suspicion: 60,
      proactivity: 70,
      altruism: 40,
      extroversion: 45,
      directness: 30,
      integrity: 50,
      has_integrity: true,
      surface_persona: '禮貌淡漠',
      anomalies: ['曾失散於北境港口'],
    },
    effective_personality_for_anchor: {
      affinity_mod: 14,
      courage: 55,
      suspicion: 46,
      proactivity: 70,
      altruism: 54,
      extroversion: 45,
      directness: 30,
      integrity: 64,
    },
    goals_and_persona: {
      persona_prompt: 'Secretly searching for her brother.',
      speaking_style: '克制謹慎',
      outward_demeanor: 'Wears a guarded smile.',
      inner_motivation: 'Find the silver pendant.',
      life_goal: 'Reunite with family.',
      current_activity: 'Walking to smithy',
      activity_state: 'carrying buckler',
      base_short_term_goal: 'Fix cracked buckler',
      effective_short_term_goal: 'Fix cracked buckler',
      appearance_summary_base: '披著舊斗篷的女子',
      effective_appearance_summary: '披著舊斗篷的女子',
      appearance_seed_prompt: 'realistic medieval photograph',
      initial_attire_en: 'worn linen cloak',
    },
    identity_records: [],
    appearance_records: [],
    avatars: [],
    relationships: {
      character_relationships: [
        {
          id: 'rel-1',
          target_type: 'character',
          target_id: 'char-meg',
          target_name: 'Meg',
          acquaintance_status: 'friendly',
          affinity: 60,
          trust: 50,
          effective_personality: {
            affinity_mod: 14,
            courage: 55,
            suspicion: 46,
            proactivity: 70,
            altruism: 54,
            extroversion: 45,
            directness: 30,
            integrity: 64,
          },
          evaluation_summary: 'Kind traveler.',
          impression_tags: ['generous'],
          active_agenda: 'Deliver repaired shield',
          pending_hook: 'Ask about ship',
          pending_debt: 0,
          pending_debt_currency_id: null,
          recent_thoughts: ['She reminds me of home.'],
          last_interaction_star_timestamp: 570243246,
          last_interaction_star_label: '星歷 1100 年 1 月 3 日 06:06',
          is_future: false,
        },
      ],
      npc_relationships: [],
    },
    knowledge: {
      grouped_by_character: [],
      items: [],
    },
    dialogues_and_memories: {
      characters_interacted: [{ character_id: 'char-meg', character_name: 'Meg' }],
      dialogues: [],
      memory_summaries: [],
    },
    assets_and_trajectory: {
      wallets: [],
      current_inventories: [],
      historical_items: [
        {
          inventory_id: 'item-1',
          item_name: '紋章圓盾',
          category: 'armor',
          current_owner: { owner_type: 'character', owner_id: 'char-meg', label: 'Meg' },
          current_status: 'maintained',
          condition_score: 95,
          currently_held_by_npc: false,
          has_active_events_at_anchor: true,
          only_future_events: false,
          events: [
            {
              state_id: 'st-item-1',
              inventory_id: 'item-1',
              item_name: '紋章圓盾',
              status: 'acquired',
              summary: '馬拉曾持有圓盾',
              from_owner: null,
              to_owner: { owner_type: 'npc', owner_id: 'npc-mara', label: '馬拉' },
              effective_star_timestamp: 570240480,
              effective_star_label: '星歷 1100 年 1 月 1 日 08:00',
              created_at: '2026-12-30T00:00:00Z',
              is_future: false,
              references_this_npc: true,
            },
          ],
        },
      ],
      spatial_trajectory: [],
    },
  },
  timeline_events: [
    {
      id: 'ev-past',
      category: 'identity',
      event_type: 'named',
      title: '自報真名「馬拉」',
      summary: '目擊者：Meg',
      status: 'named',
      star_timestamp: 570243245,
      star_time: { year: 1100, month: 1, day: 3, hour: 6, minute: 5 },
      star_label: '星歷 1100 年 1 月 3 日 06:05',
      created_at: '2026-12-30T00:05:00Z',
      causal_character_id: 'char-meg',
      causal_character_name: 'Meg',
      is_future: false,
      causal_badge: 'ACTIVE_AT_T',
      payload: {},
    },
    {
      id: 'ev-future',
      category: 'training',
      event_type: 'actor_training',
      title: '未來步法鍛鍊',
      summary: 'Arthur 帶隊鍛鍊（對 06:06 的 Meg 隔離）',
      status: 'active',
      star_timestamp: 570243610,
      star_time: { year: 1100, month: 1, day: 3, hour: 12, minute: 10 },
      star_label: '星歷 1100 年 1 月 3 日 12:10',
      created_at: '2026-12-30T00:10:00Z',
      causal_character_id: 'char-arthur',
      causal_character_name: 'Arthur',
      is_future: true,
      causal_badge: 'FUTURE_ISOLATED',
      payload: {},
    },
  ],
}

describe('AdminInspectorView Time-Slice Console', () => {
  beforeEach(() => {
    mockRoute.name = 'admin-npc-detail'
    mockRoute.params = { npcId: 'npc-mara' }
    mockRoute.query = { as_of_character_id: 'char-meg' }
    pushMock.mockReset()
    replaceMock.mockReset()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders 403 Forbidden state when admin API rejects unauthorized user', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ code: 'ADMIN_FORBIDDEN' }), { status: 403 })),
    )

    const wrapper = mount(AdminInspectorView)
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-forbidden"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('403 Forbidden')
  })

  it('renders time-slice snapshot, 7D personality, private thoughts, errand ruler, item provenance & dual-color ledger', async () => {
    const writeTextMock = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    })

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/v1/admin/inspector/npcs/npc-mara')) {
        return new Response(JSON.stringify(mockNpcDetail), { status: 200 })
      }
      if (url.includes('/v1/admin/inspector/items/item-1')) {
        return new Response(
          JSON.stringify({
            meta: { world_id: 'world_medieval', as_of_star_timestamp: 570243246, sort_by: 'star_time' },
            item: {
              id: 'item-1',
              world_id: 'world_medieval',
              template_id: null,
              template_code: null,
              canonical_name: 'Crested Buckler',
              original_name: '紋章圓盾',
              custom_name: null,
              category: 'armor',
              rarity_tier: 'common',
              base_value: 20,
              quantity: 1,
              item_status: 'maintained',
              condition_score: 95,
              is_trackable: true,
              owner: { owner_type: 'character', owner_id: 'char-meg', label: 'Meg' },
              placement_state: null,
              placement_note: null,
              acquired_star_timestamp: 570240480,
              acquired_star_label: '星歷 1100 年 1 月 1 日 08:00',
              terminated_star_timestamp: null,
            },
            provenance: [],
          }),
          { status: 200 },
        )
      }
      return new Response(
        JSON.stringify({
          meta: {
            world_id: 'world_medieval',
            anchor: mockNpcDetail.meta.anchor,
            characters: mockNpcDetail.meta.available_characters,
            worlds: [{ id: 'world_medieval', name: 'Taleweaving' }],
            counts: { total: 2, sentient: 1, creature: 1, present: 0, errand: 1, departed: 0, dead: 0 },
          },
          data: [
            {
              id: 'npc-mara',
              world_id: 'world_medieval',
              canonical_name: 'Woman at the Gate',
              base_name: '門邊女子',
              effective_name: '馬拉',
              effective_canonical_name: 'Mara',
              identity_isolated_reason: null,
              translations: {},
              aliases: ['馬拉'],
              entity_kind: 'sentient',
              can_speak: true,
              race: '人類',
              gender: '女性',
              body_type: '纖細',
              size_tier: 'medium',
              rpg_class: '旅人',
              mobility: 'companion',
              companion_tier: 'quest_companion',
              companion_purpose: 'escort',
              is_dynamic: true,
              home_location: '港邊酒館',
              effective_location_id: 'loc-road',
              effective_location_name: '港邊酒館門口',
              presence_status: 'errand',
              filter_status: 'errand',
              errand_projection: mockNpcDetail.snapshot.presence.errand_progress,
              lifespan: mockNpcDetail.snapshot.lifespan,
              avatar_url: null,
              visual_seed: 12345,
              appearance_summary: '披著舊斗篷的女子',
              personality_profile: mockNpcDetail.snapshot.personality,
              charm_profile: mockNpcDetail.snapshot.charm_profile,
              mobility_profile: null,
              current_activity: 'Walking to smithy',
              activity_state: 'carrying buckler',
              life_goal: 'Reunite with family.',
              short_term_goal: 'Fix cracked buckler',
              counts: { relationships: 1, knowledge: 0, wallets: 0, held_items: 0, messages: 0 },
              created_at: '2026-12-30T00:00:00Z',
              updated_at: '2026-12-30T00:05:00Z',
            },
          ],
        }),
        { status: 200 },
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mount(AdminInspectorView)
    await flushPromises()

    expect(wrapper.text()).toContain('馬拉')
    expect(wrapper.find('[data-testid="errand-ruler"]').text()).toContain('前往辦事地點途中')
    expect(wrapper.find('[data-testid="lifespan-panel"]').text()).toContain('成長期未定型')
    expect(wrapper.find('[data-testid="personality-panel"]').text()).toContain('廉潔守信 (integrity)')
    expect(wrapper.text()).toContain('She reminds me of home.')
    expect(wrapper.find('[data-testid="historical-items-panel"]').text()).toContain('紋章圓盾')

    // Dual-color causal ledger
    const ledger = wrapper.find('[data-testid="dual-timeline-ledger"]')
    expect(ledger.find('.ledger-card.active').text()).toContain('✅ ACTIVE (<= T)')
    expect(ledger.find('.ledger-card.future').text()).toContain('⏳ FUTURE (> T) · 已因果隔離')

    // Sort toggle sends sort_by=created_at
    await wrapper.find('[data-testid="sort-created-btn"]').trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('sort_by=created_at'),
      expect.anything(),
    )

    // Stepping to next keyframe queries detail at next distinct star_timestamp without redundant list fetch
    const callsBeforeNext = fetchMock.mock.calls.length
    const nextBtn = wrapper.findAll('button').find((b) => b.text().includes('下一事件'))
    expect(nextBtn).toBeDefined()
    await nextBtn!.trigger('click')
    await flushPromises()
    const newCalls = fetchMock.mock.calls.slice(callsBeforeNext).map((c) => String(c[0]))
    expect(newCalls.some((u) => u.includes('/v1/admin/inspector/npcs/npc-mara') && u.includes('as_of_star_timestamp=570243610'))).toBe(true)
    expect(newCalls.some((u) => u.includes('/v1/admin/inspector/npcs?'))).toBe(false)

    // Copy single-source-of-truth JSON
    await wrapper.find('[data-testid="copy-json-btn"]').trigger('click')
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('"npc-mara"'))
  })

  it('renders player character 4D attributes, physical stats, and NPC evaluations on the character tab', async () => {
    mockRoute.name = 'admin-character-detail'
    mockRoute.params = { characterId: 'char-meg' }
    mockRoute.query = {}

    const fetchMock = vi.fn().mockImplementation(async (input: string) => {
      if (input.includes('/v1/admin/inspector/characters/char-meg')) {
        return new Response(
          JSON.stringify({
            meta: {
              world_id: 'world_medieval',
              anchor: {
                mode: 'omniscient',
                is_omniscient: true,
                world_id: 'world_medieval',
                as_of_character_id: null,
                as_of_character: null,
                as_of_star_timestamp: null,
                as_of_star_time: null,
                as_of_star_label: '上帝全知（不截斷未來）',
                sort_by: 'star_time',
              },
              eval_star_timestamp: 570243246,
              eval_star_label: '星歷 1100 年 1 月 3 日 06:06',
              characters: [],
              worlds: [{ id: 'world_medieval', name: 'Taleweaving' }],
              keyframes: [
                {
                  kind: 'spawn',
                  label: '創角起始',
                  star_timestamp: 570240480,
                  star_label: '星歷 1100 年 1 月 1 日 08:00',
                  is_future: false,
                },
              ],
            },
            snapshot: {
              identity: {
                id: 'char-meg',
                user_sub: 'google-oauth2|owner',
                world_id: 'world_medieval',
                name: 'Meg',
                is_active: true,
                race: '人類',
                gender: '女性',
                body_type: '纖細',
                appearance_template: 'ordinary',
                appearance_notes: '旅人裝扮',
                starting_location: '港邊酒館門口',
                pos_x: 10,
                pos_y: 20,
                pos_z: 0,
                travel_mode: 'walk',
                starting_star_timestamp: 570240480,
                starting_star_label: '星歷 1100 年 1 月 1 日 08:00',
                current_star_timestamp: 570243246,
                current_star_label: '星歷 1100 年 1 月 3 日 06:06',
                appearance_seed_prompt: 'young woman traveler',
                visual_seed: 12345,
                avatar_url: null,
              },
              lifespan: mockNpcDetail.snapshot.lifespan,
              physical: {
                adult_height_cm: 166,
                adult_weight_kg: 55,
                effective_height_cm: 166,
                effective_weight_kg: 55,
                appearance_profile: {},
                mutable_appearance_at_anchor: null,
                mutable_appearance_history: [],
              },
              attributes: {
                has_explicit_base: true,
                stats: {
                  strength: { base: 52, training_delta: 0, training_cap: 10, natural: 52, external_bonus: 0, effective: 52 },
                  constitution: { base: 58, training_delta: 0, training_cap: 12, natural: 58, external_bonus: 0, effective: 58 },
                  agility: { base: 64, training_delta: 6, training_cap: 13, natural: 70, external_bonus: 0, effective: 70 },
                  magic: { base: 70, training_delta: 0, training_cap: 14, natural: 70, external_bonus: 0, effective: 70 },
                },
                active_external_labels: [],
                external_bonuses: [],
                training_records: [],
              },
              identity_card: {
                visible_equipment: [{ value: '長弓', status: 'confirmed' }],
                names: [{ value: 'Meg', status: 'confirmed' }],
                origins: [],
                titles: [],
                skills: [{ value: '箭術', status: 'confirmed' }],
                passives: [],
                items: [],
                backstory: '來自港口的弓箭手',
                suspected_fields: {},
                card_history: [],
              },
              avatars: [],
              assets: {
                wallets: [],
                current_inventories: [],
                historical_items: [],
              },
              npc_relationships: [
                {
                  npc_id: 'npc-mara',
                  npc_name: '馬拉',
                  acquaintance_status: 'acquaintance',
                  affinity: 35,
                  trust: 20,
                  evaluation_summary: '值得信賴的同行者',
                  impression_tags: ['友善'],
                  active_agenda: null,
                  pending_hook: null,
                  pending_debt_amount: 0,
                  pending_debt_currency_id: null,
                  recent_thoughts: ['她拉弓的姿勢很穩。'],
                  updated_at: '2026-12-30T00:05:00Z',
                },
              ],
              npc_knowledge: [],
            },
            timeline_events: [],
          }),
          { status: 200 },
        )
      }
      return new Response(
        JSON.stringify({
          meta: {
            world_id: 'world_medieval',
            anchor: mockNpcDetail.meta.anchor,
            characters: [],
            worlds: [{ id: 'world_medieval', name: 'Taleweaving' }],
            counts: { total: 1, sentient: 7, creature: 1, characters: 1, present: 0, errand: 0, departed: 0, dead: 0 },
          },
          data: [
            {
              id: 'char-meg',
              user_sub: 'google-oauth2|owner',
              world_id: 'world_medieval',
              name: 'Meg',
              is_active: true,
              race: '人類',
              gender: '女性',
              body_type: '纖細',
              appearance_template: 'ordinary',
              starting_location: '港邊酒館門口',
              current_star_timestamp: 570243246,
              current_star_label: '星歷 1100 年 1 月 3 日 06:06',
              adult_height_cm: 166,
              adult_weight_kg: 55,
              base_attributes: { strength: 52, constitution: 58, agility: 64, magic: 70 },
              lifespan: mockNpcDetail.snapshot.lifespan,
              avatar_url: null,
              counts: { wallets: 0, held_items: 0 },
              created_at: '2026-12-30T00:00:00Z',
              updated_at: '2026-12-30T00:05:00Z',
            },
          ],
        }),
        { status: 200 },
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mount(AdminInspectorView)
    await flushPromises()

    expect(wrapper.find('[data-testid="tab-player-characters"]').classes()).toContain('active')
    expect(wrapper.find('[data-testid="character-inspector-pane"]').text()).toContain('Meg')
    expect(wrapper.find('[data-testid="character-attributes-grid"]').text()).toContain('70')
    expect(wrapper.text()).toContain('166 cm / 55 kg')
    expect(wrapper.text()).toContain('她拉弓的姿勢很穩。')
  })

  it('renders dedicated 3-layer goals section and keeps long NPC IDs on a separate row', async () => {
    mockRoute.name = 'admin-npc-detail'
    mockRoute.params = { npcId: 'npc-dyn-01ma19yazwfqe09jzewaf07d50' }
    mockRoute.query = {}
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/v1/auth/me')) {
        return new Response(JSON.stringify({ is_admin: true }), { status: 200 })
      }
      if (url.includes('/v1/admin/inspector/npcs/')) {
        return new Response(JSON.stringify(mockNpcDetail), { status: 200 })
      }
      return new Response(
        JSON.stringify({
          meta: {
            world_id: 'world_medieval',
            anchor: mockNpcDetail.meta.anchor,
            characters: [],
            worlds: [{ id: 'world_medieval', name: 'Taleweaving' }],
            counts: { total: 1, sentient: 1, creature: 0, characters: 0, present: 1, errand: 0, departed: 0, dead: 0 },
          },
          data: [
            {
              id: 'npc-dyn-01ma19yazwfqe09jzewaf07d50',
              world_id: 'world_medieval',
              name: '矮人酒客',
              effective_name: '矮人酒客',
              canonical_name: '',
              effective_canonical_name: '',
              entity_kind: 'sentient',
              can_speak: true,
              race: '矮人',
              gender: '男性',
              size_tier: 'medium',
              body_type: '壯碩',
              rpg_class: '礦工',
              mobility: 'transient',
              companion_tier: null,
              companion_purpose: null,
              is_dynamic: true,
              home_location: '港邊酒館',
              effective_location_id: 'loc-tavern',
              effective_location_name: '港邊酒館',
              presence_status: 'present',
              filter_status: 'present',
              errand_projection: null,
              lifespan: mockNpcDetail.snapshot.lifespan,
              avatar_url: null,
              visual_seed: 12345,
              appearance_summary: '滿臉絡腮鬍的矮人',
              personality_profile: mockNpcDetail.snapshot.personality,
              charm_profile: mockNpcDetail.snapshot.charm_profile,
              mobility_profile: null,
              current_activity: 'Walking to smithy',
              activity_state: 'carrying buckler',
              life_goal: 'Reunite with family.',
              short_term_goal: 'Fix cracked buckler',
              counts: { relationships: 1, knowledge: 0, wallets: 0, held_items: 0, messages: 0 },
              created_at: '2026-12-30T00:00:00Z',
              updated_at: '2026-12-30T00:05:00Z',
            },
          ],
        }),
        { status: 200 },
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mount(AdminInspectorView)
    await flushPromises()

    const goalsSection = wrapper.find('[data-testid="npc-goals-section"]')
    expect(goalsSection.exists()).toBe(true)
    expect(goalsSection.text()).toContain('三層目標與短期盤算')
    expect(goalsSection.text()).toContain('Walking to smithy')
    expect(goalsSection.text()).toContain('Fix cracked buckler')

    const agendaSummary = wrapper.find('[data-testid="npc-short-term-agendas-summary"]')
    expect(agendaSummary.exists()).toBe(true)
    expect(agendaSummary.text()).toContain('Ask about ship')

    // Long dynamic NPC ID is placed in its own .npc-list-id line, separate from .npc-list-name
    const listNames = wrapper.findAll('.npc-list-name').map((n) => n.text())
    const listIds = wrapper.findAll('.npc-list-id').map((n) => n.text())
    expect(listNames).toContain('矮人酒客')
    expect(listIds).toContain('npc-dyn-01ma19yazwfqe09jzewaf07d50')
    expect(wrapper.findAll('.npc-list-title').every((t) => !t.text().includes('npc-dyn-'))).toBe(true)
  })
})
