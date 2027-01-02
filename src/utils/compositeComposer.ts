import type { SupportedLocale } from '@/i18n/locales'
import type { StoryMessages } from '@/i18n/storyMessages'
import {
  STANDARD_WEATHER_CATALOG,
  translateLocationDisplay,
  translateNpcInfo,
  translateTimeOfDay,
  translateWeather,
} from '@/i18n/gameTerms'
import type { CalendarConfig, ComposerSegment, ComposerSegmentKind, NpcProfile, WorldLocationOption } from '@/types/rpg'
import type { StagedTimeAdvanceKey } from '@/composables/useCharacterSessions'
import { formatLocalCalendarYear, formatStarYear } from './starCalendar'

export interface PerspectiveOption {
  key: string
  kind: 'me' | 'narrator' | 'npc'
  speakerId?: string
  speakerName: string
  label: string
  hotkeyLabel: string
  canSpeak?: boolean
}

export interface ParsedLinePreview {
  lineNumber: number
  kind: ComposerSegmentKind
  speakerId?: string
  speakerName?: string
  displayLabel: string
  content: string
}

export interface ParsedCompositeDraft {
  segments: ComposerSegment[]
  previewItems: ParsedLinePreview[]
  inlineSilent: boolean
  hasGmDirectives: boolean
  hasStorySegments: boolean
}

export type SlashCommandName =
  | 'narrator'
  | 'action'
  | 'me'
  | 'gm'
  | 'silent'
  | 'weather'
  | 'time'
  | 'period'
  | 'move'
  | 'calendar'

export interface SlashCommandDef {
  name: SlashCommandName
  tier: 'writing' | 'scene'
  command: string
  syntax: string
  description: string
  example: string
  hasSubmenu: boolean
  keywords: string[]
}

export interface AtMentionCandidate {
  id: string
  name: string
  raceLabel: string
  appearanceHint?: string
  avatar: string
  mobility?: NpcProfile['mobility']
  sceneTier?: NpcProfile['sceneTier']
  searchText: string
}

function truncateAppearanceHint(raw: string | undefined, maxLen = 22): string {
  const s = (raw || '').replace(/\s+/g, ' ').trim()
  if (!s) return ''
  return s.length > maxLen ? `${s.slice(0, maxLen)}…` : s
}

/**
 * Computes locale-aware display labels for a list of NPCs and appends deterministic
 * numeric suffixes (` 1`, ` 2`, ` 3`, ...) whenever 2+ entries share the same name.
 * Unique singleton names remain unchanged.
 */
export function buildDisambiguatedNpcLabelMap(
  npcs: Array<{
    id: string
    name: string
    canonicalName?: string
    translations?: Record<string, string>
    race: string
    bio?: string
    discoveredStarTimestamp?: number
  }>,
  locale: SupportedLocale,
  worldRaces?: Array<{ key: string; label: string; translations?: Record<string, string>; public_description?: string }>,
): Map<string, { name: string; race: string; isDuplicate: boolean }> {
  const resolved = new Map<string, { name: string; race: string; isDuplicate: boolean }>()
  const counts = new Map<string, number>()
  const groups = new Map<string, number[]>()

  const translated = npcs.map((n, idx) => {
    const info = translateNpcInfo(
      n.id,
      {
        name: n.name,
        canonicalName: n.canonicalName,
        translations: n.translations,
        race: n.race,
        bio: n.bio ?? '',
      },
      locale,
      worldRaces,
    )
    const key = info.name.trim().toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
    const arr = groups.get(key) ?? []
    arr.push(idx)
    groups.set(key, arr)
    return { id: n.id, baseName: info.name.trim(), race: info.race || n.race || '', key, ts: n.discoveredStarTimestamp ?? 0 }
  })

  const usedNames = new Set<string>()
  for (const item of translated) {
    if ((counts.get(item.key) ?? 0) < 2 && item.key) {
      usedNames.add(item.key)
    }
  }

  for (const [key, indices] of groups.entries()) {
    if (!key || indices.length < 2) {
      for (const idx of indices) {
        const it = translated[idx]
        if (it) resolved.set(it.id, { name: it.baseName, race: it.race, isDuplicate: false })
      }
      continue
    }
    const ordered = [...indices].sort((a, b) => {
      const ta = translated[a]!.ts
      const tb = translated[b]!.ts
      if (ta !== tb) return ta - tb
      return translated[a]!.id.localeCompare(translated[b]!.id)
    })
    let seq = 1
    for (const idx of ordered) {
      const it = translated[idx]!
      let candidate = ''
      while (true) {
        candidate = `${it.baseName} ${seq}`
        seq++
        if (!usedNames.has(candidate.toLowerCase())) break
      }
      usedNames.add(candidate.toLowerCase())
      resolved.set(it.id, { name: candidate, race: it.race, isDuplicate: true })
    }
  }
  return resolved
}

