import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LOCALE,
  GOOGLE_GIS_LOCALE_MAP,
  LOGIN_MESSAGES,
  SUPPORTED_LOCALES,
  detectBrowserLocale,
  matchLocaleTag,
} from '@/i18n/locales'
import { STORY_MESSAGES } from '@/i18n/storyMessages'
import { STORYBOOK_MESSAGES } from '@/i18n/storybookMessages'
import { WORLD_MAP_MESSAGES } from '@/i18n/worldMapMessages'
import {
  translateAppearanceLabel,
  translateAttributeTiers,
  translateMutableAppearanceSummary,
  translateNarrativeImpressions,
  translateNpcInfo,
  translateRaceInfo,
  translateStatureImpression,
} from '@/i18n/gameTerms'
import { DEFAULT_CALENDARS, formatLocalCalendarYear, formatStarYear } from '@/utils/starCalendar'

describe('11-locale dictionary and browser detection', () => {
  it('supports exactly the 11 canonical Taleweaving locales with en as default', () => {
    expect(DEFAULT_LOCALE).toBe('en')
    expect(SUPPORTED_LOCALES).toEqual([
      'en',
      'zh-CN',
      'zh-TW',
      'ja',
      'ko',
      'es',
      'pt-BR',
      'fr',
      'de',
      'ru',
      'id',
    ])

    for (const locale of SUPPORTED_LOCALES) {
      const msg = LOGIN_MESSAGES[locale]
      expect(msg.pageTitle).toContain('Taleweaving')
      expect(msg.heroAlt).toBe('Taleweaving')
      expect(msg.googleButtonAriaLabel).toContain('Taleweaving')
      expect(msg.realmSubtitle).toBeTruthy()
      expect(msg.portalTitle).toBeTruthy()
      expect(msg.portalSubtitle).toBeTruthy()
      expect(msg.dividerLabel).toBeTruthy()
      expect(msg.loadingGateHint).toBeTruthy()
      expect(msg.lockNotice).toBeTruthy()
      expect(GOOGLE_GIS_LOCALE_MAP[locale]).toBeTruthy()

      // Enforce zero out-of-world engineering jargon, guild wording, or rule-breaking card edit claims
      const combined = [
        msg.realmSubtitle,
        msg.portalTitle,
        msg.portalSubtitle,
        msg.dividerLabel,
        msg.googleButtonAriaLabel,
        msg.loadingGateHint,
        msg.lockNotice,
        msg.missingClientIdError,
        msg.authFailedError,
        msg.sdkLoadError,
      ].join(' ')
      expect(combined).not.toMatch(/offset|append-only|scene\.update|WebSocket|WSS|JSON|VITE_/i)
      expect(combined).not.toMatch(/公會|公会|ギルド|길드|guild|gremio|guilda|guilde|gilde|гильд|serikat/i)
      expect(combined).not.toContain('星歷動態酒館')
      expect(combined).not.toContain('自由混搭身份卡')
      expect(combined).not.toContain('AI 冒險夥伴')
      expect(combined).not.toContain('即時串流')

      const sb = STORYBOOK_MESSAGES[locale]
      expect(sb.libraryTitle).toBeTruthy()
      expect(sb.backToStory).toBeTruthy()
      expect(sb.backToStory).not.toMatch(/tavern|酒館|酒馆|酒場|선술집|taberna|taverna|taverne|таверн|kedai/i)
      expect(sb.enterLibraryBtn).toBeTruthy()
      expect(sb.chronicleNote).toBeTruthy()
      const sbCombined = JSON.stringify(sb)
      expect(sbCombined).not.toMatch(
        /觀察者|观察者|観察者|관찰자|observer|observador|observateur|beobachter|наблюдател|pengamat|免登入|免登录|ログイン不要|로그인 불필요|Guest Readable|Lectura libre|Leitura livre|Accès libre|Ohne Anmeldung|чтение без входа|Baca Tanpa Masuk/i,
      )
    }
  })

  it('maps Traditional/Simplified Chinese, Portuguese, Indonesian, and base tags accurately', () => {
    expect(matchLocaleTag('zh-TW')).toBe('zh-TW')
    expect(matchLocaleTag('zh-Hant-HK')).toBe('zh-TW')
    expect(matchLocaleTag('zh-MO')).toBe('zh-TW')
    expect(matchLocaleTag('zh-CN')).toBe('zh-CN')
    expect(matchLocaleTag('zh-Hans-SG')).toBe('zh-CN')
    expect(matchLocaleTag('zh')).toBe('zh-CN')
    expect(matchLocaleTag('pt-BR')).toBe('pt-BR')
    expect(matchLocaleTag('pt-PT')).toBe('pt-BR')
    expect(matchLocaleTag('en-US')).toBe('en')
    expect(matchLocaleTag('ja-JP')).toBe('ja')
    expect(matchLocaleTag('ko-KR')).toBe('ko')
    expect(matchLocaleTag('es-419')).toBe('es')
    expect(matchLocaleTag('fr-CA')).toBe('fr')
    expect(matchLocaleTag('de-AT')).toBe('de')
    expect(matchLocaleTag('ru-RU')).toBe('ru')
    expect(matchLocaleTag('id-ID')).toBe('id')
    expect(matchLocaleTag('in')).toBe('id')
  })

  it('detects first matching language from browser preference list and falls back to en', () => {
    expect(detectBrowserLocale(['tlh', 'ja-JP', 'en-US'])).toBe('ja')
    expect(detectBrowserLocale(['zh-Hant', 'en'])).toBe('zh-TW')
    expect(detectBrowserLocale(['fr-FR'])).toBe('fr')
    expect(detectBrowserLocale(['ar-SA', 'th-TH'])).toBe('en')
    expect(detectBrowserLocale([])).toBe('en')
    expect(detectBrowserLocale(null)).toBe('en')
  })

  it('provides immersive jargon-free story copy and non-negative Star Calendar labels for all 11 locales', () => {
    const orion = DEFAULT_CALENDARS[1]
    for (const locale of SUPPORTED_LOCALES) {
      const tm = STORY_MESSAGES[locale]
      expect(tm.header.wsConnected).toBeTruthy()
      expect(tm.header.wsConnected).not.toMatch(/tavern|酒館|酒馆|酒場|선술집|taberna|taverna|taverne|таверн|kedai/i)
      expect(tm.header.subtitle).toBeTruthy()
      expect(tm.sidebar.identityCardHeading).toBeTruthy()
      expect(tm.chat.sendBtn).toBeTruthy()
      expect(tm.chat.showOriginal).toBeTruthy()
      expect(tm.chat.showTranslated).toBeTruthy()
      expect(tm.chat.turnThinkingText).toBeTruthy()
      expect(tm.chat.turnWaitingLongText).toBeTruthy()
      expect(tm.chat.turnBusyBtn).toBeTruthy()
      expect(tm.chat.turnBusyHint).toBeTruthy()
      expect(tm.chat.loadOlderChronicleBtn).toBeTruthy()
      expect(tm.chat.loadingOlderChronicleBtn).toBeTruthy()
      expect(tm.chat.tabStreamingBadge).toBeTruthy()
      expect(tm.chat.searchCharactersBtn).toBeTruthy()
      expect(tm.chat.searchCharactersPlaceholder).toBeTruthy()
      expect(tm.chat.noCharactersMatch).toBeTruthy()
      expect(tm.chat.closeTabAria).toBeTruthy()
      expect(tm.chat.draftBadgeTitle).toBeTruthy()
      expect(tm.chat.tabShortcutsHint).toBeTruthy()
      expect(tm.chat.writingGuideDismissReminder).toBeTruthy()
      expect(tm.chat.inputPlaceholderNewline).toBeTruthy()
      expect(tm.modal.createSubmitBtn).toBeTruthy()

      const combined = JSON.stringify(tm)
      expect(combined).not.toMatch(/offset|append-only|scene\.update|WebSocket|WSS|JSON|HTTP|\bEnum\b|VITE_|鎖定創角|Ollama|VRAM|Redis|go-chat|Laravel Swoole|cache_hit|熱點歷史引擎/i)
      expect(tm.header.signOut).not.toMatch(/公會|公会|ギルド|길드|guild|gremio|guilda|guilde|gilde|гильд|serikat/i)

      const mapMsg = WORLD_MAP_MESSAGES[locale]
      expect(mapMsg.compassTitle).toBeTruthy()
      expect(mapMsg.atlasTitle).toBeTruthy()
      expect(mapMsg.confirmMoveBtn).toBeTruthy()
      const mapCombined = JSON.stringify(mapMsg)
      expect(mapCombined).not.toMatch(/雷達|radar|X\/Y\/Z|AABB|\bchunk\b|offset|JSON|HTTP|WebSocket/i)

      const preStar = formatStarYear(-400, locale)
      const preOrion = formatLocalCalendarYear(900, orion, locale)
      expect(preStar).not.toContain('-400')
      expect(preOrion).not.toContain('-100')

      expect(translateAppearanceLabel('stunning', locale)).toBeTruthy()
      const imps = translateNarrativeImpressions(
        { demeanor_note: 'striking', bearing_note: 'commanding', martial_note: 'menacing' },
        locale,
      )
      expect(imps).toHaveLength(3)
      expect(imps.join(' ')).not.toMatch(/\d|allure|presence|threat|formula/i)

      const humanName = translateRaceInfo('人類', locale).name
      for (const creatureRace of ['狗', '犬類', '馬', '野獸']) {
        const translated = translateNpcInfo('npc-dyn-creature', { name: '小白狗', race: creatureRace, bio: '' }, locale)
        expect(translated.race).toBeTruthy()
        expect(translated.race).not.toBe(humanName)
      }

      const stature = translateStatureImpression(
        { height_impression: 'tall', build_impression: '高大結實' },
        locale,
      )
      expect(stature).toBeTruthy()
      expect(stature).not.toMatch(/\d|cm|kg/i)

      const tiers = translateAttributeTiers(
        {
          attribute_tiers: {
            strength: 'capable',
            constitution: 'ordinary',
            agility: 'below_average',
            magic: 'transcendent',
          },
        },
        locale,
      )
      expect(tiers).toHaveLength(4)
      expect(tiers.map((t) => `${t.label}:${t.tierLabel}`).join(' ')).not.toMatch(/\d/)

      const mutable = translateMutableAppearanceSummary(
        { hair_color: 'golden_blonde', hair_length: 'long_waist' },
        locale,
      )
      expect(mutable).toHaveLength(1)
      expect(mutable[0]).not.toMatch(/_/i)
    }
  })
})
