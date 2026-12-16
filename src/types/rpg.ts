export type RaceId = 'human' | 'elf' | 'dwarf' | 'beastkin'
export type ClassId = 'swordsman' | 'archmage' | 'ranger' | 'paladin'

export interface AdventurerUser {
  sub: string
  name: string
  email: string
  picture: string
  idToken: string
  race: RaceId
  rpgClass: ClassId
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
}

export interface WSEventPayload {
  type: string
  room_id?: string
  message_id?: string
  sender_type?: SenderType
  sender_id?: string
  sender_name?: string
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

export const RACES: { id: RaceId; label: string; trait: string }[] = [
  { id: 'human', label: '人類', trait: '適應力與勇氣' },
  { id: 'elf', label: '精靈', trait: '奧術親和與敏銳視角' },
  { id: 'dwarf', label: '矮人', trait: '鍛造大師與鋼鐵意志' },
  { id: 'beastkin', label: '獸人', trait: '直覺敏銳與野性爆發' },
]

export const CLASSES: { id: ClassId; label: string; emblem: string }[] = [
  { id: 'swordsman', label: '劍士', emblem: '⚔️' },
  { id: 'archmage', label: '魔導師', emblem: '✨' },
  { id: 'ranger', label: '遊俠', emblem: '🏹' },
  { id: 'paladin', label: '聖騎士', emblem: '🛡️' },
]

export const TAVERN_NPCS: NpcProfile[] = [
  {
    id: 'npc-innkeeper',
    name: '老闆娘・艾琳',
    race: '人類',
    rpgClass: '酒館掌櫃',
    avatar: '/assets/npc-innkeeper.jpg',
    badgeColor: '#e09145',
    bio: '港邊酒館的靈魂人物，熟知商船航線與各地冒險者傳聞，總會在起風時遞上一碗熱湯。',
  },
  {
    id: 'npc-knight',
    name: '流浪劍士・雷恩',
    race: '半精靈',
    rpgClass: '符文劍士',
    avatar: '/assets/npc-knight.jpg',
    badgeColor: '#4cc9f0',
    bio: '佩帶微光符文長劍的沉默劍客，對魔力波動與天氣異象有著近乎本能的警覺。',
  },
]