export interface TimeDeltaSpec {
  hours?: number
  days?: number
  months?: number
  label: string
}

const PERIOD_ALIASES: Record<string, string[]> = {
  清晨: ['morning', 'dawn', 'sunrise', '清晨', '早上', '早朝', '새벽'],
  正午: ['noon', 'midday', 'day', '正午', '中午', '낮'],
  黃昏: ['dusk', 'sunset', 'twilight', 'afternoon', '黃昏', '傍晚', '黄昏'],
  深夜: ['night', 'midnight', 'evening', 'late', '深夜', '晚上', '밤'],
}

export const STANDARD_PERIODS = ['清晨', '正午', '黃昏', '深夜'] as const

export interface PerspectiveSwitchParams {
  draftText: string
  caretIndex: number
  currentPerspective: string
  targetOption: PerspectiveOption
  perspectiveOptions: PerspectiveOption[]
  locale: SupportedLocale
  activeNpcs?: NpcProfile[]
  publicProtagonistLabel?: string
  worldRaces?: Array<{ key: string; label: string; translations?: Record<string, string>; public_description?: string }>
}

export interface PerspectiveSwitchResult {
  nextDraftText: string
  nextCaretIndex: number
  nextPerspective: string
}

export function perspectivePrefixForOption(opt: PerspectiveOption, locale: SupportedLocale): string {
  if (opt.kind === 'me') return '/me '
  if (opt.kind === 'narrator') return '/narrator '
  const colon = locale.startsWith('zh') || locale === 'ja' ? '：' : ': '
  return `@${opt.label}${colon}`
}

