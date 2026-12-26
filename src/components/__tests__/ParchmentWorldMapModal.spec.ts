import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ParchmentWorldMapModal from '@/components/ParchmentWorldMapModal.vue'
import { useCharacters } from '@/composables/useCharacters'
import type { WorldMapLocation } from '@/types/rpg'

const SAMPLE_LOCATIONS: WorldMapLocation[] = [
  {
    id: 'loc-tavern-1f',
    name: '港邊酒館',
    subtitle: '1F 大廳',
    map_icon: '🍺',
    location_kind: 'landmark',
    building_size: 'medium',
    building_state: 'intact',
    tenancy: {
      business_type: 'tavern',
      name: '海風酒館',
      map_icon: '🍺',
    },
    center_x: 0,
    center_y: 0,
    center_z: 0,
    min_x: -60,
    max_x: 60,
    min_y: -60,
    max_y: 60,
    min_z: 0,
    max_z: 4,
  },
  {
    id: 'loc-tavern-2f',
    name: '港邊酒館二樓',
    subtitle: '2F 客房走廊',
    map_icon: '🛏️',
    location_kind: 'indoor_floor',
    building_size: 'small',
    building_state: 'intact',
    center_x: 0,
    center_y: 0,
    center_z: 4,
    min_x: -10,
    max_x: 10,
    min_y: -10,
    max_y: 10,
    min_z: 4,
    max_z: 8,
  },
  {
    id: 'loc-forge-build',
    name: '北門鐵匠鋪',
    subtitle: '爐火鍛坊',
    map_icon: '⚒️',
    location_kind: 'landmark',
    building_size: 'small',
    building_state: 'under_construction',
    center_x: 420,
    center_y: 360,
    center_z: 0,
    min_x: 360,
    max_x: 480,
    min_y: 300,
    max_y: 420,
    min_z: 0,
    max_z: 6,
  },
  {
    id: 'loc-future-farm',
    name: '未來農莊',
    building_state: 'absent',
    center_x: 900,
    center_y: 900,
    center_z: 0,
    min_x: 800,
    max_x: 1000,
    min_y: 800,
    max_y: 1000,
    min_z: 0,
    max_z: 4,
  },
]

