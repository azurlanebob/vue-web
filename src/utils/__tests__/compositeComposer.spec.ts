import { describe, expect, it } from 'vitest'
import { STORY_MESSAGES } from '@/i18n/storyMessages'
import type { NpcProfile } from '@/types/rpg'
import {
  applyPerspectiveSwitch,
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
    const copy = STORY_MESSAGES['zh-TW'].chat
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
    const copy = STORY_MESSAGES.en.chat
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
    const copy = STORY_MESSAGES['zh-TW'].chat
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

  it('inserts prefix when empty, replaces prefix when prefix-only, and locks line + newline when dialogue exists', () => {
    const copy = STORY_MESSAGES['zh-TW'].chat
    const options = buildPerspectiveOptions(SAMPLE_NPCS, 'zh-TW', copy)
    const meOpt = options[0]!
    const narratorOpt = options[1]!
    const ireneOpt = options[2]!

    // 1. Empty draft + switch to NPC -> inserts prefix
    const s1 = applyPerspectiveSwitch({
      draftText: '',
      caretIndex: 0,
      currentPerspective: 'me',
      targetOption: ireneOpt,
      perspectiveOptions: options,
      locale: 'zh-TW',
    })
    expect(s1.nextDraftText).toBe('@老闆娘・艾琳：')
    expect(s1.nextCaretIndex).toBe('@老闆娘・艾琳：'.length)
    expect(s1.nextPerspective).toBe('npc:npc-innkeeper')

    // 2. Prefix-only line + switch to Narrator -> replaces prefix only
    const s2 = applyPerspectiveSwitch({
      draftText: s1.nextDraftText,
      caretIndex: s1.nextCaretIndex,
      currentPerspective: s1.nextPerspective,
      targetOption: narratorOpt,
      perspectiveOptions: options,
      locale: 'zh-TW',
    })
    expect(s2.nextDraftText).toBe('/narrator ')
    expect(s2.nextPerspective).toBe('narrator')

    // 3. Prefix-only line + switch to Me -> replaces prefix with /me
    const s3 = applyPerspectiveSwitch({
      draftText: s2.nextDraftText,
      caretIndex: s2.nextCaretIndex,
      currentPerspective: s2.nextPerspective,
      targetOption: meOpt,
      perspectiveOptions: options,
      locale: 'zh-TW',
    })
    expect(s3.nextDraftText).toBe('/me ')
    expect(s3.nextPerspective).toBe('me')

    // 4. Dialogue typed under NPC prefix + switch back to Me -> locks NPC line and starts new line with /me
    const s4 = applyPerspectiveSwitch({
      draftText: '@老闆娘・艾琳：汪汪！',
      caretIndex: '@老闆娘・艾琳：汪汪！'.length,
      currentPerspective: 'npc:npc-innkeeper',
      targetOption: meOpt,
      perspectiveOptions: options,
      locale: 'zh-TW',
      activeNpcs: SAMPLE_NPCS,
    })
    expect(s4.nextDraftText).toBe('@老闆娘・艾琳：汪汪！\n/me ')
    expect(s4.nextCaretIndex).toBe(s4.nextDraftText.length)
    expect(s4.nextPerspective).toBe('me')

    // 5. Un-prefixed dialogue under non-default perspective -> locks with old perspective prefix + newline
    const s5 = applyPerspectiveSwitch({
      draftText: '汪汪',
      caretIndex: 2,
      currentPerspective: 'npc:npc-innkeeper',
      targetOption: meOpt,
      perspectiveOptions: options,
      locale: 'zh-TW',
      activeNpcs: SAMPLE_NPCS,
    })
    expect(s5.nextDraftText).toBe('@老闆娘・艾琳：汪汪\n/me ')
    expect(s5.nextPerspective).toBe('me')

    // 6. Middle line replacement preserves subsequent lines
    const s6 = applyPerspectiveSwitch({
      draftText: '/narrator 門開了。\n@老闆娘・艾琳：\n/me 晚安',
      caretIndex: '/narrator 門開了。\n@老闆娘・艾琳：'.length,
      currentPerspective: 'npc:npc-innkeeper',
      targetOption: meOpt,
      perspectiveOptions: options,
      locale: 'zh-TW',
    })
    expect(s6.nextDraftText).toBe('/narrator 門開了。\n/me \n/me 晚安')

    // 7. Prefix-only lines are ignored by parseComposerInput until content is typed
    const emptyPrefixOnly = parseComposerInput('@老闆娘・艾琳：', 'npc:npc-innkeeper', SAMPLE_NPCS, 'zh-TW', copy, '無名旅人')
    expect(emptyPrefixOnly.segments).toEqual([])
    expect(emptyPrefixOnly.hasStorySegments).toBe(false)
  })

  it('includes non-speaking creatures in perspective pills and coerces co-written lines to *action*', () => {
    const copy = STORY_MESSAGES['zh-TW'].chat
    const npcsWithCreature: NpcProfile[] = [
      ...SAMPLE_NPCS,
      {
        id: 'npc-dog',
        name: '小白狗',
        canonicalName: 'White Puppy',
        translations: { en: 'White Puppy', 'zh-TW': '小白狗' },
        race: '狗',
        avatar: '',
        badgeColor: '#ccc',
        bio: 'Small white dog',
        isActive: true,
        entity_kind: 'creature',
        can_speak: false,
      },
    ]

    const options = buildPerspectiveOptions(npcsWithCreature, 'zh-TW', copy)
    const dogOpt = options.find((o) => o.speakerId === 'npc-dog')
    expect(dogOpt).toBeDefined()
    expect(dogOpt?.canSpeak).toBe(false)

    // Co-writing via @creature： or default creature perspective wraps text in *...* and labels as Action
    const parsedDirect = parseComposerInput('@小白狗：「發出低沉而戒備的吠聲」', 'me', npcsWithCreature, 'zh-TW', copy, '無名旅人')
    expect(parsedDirect.segments).toEqual([
      {
        kind: 'npc',
        speaker_id: 'npc-dog',
        speaker_name: '小白狗',
        content: '*發出低沉而戒備的吠聲*',
      },
    ])
    expect(parsedDirect.previewItems[0]?.displayLabel).toBe(`小白狗 · ${copy.perspectiveAction}`)

    const parsedDefault = parseComposerInput('尾巴向下縮著直視你', 'npc:npc-dog', npcsWithCreature, 'zh-TW', copy, '無名旅人')
    expect(parsedDefault.segments[0]?.content).toBe('*尾巴向下縮著直視你*')
  })

  it('includes focus, nearby, and departed NPCs in @ mentions while excluding departed/nearby from perspective pills (BOB-47)', () => {
    const copy = STORY_MESSAGES['zh-TW'].chat
    const tieredNpcs: NpcProfile[] = [
      { ...SAMPLE_NPCS[0]!, sceneTier: 'focus' },
      {
        id: 'npc-nearby-1',
        name: '沉默樵夫',
        canonicalName: 'Quiet Woodsman',
        translations: { en: 'Quiet Woodsman', 'zh-TW': '沉默樵夫' },
        race: '人類',
        avatar: '',
        badgeColor: '#999',
        bio: 'Standing near the gate',
        isActive: true,
        sceneTier: 'nearby',
        can_speak: true,
      },
      {
        id: 'npc-departed-1',
        name: '呼救女子',
        canonicalName: 'Girl Crying for Help',
        translations: { en: 'Girl Crying for Help', 'zh-TW': '呼救女子' },
        race: '人類',
        avatar: '',
        badgeColor: '#aaa',
        bio: 'Walked away down the trail',
        isActive: false,
        sceneTier: 'departed',
        can_speak: true,
      },
    ]

    const mentions = buildAtMentionCandidates(tieredNpcs, 'zh-TW', '')
    expect(mentions.map((m) => m.id)).toEqual(['npc-innkeeper', 'npc-nearby-1', 'npc-departed-1'])
    expect(mentions[1]?.sceneTier).toBe('nearby')
    expect(mentions[2]?.sceneTier).toBe('departed')

    const searchNearby = buildAtMentionCandidates(tieredNpcs, 'zh-TW', '樵夫')
    expect(searchNearby).toHaveLength(1)
    expect(searchNearby[0]?.id).toBe('npc-nearby-1')

    const pills = buildPerspectiveOptions(tieredNpcs, 'zh-TW', copy)
    expect(pills.some((p) => p.speakerId === 'npc-innkeeper')).toBe(true)
    expect(pills.some((p) => p.speakerId === 'npc-nearby-1')).toBe(false)
    expect(pills.some((p) => p.speakerId === 'npc-departed-1')).toBe(false)
  })

  it('matches renamed NPCs by old aliases in @ mentions and co-written prefixes (BOB-48)', () => {
    const copy = STORY_MESSAGES['zh-TW'].chat
    const renamedNpcs: NpcProfile[] = [
      {
        id: 'npc-dyn-anna',
        name: '安娜',
        canonicalName: 'Anna',
        translations: { en: 'Anna', 'zh-TW': '安娜' },
        aliases: ['呼救女子', 'Woman Crying for Help'],
        race: '人類',
        avatar: '',
        badgeColor: '#a78bfa',
        bio: '已穿上皮甲的年輕女性',
        isActive: true,
        isEngaged: true,
        sceneTier: 'focus',
        can_speak: true,
      },
    ]

    const searchOldAlias = buildAtMentionCandidates(renamedNpcs, 'zh-TW', '呼救女子')
    expect(searchOldAlias).toHaveLength(1)
    expect(searchOldAlias[0]?.id).toBe('npc-dyn-anna')
    expect(searchOldAlias[0]?.name).toBe('安娜')

    const parsed = parseComposerInput('@呼救女子：謝謝你的斗篷。', 'me', renamedNpcs, 'zh-TW', copy, '無名旅人')
    expect(parsed.segments[0]?.kind).toBe('npc')
    expect(parsed.segments[0]?.speaker_id).toBe('npc-dyn-anna')
    expect(parsed.segments[0]?.speaker_name).toBe('安娜')
  })

  it('excludes errand companions from both @ mentions and perspective pills (BOB-54)', () => {
    const copy = STORY_MESSAGES['zh-TW'].chat
    const npcs: NpcProfile[] = [
      { ...SAMPLE_NPCS[0]!, sceneTier: 'focus' },
      {
        id: 'npc-errand-1',
        name: '流浪劍士・雷恩',
        canonicalName: 'Wandering Blade · Raine',
        race: '半精靈',
        avatar: '',
        badgeColor: '#60a5fa',
        bio: 'On an errand',
        isActive: false,
        sceneTier: 'errand',
        errand: {
          status: 'traveling_to_errand',
          errand_location: '鐵匠鋪',
          reunion_location: '港邊酒館',
        },
        can_speak: true,
      },
    ]

    const mentions = buildAtMentionCandidates(npcs, 'zh-TW', '')
    expect(mentions.map((m) => m.id)).toEqual(['npc-innkeeper'])

    const pills = buildPerspectiveOptions(npcs, 'zh-TW', copy)
    expect(pills.some((p) => p.speakerId === 'npc-errand-1')).toBe(false)
  })

  it('numbers duplicate NPC callouts 1/2/3 stably while leaving singletons untouched and exposing appearance hints', () => {
    const copy = STORY_MESSAGES['zh-TW'].chat
    const dupNpcs: NpcProfile[] = [
      {
        id: 'npc-w-2',
        name: '港邊市集的女子',
        canonicalName: 'Woman at Harbor Market',
        race: '人類',
        avatar: '',
        badgeColor: '#c88',
        bio: '戴著亞麻頭巾的高挑女子',
        appearanceSummary: '戴著亞麻頭巾的高挑女子',
        isActive: true,
        isEngaged: true,
        sceneTier: 'focus',
        can_speak: true,
        discoveredStarTimestamp: 200,
      },
      {
        id: 'npc-w-1',
        name: '港邊市集的女子',
        canonicalName: 'Woman at Harbor Market',
        race: '人類',
        avatar: '',
        badgeColor: '#c88',
        bio: '穿著深藍圍裙的捲髮女子',
        appearanceSummary: '穿著深藍圍裙的捲髮女子',
        isActive: true,
        isEngaged: true,
        sceneTier: 'focus',
        can_speak: true,
        discoveredStarTimestamp: 100,
      },
      {
        id: 'npc-m-solo',
        name: '港邊市集的男子',
        canonicalName: 'Man at Harbor Market',
        race: '人類',
        avatar: '',
        badgeColor: '#88c',
        bio: '搬運木箱的男子',
        appearanceSummary: '搬運木箱的男子',
        isActive: true,
        isEngaged: true,
        sceneTier: 'focus',
        can_speak: true,
        discoveredStarTimestamp: 300,
      },
    ]

    const mentions = buildAtMentionCandidates(dupNpcs, 'zh-TW', '')
    const w1 = mentions.find((m) => m.id === 'npc-w-1')
    const w2 = mentions.find((m) => m.id === 'npc-w-2')
    const mSolo = mentions.find((m) => m.id === 'npc-m-solo')
    expect(w1?.name).toBe('港邊市集的女子 1')
    expect(w2?.name).toBe('港邊市集的女子 2')
    expect(mSolo?.name).toBe('港邊市集的男子')
    expect(w2?.appearanceHint).toContain('亞麻頭巾')

    // Filtering @ mentions by appearance keyword matches the specific woman
    const byAppearance = buildAtMentionCandidates(dupNpcs, 'zh-TW', '亞麻頭巾')
    expect(byAppearance.map((m) => m.id)).toEqual(['npc-w-2'])

    // Perspective pills & @name parsing distinguish #1 vs #2
    const parsed = parseComposerInput('@港邊市集的女子 2：一條魚多少錢？', 'me', dupNpcs, 'zh-TW', copy, '無名旅人')
    expect(parsed.segments[0]?.speaker_id).toBe('npc-w-2')
    expect(parsed.segments[0]?.speaker_name).toBe('港邊市集的女子 2')
  })
})