function isPrefixOnlyLine(trimmedLine: string): boolean {
  if (!trimmedLine) return false
  if (/^\/(me|narrator|旁白|action|gm|導演)$/i.test(trimmedLine)) {
    return true
  }
  const zhIdx = trimmedLine.indexOf('：')
  const enIdx = trimmedLine.indexOf(':')
  let idx = -1
  if (zhIdx > 0 && enIdx > 0) {
    idx = Math.min(zhIdx, enIdx)
  } else {
    idx = Math.max(zhIdx, enIdx)
  }
  if (idx <= 0) return false
  const rawPrefix = trimmedLine.slice(0, idx).trim()
  const rawBody = trimmedLine.slice(idx + 1).trim()
  const maxLen = trimmedLine.startsWith('@') ? 64 : 24
  if (!rawPrefix || rawBody !== '') return false
  if (rawPrefix.length > maxLen || /[。，,!?！？/"]/.test(rawPrefix) || /^\d+$/.test(rawPrefix)) {
    return false
  }
  return true
}

export function applyPerspectiveSwitch(params: PerspectiveSwitchParams): PerspectiveSwitchResult {
  const text = params.draftText.replace(/\r\n/g, '\n')
  const pos = Math.min(Math.max(params.caretIndex, 0), text.length)
  const lineStart = text.lastIndexOf('\n', pos - 1) + 1
  const nextNewline = text.indexOf('\n', pos)
  const lineEnd = nextNewline === -1 ? text.length : nextNewline
  const lineText = text.slice(lineStart, lineEnd)
  const trimmed = lineText.trim()
  const targetPrefix = perspectivePrefixForOption(params.targetOption, params.locale)

  if (trimmed === '' || isPrefixOnlyLine(trimmed)) {
    const nextDraftText = text.slice(0, lineStart) + targetPrefix + text.slice(lineEnd)
    return {
      nextDraftText,
      nextCaretIndex: lineStart + targetPrefix.length,
      nextPerspective: params.targetOption.key,
    }
  }

  let hasExplicitPrefix = false
  let effectiveLineKey = params.currentPerspective
  const low = trimmed.toLowerCase()

  if (low.startsWith('/me ')) {
    hasExplicitPrefix = true
    effectiveLineKey = 'me'
  } else if (low.startsWith('/narrator ') || low.startsWith('/旁白 ')) {
    hasExplicitPrefix = true
    effectiveLineKey = 'narrator'
  } else if (
    low.startsWith('/action ') ||
    low.startsWith('/gm ') ||
    low.startsWith('/導演 ') ||
    low === '/silent' ||
    low.startsWith('/silent ')
  ) {
    hasExplicitPrefix = true
    effectiveLineKey = '__explicit_other__'
  } else {
    const split = splitSpeakerColon(trimmed)
    if (split) {
      hasExplicitPrefix = true
      const pLow = split.prefix.toLowerCase()
      const cleanLow = pLow.replace(/^@+/, '').trim()
      if (pLow === '旁白' || pLow === '故事旁白' || pLow === 'narrator' || pLow === '【旁白】') {
        effectiveLineKey = 'narrator'
      } else if (
        pLow === '我' ||
        pLow === 'me' ||
        (params.publicProtagonistLabel && pLow === params.publicProtagonistLabel.toLowerCase())
      ) {
        effectiveLineKey = 'me'
      } else if (pLow === 'gm' || pLow === '導演') {
        effectiveLineKey = '__explicit_other__'
      } else {
        const matchedFromOpts = params.perspectiveOptions.find(
          (o) =>
            o.kind === 'npc' &&
            (o.label.toLowerCase() === cleanLow || o.speakerName.toLowerCase() === cleanLow),
        )
        if (matchedFromOpts) {
          effectiveLineKey = matchedFromOpts.key
        } else if (params.activeNpcs) {
          const matchedNpc = matchNpcByPrefix(split.prefix, params.activeNpcs, params.locale, params.worldRaces)
          effectiveLineKey = matchedNpc ? `npc:${matchedNpc.id}` : '__explicit_other__'
        } else {
          effectiveLineKey = '__explicit_other__'
        }
      }
    } else if (trimmed.length >= 3 && trimmed.startsWith('*') && trimmed.endsWith('*')) {
      hasExplicitPrefix = true
      effectiveLineKey = '__explicit_other__'
    }
  }

  if (effectiveLineKey === params.targetOption.key) {
    return {
      nextDraftText: text,
      nextCaretIndex: pos,
      nextPerspective: params.targetOption.key,
    }
  }

  const oldOpt =
    params.perspectiveOptions.find((o) => o.key === params.currentPerspective) ?? params.perspectiveOptions[0]
  const oldPrefix = oldOpt ? perspectivePrefixForOption(oldOpt, params.locale) : '/me '
  const lockedLine = hasExplicitPrefix ? lineText.trimEnd() : `${oldPrefix}${lineText.trimStart()}`
  const replacement = `${lockedLine}\n${targetPrefix}`
  const nextDraftText = text.slice(0, lineStart) + replacement + text.slice(lineEnd)
  return {
    nextDraftText,
    nextCaretIndex: lineStart + replacement.length,
    nextPerspective: params.targetOption.key,
  }
}

export function buildPerspectiveOptions(
  activeNpcs: NpcProfile[],
  locale: SupportedLocale,
  chatCopy: StoryMessages['chat'],
  worldRaces?: Array<{ key: string; label: string; translations?: Record<string, string>; public_description?: string }>,
): PerspectiveOption[] {
  const options: PerspectiveOption[] = [
    {
      key: 'me',
      kind: 'me',
      speakerName: chatCopy.perspectiveMe,
      label: chatCopy.perspectiveMe,
      hotkeyLabel: 'Alt+1',
      canSpeak: true,
    },
    {
      key: 'narrator',
      kind: 'narrator',
      speakerName: chatCopy.perspectiveNarrator,
      label: chatCopy.perspectiveNarrator,
      hotkeyLabel: 'Alt+2',
      canSpeak: true,
    },
  ]

  const labelMap = buildDisambiguatedNpcLabelMap(activeNpcs, locale, worldRaces)
  const visibleNpcs = activeNpcs.filter(
    (n) => n.isActive !== false && n.sceneTier !== 'departed' && n.sceneTier !== 'nearby' && n.sceneTier !== 'errand',
  )
  visibleNpcs.forEach((npc, idx) => {
    const display = labelMap.get(npc.id)
    const localizedName =
      display?.name ||
      translateNpcInfo(
        npc.id,
        {
          name: npc.name,
          canonicalName: npc.canonicalName,
          translations: npc.translations,
          race: npc.race,
          bio: npc.bio,
        },
        locale,
        worldRaces,
      ).name
    options.push({
      key: `npc:${npc.id}`,
      kind: 'npc',
      speakerId: npc.id,
      speakerName: display?.isDuplicate ? display.name : npc.name,
      label: localizedName,
      hotkeyLabel: `Alt+${idx + 3}`,
      canSpeak: npc.can_speak !== false && npc.entity_kind !== 'creature',
    })
  })
  return options
}

export function buildAtMentionCandidates(
  activeNpcs: NpcProfile[],
  locale: SupportedLocale,
  query: string,
  worldRaces?: Array<{ key: string; label: string; translations?: Record<string, string>; public_description?: string }>,
): AtMentionCandidate[] {
  const q = query.trim().toLowerCase()
  const tierOrder = (tier?: NpcProfile['sceneTier']): number => {
    if (tier === 'nearby') return 1
    if (tier === 'departed') return 2
    return 0
  }
  const visibleCandidates = activeNpcs.filter(
    (npc) => npc.sceneTier !== 'errand' && (npc.isActive !== false || npc.sceneTier === 'departed'),
  )
  const labelMap = buildDisambiguatedNpcLabelMap(visibleCandidates, locale, worldRaces)
  return visibleCandidates
    .map((npc) => {
      const display = labelMap.get(npc.id)
      const info =
        display ??
        translateNpcInfo(
          npc.id,
          {
            name: npc.name,
            canonicalName: npc.canonicalName,
            translations: npc.translations,
            race: npc.race,
            bio: npc.bio,
          },
          locale,
          worldRaces,
        )
      const appearanceRaw = npc.appearanceSummary || npc.bio || ''
      const translationVals = Object.values(npc.translations ?? {})
      const searchText = [
        npc.name,
        npc.canonicalName ?? '',
        info.name,
        info.race,
        appearanceRaw,
        ...translationVals,
        ...(npc.aliases ?? []),
      ]
        .join(' ')
        .toLowerCase()
      const sceneTier: NpcProfile['sceneTier'] =
        npc.sceneTier === 'departed' || npc.isActive === false
          ? 'departed'
          : npc.sceneTier === 'nearby'
            ? 'nearby'
            : 'focus'
      return {
        id: npc.id,
        name: info.name,
        raceLabel: info.race,
        appearanceHint: truncateAppearanceHint(appearanceRaw),
        avatar: npc.avatar,
        mobility: npc.mobility,
        sceneTier,
        searchText,
      }
    })
    .filter((item) => !q || item.searchText.includes(q))
    .sort((a, b) => tierOrder(a.sceneTier) - tierOrder(b.sceneTier))
}

export function getSlashCommands(chatCopy: StoryMessages['chat']): SlashCommandDef[] {
  return [
    {
      name: 'narrator',
      tier: 'writing',
      command: '/narrator',
      syntax: '/narrator ...',
      description: chatCopy.cmdNarratorDesc,
      example: '/narrator Wind rattles the shutter as a bell chimes down the pier.',
      hasSubmenu: false,
      keywords: ['narrator', 'narration', 'scene', 'story', '旁白', '敘事', '叙事'],
    },
    {
      name: 'action',
      tier: 'writing',
      command: '/action',
      syntax: '/action ...',
      description: chatCopy.cmdActionDesc,
      example: '/action Sets an empty mug down and glances toward the stairwell.',
      hasSubmenu: false,
      keywords: ['action', 'act', 'emote', 'do', '動作', '举动', '動作描寫'],
    },
    {
      name: 'me',
      tier: 'writing',
      command: '/me',
      syntax: '/me ...',
      description: chatCopy.cmdMeDesc,
      example: '/me Have you heard news from the northern pass?',
      hasSubmenu: false,
      keywords: ['me', 'protagonist', 'say', '主角', '自己', '我'],
    },
    {
      name: 'gm',
      tier: 'writing',
      command: '/gm',
      syntax: '/gm ...',
      description: chatCopy.cmdGmDesc,
      example: '/gm Keep the innkeeper guarded about the sealed crate.',
      hasSubmenu: false,
      keywords: ['gm', 'director', 'guide', 'note', '故事指引', '導演', '指引'],
    },
    {
      name: 'silent',
      tier: 'writing',
      command: '/silent',
      syntax: '/silent',
      description: chatCopy.cmdSilentDesc,
      example: '/silent',
      hasSubmenu: false,
      keywords: ['silent', 'quiet', 'mute', 'only', '靜音', '不接話', '僅寫入'],
    },
    {
      name: 'weather',
      tier: 'scene',
      command: '/weather',
      syntax: '/weather',
      description: chatCopy.cmdWeatherDesc,
      example: '/weather Drizzle',
      hasSubmenu: true,
      keywords: ['weather', 'rain', 'snow', 'fog', 'wind', 'clear', '天氣', '氣候', '天气'],
    },
    {
      name: 'time',
      tier: 'scene',
      command: '/time',
      syntax: '/time +2d',
      description: chatCopy.cmdTimeDesc,
      example: '/time +1d',
      hasSubmenu: true,
      keywords: ['time', 'advance', 'jump', 'hour', 'day', 'month', '時間', '快轉', '时间'],
    },
    {
      name: 'period',
      tier: 'scene',
      command: '/period',
      syntax: '/period',
      description: chatCopy.cmdPeriodDesc,
      example: '/period Dusk',
      hasSubmenu: true,
      keywords: ['period', 'dawn', 'noon', 'dusk', 'midnight', '時辰', '清晨', '正午', '黃昏', '深夜'],
    },
    {
      name: 'move',
      tier: 'scene',
      command: '/move',
      syntax: '/move ...',
      description: chatCopy.cmdMoveDesc,
      example: '/move Misty Forest',
      hasSubmenu: true,
      keywords: ['move', 'location', 'travel', 'go', 'scene', '移動', '地點', '場景', '移动'],
    },
    {
      name: 'calendar',
      tier: 'scene',
      command: '/calendar',
      syntax: '/calendar',
      description: chatCopy.cmdCalendarDesc,
      example: '/calendar orion',
      hasSubmenu: true,
      keywords: ['calendar', 'era', 'year', '曆法', '紀年', '歷法', '历法'],
    },
  ]
}

export function filterSlashCommands(query: string, chatCopy: StoryMessages['chat']): SlashCommandDef[] {
  const all = getSlashCommands(chatCopy)
  const q = query.trim().toLowerCase().replace(/^\/+/, '')
  if (!q) return all
  return all.filter((cmd) => {
    if (cmd.name.startsWith(q)) return true
    if (cmd.description.toLowerCase().includes(q)) return true
    return cmd.keywords.some((kw) => kw.toLowerCase().includes(q))
  })
}

export function filterWeatherChoices(query: string, locale: SupportedLocale): Array<{ value: string; label: string }> {
  const q = query.trim().toLowerCase()
  return STANDARD_WEATHER_CATALOG.map((item) => ({
    value: item.value,
    label: translateWeather(item.value, locale),
    search: [item.value, item.key, translateWeather(item.value, locale), ...item.aliases].join(' ').toLowerCase(),
  }))
    .filter((item) => !q || item.search.includes(q))
    .map(({ value, label }) => ({ value, label }))
}

export function filterPeriodChoices(query: string, locale: SupportedLocale): Array<{ value: string; label: string }> {
  const q = query.trim().toLowerCase()
  return STANDARD_PERIODS.map((p) => {
    const label = translateTimeOfDay(p, locale)
    const aliases = PERIOD_ALIASES[p] ?? []
    const search = [p, label, ...aliases].join(' ').toLowerCase()
    return { value: p, label, search }
  })
    .filter((item) => !q || item.search.includes(q))
    .map(({ value, label }) => ({ value, label }))
}

export function filterLocationChoices(
  query: string,
  worldLocations: WorldLocationOption[],
  locale: SupportedLocale,
): Array<{ value: string; label: string; isCustom?: boolean }> {
  const q = query.trim().toLowerCase()
  const base = worldLocations
    .map((loc) => {
      const label = translateLocationDisplay(loc.name, locale, loc.translations)
      const search = [loc.name, loc.canonical_name ?? '', label, ...Object.values(loc.translations ?? {})]
        .join(' ')
        .toLowerCase()
      return { value: loc.name, label, search }
    })
    .filter((item) => !q || item.search.includes(q))
    .map(({ value, label }) => ({ value, label }))

  const raw = query.trim()
  if (raw && !base.some((item) => item.value.toLowerCase() === q || item.label.toLowerCase() === q)) {
    return [
      ...base,
      {
        value: raw,
        label: raw,
        isCustom: true,
      },
    ]
  }
  return base
}

export function filterCalendarChoices(
  query: string,
  calendars: CalendarConfig[],
  currentStarYear: number,
  locale: SupportedLocale,
): Array<{ id: string; label: string }> {
  const q = query.trim().toLowerCase()
  return calendars
    .map((cal) => {
      const label =
        cal.is_canonical || cal.year_offset === 0
          ? formatStarYear(currentStarYear, locale)
          : formatLocalCalendarYear(currentStarYear, cal, locale)
      const search = [cal.id, cal.name, cal.era_label, label].join(' ').toLowerCase()
      return { id: cal.id, label: `${cal.name} · ${label}`, search }
    })
    .filter((item) => !q || item.search.includes(q))
    .map(({ id, label }) => ({ id, label }))
}

export function parseCustomTimeDelta(raw: string, locale: SupportedLocale = 'en'): TimeDeltaSpec | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const normalized = trimmed.toLowerCase().replace(/\s+/g, '')
  const match = normalized.match(/^\+?(\d{1,4})(h|hr|hrs|hour|hours|d|day|days|m|mo|mon|month|months|小時|小时|天|日|月|個月|个月)$/)
  if (!match) return null
  const count = Number(match[1])
  if (!Number.isFinite(count) || count <= 0) return null
  const unit = match[2]
  const zh = locale.startsWith('zh')
  if (unit.startsWith('h') || unit === '小時' || unit === '小时') {
    return { hours: count, label: zh ? `+${count} 小時` : `+${count}h` }
  }
  if (unit.startsWith('d') || unit === '天' || unit === '日') {
    return { days: count, label: zh ? `+${count} 天` : `+${count}d` }
  }
  return { months: count, label: zh ? `+${count} 個月` : `+${count}mo` }
}