describe('ParchmentWorldMapModal', () => {
  it('filters absent future buildings, shows construction badge & floor tabs, estimates travel, and emits confirmMove', async () => {
    const estimateFn = vi.fn().mockResolvedValue({
      distance_meters: 553,
      travel_minutes: 7,
      effective_mode: 'walk',
      duration_label: '約 7 分鐘',
    })

    const wrapper = mount(ParchmentWorldMapModal, {
      props: {
        open: true,
        locale: 'zh-TW',
        locations: SAMPLE_LOCATIONS,
        currentLocationId: 'loc-tavern-1f',
        currentLocationName: '港邊酒館',
        currentX: 0,
        currentY: 0,
        currentZ: 0,
        estimateFn,
      },
      global: {
        stubs: { Teleport: true },
      },
    })

    // Absent future building must never appear
    expect(wrapper.text()).not.toContain('未來農莊')
    // Zero-jargon verification
    expect(wrapper.text()).not.toMatch(/雷達|radar|X\/Y\/Z|AABB|chunk/i)
    // Tenancy era name and under-construction icon appear
    expect(wrapper.text()).toContain('海風酒館')
    expect(wrapper.text()).toContain('🚧')

    // Click the overlapping 1F/2F cluster to reveal floor tabs
    const tavernCluster = wrapper.find('[data-cluster-key="0:0"]')
    expect(tavernCluster.exists()).toBe(true)
    await tavernCluster.trigger('click')

    const floorTabs = wrapper.findAll('[role="tab"]')
    expect(floorTabs.length).toBe(2)
    expect(floorTabs[0]?.text()).toContain('1F')
    expect(floorTabs[1]?.text()).toContain('2F')

    // Click remote under-construction building
    const forgeCluster = wrapper.find('[data-cluster-key="420:360"]')
    await forgeCluster.trigger('click')
    await Promise.resolve()
    await Promise.resolve()

    expect(estimateFn).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('北門鐵匠鋪')
    expect(wrapper.text()).toContain('興建中')
    expect(wrapper.text()).toContain('約 7 分鐘')
    expect(wrapper.text()).toContain('徒步前行')

    // Add optional arrival scene description and confirm
    await wrapper.find('.parchment-reckoning-card textarea').setValue('繞過腳手架從東側進入')
    await wrapper.find('.parchment-reckoning-card .parchment-btn-confirm').trigger('click')

    const emitted = wrapper.emitted('confirmMove')
    expect(emitted).toBeTruthy()
    expect(emitted?.[0]?.[0]).toMatchObject({
      location: expect.objectContaining({ id: 'loc-forge-build' }),
      sceneDescription: '繞過腳手架從東側進入',
    })
  })

  it('renders backend lifecycle_status locations and separates same-Z legacy coordinates from floor tabs', async () => {
    const backendLocations: WorldMapLocation[] = [
      {
        id: 'loc-harbor-tavern',
        name: '港邊酒館',
        display_name: '港邊酒館',
        subtitle: '1F 大廳',
        display_subtitle: '1F 大廳',
        map_icon: '🍺',
        location_kind: 'indoor_floor',
        lifecycle_status: 'built',
        status: 'intact',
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
        id: 'loc-legacy-gate',
        name: '港邊酒館門口',
        display_name: '港邊酒館門口',
        map_icon: '📍',
        location_kind: 'landmark',
        lifecycle_status: 'natural',
        status: 'intact',
        center_x: 0,
        center_y: 0,
        center_z: 0,
        min_x: -500,
        max_x: 500,
        min_y: -500,
        max_y: 500,
        min_z: -10,
        max_z: 30,
      },
      {
        id: 'loc-dark-forest-1',
        name: '黑暗森林・幽暗林緣',
        display_name: '黑暗森林・幽暗林緣',
        subtitle: '外圍 1 區',
        display_subtitle: '外圍 1 區',
        map_icon: '🌲',
        location_kind: 'outskirts',
        lifecycle_status: 'natural',
        status: 'intact',
        center_x: 1700,
        center_y: 500,
        center_z: 0,
        min_x: 1200,
        max_x: 2200,
        min_y: 0,
        max_y: 1000,
        min_z: -10,
        max_z: 90,
      },
      {
        id: 'loc-grassland',
        name: '草原',
        display_name: '草原',
        map_icon: '🌿',
        location_kind: 'landmark',
        lifecycle_status: 'natural',
        status: 'intact',
        center_x: 2900,
        center_y: 1700,
        center_z: 0,
        min_x: 2400,
        max_x: 3400,
        min_y: 1200,
        max_y: 2200,
        min_z: -10,
        max_z: 50,
      },
      {
        id: 'loc-future-keep',
        name: '未來要塞',
        lifecycle_status: 'not_built',
        status: 'intact',
        center_x: 4000,
        center_y: 4000,
        center_z: 0,
        min_x: 3900,
        max_x: 4100,
        min_y: 3900,
        max_y: 4100,
        min_z: 0,
        max_z: 20,
      },
    ]

    const wrapper = mount(ParchmentWorldMapModal, {
      props: {
        open: true,
        locale: 'zh-TW',
        locations: backendLocations,
        currentLocationId: 'loc-grassland',
        currentLocationName: '草原',
        currentX: 2900,
        currentY: 1700,
        currentZ: 0,
      },
      global: {
        stubs: { Teleport: true },
      },
    })

    expect(wrapper.text()).toContain('黑暗森林・幽暗林緣')
    expect(wrapper.text()).toContain('草原')
    expect(wrapper.text()).not.toContain('未來要塞')
    // Same-Z legacy location at (0,0,0) must not merge with harbor tavern into fake multi-floor tabs
    const tavernCluster = wrapper.find('[data-cluster-key="0:0"]')
    await tavernCluster.trigger('click')
    expect(wrapper.findAll('[role="tab"]').length).toBe(0)
  })

  it('supports zoom controls, parchment watermarks, and zoom-dependent region clustering (BOB-37)', async () => {
    const worldLocations: WorldMapLocation[] = [
      {
        id: 'loc-tavern',
        region_id: 'region-port',
        name: '港邊酒館',
        map_icon: '🍺',
        location_kind: 'indoor_floor',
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
        id: 'loc-df-1',
        region_id: 'region-dark-forest',
        name: '黑暗森林・幽暗林緣',
        subtitle: '外圍 1 區',
        map_icon: '🌲',
        location_kind: 'outskirts',
        lifecycle_status: 'natural',
        center_x: 1700,
        center_y: 500,
        center_z: 0,
        min_x: 1200,
        max_x: 2200,
        min_y: 0,
        max_y: 1000,
        min_z: -10,
        max_z: 90,
      },
      {
        id: 'loc-df-2',
        region_id: 'region-dark-forest',
        name: '黑暗森林・林間小徑',
        subtitle: '外圍 2 區',
        map_icon: '🌲',
        location_kind: 'outskirts',
        lifecycle_status: 'natural',
        center_x: 2900,
        center_y: 1500,
        center_z: 0,
        min_x: 2400,
        max_x: 3400,
        min_y: 1000,
        max_y: 2000,
        min_z: -10,
        max_z: 90,
      },
      {
        id: 'loc-tower',
        region_id: 'region-capital',
        name: '王都魔法塔',
        map_icon: '🗼',
        location_kind: 'landmark',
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
    ]

    const wrapper = mount(ParchmentWorldMapModal, {
      props: {
        open: true,
        locale: 'zh-TW',
        locations: worldLocations,
        currentLocationId: 'loc-tavern',
        currentLocationName: '港邊酒館',
        currentX: 0,
        currentY: 0,
        currentZ: 0,
      },
      global: {
        stubs: { Teleport: true },
      },
    })

    // Parchment watermark layers exist
    expect(wrapper.find('#parchmentPaperGrain').exists()).toBe(true)
    expect(wrapper.find('#cartographicGrid').exists()).toBe(true)
    expect(wrapper.find('.parchment-watermarks').exists()).toBe(true)

    // Default local zoom keeps Dark Forest subzones individually expanded
    expect(wrapper.text()).toContain('黑暗森林・幽暗林緣')
    expect(wrapper.text()).toContain('黑暗森林・林間小徑')
    expect(wrapper.findAll('[data-region-cluster-key]').length).toBe(0)

    // Zoom out to fit entire world -> Dark Forest subzones collapse into a single "黑暗森林" cluster with badge 2
    await wrapper.find('[data-zoom-action="fit"]').trigger('click')
    const regionClusters = wrapper.findAll('[data-region-cluster-key]')
    expect(regionClusters.length).toBeGreaterThanOrEqual(1)
    const dfCluster = regionClusters.find((n) => n.text().includes('黑暗森林'))
    expect(dfCluster).toBeTruthy()
    expect(dfCluster!.text()).toContain('2')

    // Clicking the Dark Forest cluster zooms in and unpacks back to subzones
    await dfCluster!.trigger('click')
    expect(wrapper.text()).toContain('黑暗森林・幽暗林緣')
    expect(wrapper.text()).toContain('黑暗森林・林間小徑')
  })

  it('does not swallow node clicks via setPointerCapture on pointerdown and unpacks close harbor cluster with persistent member list (BOB-37)', async () => {
    const harborLocations: WorldMapLocation[] = [
      {
        id: 'loc-harbor-tavern',
        region_id: 'region-port',
        name: '港邊酒館',
        map_icon: '🍺',
        location_kind: 'indoor_floor',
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
        id: 'loc-blacksmith-forge',
        region_id: 'region-port',
        name: '鐵匠鋪',
        map_icon: '⚒️',
        location_kind: 'landmark',
        lifecycle_status: 'built',
        center_x: 120,
        center_y: -40,
        center_z: 0,
        min_x: 110,
        max_x: 130,
        min_y: -50,
        max_y: -30,
        min_z: 0,
        max_z: 5,
      },
      {
        id: 'loc-royal-magic-tower',
        region_id: 'region-capital',
        name: '王都魔法塔',
        map_icon: '🗼',
        location_kind: 'landmark',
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
    ]

    const wrapper = mount(ParchmentWorldMapModal, {
      props: {
        open: true,
        locale: 'zh-TW',
        locations: harborLocations,
        currentLocationId: 'loc-harbor-tavern',
        currentLocationName: '港邊酒館',
        currentX: 0,
        currentY: 0,
        currentZ: 0,
      },
      global: {
        stubs: { Teleport: true },
      },
    })

    const setCaptureSpy = vi.fn()
    const releaseCaptureSpy = vi.fn()
    const origSetCapture = SVGElement.prototype.setPointerCapture
    const origReleaseCapture = SVGElement.prototype.releasePointerCapture
    SVGElement.prototype.setPointerCapture = setCaptureSpy
    SVGElement.prototype.releasePointerCapture = releaseCaptureSpy

    try {
      const dispatchPointer = (el: Element, type: string, init: { button?: number; pointerId?: number; clientX?: number; clientY?: number }) => {
        const ev = new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          button: init.button ?? 0,
          pointerId: init.pointerId ?? 1,
          clientX: init.clientX ?? 0,
          clientY: init.clientY ?? 0,
        })
        el.dispatchEvent(ev)
      }

      // Initial large-world zoom groups harbor tavern + forge into 港邊一帶 (2)
      const harborCluster = wrapper.find('[data-region-cluster-key]')
      expect(harborCluster.exists()).toBe(true)
      expect(harborCluster.text()).toContain('港邊一帶')
      expect(harborCluster.text()).toContain('2')

      // Simulate real browser click sequence: pointerdown -> pointerup -> click (no drag)
      dispatchPointer(harborCluster.element, 'pointerdown', { button: 0, pointerId: 1, clientX: 100, clientY: 100 })
      await wrapper.vm.$nextTick()
      expect(setCaptureSpy).not.toHaveBeenCalled()
      dispatchPointer(harborCluster.element, 'pointerup', { button: 0, pointerId: 1, clientX: 100, clientY: 100 })
      await harborCluster.trigger('click')

      // Cluster must unpack BOTH on the map AND remain listed in the right-hand detail panel
      expect(wrapper.findAll('[data-region-cluster-key]').length).toBe(0)
      expect(wrapper.find('[data-cluster-key="0:0"]').exists()).toBe(true)
      expect(wrapper.find('[data-cluster-key="120:-40"]').exists()).toBe(true)
      expect(wrapper.find('.parchment-cluster-list').exists()).toBe(true)
      expect(wrapper.find('.parchment-cluster-list').text()).toContain('港邊酒館')
      expect(wrapper.find('.parchment-cluster-list').text()).toContain('鐵匠鋪')

      // Panning > 5px acquires capture during drag and suppresses click, without blocking the next clean click
      const activeSvgEl = wrapper.find('svg.parchment-svg').element
      dispatchPointer(activeSvgEl, 'pointerdown', { button: 0, pointerId: 2, clientX: 200, clientY: 200 })
      await wrapper.vm.$nextTick()
      expect(wrapper.find('svg.parchment-svg').classes()).toContain('is-panning')
      dispatchPointer(wrapper.find('svg.parchment-svg').element, 'pointermove', { button: 0, pointerId: 2, clientX: 240, clientY: 220 })
      await wrapper.vm.$nextTick()
      expect(setCaptureSpy).toHaveBeenCalledWith(2)
      dispatchPointer(wrapper.find('svg.parchment-svg').element, 'pointerup', { button: 0, pointerId: 2, clientX: 240, clientY: 220 })
      await wrapper.vm.$nextTick()
      expect(releaseCaptureSpy).toHaveBeenCalledWith(2)

      await new Promise((r) => setTimeout(r, 10))
      await wrapper.find('[data-cluster-key="120:-40"]').trigger('click')
      await Promise.resolve()
      expect(wrapper.find('.parchment-reckoning-card.is-confirm-dialog').exists()).toBe(true)
      expect(wrapper.find('.parchment-reckoning-card.is-confirm-dialog').text()).toContain('鐵匠鋪')
    } finally {
      SVGElement.prototype.setPointerCapture = origSetCapture
      SVGElement.prototype.releasePointerCapture = origReleaseCapture
    }
  })
})

