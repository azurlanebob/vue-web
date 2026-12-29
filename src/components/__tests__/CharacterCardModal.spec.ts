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
    expect(payload.visibility_profile?.race).toBe('星詠混血')
    expect(payload.visibility_profile?.appearance_template).toBe('ordinary')
    expect(payload.visibility_profile?.visible_equipment).toHaveLength(5)
  })

  it('renders 100% read-only view mode hiding historical records by default until toggled open', async () => {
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
        visible_equipment: [
          { value: '木製旅杖', status: 'confirmed' },
          { value: '破損舊弓', status: 'historical' },
        ],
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
    expect(wrapper.text()).toContain('木製旅杖')
    expect(wrapper.text()).toContain('星詠塔逃亡者')
    expect(wrapper.text()).toContain('疑似')
    expect(wrapper.text()).toContain('星歷 1100 年 4 月 12 日 09:15')

    // Historical entries & Star Calendar ledger are collapsed by default
    expect(wrapper.text()).not.toContain('破損舊弓')
    expect(wrapper.text()).not.toContain('舊港守夜人')
    expect(wrapper.find('.ro-history-box').exists()).toBe(false)

    const toggleBtn = wrapper.find('.btn-past-records-toggle')
    expect(toggleBtn.exists()).toBe(true)
    expect(toggleBtn.attributes('aria-expanded')).toBe('false')
    expect(toggleBtn.text()).toContain('查看過往紀錄')

    // Clicking toggle reveals historical items + Append-Only Star Calendar ledger
    await toggleBtn.trigger('click')
    expect(toggleBtn.attributes('aria-expanded')).toBe('true')
    expect(toggleBtn.text()).toContain('收合過往紀錄')
    expect(wrapper.text()).toContain('破損舊弓')
    expect(wrapper.text()).toContain('舊港守夜人')
    expect(wrapper.text()).toContain('過往')
    expect(wrapper.find('.ro-history-box').exists()).toBe(true)

    // Clicking again collapses them back
    await toggleBtn.trigger('click')
    expect(wrapper.text()).not.toContain('破損舊弓')
    expect(wrapper.text()).not.toContain('舊港守夜人')
    expect(wrapper.find('.ro-history-box').exists()).toBe(false)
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

  it('supports custom race enforcement, expandable natural-language creation, immersive preview card, and zero jargon', async () => {
    const worldRaces = [
      { key: 'human', label: '人類', playable: true, entity_kind: 'sentient', public_description: '常人' },
      { key: 'vampire_kin', label: '血族', playable: true, entity_kind: 'sentient', translations: { en: 'Vampire Kin', 'zh-TW': '血族' }, public_description: '夜行血脈' },
      { key: 'dog', label: '狗', playable: false, entity_kind: 'creature', translations: { en: 'Dog', 'zh-TW': '狗' }, public_description: '犬隻' },
    ]
    const wrapper = mount(CharacterCardModal, {
      props: {
        open: true,
        mode: 'create',
        character: null,
        saving: false,
        worldRaces,
        previewing: false,
        previewError: null,
        previewResult: null,
      },
    })

    // Dynamic playable WorldPack race rendered, non-playable creature excluded from selector
    expect(wrapper.text()).toContain('血族')
    expect(wrapper.findAll('.race-chip').some((el) => el.text().includes('狗'))).toBe(false)
    const customRaceBtn = wrapper.find('.race-chip.is-custom-race')
    expect(customRaceBtn.exists()).toBe(true)

    // Clicking custom race automatically expands advanced panel and requires description
    await customRaceBtn.trigger('click')
    const textarea = wrapper.find('#advanced-description')
    expect(textarea.exists()).toBe(true)

    // Attempting preview with empty description shows accessible error and does not emit preview
    await wrapper.find('.btn-preview').trigger('click')
    expect(textarea.attributes('aria-invalid')).toBe('true')
    expect(wrapper.find('#advanced-desc-error').exists()).toBe(true)
    expect(wrapper.emitted('preview')).toBeFalsy()

    // Enter description & request preview -> emits preview with custom_race_requested=true and clean overrides
    await textarea.setValue('我叫亞瑟，是一名披著灰斗篷的翼人劍客，身上帶著兩塊金塊')
    await wrapper.find('.btn-preview').trigger('click')
    const previewEmitted = wrapper.emitted('preview')
    expect(previewEmitted).toBeTruthy()
    expect(previewEmitted![0][0].custom_race_requested).toBe(true)
    expect(previewEmitted![0][0].explicit_overrides?.race).toBeUndefined()

    // Simulate preview result returned from backend
    await wrapper.setProps({
      previewResult: {
        preview_token: 'prev_01jtest',
        expires_in_sec: 900,
        world_id: 'world_medieval',
        character_name: '亞瑟',
        display_traveler_name: '亞瑟',
        race: '翼人',
        is_new_world_race: true,
        gender: '男性',
        body_type: '修長',
        appearance_notes: '背生灰羽微收於斗篷下的劍客',
        appearance_notes_en: 'A slender winged traveler with grey feathers tucked under a cloak',
        origin_label: '旅人',
        equipped_items: [{ name: '略顯陳舊的鐵長劍', was_downgraded: true }],
        carried_items: [],
        wallet_copper: 50,
        gold_bars: 2,
        wealth_notes: [],
        traits: [{ type: 'skill', value: '基礎劍術' }],
        downgraded_notices: ['破滅神劍 ➔ 略顯陳舊的鐵長劍'],
      },
    })

    const modalText = wrapper.text()
    expect(modalText).toContain('角色預覽確認卡')
    expect(modalText).toContain('亞瑟')
    expect(modalText).toContain('新納入世界血脈')
    expect(modalText).toContain('略顯陳舊的鐵長劍')
    expect(modalText).toContain('2 塊金塊')
    expect(modalText).toContain('基礎劍術')
    expect(modalText).toContain('初入世間之物多為尋常器用')
    // Zero programming jargon allowed in player-facing preview card
    expect(modalText).not.toMatch(/Tier\s*1|Layer\s*1|preview_token|JSON|Enum|LLM|AI\s*轉譯|降級/i)

    // Confirm creation -> emits preview_token + mandatory age & starting_star_time
    await wrapper.find('form').trigger('submit')
    const createEmitted = wrapper.emitted('create')
    expect(createEmitted).toBeTruthy()
    expect(createEmitted![0][0].preview_token).toBe('prev_01jtest')
    expect(createEmitted![0][0].age).toBe(20)
  })

  it('supports optional starting location selection (preset and custom) with tavern fallback', async () => {
    const wrapper = mount(CharacterCardModal, {
      props: {
        open: true,
        mode: 'create',
        character: null,
        saving: false,
      },
    })

    // 1. Selecting a preset location emits starting_location
    await wrapper.find('#char-starting-location').setValue('迷霧森林')
    await wrapper.find('form').trigger('submit')
    let emitted = wrapper.emitted('create')
    expect(emitted).toBeTruthy()
    expect(emitted![0][0].starting_location).toBe('迷霧森林')

    // 2. Selecting custom location shows text input and emits custom value
    await wrapper.find('#char-starting-location').setValue('__custom__')
    await wrapper.find('#char-starting-location-custom').setValue('森林部落帳篷')
    await wrapper.find('form').trigger('submit')
    emitted = wrapper.emitted('create')
    expect(emitted![1][0].starting_location).toBe('森林部落帳篷')

    // 3. Resetting to default hub omits starting_location (backend defaults to 港邊酒館)
    await wrapper.find('#char-starting-location').setValue('')
    await wrapper.find('form').trigger('submit')
    emitted = wrapper.emitted('create')
    expect(emitted![2][0].starting_location).toBeUndefined()
  })

  it('allows keeping suspected entries and deleting suspected or confirmed private identity notes while keeping visible_equipment confirmed and historical locked (BOB-38)', async () => {
    const character: PlayerCharacter = {
      id: 'char-bob38-modal',
      user_sub: 'sub-1',
      name: '維亞',
      is_active: true,
      age: 17,
      birth_star_year: 1084,
      starting_star_time: { year: 1101, month: 1, day: 1, hour: 8, minute: 0 },
      current_star_time: { year: 1101, month: 1, day: 29, hour: 14, minute: 34 },
      visibility_profile: {
        race: '人類',
        gender: '女性',
        body_type: '勻稱',
        appearance_template: 'ordinary',
        appearance_notes: '小麥色皮膚',
        visible_equipment: [
          { value: '弓', status: 'confirmed' },
          { value: '坦露的胸膛', status: 'suspected', note: '外觀疑點' },
        ],
      },
      identity_card: {
        names: [{ value: '支亞', status: 'suspected', note: '故事中自報姓名' }],
        origins: [{ value: '森林部族', status: 'confirmed' }],
        titles: [
          { value: '森林部族族長之女', status: 'confirmed' },
          { value: '被強暴而沒有穿衣服', status: 'suspected', note: '誤判稱號' },
          { value: '舊港守夜人', status: 'historical' },
        ],
        skills: [],
        passives: [],
        items: [],
        backstory: '',
      },
      card_history: [],
    }

    const wrapper = mount(CharacterCardModal, {
      props: {
        open: true,
        mode: 'view',
        character,
        saving: false,
      },
    })

    // Pending banner reports 3 suspected entries across public + private sections
    expect(wrapper.find('.suspected-pending-banner').text()).toContain('3')

    // Keep buttons appear ONLY on the 3 suspected entries; delete buttons appear on the 3 suspected entries + 2 confirmed private notes (origins + titles)
    // Public confirmed visible_equipment ("弓") and historical ("舊港守夜人") have zero action buttons.
    expect(wrapper.findAll('.btn-suspected-keep')).toHaveLength(3)
    expect(wrapper.findAll('.btn-suspected-delete')).toHaveLength(5)
    const publicSection = wrapper.find('.card-fieldset.is-public')
    expect(publicSection.findAll('.btn-suspected-keep')).toHaveLength(1)
    expect(publicSection.findAll('.btn-suspected-delete')).toHaveLength(1)

    // Keep suspected name "支亞"
    const keepButtons = wrapper.findAll('.btn-suspected-keep')
    await keepButtons[1]!.trigger('click')
    expect(wrapper.emitted('resolve-suspected')?.[0]?.[0]).toEqual({
      section: 'names',
      value: '支亞',
      action: 'keep',
    })

    // Click delete on suspected "被強暴而沒有穿衣服" (index 4: equip(0), names(1), origins(2), confirmed title(3), suspected title(4))
    await wrapper.findAll('.btn-suspected-delete')[4]!.trigger('click')
    expect(wrapper.find('.suspected-confirm-prompt').text()).toContain('確定永久刪除')
    await wrapper.find('.btn-suspected-cancel').trigger('click')
    expect(wrapper.find('.suspected-confirm-prompt').exists()).toBe(false)
    expect(wrapper.emitted('resolve-suspected')).toHaveLength(1)

    // Confirm inline delete on suspected title -> emits delete payload
    await wrapper.findAll('.btn-suspected-delete')[4]!.trigger('click')
    await wrapper.find('.btn-suspected-confirm-delete').trigger('click')
    expect(wrapper.emitted('resolve-suspected')?.[1]?.[0]).toEqual({
      section: 'titles',
      value: '被強暴而沒有穿衣服',
      action: 'delete',
    })

    // Confirm inline delete on confirmed private title "森林部族族長之女" (index 3) -> emits delete payload
    await wrapper.findAll('.btn-suspected-delete')[3]!.trigger('click')
    await wrapper.find('.btn-suspected-confirm-delete').trigger('click')
    expect(wrapper.emitted('resolve-suspected')?.[2]?.[0]).toEqual({
      section: 'titles',
      value: '森林部族族長之女',
      action: 'delete',
    })

    // Expanding historical records still keeps historical entries completely locked with no buttons
    await wrapper.find('.btn-past-records-toggle').trigger('click')
    const historicalItem = wrapper.find('.timeline-item.status-historical')
    expect(historicalItem.text()).toContain('舊港守夜人')
    expect(historicalItem.findAll('button')).toHaveLength(0)
  })

  it('shows loading spinner, disables action buttons to prevent double submit, and renders error banner when resolvingSuspected is active (BOB-38)', async () => {
    const character: PlayerCharacter = {
      id: 'char-bob38-loading',
      user_sub: 'sub-1',
      name: '維亞',
      is_active: true,
      age: 17,
      birth_star_year: 1084,
      starting_star_time: { year: 1101, month: 1, day: 1, hour: 8, minute: 0 },
      current_star_time: { year: 1101, month: 1, day: 29, hour: 14, minute: 34 },
      visibility_profile: {
        race: '人類',
        gender: '女性',
        body_type: '勻稱',
        appearance_template: 'ordinary',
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
      card_history: [],
    }

    const wrapper = mount(CharacterCardModal, {
      props: {
        open: true,
        mode: 'view',
        character,
        saving: false,
        resolvingSuspected: true,
        resolvingSuspectedTarget: {
          characterId: 'char-bob38-loading',
          section: 'names',
          value: '支亞',
          action: 'keep',
        },
        suspectedError: '無法更新這筆待確認紀錄',
      },
    })

    const keepButtons = wrapper.findAll('.btn-suspected-keep')
    expect(keepButtons).toHaveLength(2)
    expect(keepButtons[0]!.text()).toContain('保留中')
    expect(keepButtons[0]!.find('.suspected-spinner').exists()).toBe(true)
    expect((keepButtons[0]!.element as HTMLButtonElement).disabled).toBe(true)
    expect((keepButtons[1]!.element as HTMLButtonElement).disabled).toBe(true)

    // Clicking disabled keep button while resolving must not emit duplicate events
    await keepButtons[0]!.trigger('click')
    await keepButtons[1]!.trigger('click')
    expect(wrapper.emitted('resolve-suspected')).toBeUndefined()
    expect(wrapper.find('.suspected-error-banner').text()).toContain('無法更新這筆待確認紀錄')
  })

  it('supports stunning appearance template and renders zero-jargon narrative impressions in view mode', async () => {
    const createWrapper = mount(CharacterCardModal, {
      props: {
        open: true,
        mode: 'create',
        character: null,
        saving: false,
      },
    })
    const tplOptions = createWrapper.findAll('#char-appearance-tpl option')
    expect(tplOptions.some((o) => (o.element as HTMLOptionElement).value === 'stunning' && o.text().includes('出眾容貌'))).toBe(true)

    const character: PlayerCharacter = {
      id: 'char-bob44-imp',
      user_sub: 'sub-bob44',
      name: '無名旅人',
      is_active: true,
      age: 22,
      birth_star_year: 1078,
      starting_star_time: { year: 1100, month: 1, day: 1, hour: 12, minute: 0 },
      current_star_time: { year: 1100, month: 1, day: 1, hour: 12, minute: 0 },
      visibility_profile: {
        race: '精靈',
        gender: '女性',
        body_type: '纖細',
        appearance_template: 'stunning',
        appearance_notes: '出眾容貌，清冽絕美令人過目難忘',
        visible_equipment: [],
      },
      narrative_impressions: {
        demeanor_note: 'striking',
        bearing_note: 'commanding',
        martial_note: 'menacing',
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
      card_history: [],
    }

    const viewWrapper = mount(CharacterCardModal, {
      props: {
        open: true,
        mode: 'view',
        character,
        saving: false,
      },
    })
    const strip = viewWrapper.find('.impression-strip')
    expect(strip.exists()).toBe(true)
    const stripText = strip.text()
    expect(stripText).toContain('姿容出眾')
    expect(stripText).not.toMatch(/\d+%?|allure|presence|threat|charm/i)
  })

  it('BOB-39: renders qualitative stature, attribute tiers, and mutable traits with zero numbers', () => {
    const character: PlayerCharacter = {
      id: 'char-bob39-ui',
      user_sub: 'sub-bob39',
      name: '無名旅人',
      is_active: true,
      age: 24,
      birth_star_year: 1076,
      starting_star_time: { year: 1100, month: 1, day: 1, hour: 12, minute: 0 },
      current_star_time: { year: 1100, month: 1, day: 1, hour: 12, minute: 0 },
      visibility_profile: {
        race: '龍裔',
        gender: '男性',
        body_type: '高大結實',
        appearance_template: 'ordinary',
        appearance_notes: '紅銅龍鱗的龍裔戰士',
        visible_equipment: [],
      },
      narrative_attributes: {
        growth_stage: 'adult',
        height_impression: 'towering',
        build_impression: '高大結實',
        attribute_tiers: {
          strength: 'pinnacle',
          constitution: 'exceptional',
          agility: 'below_average',
          magic: 'transcendent',
        },
        has_external_bonuses: true,
        external_bonus_labels: ['龍魂聖印'],
        mutable_appearance: {
          hair_color: 'silver_white',
          hair_length: 'short',
          scars: ['左眉斜疤'],
          tattoos: ['右臂焰紋'],
        },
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
      card_history: [],
    }

    const wrapper = mount(CharacterCardModal, {
      props: {
        open: true,
        mode: 'view',
        character,
        saving: false,
      },
    })

    const statureText = wrapper.find('.stature-strip').text()
    expect(statureText).toContain('鶴立雞群')
    expect(statureText).toContain('高大結實')
    expect(statureText).not.toMatch(/\b(cm|kg)\b|\d+/i)

    const mutableText = wrapper.find('.mutable-appearance-strip').text()
    expect(mutableText).toContain('銀白短髮')
    expect(mutableText).toContain('左眉斜疤')
    expect(mutableText).toContain('右臂焰紋')

    const attrText = wrapper.find('.attribute-tier-strip').text()
    expect(attrText).toContain('力量 · 凡俗頂尖')
    expect(attrText).toContain('魔力 · 超越凡俗界限')
    expect(attrText).toContain('龍魂聖印')
    expect(attrText).not.toMatch(/\d+/)
  })
})
