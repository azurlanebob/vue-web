import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import CharacterChatPane from '@/components/CharacterChatPane.vue'
import { createCharacterSession } from '@/composables/useCharacterSessions'
import { translateNpcInfo } from '@/i18n/gameTerms'
import { TAVERN_MESSAGES } from '@/i18n/tavernMessages'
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
        messagesCopy: TAVERN_MESSAGES.en.chat,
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
        messagesCopy: TAVERN_MESSAGES.ja.chat,
        getNpcAvatar: () => null,
      },
    })
    expect(wrapperJa.text()).toContain('銀髪のエルフ')
  })
})
