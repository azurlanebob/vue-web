export interface StarTime {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

export type CreationTimePeriod = 'morning' | 'noon' | 'afternoon' | 'evening'

export interface CreationTimePeriodOption {
  key: CreationTimePeriod
  label: '早上' | '中午' | '下午' | '晚上'
  hour: number
  minute: number
}

export interface CalendarConfig {
  id: string
  name: string
  era_label: string
  year_offset: number
  is_canonical: boolean
}

export interface RegionConfig {
  id: string
  name: string
  default_calendar_id: string
  climate_profile?: Record<string, unknown>
}

export type CardEntryStatus = 'confirmed' | 'suspected' | 'historical'

export interface CardEntry {
  value: string
  status: CardEntryStatus
  recorded_at?: string | null
  recorded_star_time?: StarTime | null
  note?: string | null
}

export interface VisibilityProfile {
  race: string
  gender?: string
  body_type: string
  appearance_template?: string
  appearance_notes: string
  visible_equipment: CardEntry[]
}

export interface IdentityCard {
  names: CardEntry[]
  origins: CardEntry[]
  titles: CardEntry[]
  skills: CardEntry[]
  passives: CardEntry[]
  items: CardEntry[]
  backstory: string
}

export interface CardHistoryEntry {
  id: string
  field: string
  value: string
  star_time: StarTime
  star_timestamp: number
  suspected: boolean
  source: string
}

export interface PlayerCharacter {
  id: string
  user_sub: string
  name: string
  is_active: boolean
  appearance_template?: string
  age?: number
  birth_star_year?: number
  birth_star_timestamp?: number
  starting_star_time?: StarTime
  current_star_time?: StarTime
  current_star_timestamp?: number
  visibility_profile: VisibilityProfile
  identity_card: IdentityCard
  suspected_fields?: Record<string, string[]>
  card_history?: CardHistoryEntry[]
  created_at?: string | null
  updated_at?: string | null
}

export type KnowledgeFactCategory = 'identity' | 'skill' | 'passive' | 'equipment' | 'story' | 'suspicion'
export type KnowledgeSourceType = 'self_disclosed' | 'heard_from_player' | 'heard_from_npc' | 'observed'

export interface NpcCharacterKnowledge {
  id: string
  npc_id: string
  target_character_id: string
  fact_category: KnowledgeFactCategory
  fact_content: string
  source_type: KnowledgeSourceType
  source_actor_id?: string | null
  source_actor_name: string
  room_id?: string | null
  learned_at: string
  learned_star_time?: StarTime
  learned_star_timestamp?: number
  is_suspected?: boolean
}

export interface CharacterCardChange {
  section: string
  value: string
  action: string
  status: CardEntryStatus
}

export interface AdventurerUser {
  sub: string
  name: string
  email: string
  picture: string
  idToken: string
}

export interface SceneSnapshot {
  location: string
  location_translations?: Record<string, string>
  weather: string
  time_of_day: string
  atmosphere: string
  star_time?: StarTime
  star_timestamp?: number
  season?: string
  region_id?: string
  region_name?: string
  calendar_id?: string
  calendar_name?: string
  calendar_year_offset?: number
  local_year?: number
}

export interface TimeAdvanceOption {
  id: string
  label: string
  star_time: StarTime
  months?: number
  days?: number
  hours?: number
  next_morning?: boolean
  keep_current?: boolean
}

export interface TimeAdvanceConfirmation {
  pending_id: string
  character_id?: string
  sender_id?: string
  sender_name?: string
  original_text: string
  reason: string
  current_time: StarTime
  suggested_time: StarTime
  options: TimeAdvanceOption[]
  chosen_option_id?: string
}

export interface LLMProviderHealth {
  name: string
  model: string
  healthy: boolean
  cooldown_remaining_sec?: number
}

export interface LLMStatusSnapshot {
  active_provider: string
  active_model: string
  fallback_active: boolean
  chain: LLMProviderHealth[]
}

export type SenderType = 'user' | 'npc' | 'narrator'

export interface ChatMessageItem {
  id: string
  room_id: string
  sender_type: SenderType
  sender_id: string
  sender_name: string
  content: string
  source_locale?: string
  original_content?: string | null
  canonical_content?: string
  locale?: string
  is_translated?: boolean
  translation_pending?: boolean
  scene_snapshot?: SceneSnapshot | null
  created_at: string
  streaming?: boolean
  llm_provider?: string
  llm_model?: string
  llm_fallback?: boolean
}

export interface NpcProfile {
  id: string
  name: string
  race: string
  rpgClass: string
  avatar: string
  badgeColor: string
  bio: string
  lifeGoal?: string
  personalityHint?: string
  mobility?: 'anchored' | 'companion'
  homeLocation?: string
  appearanceSummary?: string
  isActive?: boolean
  isEngaged?: boolean
}

export interface RawRoomNpc {
  id: string
  name: string
  race?: string
  rpg_class?: string
  avatar_url?: string
  persona_prompt?: string
  speaking_style?: string
  life_goal?: string
  personality_profile?: {
    suspicion_level?: number
    traits?: string[]
  }
  mobility?: string
  home_location?: string
  appearance_summary?: string
  is_active?: boolean
  is_engaged?: boolean
}

export interface WSEventPayload {
  type: string
  room_id?: string
  message_id?: string
  message_ids?: string[]
  sender_type?: SenderType
  sender_id?: string
  sender_name?: string
  character_id?: string
  character_name?: string
  visibility_profile?: VisibilityProfile
  identity_card?: IdentityCard
  changes?: CharacterCardChange[]
  npc_knowledge_added?: NpcCharacterKnowledge[]
  content?: string
  original_content?: string
  canonical_content?: string
  source_locale?: string
  locale?: string
  is_translated?: boolean
  chunk?: string
  scene?: SceneSnapshot
  npcs?: RawRoomNpc[]
  location_history?: string[]
  transition_reason?: string
  time_confirmation?: TimeAdvanceConfirmation
  calendar_id?: string
  llm?: LLMStatusSnapshot
  llm_provider?: string
  llm_model?: string
  llm_fallback?: boolean
  created_at?: string
  error?: string
}

export interface AppearanceTemplateOption {
  key: string
  label: string
  notes: string
}

export const APPEARANCE_TEMPLATES: AppearanceTemplateOption[] = [
  { key: 'ordinary', label: '一般長相（預設）', notes: '一般長相' },
  { key: 'travel_worn', label: '風塵旅裝', notes: '風塵僕僕的旅裝，神色平靜' },
  { key: 'noble_refined', label: '講究微光', notes: '衣著整潔考究、舉止帶著微光般的貴氣' },
  { key: 'mysterious_hooded', label: '深色兜帽', notes: '身披深色兜帽斗篷，神態低調難測' },
  { key: 'rugged_mercenary', label: '歷練風霜', notes: '眉宇間帶著歷練風霜的粗獷輪廓' },
]

export interface RaceProfileOption {
  name: string
  tagline: string
  visibleTraits: string
  loreHint: string
}

export const RACE_PROFILES: RaceProfileOption[] = [
  {
    name: '人類',
    tagline: '平凡多樣・適應力強',
    visibleTraits: '五官與身形貼近常人，常見黑髮或栗棕髮與深色雙瞳，無尖耳或鱗片等異族標記。',
    loreHint: '遍佈各大王國與酒館的常見旅人，不靠天生異能立足，全憑歷練、技藝與故事寫出傳奇。',
  },
  {
    name: '精靈',
    tagline: '長壽優雅・森野靈氣',
    visibleTraits: '修長尖耳、清冽勻稱的五官輪廓，髮色多偏向銀白、亞麻金或翠綠，舉止輕盈從容。',
    loreHint: '天性敏銳且壽命遠勝常人，對自然魔力與古老歌謠有深厚感知，常帶有一分疏離與沉靜。',
  },
  {
    name: '半精靈',
    tagline: '雙脈交會・剛柔並濟',
    visibleTraits: '耳尖略呈微弧尖形、輪廓柔和立體，兼有精靈的靈氣與人類的親和感。',
    loreHint: '游走於人類城鎮與精靈聚落之間的旅者，既懂得世俗人情，也保留了對風與林木的微弱感應。',
  },
  {
    name: '矮人',
    tagline: '鋼鐵鍛魂・堅實敦厚',
    visibleTraits: '身形結實敦厚、肩背寬闊，多蓄濃密絡腮鬍或厚實編辮，雙手佈滿鍛打與勞作痕跡。',
    loreHint: '重視承諾與工藝的山地子民，天生親近鍛鐵、礦石與烈酒，在酒館裡往往是最直爽可靠的存在。',
  },
  {
    name: '獸人',
    tagline: '荒原血性・剛猛無畏',
    visibleTraits: '體格高大健壯，下顎微露犬齒、膚色偏灰綠或古銅，眉骨與肩線粗獷剛硬。',
    loreHint: '崇尚力量、榮譽與直覺的戰士血脈，初見常令人敬畏三分，但對認可的同伴極為忠誠。',
  },
  {
    name: '龍裔',
    tagline: '古龍餘韻・威嚴熾烈',
    visibleTraits: '臉頰、頸側或手背覆有細緻龍鱗紋理，瞳孔呈金色或琥珀色豎瞳，神態沉穩威嚴。',
    loreHint: '體內流淌遠古龍族稀薄血脈的後裔，自帶令常人側目的異質威壓，舉手投足隱含元素共鳴。',
  },
  {
    name: '星詠混血',
    tagline: '星塵血脈・靈視微光',
    visibleTraits: '瞳孔深處隱約流轉星塵般的銀藍或紫金微光，髮絲偶夾一縷銀白，眉心或鎖骨常帶有淡微星紋印記。',
    loreHint: '人類或精靈與星界詠唱者血脈交織的後裔，對星象與魔力波動格外敏銳；整體輪廓仍接近常人，若刻意壓低兜帽或遮掩印記亦能低調融入人群。',
  },
]

export const RACE_WHITELIST: string[] = RACE_PROFILES.map((race) => race.name)

export function getRaceProfile(race?: string | null): RaceProfileOption {
  const normalized = typeof race === 'string' ? race.trim() : ''
  return RACE_PROFILES.find((item) => item.name === normalized) ?? RACE_PROFILES[0]!
}
export const GENDER_WHITELIST: string[] = ['未指定', '男性', '女性', '中性']
export const BODY_TYPE_WHITELIST: string[] = ['一般體型', '纖細', '勻稱', '高大結實', '嬌小靈巧', '壯碩', '修長']
export const VISIBLE_EQUIPMENT_WHITELIST: string[] = [
  '木製旅杖',
  '麻布行囊',
  '防風銅提燈',
  '略微生鏽的鐵錘',
  '刻有聖徽的舊斗篷',
  '舊草藥皮囊',
]

export function normalizeCardEntries(raw: unknown): CardEntry[] {
  if (!Array.isArray(raw)) return []
  const out: CardEntry[] = []
  for (const item of raw) {
    if (typeof item === 'string') {
      const value = item.trim()
      if (value) {
        out.push({ value, status: 'confirmed', recorded_at: null, recorded_star_time: null, note: null })
      }
      continue
    }
    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>
      const value = typeof rec.value === 'string' ? rec.value.trim() : ''
      if (!value) continue
      const rawStatus = typeof rec.status === 'string' ? rec.status : 'confirmed'
      const status: CardEntryStatus =
        rawStatus === 'suspected' || rawStatus === 'historical' ? rawStatus : 'confirmed'
      const rawStar = rec.recorded_star_time && typeof rec.recorded_star_time === 'object'
        ? (rec.recorded_star_time as StarTime)
        : null
      out.push({
        value,
        status,
        recorded_at: typeof rec.recorded_at === 'string' && rec.recorded_at.trim() ? rec.recorded_at : null,
        recorded_star_time: rawStar,
        note: typeof rec.note === 'string' && rec.note.trim() ? rec.note : null,
      })
    }
  }
  return out
}

