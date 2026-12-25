import { describe, expect, it } from 'vitest'
import { TAVERN_MESSAGES } from '@/i18n/tavernMessages'
import type { NpcProfile } from '@/types/rpg'
import {
  buildAtMentionCandidates,
  buildPerspectiveOptions,
  filterLocationChoices,
  filterSlashCommands,
  filterWeatherChoices,
  parseComposerInput,
  parseCustomTimeDelta,
} from '../compositeComposer'

const SAMPLE_NPCS: NpcProfile[] = [
  {
    id: 'npc-innkeeper',
    name: '老闆娘・艾琳',
    canonicalName: 'Innkeeper · Irene',
    translations: { en: 'Innkeeper · Irene', 'zh-TW': '老闆娘・艾琳' },
    race: '人類',
    avatar: '',
    badgeColor: '#d6a856',
    bio: 'Tavern keeper',
    isActive: true,
    can_speak: true,
  },
  {
    id: 'npc-knight',
    name: '流浪劍士・雷恩',
    canonicalName: 'Wandering Blade · Raine',
    translations: { en: 'Wandering Blade · Raine', 'zh-TW': '流浪劍士・雷恩' },
    race: '半精靈',
    avatar: '',
    badgeColor: '#4cc9f0',
    bio: 'Wandering swordsman',
    isActive: true,
    can_speak: true,
  },
  {
    id: 'npc-away',
    name: '遠行的吟遊詩人',
    canonicalName: 'Departed Bard',
    translations: { en: 'Departed Bard', 'zh-TW': '遠行的吟遊詩人' },
    race: '人類',
    avatar: '',
    badgeColor: '#aaa',
    bio: 'Not here at viewer StarTime',
    isActive: false,
    can_speak: true,
  },
]

describe('compositeComposer utilities', () => {
  it('filters @ mentions to active <= T NPCs only and supports cross-language lookup', () => {
    const zhMatches = buildAtMentionCandidates(SAMPLE_NPCS, 'zh-TW', '艾琳')
    expect(zhMatches).toHaveLength(1)
    expect(zhMatches[0]?.id).toBe('npc-innkeeper')

    const enMatches = buildAtMentionCandidates(SAMPLE_NPCS, 'en', 'raine')
    expect(enMatches).toHaveLength(1)
    expect(enMatches[0]?.id).toBe('npc-knight')

    // Inactive NPC outside <= T causal snapshot must never appear
    const allActive = buildAtMentionCandidates(SAMPLE_NPCS, 'zh-TW', '')
    expect(allActive.some((item) => item.id === 'npc-away')).toBe(false)
  })

  it('parses mixed protagonist, narrator, co-op NPC, action, and hidden /gm lines', () => {
    const copy = TAVERN_MESSAGES['zh-TW'].chat
    const raw = [
      '/narrator 細雨敲打木窗。',
      '@艾琳：今晚的麥酒剛好溫著。',
      '*接過木杯輕啜一口*',
      '謝謝妳，老闆娘。',
      '/gm 讓雷恩先保持沉默',
      '/silent',
    ].join('\n')

    const parsed = parseComposerInput(raw, 'me', SAMPLE_NPCS, 'zh-TW', copy, '無名旅人')
    expect(parsed.inlineSilent).toBe(true)
    expect(parsed.hasGmDirectives).toBe(true)
    expect(parsed.segments).toEqual([
      { kind: 'narrator', content: '細雨敲打木窗。' },
      { kind: 'npc', speaker_id: 'npc-innkeeper', speaker_name: '老闆娘・艾琳', content: '今晚的麥酒剛好溫著。' },
      { kind: 'action', content: '接過木杯輕啜一口' },
      { kind: 'me', content: '謝謝妳，老闆娘。' },
      { kind: 'gm', content: '讓雷恩先保持沉默' },
    ])
  })

  it('applies non-default perspective to un-prefixed lines and creates perspective hotkeys', () => {
    const copy = TAVERN_MESSAGES.en.chat
    const options = buildPerspectiveOptions(SAMPLE_NPCS, 'en', copy)
    expect(options[0]?.hotkeyLabel).toBe('Alt+1')
    expect(options[1]?.hotkeyLabel).toBe('Alt+2')
    expect(options[2]?.hotkeyLabel).toBe('Alt+3')

    const parsed = parseComposerInput('Keep your cloak dry by the fire.', 'npc:npc-innkeeper', SAMPLE_NPCS, 'en', copy, 'Nameless Traveler')
    expect(parsed.segments).toEqual([
      {
        kind: 'npc',
        speaker_id: 'npc-innkeeper',
        speaker_name: '老闆娘・艾琳',
        content: 'Keep your cloak dry by the fire.',
      },
    ])
  })

  it('filters two-tier English slash commands, all 13 weathers, custom time delta, and custom move locations', () => {
    const copy = TAVERN_MESSAGES['zh-TW'].chat
    const weatherCmds = filterSlashCommands('wea', copy)
    expect(weatherCmds[0]?.command).toBe('/weather')

    const allWeathers = filterWeatherChoices('', 'zh-TW')
    expect(allWeathers).toHaveLength(13)
    expect(filterWeatherChoices('overcast', 'zh-TW')[0]?.value).toBe('陰雲密佈')
    expect(filterWeatherChoices('狂風', 'zh-TW').map((w) => w.value)).toEqual(['狂風呼嘯', '狂風暴雪'])

    expect(parseCustomTimeDelta('+2d', 'zh-TW')).toEqual({ days: 2, label: '+2 天' })
    expect(parseCustomTimeDelta('5h', 'en')).toEqual({ hours: 5, label: '+5h' })
    expect(parseCustomTimeDelta('invalid', 'en')).toBeNull()

    const locs = filterLocationChoices('秘境遺跡', [{ id: 'loc-1', name: '港邊酒館' }], 'zh-TW')
    expect(locs.some((l) => l.value === '秘境遺跡' && l.isCustom)).toBe(true)
  })
})