describe('useCharacters world map & travel estimate contract', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('parses { data: { locations } } payload with as_of_star_timestamp and maps travel-estimate fields', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/map')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            data: {
              locations: [
                {
                  id: 'loc-dark-forest',
                  name: '黑暗森林・幽暗林緣',
                  display_name: '黑暗森林・幽暗林緣',
                  subtitle: '外圍 1 區',
                  lifecycle_status: 'natural',
                  status: 'intact',
                  map_icon: '🌲',
                  center_x: 1700,
                  center_y: 500,
                  center_z: 0,
                  min_x: 1200,
                  max_x: 2200,
                  min_y: 0,
                  max_y: 1000,
                  min_z: -10,
                  max_z: 90,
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
              target_location_id: 'loc-dark-forest',
              target_location_name: '黑暗森林・幽暗林緣',
              distance_meters: 1772,
              travel_mode: 'horse',
              estimated_minutes: 6,
              estimated_duration_label: '約 6 分鐘',
              overnight_camps: 0,
              requires_confirmation: true,
            },
          }),
        })
      }
      return Promise.resolve({ ok: false, status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const { loadWorldMap, worldMapLocations, estimateRemoteTravel } = useCharacters()
    const locs = await loadWorldMap('world_medieval', 570841355, 'zh-TW')
    expect(locs).toHaveLength(1)
    expect(worldMapLocations.value[0]?.id).toBe('loc-dark-forest')
    const mapUrl = String(fetchMock.mock.calls[0]?.[0] ?? '')
    expect(mapUrl).toContain('as_of_star_timestamp=570841355')
    expect(mapUrl).toContain('locale=zh-TW')
    expect(mapUrl).not.toContain('as_of=')
    expect(mapUrl).not.toContain('center_x=')

    const est = await estimateRemoteTravel({
      worldId: 'world_medieval',
      roomId: 'tavern-1',
      characterId: 'char-1',
      toLocationId: 'loc-dark-forest',
      toLocationName: '黑暗森林・幽暗林緣',
      locale: 'zh-TW',
    })
    expect(est).toMatchObject({
      distance_meters: 1772,
      travel_minutes: 6,
      effective_mode: 'horse',
      duration_label: '約 6 分鐘',
      needs_overnight_camp: false,
    })
  })
})