export function normalizePlayerCharacter(raw: PlayerCharacter): PlayerCharacter {
  const vis = (raw.visibility_profile ?? {}) as unknown as Record<string, unknown>
  const card = (raw.identity_card ?? {}) as unknown as Record<string, unknown>
  const appearance = typeof vis.appearance_notes === 'string' && vis.appearance_notes.trim()
    ? vis.appearance_notes.trim()
    : '一般長相'

  return {
    ...raw,
    name: raw.name?.trim() || '無名旅人',
    visibility_profile: {
      race: typeof vis.race === 'string' && vis.race.trim() ? vis.race.trim() : '人類',
      gender: typeof vis.gender === 'string' && vis.gender.trim() ? vis.gender.trim() : '未指定',
      body_type: typeof vis.body_type === 'string' ? vis.body_type.trim() : '一般體型',
      appearance_template:
        typeof vis.appearance_template === 'string' && vis.appearance_template.trim()
          ? vis.appearance_template.trim()
          : raw.appearance_template || 'ordinary',
      appearance_notes: appearance,
      visible_equipment: normalizeCardEntries(vis.visible_equipment),
    },
    identity_card: {
      names: normalizeCardEntries(card.names),
      origins: normalizeCardEntries(card.origins),
      titles: normalizeCardEntries(card.titles),
      skills: normalizeCardEntries(card.skills),
      passives: normalizeCardEntries(card.passives),
      items: normalizeCardEntries(card.items),
      backstory: typeof card.backstory === 'string' ? card.backstory : '',
    },
  }
}

