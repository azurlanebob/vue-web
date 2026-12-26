import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import CharacterChatPane from '@/components/CharacterChatPane.vue'
import { createCharacterSession } from '@/composables/useCharacterSessions'
import { translateNpcInfo } from '@/i18n/gameTerms'
import { STORY_MESSAGES } from '@/i18n/storyMessages'
import { normalizeRoomNpc } from '@/types/rpg'

describe('NPC canonical_name & backend translations (BOB-24)', () => {
  it('prefers backend translations over hardcoded fallback and uses canonicalName for en', () => {
    const dyn = normalizeRoomNpc({
      id: 'npc-dyn-elf-1',
      canonical_name: 'Beautiful Elf',
      name: '美麗的精靈',
      translations: {
        en: 'Beautiful Elf',
        'zh-TW': '美麗的精靈',
        ja: '美しいエルフ',
      },
      race: '精靈',
      is_active: true,
      is_engaged: true,
    })

    expect(dyn.canonicalName).toBe('Beautiful Elf')
    expect(translateNpcInfo(dyn.id, dyn, 'en').name).toBe('Beautiful Elf')
    expect(translateNpcInfo(dyn.id, dyn, 'zh-TW').name).toBe('美麗的精靈')
    expect(translateNpcInfo(dyn.id, dyn, 'ja').name).toBe('美しいエルフ')

    // Canonical fallback when translations map only exists partially for en
    const partial = {
      name: '神秘的鐵匠',
      canonicalName: 'Mysterious Blacksmith',
      translations: { 'zh-TW': '神秘的鐵匠' },
      bio: '',
    }
    expect(translateNpcInfo('npc-dyn-smith', partial, 'en').name).toBe('Mysterious Blacksmith')

    // Preset NPC uses backend translations when supplied, otherwise falls back to NPCS_LOCALIZED
    const customKnight = translateNpcInfo(
      'npc-knight',
      {
        name: '流浪劍士・雷恩',
        canonicalName: 'Wandering Blade · Raine',
        translations: { en: 'Wandering Blade · Raine', 'zh-TW': '流浪劍士・雷恩' },
        bio: '',
      },
      'en',
    )
    expect(customKnight.name).toBe('Wandering Blade · Raine')
    expect(translateNpcInfo('npc-knight', { name: '流浪劍士・雷恩', bio: '' }, 'ja').name).toBe('流浪の剣士・レイン')
  })

  it('renders localized dynamic NPC sender names in CharacterChatPane using session.npcs translations', () => {
    const session = createCharacterSession('char-1')
    session.npcs = [
      normalizeRoomNpc({
        id: 'npc-dyn-elf-99',
        canonical_name: 'Silver-Haired Elf',
        name: '銀髮精靈',
        translations: {
          en: 'Silver-Haired Elf',
          'zh-TW': '銀髮精靈',
          ja: '銀髪のエルフ',
        },
        race: '精靈',
        is_active: true,
        is_engaged: true,
      }),
    ]
    session.messages = [
      {
        id: 'msg-1',
        room_id: 'tavern-1',
        sender_type: 'npc',
        beat_type: 'dialogue',
        sender_id: 'npc-dyn-elf-99',
        sender_name: '銀髮精靈',
        content: 'Good evening, traveler.',
        created_at: '2026-12-23T00:00:00Z',
      },
    ]

    const wrapperEn = mount(CharacterChatPane, {
      props: {
        session,
        active: true,
        locale: 'en',
        wsStatus: 'connected',
        adventurerName: 'Nameless Traveler',
        showOriginalById: {},
        messagesCopy: STORY_MESSAGES.en.chat,
        getNpcAvatar: () => null,
      },
    })
    expect(wrapperEn.text()).toContain('Silver-Haired Elf')

    const wrapperJa = mount(CharacterChatPane, {
      props: {
        session,
        active: true,
        locale: 'ja',
        wsStatus: 'connected',
        adventurerName: '名もなき旅人',
        showOriginalById: {},
        messagesCopy: STORY_MESSAGES.ja.chat,
        getNpcAvatar: () => null,
      },
    })
    expect(wrapperJa.text()).toContain('銀髪のエルフ')
  })

  it('preserves pre-rename historical message sender_name using nameTimeline and <= msg_star_timestamp (BOB-48)', () => {
    const session = createCharacterSession('char-bob48')
    session.npcs = [
      normalizeRoomNpc({
        id: 'npc-dyn-anna',
        canonical_name: 'Anna',
        name: '安娜',
        translations: {
          en: 'Anna',
          'zh-TW': '安娜',
          ja: 'アンナ',
        },
        aliases: ['呼救女子', 'Woman Crying for Help'],
        name_timeline: [
          {
            effective_star_timestamp: 0,
            name: '呼救女子',
            canonical_name: 'Woman Crying for Help',
            translations: {
              en: 'Woman Crying for Help',
              'zh-TW': '呼救女子',
              ja: '助けを求める女性',
            },
          },
          {
            effective_star_timestamp: 57024000810,
            name: '安娜',
            canonical_name: 'Anna',
            translations: {
              en: 'Anna',
              'zh-TW': '安娜',
              ja: 'アンナ',
            },
          },
        ],
        race: '人類',
        appearance_summary: '年輕女性，膚色蒼白，已穿上借來的皮甲與斗篷。',
        appearance_translations: {
          en: 'Young pale-skinned woman wearing borrowed leather armor and a cloak.',
          'zh-TW': '年輕女性，膚色蒼白，已穿上借來的皮甲與斗篷。',
        },
        is_active: true,
        is_engaged: true,
      }),
    ]
    session.messages = [
      {
        id: '01JMSGOLD0000000000000001',
        room_id: 'tavern-1',
        sender_type: 'npc',
        beat_type: 'dialogue',
        sender_id: 'npc-dyn-anna',
        sender_name: '呼救女子',
        star_timestamp: 57024000800,
        content: 'Please help me!',
        created_at: '2026-12-26T00:00:00Z',
      },
      {
        id: '01JMSGNEW0000000000000002',
        room_id: 'tavern-1',
        sender_type: 'npc',
        beat_type: 'dialogue',
        sender_id: 'npc-dyn-anna',
        sender_name: '安娜',
        star_timestamp: 57024000820,
        content: 'Thank you for giving me a name.',
        created_at: '2026-12-26T00:10:00Z',
      },
    ]

    const wrapperZh = mount(CharacterChatPane, {
      props: {
        session,
        active: true,
        locale: 'zh-TW',
        wsStatus: 'connected',
        adventurerName: '無名旅人',
        showOriginalById: {},
        messagesCopy: STORY_MESSAGES['zh-TW'].chat,
        getNpcAvatar: () => null,
      },
    })
    const rowsZh = wrapperZh.findAll('.msg-row')
    expect(rowsZh[0]?.text()).toContain('呼救女子')
    expect(rowsZh[0]?.text()).not.toContain('安娜')
    expect(rowsZh[1]?.text()).toContain('安娜')

    const wrapperEn = mount(CharacterChatPane, {
      props: {
        session,
        active: true,
        locale: 'en',
        wsStatus: 'connected',
        adventurerName: 'Nameless Traveler',
        showOriginalById: {},
        messagesCopy: STORY_MESSAGES.en.chat,
        getNpcAvatar: () => null,
      },
    })
    const rowsEn = wrapperEn.findAll('.msg-row')
    expect(rowsEn[0]?.text()).toContain('Woman Crying for Help')
    expect(rowsEn[1]?.text()).toContain('Anna')

    // Appearance translation overrides static bio cleanly
    expect(translateNpcInfo(session.npcs[0]!.id, session.npcs[0]!, 'en').bio).toBe(
      'Young pale-skinned woman wearing borrowed leather armor and a cloak.',
    )
  })
})