export function getTimePresetChoices(
  directorCopy: StoryMessages['director'],
): Array<{ key: StagedTimeAdvanceKey; label: string; aliases: string[] }> {
  return [
    { key: 'plus1h', label: directorCopy.plusOneHour, aliases: ['+1h', '1h', 'hour', '一小時', '小時'] },
    { key: 'nextMorning', label: directorCopy.nextMorning, aliases: ['morning', 'dawn', 'nextmorning', '隔天', '清晨'] },
    { key: 'plus1d', label: directorCopy.plusOneDay, aliases: ['+1d', '1d', 'day', '一天', '天'] },
    { key: 'plus1m', label: directorCopy.plusOneMonth, aliases: ['+1m', '1m', 'month', '一個月', '月'] },
    { key: 'plus3m', label: directorCopy.plusThreeMonths, aliases: ['+3m', '3m', '3month', '三個月'] },
  ]
}

function matchNpcByPrefix(
  rawPrefix: string,
  activeNpcs: NpcProfile[],
  locale: SupportedLocale,
  worldRaces?: Array<{ key: string; label: string; translations?: Record<string, string>; public_description?: string }>,
): NpcProfile | null {
  const clean = rawPrefix.replace(/^@+/, '').trim().toLowerCase()
  if (!clean) return null
  const labelMap = buildDisambiguatedNpcLabelMap(activeNpcs, locale, worldRaces)
  for (const npc of activeNpcs) {
    const disambiguated = (labelMap.get(npc.id)?.name ?? '').toLowerCase()
    const localized = translateNpcInfo(
      npc.id,
      {
        name: npc.name,
        canonicalName: npc.canonicalName,
        translations: npc.translations,
        race: npc.race,
        bio: npc.bio,
      },
      locale,
      worldRaces,
    ).name.toLowerCase()
    const candidates = [
      disambiguated,
      npc.name.toLowerCase(),
      (npc.canonicalName ?? '').toLowerCase(),
      localized,
      ...Object.values(npc.translations ?? {}).map((v) => v.toLowerCase()),
      ...(npc.aliases ?? []).map((v) => v.toLowerCase()),
    ].filter(Boolean)
    if (candidates.some((c) => c === clean || c.endsWith(`・${clean}`) || c.endsWith(`· ${clean}`) || clean === c.split('・').pop()?.trim())) {
      return npc
    }
  }
  return null
}