export const KNOWLEDGE_CATEGORY_LABELS: Record<KnowledgeFactCategory, string> = {
  identity: '身分／稱號',
  skill: '武技／魔法',
  passive: '被動特質',
  equipment: '物品／裝備',
  story: '背景故事',
  suspicion: '懷疑／矛盾',
}

export const KNOWLEDGE_SOURCE_LABELS: Record<KnowledgeSourceType, string> = {
  self_disclosed: '本人親口告知',
  heard_from_player: '玩家轉述',
  heard_from_npc: 'NPC 轉述',
  observed: '現場目擊',
}

export const TAVERN_NPCS: NpcProfile[] = [
  {
    id: 'npc-innkeeper',
    name: '老闆娘・艾琳',
    race: '人類',
    rpgClass: '酒館掌櫃',
    avatar: '/assets/npc-innkeeper.jpg',
    badgeColor: '#e09145',
    bio: '港邊酒館的靈魂人物，熟知商船航線與各地冒險者傳聞，總會在起風時遞上一碗熱湯。',
    lifeGoal: '把星錨酒館經營成港邊最溫暖的旅人避風港',
    personalityHint: '世故圓融 · 戒備度 40',
    mobility: 'anchored',
    homeLocation: '港邊酒館',
    isActive: true,
    isEngaged: true,
  },
  {
    id: 'npc-knight',
    name: '流浪劍士・雷恩',
    race: '半精靈',
    rpgClass: '符文劍士',
    avatar: '/assets/npc-knight.jpg',
    badgeColor: '#4cc9f0',
    bio: '佩帶微光符文長劍的沉默劍客，對魔力波動與天氣異象有著近乎本能的警覺。',
    lifeGoal: '追尋失落的符文劍術傳承並守護旅人',
    personalityHint: '高度戒備 · 戒備度 85',
    mobility: 'companion',
    homeLocation: '港邊酒館',
    isActive: true,
    isEngaged: true,
  },
]

