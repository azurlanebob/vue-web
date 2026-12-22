import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import CharacterCardModal from '@/components/CharacterCardModal.vue'
import { useLocale } from '@/composables/useLocale'
import type { PlayerCharacter } from '@/types/rpg'

describe('CharacterCardModal', () => {
  beforeEach(() => {
    localStorage.clear()
    useLocale().setLocale('zh-TW', false)
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute('open', '')
      })
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
        this.removeAttribute('open')
      })
    }
  })

  it('enforces locked nameless traveler, unlimited age preview, max-5 equipment cap, and emits create payload', async () => {
    const wrapper = mount(CharacterCardModal, {
      props: {
        open: true,
        mode: 'create',
        character: null,
        saving: false,
      },
    })

    // Character name must never be manually editable during creation
    expect(wrapper.text()).toContain('無名旅人')
    expect(wrapper.find('input[name="name"]').exists()).toBe(false)

    // Creation time stops at Day + broad time period (早上/中午/下午/晚上), no hour/minute inputs
    expect(wrapper.find('#start-hour').exists()).toBe(false)
    expect(wrapper.find('#start-minute').exists()).toBe(false)
    const periodSelect = wrapper.find('#start-period')
    expect(periodSelect.exists()).toBe(true)
    expect(periodSelect.findAll('option').map((o) => o.text())).toEqual(['早上', '中午', '下午', '晚上'])

    await wrapper.find('#start-month').setValue('3')
    await wrapper.find('#start-day').setValue('15')
    await periodSelect.setValue('afternoon')
    expect(wrapper.text()).toContain('星歷 1100 年 3 月 15 日 下午（春）')

    // Submit button must not leak discussion jargon like "鎖定"
    const submitBtn = wrapper.find('button[type="submit"]')
    expect(submitBtn.text()).toBe('建立角色並啟用')
    expect(submitBtn.text()).not.toContain('鎖定')

    // Selecting a race shows its visible traits & lore description (e.g. 星詠混血)
    const starHybridBtn = wrapper.findAll('.race-chip').find((b) => b.text() === '星詠混血')
    expect(starHybridBtn).toBeTruthy()
    await starHybridBtn!.trigger('click')
    expect(wrapper.find('.race-info-card').text()).toContain('星塵')
    expect(wrapper.find('.race-info-card').text()).toContain('星紋印記')

    // Unlimited age updates birth Star Year preview (1100 - 350 = 750)
    const ageInput = wrapper.find('#char-age')
    await ageInput.setValue('350')
    expect(wrapper.text()).toContain('星歷 750 年')

    // Click all 6 equipment chips; whitelist cap must enforce max 5
    const chips = wrapper.findAll('.equip-chip')
    expect(chips.length).toBe(6)
    for (const chip of chips) {
      await chip.trigger('click')
    }
    expect(wrapper.findAll('.equip-chip.selected')).toHaveLength(5)

    await wrapper.find('form').trigger('submit')
    const emitted = wrapper.emitted('create')
    expect(emitted).toBeTruthy()
    const payload = emitted![0][0]
    expect(payload.age).toBe(350)
    expect(payload.time_period).toBe('afternoon')
    expect(payload.starting_star_time).toEqual({ year: 1100, month: 3, day: 15, hour: 15, minute: 0 })
    expect(payload.visibility_profile.race).toBe('星詠混血')
    expect(payload.visibility_profile.appearance_template).toBe('ordinary')
    expect(payload.visibility_profile.visible_equipment).toHaveLength(5)
  })

  it('renders 100% read-only view mode with suspected/historical badges and Star Calendar history', () => {
    const character: PlayerCharacter = {
      id: 'char-ro-1',
      user_sub: 'sub-1',
      name: '無名旅人',
      is_active: true,
      age: 24,
      birth_star_year: 1076,
      starting_star_time: { year: 1100, month: 1, day: 1, hour: 18, minute: 30 },
      current_star_time: { year: 1100, month: 4, day: 12, hour: 9, minute: 15 },
      visibility_profile: {
        race: '精靈',
        gender: '女性',
        body_type: '纖細',
        appearance_template: 'mysterious_hooded',
        appearance_notes: '身披深色兜帽斗篷，神態低調難測',
        visible_equipment: [{ value: '木製旅杖', status: 'confirmed' }],
      },
      identity_card: {
        names: [],
        origins: [
          { value: '旅人', status: 'confirmed' },
          { value: '星詠塔逃亡者', status: 'suspected', note: '口供前後矛盾' },
        ],
        titles: [{ value: '舊港守夜人', status: 'historical' }],
        skills: [],
        passives: [],
        items: [],
        backstory: '曾在暴風夜抵達星錨港',
      },
      card_history: [
        {
          id: 'h-1',
          field: 'origins',
          value: '星詠塔逃亡者',
          star_time: { year: 1100, month: 4, day: 12, hour: 9, minute: 15 },
          star_timestamp: 570428555,
          suspected: true,
          source: 'story',
        },
      ],
    }

    const wrapper = mount(CharacterCardModal, {
      props: {
        open: true,
        mode: 'view',
        character,
        saving: false,
      },
    })

    // Strictly zero editable form inputs in read-only sheet
    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)
    expect(wrapper.text()).toContain('唯讀鎖定')
    expect(wrapper.text()).toContain('星詠塔逃亡者')
    expect(wrapper.text()).toContain('疑似')
    expect(wrapper.text()).toContain('過往')
    expect(wrapper.text()).toContain('星歷 1100 年 4 月 12 日 09:15')
  })

  it('renders native English create mode without programming jargon or negative years', async () => {
    useLocale().setLocale('en', false)
    const wrapper = mount(CharacterCardModal, {
      props: {
        open: true,
        mode: 'create',
        character: null,
        saving: false,
      },
    })

    expect(wrapper.text()).toContain('Nameless Traveler')
    expect(wrapper.text()).toContain('Create & Enter World')
    await wrapper.find('#char-age').setValue('1500')
    expect(wrapper.text()).toContain('400 years before Star Era')
    expect(wrapper.text()).not.toMatch(/offset|append-only|json|enum|-400/i)
  })

  it('renders read-only coin purse and satchel items without any transaction buttons or jargon', () => {
    const character: PlayerCharacter = {
      id: 'char-econ-1',
      user_sub: 'sub-1',
      name: '無名旅人',
      is_active: true,
      age: 20,
      birth_star_year: 1080,
      starting_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
      current_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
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
          id: 'w-1',
          world_id: 'world_medieval',
          currency_id: 'orion_standard',
          currency_code: 'orion_standard',
          currency_name: '奧瑞恩標準幣制',
          balance: 10250,
          updated_star_timestamp: 570240480,
        },
      ],
      inventories: [
        {
          id: 'inv-gold-1',
          world_id: 'world_medieval',
          template_code: 'gold_bar',
          canonical_name: 'Gold Bar',
          translations: { en: 'Gold Bar', 'zh-TW': '金塊' },
          category: 'currency_item',
          quantity: 2,
          item_status: 'intact',
          acquired_star_timestamp: 570240480,
          acquired_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
        },
      ],
    }

    const wrapper = mount(CharacterCardModal, {
      props: {
        open: true,
        mode: 'view',
        character,
        saving: false,
      },
    })

    expect(wrapper.findAll('input, select, textarea')).toHaveLength(0)
    expect(wrapper.text()).toContain('隨身錢袋與行囊')
    expect(wrapper.text()).toContain('1 金幣 2 銀幣 50 銅幣')
    expect(wrapper.text()).toContain('金塊 ×2')
    expect(wrapper.text()).not.toMatch(/wallet_id|currency_id|template_code|BIGINT|ACID/i)
  })
})
