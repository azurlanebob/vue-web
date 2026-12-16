export type CardEntryStatus = 'confirmed' | 'suspected' | 'historical'

export interface CardEntry {
  value: string
  status: CardEntryStatus
  recorded_at?: string | null
  note?: string | null
}

export interface VisibilityProfile {
  race: string
  body_type: string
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

export interface PlayerCharacter {
  id: string
  user_sub: string
  name: string
  is_active: boolean
  visibility_profile: VisibilityProfile
  identity_card: IdentityCard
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
  weather: string
  time_of_day: string
  atmosphere: string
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
}

export interface WSEventPayload {
  type: string
  room_id?: string
  message_id?: string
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
  chunk?: string
  scene?: SceneSnapshot
  llm?: LLMStatusSnapshot
  llm_provider?: string
  llm_model?: string
  llm_fallback?: boolean
  created_at?: string
  error?: string
}

export function normalizeCardEntries(raw: unknown): CardEntry[] {
  if (!Array.isArray(raw)) return []
  const out: CardEntry[] = []
  for (const item of raw) {
    if (typeof item === 'string') {
      const value = item.trim()
      if (value) {
        out.push({ value, status: 'confirmed', recorded_at: null, note: null })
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
      out.push({
        value,
        status,
        recorded_at: typeof rec.recorded_at === 'string' && rec.recorded_at.trim() ? rec.recorded_at : null,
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
      body_type: typeof vis.body_type === 'string' ? vis.body_type.trim() : '',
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
  },
]
