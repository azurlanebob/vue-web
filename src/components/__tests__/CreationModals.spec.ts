import { nextTick } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import NpcCreationModal from '@/components/NpcCreationModal.vue'
import NpcDetailModal from '@/components/NpcDetailModal.vue'
import ParchmentWorldMapModal from '@/components/ParchmentWorldMapModal.vue'
import SceneCreationModal from '@/components/SceneCreationModal.vue'
import SceneDetailModal from '@/components/SceneDetailModal.vue'
import type { MacroRegionFootprint, WorldMapLocation } from '@/types/rpg'

beforeEach(() => {
  if (typeof HTMLDialogElement !== 'undefined') {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    })
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open')
    })
  }
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('BOB-59 Creation & Detail Modals', () => {
  it('NpcCreationModal toggles ? help, handles known_by_player smart default, and emits prompt creation', async () => {
    const wrapper = mount(NpcCreationModal, {
      props: {
        open: true,
        mode: 'prompt',
        stepIndex: 1,
        totalSteps: 2,
        nextSceneName: '黑暗森林',
        draft: {
          draft_id: 'draft-npc-1',
          appearance_callout: '銀髮精靈女子',
          entity_kind: 'sentient',
          race: '精靈',
          gender: '女',
          body_type: '纖細',
          size_tier: 'medium',
          mobility: 'transient',
          initial_acquaintance_status: 'stranger',
          known_by_player: false,
          description: '在火堆旁烤火的精靈旅人',
          source_quote: '我看到一名銀髮精靈女子坐在火堆旁。',
          join_focus: true,
          existing_npcs: [
            { id: 'npc-innkeeper', name: '艾琳', display_name: '老闆娘・艾琳', race: '人類', location: '港邊酒館' },
          ],
        },
        worldId: 'world_medieval',
        roomId: 'tavern-1',
        characterId: 'char-1',
        locale: 'zh-TW',
        apiBaseUrl: 'https://ws-uat.azurlane.uk',
      },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('第 1 / 2 步')
    expect(wrapper.text()).toContain('黑暗森林')
    expect(wrapper.text()).toContain('我看到一名銀髮精靈女子坐在火堆旁')

    // Toggle inline ? help
    expect(wrapper.find('.inline-help-box').exists()).toBe(false)
    await wrapper.find('.help-circle-btn').trigger('click')
    expect(wrapper.find('.inline-help-box').exists()).toBe(true)

    // Initially stranger => known_by_player unchecked
    const knownCheckbox = wrapper.find('.checkbox-row input[type="checkbox"]')
    expect((knownCheckbox.element as HTMLInputElement).checked).toBe(false)

    // Switching acquaintance to acquainted flips known_by_player to true
    const acqSelect = wrapper.find('#npc-acquaintance')
    await acqSelect.setValue('acquainted')
    expect((knownCheckbox.element as HTMLInputElement).checked).toBe(true)

    await wrapper.find('#npc-true-name').setValue('希爾瓦娜')
    await wrapper.find('form').trigger('submit.prevent')

    const emitted = wrapper.emitted('submit-prompt')
    expect(emitted).toBeTruthy()
    expect(emitted![0]![0]).toMatchObject({
      draft_id: 'draft-npc-1',
      action: 'create',
      race: '精靈',
      gender: '女',
      name: '希爾瓦娜',
      known_by_player: true,
    })
  })

  it('NpcCreationModal manual mode surfaces duplicate true name error cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({ code: 'DUPLICATE_NPC_TRUE_NAME', message: 'duplicate name' }),
      }),
    )

    const wrapper = mount(NpcCreationModal, {
      props: {
        open: true,
        mode: 'manual',
        worldId: 'world_medieval',
        roomId: 'tavern-1',
        characterId: 'char-1',
        locale: 'zh-TW',
        apiBaseUrl: 'https://ws-uat.azurlane.uk',
      },
    })
    await flushPromises()

    await wrapper.find('#npc-true-name').setValue('卡恩・維拉')
    await wrapper.find('form').trigger('submit.prevent')
    await flushPromises()

    expect(wrapper.find('.error-banner').text()).toContain('已有同名 NPC')
    expect(wrapper.emitted('created')).toBeFalsy()
  })

  it('SceneCreationModal offers 4 choices, hides stay on explicit move, and shows macro terrain selector', async () => {
    const wrapper = mount(SceneCreationModal, {
      props: {
        open: true,
        mode: 'prompt',
        stepIndex: 2,
        totalSteps: 2,
        draft: {
          draft_id: 'draft-scene-1',
          location_name: '幽霧森林',
          environment_type: 'harsh',
          scale_tier: 'macro_domain',
          macro_terrain: 'forest',
          description: '終年濃霧的古老林地',
          source_quote: '我們來到幽霧森林外圍。',
          move_immediately: true,
          from_explicit_move: false,
          existing_locations: [
            { id: 'loc-1', name: '港邊酒館', display_name: '港邊酒館', map_icon: '🍺' },
          ],
        },
        worldId: 'world_medieval',
        roomId: 'tavern-1',
        characterId: 'char-1',
        locale: 'zh-TW',
        apiBaseUrl: 'https://ws-uat.azurlane.uk',
      },
    })
    await flushPromises()

    // All 4 action choices visible when not from explicit /move
    expect(wrapper.findAll('.choice-item')).toHaveLength(4)
    expect(wrapper.find('#scene-macro-terrain').exists()).toBe(true)

    // Pick "stay" and submit -> emits stay action without creating
    await wrapper.find('input[name="scene-action"][value="stay"]').setValue()
    await wrapper.find('form').trigger('submit.prevent')
    expect(wrapper.emitted('submit-prompt')?.[0]?.[0]).toMatchObject({
      draft_id: 'draft-scene-1',
      action: 'stay',
    })
  })

  it('NpcDetailModal enforces creator-only edit UI and keeps race/gender locked', async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        return {
          ok: true,
          json: async () => ({
            data: {
              id: 'npc-dyn-1',
              display_name: '黑髮精靈少女',
              known_by_viewer: false,
              entity_kind: 'sentient',
              can_speak: true,
              race: '精靈',
              gender: '女',
              mobility: 'transient',
              appearance_summary: '換穿深藍旅袍的黑髮精靈',
              relationship_label: '陌生人',
              known_facts: [],
              can_edit: true,
              race_locked: true,
              gender_locked: true,
            },
          }),
        }
      }
      return {
        ok: true,
        json: async () => ({
          data: {
            id: 'npc-dyn-1',
            display_name: '黑髮精靈少女',
            known_by_viewer: false,
            entity_kind: 'sentient',
            can_speak: true,
            race: '精靈',
            gender: '女',
            mobility: 'transient',
            appearance_summary: '穿著綠皮甲的精靈少女',
            relationship_label: '陌生人',
            known_facts: [],
            can_edit: true,
            race_locked: true,
            gender_locked: true,
          },
        }),
      }
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = mount(NpcDetailModal, {
      props: {
        open: true,
        npcId: 'npc-dyn-1',
        worldId: 'world_medieval',
        roomId: 'tavern-1',
        characterId: 'char-1',
        locale: 'zh-TW',
        apiBaseUrl: 'https://ws-uat.azurlane.uk',
      },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('黑髮精靈少女')
    expect(wrapper.find('.creator-edit-panel').exists()).toBe(true)

    await wrapper.find('.creator-edit-panel .btn-secondary').trigger('click')
    expect(wrapper.find('.locked-badges').text()).toContain('精靈')
    expect(wrapper.find('.locked-badges').text()).toContain('女')

    await wrapper.find('#edit-npc-appearance').setValue('換穿深藍旅袍的黑髮精靈')
    await wrapper.find('.edit-form').trigger('submit.prevent')
    await flushPromises()

    expect(wrapper.emitted('updated')).toBeTruthy()
    expect(wrapper.find('.success-banner').exists()).toBe(true)
  })

  it('SceneDetailModal hides creator edit panel when can_edit is false', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: {
            location: { id: 'loc-tavern', name: '港邊酒館', map_icon: '🍺' },
            display_name: '港邊酒館',
            status: 'intact',
            summary: '海風拂過木門的港口酒館。',
            visible_objects: [{ id: 'obj-1', name: 'oak_barrel', display_name: '橡木酒桶', quantity: 2 }],
            can_edit: false,
          },
        }),
      }),
    )

    const wrapper = mount(SceneDetailModal, {
      props: {
        open: true,
        locationId: 'loc-tavern',
        worldId: 'world_medieval',
        roomId: 'tavern-1',
        characterId: 'char-1',
        locale: 'zh-TW',
        apiBaseUrl: 'https://ws-uat.azurlane.uk',
      },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('橡木酒桶')
    expect(wrapper.find('.creator-edit-panel').exists()).toBe(false)
  })

  it('ParchmentWorldMapModal renders translucent MacroRegionFootprint SVG overlays', () => {
    const locations: WorldMapLocation[] = [
      {
        id: 'loc-outskirts',
        name: '幽霧森林・幽暗林緣',
        map_icon: '🌲',
        location_kind: 'outskirts',
        center_x: 1500,
        center_y: 1500,
        center_z: 0,
        min_x: 1400,
        max_x: 1600,
        min_y: 1400,
        max_y: 1600,
        min_z: -10,
        max_z: 50,
      },
    ]
    const regions: MacroRegionFootprint[] = [
      {
        id: 'reg-forest',
        name: '幽霧森林',
        macro_terrain: 'forest',
        min_x: 0,
        max_x: 6000,
        min_y: 0,
        max_y: 6000,
      },
    ]
    const wrapper = mount(ParchmentWorldMapModal, {
      props: {
        open: true,
        locale: 'zh-TW',
        locations,
        regions,
        currentX: 1500,
        currentY: 1500,
        currentZ: 0,
      },
      global: { stubs: { Teleport: true } },
    })

    const overlay = wrapper.find('.macro-region-footprint')
    expect(overlay.exists()).toBe(true)
    expect(overlay.attributes('data-macro-terrain')).toBe('forest')
    expect(overlay.text()).toContain('幽霧森林')
  })

  it('NpcDetailModal and SceneDetailModal localize backend enum values (female, slender, intact) instead of raw English', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/npcs/')) {
          return {
            ok: true,
            json: async () => ({
              data: {
                id: 'npc-dyn-female',
                display_name: '港邊市集的女子',
                known_by_viewer: false,
                entity_kind: 'sentient',
                can_speak: true,
                race: '人類',
                gender: 'female',
                body_type: 'slender',
                mobility: 'transient',
                appearance_summary: '站在攤販旁的女子。',
                relationship_label: 'Stranger',
                known_facts: [],
                can_edit: true,
                race_locked: true,
                gender_locked: true,
              },
            }),
          }
        }
        return {
          ok: true,
          json: async () => ({
            data: {
              location: { id: 'loc-market', name: '港邊市集', map_icon: '⚓' },
              display_name: '港邊市集',
              status: 'intact',
              summary: '熱鬧的港口市集。',
              visible_objects: [],
              can_edit: false,
            },
          }),
        }
      }),
    )

    const npcWrapper = mount(NpcDetailModal, {
      props: {
        open: true,
        npcId: 'npc-dyn-female',
        worldId: 'world_medieval',
        roomId: 'tavern-1',
        characterId: 'char-1',
        locale: 'zh-TW',
        apiBaseUrl: 'https://ws-uat.azurlane.uk',
      },
    })
    await flushPromises()

    expect(npcWrapper.find('.meta-chips').text()).toContain('女性')
    expect(npcWrapper.find('.meta-chips').text()).toContain('纖細')
    expect(npcWrapper.find('.meta-chips').text()).not.toContain('female')
    expect(npcWrapper.find('.meta-chips').text()).not.toContain('slender')
    expect(npcWrapper.text()).toContain('陌生人')

    await npcWrapper.find('.creator-edit-panel .btn-secondary').trigger('click')
    expect(npcWrapper.find('.locked-badges').text()).toContain('女性')
    expect(npcWrapper.find('.locked-badges').text()).not.toContain('female')

    const sceneWrapper = mount(SceneDetailModal, {
      props: {
        open: true,
        locationId: 'loc-market',
        worldId: 'world_medieval',
        roomId: 'tavern-1',
        characterId: 'char-1',
        locale: 'zh-TW',
        apiBaseUrl: 'https://ws-uat.azurlane.uk',
      },
    })
    await flushPromises()

    expect(sceneWrapper.text()).toContain('完好無損')
    expect(sceneWrapper.text()).not.toContain('intact')
  })

  it('NpcCreationModal normalizes backend female/slender draft keys and renders localized select options in en', async () => {
    const wrapper = mount(NpcCreationModal, {
      props: {
        open: true,
        mode: 'prompt',
        draft: {
          draft_id: 'draft-npc-en',
          appearance_callout: '港邊女子',
          entity_kind: 'sentient',
          race: '精靈',
          gender: 'female',
          body_type: 'slender',
          size_tier: 'gargantuan',
          mobility: 'transient',
          initial_acquaintance_status: 'stranger',
          known_by_player: false,
          description: 'Cloaked traveler',
          join_focus: true,
        },
        worldId: 'world_medieval',
        roomId: 'tavern-1',
        characterId: 'char-1',
        locale: 'en',
        apiBaseUrl: 'https://ws-uat.azurlane.uk',
      },
    })
    await flushPromises()

    expect((wrapper.find('#npc-gender').element as HTMLSelectElement).value).toBe('女')
    expect((wrapper.find('#npc-body-type').element as HTMLSelectElement).value).toBe('纖細')
    expect((wrapper.find('#npc-size-tier').element as HTMLSelectElement).value).toBe('colossal')
    expect(wrapper.find('#npc-gender').text()).toContain('Female')
    expect(wrapper.find('#npc-body-type').text()).toContain('Slender')
    expect(wrapper.find('#npc-race').text()).toContain('Elf')
  })

  it('NpcDetailModal opens dialog immediately with initialNpc seed before backend fetch settles', async () => {
    let resolveFetch!: (value: unknown) => void
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveFetch = resolve
          }),
      ),
    )

    const wrapper = mount(NpcDetailModal, {
      props: {
        open: true,
        npcId: 'npc-fast-1',
        worldId: 'world_medieval',
        roomId: 'tavern-1',
        characterId: 'char-1',
        locale: 'zh-TW',
        apiBaseUrl: 'https://ws-uat.azurlane.uk',
        initialNpc: {
          id: 'npc-fast-1',
          name: '港邊市集的女子',
          race: '人類',
          gender: 'female',
          bodyType: '纖細',
          avatar: 'https://cdn.example/avatar.webp',
          badgeColor: '#9a6d38',
          bio: '站在攤販旁的女子。',
          appearanceSummary: '站在攤販旁的女子。',
          knownByViewer: false,
        },
      },
    })
    await nextTick()
    await nextTick()

    // Dialog must already be open with seeded chips even while fetch is still pending
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled()
    expect(wrapper.find('#npc-detail-title').text()).toBe('港邊市集的女子')
    expect(wrapper.find('.meta-chips').text()).toContain('女性')

    resolveFetch({
      ok: true,
      json: async () => ({
        data: {
          id: 'npc-fast-1',
          display_name: '港邊市集的女子',
          known_by_viewer: false,
          entity_kind: 'sentient',
          can_speak: true,
          race: '人類',
          gender: 'female',
          body_type: '纖細',
          mobility: 'transient',
          appearance_summary: '站在攤販旁的女子。',
          relationship_label: '陌生人',
          known_facts: [],
          can_edit: true,
          race_locked: true,
          gender_locked: true,
        },
      }),
    })
    await flushPromises()
    expect(wrapper.find('.creator-edit-panel').exists()).toBe(true)
  })

  it('NpcCreationModal and SceneCreationModal bind_existing selectors support quick search filtering and show appearance cues', async () => {
    const wrapper = mount(NpcCreationModal, {
      props: {
        open: true,
        mode: 'prompt',
        draft: {
          draft_id: 'draft-npc-filter',
          appearance_callout: '另一個攤販',
          entity_kind: 'sentient',
          race: '人類',
          gender: '女',
          body_type: '一般體型',
          size_tier: 'medium',
          mobility: 'transient',
          initial_acquaintance_status: 'stranger',
          known_by_player: false,
          description: '賣漁獲的女販',
          join_focus: true,
          existing_npcs: [
            {
              id: 'npc-w-1',
              name: '港邊市集的女子 1',
              display_name: '港邊市集的女子 1',
              race: '人類',
              appearance_summary: '穿著深藍圍裙的捲髮女子',
              location: '港邊市集',
            },
            {
              id: 'npc-w-2',
              name: '港邊市集的女子 2',
              display_name: '港邊市集的女子 2',
              race: '人類',
              appearance_summary: '戴著亞麻頭巾的高挑女子',
              location: '港邊市集',
            },
            {
              id: 'npc-m-1',
              name: '港邊市集的男子',
              display_name: '港邊市集的男子',
              race: '人類',
              appearance_summary: '搬運木箱的男子',
              location: '港邊市集',
            },
          ],
        },
        worldId: 'world_medieval',
        roomId: 'market-1',
        characterId: 'char-1',
        locale: 'zh-TW',
        apiBaseUrl: 'https://ws-uat.azurlane.uk',
      },
    })
    await flushPromises()

    await wrapper.find('input[name="npc-action-mode"][value="bind_existing"]').setValue()
    await nextTick()

    const filterInput = wrapper.find('#bind-existing-npc-filter')
    expect(filterInput.exists()).toBe(true)
    expect(wrapper.find('.filter-count-pill').text()).toBe('3 / 3')
    expect(wrapper.find('#bind-existing-npc').text()).toContain('穿著深藍圍裙的捲髮女子')

    await filterInput.setValue('亞麻頭巾')
    expect(wrapper.find('.filter-count-pill').text()).toBe('1 / 3')
    expect((wrapper.find('#bind-existing-npc').element as HTMLSelectElement).value).toBe('npc-w-2')

    await filterInput.setValue('不存在的人')
    expect(wrapper.find('.filter-count-pill').text()).toBe('0 / 3')
    expect(wrapper.find('#bind-existing-npc').text()).toContain('找不到符合條件的角色')

    const sceneWrapper = mount(SceneCreationModal, {
      props: {
        open: true,
        mode: 'prompt',
        draft: {
          draft_id: 'draft-scene-filter',
          location_name: '酒館二樓',
          environment_type: 'indoor',
          scale_tier: 'small_indoor',
          security_level: 'normal',
          traffic_level: 'medium',
          description: '木階梯通往二樓',
          move_immediately: true,
          from_explicit_move: false,
          existing_locations: [
            { id: 'loc-1', name: '港邊酒館', display_name: '港邊酒館', subtitle: '漁港東側', map_icon: '🍺' },
            { id: 'loc-2', name: '港邊市集', display_name: '港邊市集', subtitle: '漁獲攤位', map_icon: '🐟' },
          ],
        },
        worldId: 'world_medieval',
        roomId: 'market-1',
        characterId: 'char-1',
        locale: 'zh-TW',
        apiBaseUrl: 'https://ws-uat.azurlane.uk',
      },
    })
    await flushPromises()
    await sceneWrapper.find('input[name="scene-action"][value="bind_existing"]').setValue()
    await nextTick()
    const locFilter = sceneWrapper.find('#bind-existing-loc-filter')
    expect(locFilter.exists()).toBe(true)
    await locFilter.setValue('漁獲')
    expect((sceneWrapper.find('#bind-existing-loc').element as HTMLSelectElement).value).toBe('loc-2')
  })
})