function splitSpeakerColon(line: string): { prefix: string; body: string } | null {
  const zhIdx = line.indexOf('：')
  const enIdx = line.indexOf(':')
  let idx = -1
  if (zhIdx > 0 && enIdx > 0) {
    idx = Math.min(zhIdx, enIdx)
  } else {
    idx = Math.max(zhIdx, enIdx)
  }
  if (idx <= 0) return null
  const prefix = line.slice(0, idx).trim()
  const body = line.slice(idx + 1).trim()
  const maxLen = line.startsWith('@') ? 64 : 24
  if (!prefix || !body) return null
  if (prefix.length > maxLen || /[。，,!?！？/"]/.test(prefix) || /^\d+$/.test(prefix)) {
    return null
  }
  return { prefix, body }
}

function formatCoopCreatureAction(rawBody: string): string {
  const stripped = rawBody.trim().replace(/^[*「」"'“”]+|[*「」"'“”]+$/g, '').trim()
  return stripped ? `*${stripped}*` : rawBody.trim()
}

function isCreatureNpc(npc?: NpcProfile | null): boolean {
  if (!npc) return false
  return npc.can_speak === false || npc.entity_kind === 'creature'
}

export function parseComposerInput(
  rawText: string,
  defaultPerspective: string,
  activeNpcs: NpcProfile[],
  locale: SupportedLocale,
  chatCopy: StoryMessages['chat'],
  publicProtagonistLabel: string,
  worldRaces?: Array<{ key: string; label: string; translations?: Record<string, string>; public_description?: string }>,
): ParsedCompositeDraft {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n')
  const segments: ComposerSegment[] = []
  const previewItems: ParsedLinePreview[] = []
  let inlineSilent = false
  let hasGmDirectives = false
  let hasStorySegments = false
  const labelMap = buildDisambiguatedNpcLabelMap(activeNpcs, locale, worldRaces)

  const resolveDefaultSegment = (text: string, lineNumber: number): { seg: ComposerSegment; preview: ParsedLinePreview } => {
    if (defaultPerspective === 'narrator') {
      return {
        seg: { kind: 'narrator', content: text },
        preview: { lineNumber, kind: 'narrator', displayLabel: chatCopy.perspectiveNarrator, content: text },
      }
    }
    if (defaultPerspective.startsWith('npc:')) {
      const npcId = defaultPerspective.slice(4)
      const npc = activeNpcs.find((n) => n.id === npcId)
      const displayLabel = npc
        ? labelMap.get(npc.id)?.name ||
          translateNpcInfo(
            npc.id,
            { name: npc.name, canonicalName: npc.canonicalName, translations: npc.translations, race: npc.race, bio: npc.bio },
            locale,
            worldRaces,
          ).name
        : chatCopy.perspectiveMe
      if (npc) {
        const labelEntry = labelMap.get(npc.id)
        const resolvedSpeakerName = labelEntry?.isDuplicate ? labelEntry.name : npc.name
        const creatureMode = isCreatureNpc(npc)
        const normalizedContent = creatureMode ? formatCoopCreatureAction(text) : text
        const previewLabel = creatureMode ? `${displayLabel} · ${chatCopy.perspectiveAction}` : displayLabel
        return {
          seg: { kind: 'npc', speaker_id: npc.id, speaker_name: resolvedSpeakerName, content: normalizedContent },
          preview: {
            lineNumber,
            kind: 'npc',
            speakerId: npc.id,
            speakerName: resolvedSpeakerName,
            displayLabel: previewLabel,
            content: normalizedContent,
          },
        }
      }
    }
    return {
      seg: { kind: 'me', content: text },
      preview: { lineNumber, kind: 'me', displayLabel: publicProtagonistLabel || chatCopy.perspectiveMe, content: text },
    }
  }

  lines.forEach((rawLine, idx) => {
    let trimmed = rawLine.trim()
    const lineNumber = idx + 1
    if (!trimmed || isPrefixOnlyLine(trimmed)) return

    const lower = trimmed.toLowerCase()
    if (lower === '/silent') {
      inlineSilent = true
      return
    }
    if (lower.startsWith('/silent ')) {
      inlineSilent = true
      trimmed = trimmed.slice('/silent '.length).trim()
      if (!trimmed) return
    }

    const low = trimmed.toLowerCase()
    if (low.startsWith('/gm ') || low.startsWith('/導演 ')) {
      const prefixLen = low.startsWith('/gm ') ? 4 : '/導演 '.length
      const content = trimmed.slice(prefixLen).trim()
      if (!content) return
      hasGmDirectives = true
      segments.push({ kind: 'gm', content })
      previewItems.push({ lineNumber, kind: 'gm', displayLabel: chatCopy.perspectiveGm, content })
      return
    }
    if (low.startsWith('/narrator ') || low.startsWith('/旁白 ')) {
      const prefixLen = low.startsWith('/narrator ') ? '/narrator '.length : '/旁白 '.length
      const content = trimmed.slice(prefixLen).trim()
      if (!content) return
      hasStorySegments = true
      segments.push({ kind: 'narrator', content })
      previewItems.push({ lineNumber, kind: 'narrator', displayLabel: chatCopy.perspectiveNarrator, content })
      return
    }
    if (low.startsWith('/action ')) {
      const content = trimmed.slice('/action '.length).trim()
      if (!content) return
      hasStorySegments = true
      segments.push({ kind: 'action', content })
      previewItems.push({ lineNumber, kind: 'action', displayLabel: chatCopy.perspectiveAction, content })
      return
    }
    if (low.startsWith('/me ')) {
      const content = trimmed.slice('/me '.length).trim()
      if (!content) return
      hasStorySegments = true
      segments.push({ kind: 'me', content })
      previewItems.push({
        lineNumber,
        kind: 'me',
        displayLabel: publicProtagonistLabel || chatCopy.perspectiveMe,
        content,
      })
      return
    }

    const split = splitSpeakerColon(trimmed)
    if (split) {
      const pLow = split.prefix.toLowerCase()
      if (pLow === '旁白' || pLow === '故事旁白' || pLow === 'narrator' || pLow === '【旁白】') {
        hasStorySegments = true
        segments.push({ kind: 'narrator', content: split.body })
        previewItems.push({ lineNumber, kind: 'narrator', displayLabel: chatCopy.perspectiveNarrator, content: split.body })
        return
      }
      if (pLow === 'gm' || pLow === '導演') {
        hasGmDirectives = true
        segments.push({ kind: 'gm', content: split.body })
        previewItems.push({ lineNumber, kind: 'gm', displayLabel: chatCopy.perspectiveGm, content: split.body })
        return
      }
      if (pLow === '我' || pLow === 'me' || (publicProtagonistLabel && pLow === publicProtagonistLabel.toLowerCase())) {
        hasStorySegments = true
        segments.push({ kind: 'me', content: split.body })
        previewItems.push({
          lineNumber,
          kind: 'me',
          displayLabel: publicProtagonistLabel || chatCopy.perspectiveMe,
          content: split.body,
        })
        return
      }
      const matchedNpc = matchNpcByPrefix(split.prefix, activeNpcs, locale, worldRaces)
      const labelEntry = matchedNpc ? labelMap.get(matchedNpc.id) : undefined
      const speakerName = matchedNpc
        ? labelEntry?.isDuplicate
          ? labelEntry.name
          : matchedNpc.name
        : split.prefix.replace(/^@+/, '').trim()
      const displayLabel = matchedNpc
        ? labelMap.get(matchedNpc.id)?.name ||
          translateNpcInfo(
            matchedNpc.id,
            {
              name: matchedNpc.name,
              canonicalName: matchedNpc.canonicalName,
              translations: matchedNpc.translations,
              race: matchedNpc.race,
              bio: matchedNpc.bio,
            },
            locale,
            worldRaces,
          ).name
        : speakerName
      const creatureMode = isCreatureNpc(matchedNpc)
      const normalizedContent = creatureMode ? formatCoopCreatureAction(split.body) : split.body
      const previewLabel = creatureMode ? `${displayLabel} · ${chatCopy.perspectiveAction}` : displayLabel
      hasStorySegments = true
      segments.push({
        kind: 'npc',
        ...(matchedNpc ? { speaker_id: matchedNpc.id } : {}),
        speaker_name: speakerName,
        content: normalizedContent,
      })
      previewItems.push({
        lineNumber,
        kind: 'npc',
        speakerId: matchedNpc?.id,
        speakerName,
        displayLabel: previewLabel,
        content: normalizedContent,
      })
      return
    }

    if (trimmed.length >= 3 && trimmed.startsWith('*') && trimmed.endsWith('*')) {
      const actionBody = trimmed.slice(1, -1).trim()
      if (actionBody) {
        hasStorySegments = true
        segments.push({ kind: 'action', content: actionBody })
        previewItems.push({ lineNumber, kind: 'action', displayLabel: chatCopy.perspectiveAction, content: actionBody })
        return
      }
    }

    const resolved = resolveDefaultSegment(trimmed, lineNumber)
    hasStorySegments = true
    segments.push(resolved.seg)
    previewItems.push(resolved.preview)
  })

  return {
    segments,
    previewItems,
    inlineSilent,
    hasGmDirectives,
    hasStorySegments,
  }
}