export function normalizeRoomNpc(raw: RawRoomNpc): NpcProfile {
  const known = TAVERN_NPCS.find((n) => n.id === raw.id)
  const traits = raw.personality_profile?.traits ?? []
  const suspicion = raw.personality_profile?.suspicion_level
  const computedHint =
    traits.length > 0 || suspicion !== undefined
      ? [traits[0], suspicion !== undefined ? `戒備度 ${suspicion}` : ''].filter(Boolean).join(' · ')
      : known?.personalityHint

  return {
    id: raw.id,
    name: raw.name || known?.name || '無名旅伴',
    race: raw.race || known?.race || '人類',
    rpgClass: raw.rpg_class || known?.rpgClass || '旅人',
    avatar: raw.avatar_url || known?.avatar || '',
    badgeColor: known?.badgeColor || '#a78bfa',
    bio: raw.appearance_summary || raw.persona_prompt || known?.bio || '',
    lifeGoal: raw.life_goal || known?.lifeGoal,
    personalityHint: computedHint,
    mobility: raw.mobility === 'companion' ? 'companion' : known?.mobility || 'anchored',
    homeLocation: raw.home_location || known?.homeLocation,
    appearanceSummary: raw.appearance_summary,
    isActive: raw.is_active ?? true,
    isEngaged: raw.is_engaged ?? true,
  }
}

export function normalizeRoomNpcs(rawList: unknown): NpcProfile[] {
  if (!Array.isArray(rawList)) return []
  return rawList
    .filter((item): item is RawRoomNpc => Boolean(item && typeof item === 'object' && 'id' in item))
    .map(normalizeRoomNpc)
    .filter((npc) => npc.isActive !== false)
}
